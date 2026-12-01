/*
 * In-browser PDF compression for serhandemirel.com/tools/pdf-compressor/
 *
 * Nothing is uploaded: the PDF is parsed with pdf-lib (PDFLib global) and rewritten
 * locally. Text and vector content are kept as they are (text stays selectable);
 * the savings come from:
 *   1. Re-encoding embedded raster images as JPEG at a lower resolution/quality
 *      (only when the result is actually smaller).
 *   2. Deflating streams that were stored uncompressed.
 *   3. Dropping objects nothing references any more (old revisions, page thumbnails).
 *   4. Saving with compressed object streams.
 *
 * Runs inside worker.js (preferred, keeps the page responsive) or on the main thread.
 * Exposes PdfCompressor.compress(arrayBuffer, levelKey, onProgress)
 * -> Promise<{ bytes: Uint8Array, stats: { pages, images, optimized, failed } }>.
 */
(function () {
    'use strict';

    // Longest image side in pixels and JPEG quality per level.
    // ~1200px = ~100 dpi, ~1800px = ~150 dpi, ~2600px = ~220 dpi on an A4/Letter page.
    const LEVELS = {
        extreme:     { maxSide: 1200, quality: 0.45 },
        recommended: { maxSide: 1800, quality: 0.65 },
        low:         { maxSide: 2600, quality: 0.82 }
    };

    // Images whose stream is smaller than this are not worth touching.
    const MIN_IMAGE_BYTES = 8 * 1024;
    // A re-encoded image must be at least this much smaller to replace the original.
    const MIN_GAIN = 0.9;

    // Lossless filters pdf-lib can decode for us.
    const DECODABLE = ['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode'];

    const tick = () => new Promise(r => setTimeout(r, 0));

    const root = typeof self !== 'undefined' ? self : window; // window or worker scope

    function lib() {
        if (!root.PDFLib) throw new Error('PDF engine failed to load.');
        return root.PDFLib;
    }

    // OffscreenCanvas works in workers; fall back to a DOM canvas on the main thread.
    function makeCanvas(w, h) {
        if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        return c;
    }

    function toJpeg(canvas, quality) {
        if (canvas.convertToBlob) return canvas.convertToBlob({ type: 'image/jpeg', quality: quality });
        return new Promise(res => canvas.toBlob(res, 'image/jpeg', quality));
    }

    function compress(input, levelKey, onProgress) {
        const L = lib();
        const { PDFDocument, PDFName, PDFRawStream, PDFDict, PDFArray, PDFRef, PDFNumber, PDFStream } = L;
        const level = LEVELS[levelKey] || LEVELS.recommended;
        const N = (s) => PDFName.of(s);
        const progress = typeof onProgress === 'function' ? onProgress : () => {};
        let ctx = null;
        const lookup = (v) => (v instanceof PDFRef ? ctx.lookup(v) : v);

        return (async () => {
            progress(0.02, 'Reading PDF');
            const doc = await PDFDocument.load(input, { updateMetadata: false });
            ctx = doc.context;

            // --- 0. Drop page thumbnails (viewers regenerate them) ---
            doc.getPages().forEach(p => p.node.delete(N('Thumb')));

            // --- 1. Garbage-collect unreachable objects ---
            const reachable = new Set();
            const stack = [];
            const push = (o) => { if (o) stack.push(o); };
            push(ctx.trailerInfo.Root);
            push(ctx.trailerInfo.Info);
            while (stack.length) {
                const o = stack.pop();
                if (o instanceof PDFRef) {
                    const key = o.tag;
                    if (reachable.has(key)) continue;
                    reachable.add(key);
                    push(ctx.lookup(o));
                } else if (o instanceof PDFDict) {
                    o.entries().forEach(([, v]) => push(v));
                } else if (o instanceof PDFArray) {
                    o.asArray().forEach(push);
                } else if (o instanceof PDFStream) {
                    push(o.dict);
                }
            }
            ctx.enumerateIndirectObjects().forEach(([ref]) => {
                if (!reachable.has(ref.tag)) ctx.delete(ref);
            });

            // --- 2. Recompress images ---
            const images = [];
            ctx.enumerateIndirectObjects().forEach(([ref, obj]) => {
                if (obj instanceof PDFRawStream && obj.dict.get(N('Subtype')) === N('Image')) {
                    images.push([ref, obj]);
                }
            });

            const stats = { pages: doc.getPageCount(), images: images.length, optimized: 0, failed: 0 };
            let done = 0;
            for (const [ref, stream] of images) {
                try {
                    const replacement = await recompressImage(stream);
                    if (replacement) { ctx.assign(ref, replacement); stats.optimized++; }
                } catch (e) {
                    // Leave any image we can't handle exactly as it was.
                    stats.failed++;
                    if (root.PdfCompressor.debug) console.warn('[pdf-compressor] image kept as is', ref.toString(), e);
                }
                done++;
                progress(0.05 + 0.8 * (done / images.length), 'Optimizing images (' + done + '/' + images.length + ')');
                await tick();
            }

            // --- 3. Deflate streams stored without any filter ---
            ctx.enumerateIndirectObjects().forEach(([ref, obj]) => {
                if (!(obj instanceof PDFRawStream)) return;
                if (obj.dict.get(N('Filter'))) return;
                if (obj.contents.length < 256) return;
                const type = obj.dict.get(N('Type'));
                if (type === N('XRef') || type === N('ObjStm')) return;
                const deflated = ctx.flateStream(obj.contents);
                if (deflated.contents.length >= obj.contents.length) return;
                obj.dict.entries().forEach(([k, v]) => {
                    if (k !== N('Length') && k !== N('Filter') && k !== N('DecodeParms')) deflated.dict.set(k, v);
                });
                ctx.assign(ref, deflated);
            });

            progress(0.9, 'Saving');
            await tick();
            const out = await doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false });
            progress(1, 'Done');
            return { bytes: out, stats: stats };
        })();

        // ---------------------------------------------------------------------

        function nameOf(v) {
            v = lookup(v);
            return v instanceof PDFName ? v : null;
        }

        function numberOf(v) {
            v = lookup(v);
            return v instanceof PDFNumber ? v.asNumber() : null;
        }

        // Returns the number of colour components for colour spaces we can safely
        // turn into DeviceRGB, or null for anything else (CMYK, Indexed, Lab, ...).
        function components(csRaw) {
            const cs = lookup(csRaw);
            if (cs === N('DeviceRGB') || cs === N('CalRGB')) return 3;
            if (cs === N('DeviceGray') || cs === N('CalGray')) return 1;
            if (cs instanceof PDFArray) {
                const kind = nameOf(cs.get(0));
                if (kind === N('CalRGB')) return 3;
                if (kind === N('CalGray')) return 1;
                if (kind === N('ICCBased')) {
                    const icc = lookup(cs.get(1));
                    const n = icc instanceof PDFStream ? numberOf(icc.dict.get(N('N'))) : null;
                    return n === 3 || n === 1 ? n : null;
                }
            }
            return null;
        }

        // Lists the filter chain as names, plus the DecodeParms of the last filter.
        function filterChain(dict) {
            const f = lookup(dict.get(N('Filter')));
            const p = lookup(dict.get(N('DecodeParms')));
            if (!f) return { names: [], parms: null };
            if (f instanceof PDFName) return { names: [f.decodeText()], parms: p instanceof PDFDict ? p : null };
            if (f instanceof PDFArray) {
                const names = f.asArray().map(x => { const n = nameOf(x); return n ? n.decodeText() : '?'; });
                const last = p instanceof PDFArray ? lookup(p.get(names.length - 1)) : null;
                return { names, parms: last instanceof PDFDict ? last : null };
            }
            return { names: ['?'], parms: null };
        }

        // Runs the given (generic, lossless) filters over the stream contents.
        function decodeWith(names, contents) {
            if (!names.length) return contents;
            const tmp = PDFRawStream.of(ctx.obj({ Filter: names }), contents);
            return L.decodePDFRawStream(tmp).decode();
        }

        async function recompressImage(stream) {
            const d = stream.dict;
            if (stream.contents.length < MIN_IMAGE_BYTES) return null;
            if (d.get(N('ImageMask'))) return null;
            if (d.get(N('Decode'))) return null;                      // inverted / remapped samples
            if (lookup(d.get(N('Mask'))) instanceof PDFArray) return null; // colour-key masking breaks with lossy JPEG
            if (numberOf(d.get(N('BitsPerComponent'))) !== 8) return null;

            const w = numberOf(d.get(N('Width')));
            const h = numberOf(d.get(N('Height')));
            if (!w || !h || w < 16 || h < 16) return null;

            const comps = components(d.get(N('ColorSpace')));
            if (!comps) return null;

            const chain = filterChain(d);
            const names = chain.names;
            const isJpeg = names[names.length - 1] === 'DCTDecode';
            const prefix = isJpeg ? names.slice(0, -1) : names;
            if (!prefix.every(n => DECODABLE.includes(n))) return null; // JPX, JBIG2, CCITT... leave as is
            let source; // ImageBitmap or canvas

            if (isJpeg) {
                const blob = new Blob([decodeWith(prefix, stream.contents)], { type: 'image/jpeg' });
                source = await createImageBitmap(blob);
                if (source.width !== w || source.height !== h) { source.close && source.close(); return null; }
            } else {
                let raw = unpredict(decodeWith(names, stream.contents), chain.parms);
                if (!raw) return null;
                const rowBytes = w * comps;
                if (raw.length < rowBytes * h) return null;
                const canvas = makeCanvas(w, h);
                const c2d = canvas.getContext('2d');
                const img = c2d.createImageData(w, h);
                const px = img.data;
                for (let i = 0, j = 0, n = w * h; i < n; i++, j += comps) {
                    const o = i * 4;
                    if (comps === 3) { px[o] = raw[j]; px[o + 1] = raw[j + 1]; px[o + 2] = raw[j + 2]; }
                    else { px[o] = px[o + 1] = px[o + 2] = raw[j]; }
                    px[o + 3] = 255;
                }
                c2d.putImageData(img, 0, 0);
                raw = null;
                source = canvas;
            }

            const scale = Math.min(1, level.maxSide / Math.max(w, h));
            const nw = Math.max(1, Math.round(w * scale));
            const nh = Math.max(1, Math.round(h * scale));
            const out = makeCanvas(nw, nh);
            const octx = out.getContext('2d');
            octx.fillStyle = '#fff';
            octx.fillRect(0, 0, nw, nh);
            octx.imageSmoothingEnabled = true;
            octx.imageSmoothingQuality = 'high';
            octx.drawImage(source, 0, 0, nw, nh);
            if (typeof source.close === 'function') source.close(); // ImageBitmap
            else source.width = source.height = 0;                  // canvas: free its memory

            const jpeg = await toJpeg(out, level.quality);
            out.width = out.height = 0;
            if (!jpeg) return null;
            const bytes = new Uint8Array(await jpeg.arrayBuffer());
            if (bytes.length >= stream.contents.length * MIN_GAIN) return null;

            const nd = d.clone(ctx);
            nd.set(N('Filter'), N('DCTDecode'));
            nd.delete(N('DecodeParms'));
            nd.set(N('Width'), PDFNumber.of(nw));
            nd.set(N('Height'), PDFNumber.of(nh));
            nd.set(N('ColorSpace'), N('DeviceRGB'));
            nd.set(N('BitsPerComponent'), PDFNumber.of(8));
            nd.delete(N('Length'));
            return PDFRawStream.of(nd, bytes);
        }

        // Undo PNG/TIFF predictors on Flate/LZW output (pdf-lib doesn't).
        function unpredict(data, parms) {
            if (!(parms instanceof PDFDict)) return data;
            const predictor = numberOf(parms.get(N('Predictor'))) || 1;
            if (predictor === 1) return data;
            const colors = numberOf(parms.get(N('Colors'))) || 1;
            const bpc = numberOf(parms.get(N('BitsPerComponent'))) || 8;
            const columns = numberOf(parms.get(N('Columns'))) || 1;
            if (bpc !== 8) return null;
            const bpp = colors;
            const rowLen = columns * colors;
            if (predictor === 2) { // TIFF
                const out = new Uint8Array(data);
                for (let r = 0; r * rowLen < out.length; r++) {
                    const s = r * rowLen;
                    for (let i = bpp; i < rowLen && s + i < out.length; i++) out[s + i] = (out[s + i] + out[s + i - bpp]) & 255;
                }
                return out;
            }
            // PNG predictors (10-15): each row prefixed with a filter-type byte.
            const rows = Math.floor(data.length / (rowLen + 1));
            const out = new Uint8Array(rows * rowLen);
            let prev = new Uint8Array(rowLen);
            for (let r = 0; r < rows; r++) {
                const type = data[r * (rowLen + 1)];
                const src = r * (rowLen + 1) + 1;
                const dst = r * rowLen;
                for (let i = 0; i < rowLen; i++) {
                    const x = data[src + i];
                    const a = i >= bpp ? out[dst + i - bpp] : 0;
                    const b = prev[i];
                    const c = i >= bpp ? prev[i - bpp] : 0;
                    let v;
                    switch (type) {
                        case 0: v = x; break;
                        case 1: v = x + a; break;
                        case 2: v = x + b; break;
                        case 3: v = x + ((a + b) >> 1); break;
                        case 4: {
                            const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
                            v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
                            break;
                        }
                        default: return null;
                    }
                    out[dst + i] = v & 255;
                }
                prev = out.subarray(dst, dst + rowLen);
            }
            return out;
        }
    }

    root.PdfCompressor = { compress: compress, levels: Object.keys(LEVELS) };
})();
