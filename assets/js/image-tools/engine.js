/*
 * Image processing engine for the image tools on serhandemirel.com/tools/
 * (image-compressor, image-converter, image-resizer).
 *
 * Runs inside a Web Worker (worker.js) when the browser supports OffscreenCanvas,
 * otherwise on the main thread. Nothing is uploaded: the image is decoded by the
 * browser, drawn onto a canvas, optionally resized and re-encoded locally.
 *
 * Exposes self.ImageEngine.process(bitmap, job) -> Promise<{ blob, width, height }>
 *   bitmap: an ImageBitmap (already decoded, EXIF orientation applied)
 *   job: {
 *     type:       output MIME type ('image/jpeg' | 'image/png' | 'image/webp' | 'image/avif')
 *     quality:    0..1 for lossy formats
 *     pngColors:  0 = lossless PNG via the browser; >0 = quantize to N colors (UPNG)
 *     width, height: output size in pixels (already computed by the UI)
 *     background: CSS color used under transparent pixels for formats without alpha
 *   }
 * Errors carry a `code` the UI turns into a readable message.
 */
(function (root) {
    'use strict';

    const IN_WORKER = typeof window === 'undefined';

    function fail(code, message) {
        const err = new Error(message || code);
        err.code = code;
        return err;
    }

    function makeCanvas(w, h) {
        if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    function context(canvas) {
        const ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) throw fail('memory', 'Could not create a drawing surface.');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        return ctx;
    }

    // Downscaling in one step from a very large image looks jagged in most
    // browsers, so halve the size until we are within 2x of the target.
    function draw(source, sw, sh, tw, th) {
        let src = source, w = sw, h = sh;
        while (w / 2 >= tw && h / 2 >= th && w > 2 && h > 2) {
            const nw = Math.max(tw, Math.round(w / 2));
            const nh = Math.max(th, Math.round(h / 2));
            const step = makeCanvas(nw, nh);
            context(step).drawImage(src, 0, 0, nw, nh);
            if (src !== source) releaseCanvas(src);
            src = step; w = nw; h = nh;
        }
        const out = makeCanvas(tw, th);
        const ctx = context(out);
        ctx.drawImage(src, 0, 0, tw, th);
        if (src !== source) releaseCanvas(src);
        return { canvas: out, ctx };
    }

    // Free canvas memory early (helps a lot on iOS, which caps total canvas memory).
    function releaseCanvas(c) {
        try { c.width = 0; c.height = 0; } catch (e) { /* ignore */ }
    }

    function hasTransparency(ctx, w, h) {
        // Sample at most ~1M pixels so huge images stay fast.
        const data = ctx.getImageData(0, 0, w, h).data;
        const step = Math.max(1, Math.floor((w * h) / 1000000)) * 4;
        for (let i = 3; i < data.length; i += step) if (data[i] < 255) return true;
        return false;
    }

    async function encode(canvas, type, quality) {
        let blob;
        if (canvas.convertToBlob) {
            blob = await canvas.convertToBlob({ type, quality });
        } else {
            blob = await new Promise(res => canvas.toBlob(res, type, quality));
        }
        if (!blob || !blob.size) throw fail('memory', 'The browser could not encode this image.');
        // Browsers silently fall back to PNG for formats they cannot write.
        if (blob.type !== type) throw fail('encode-unsupported', type);
        return blob;
    }

    let upngReady = null;
    function loadUpng() {
        if (root.UPNG) return Promise.resolve();
        if (!upngReady) {
            upngReady = new Promise((resolve, reject) => {
                const base = root.IMAGE_TOOLS_VENDOR || '/assets/js/vendor/';
                if (IN_WORKER) {
                    try {
                        // UPNG looks for window.pako / sets window.UPNG.
                        self.window = self;
                        importScripts(base + 'pako_deflate.min.js?v=1.0.11', base + 'upng.js?v=2.1.0');
                        resolve();
                    } catch (e) { upngReady = null; reject(fail('engine', 'Could not load the PNG engine.')); }
                    return;
                }
                const load = (src) => new Promise((res, rej) => {
                    const s = document.createElement('script');
                    s.src = src; s.onload = res; s.onerror = rej;
                    document.head.appendChild(s);
                });
                load(base + 'pako_deflate.min.js?v=1.0.11')
                    .then(() => load(base + 'upng.js?v=2.1.0'))
                    .then(resolve, () => { upngReady = null; reject(fail('engine', 'Could not load the PNG engine.')); });
            });
        }
        return upngReady;
    }

    async function process(bitmap, job) {
        const sw = bitmap.width, sh = bitmap.height;
        const tw = Math.max(1, Math.round(job.width || sw));
        const th = Math.max(1, Math.round(job.height || sh));

        let canvas, ctx;
        try {
            ({ canvas, ctx } = draw(bitmap, sw, sh, tw, th));
        } catch (e) {
            throw e.code ? e : fail('memory', String(e && e.message));
        } finally {
            if (bitmap.close) bitmap.close();
        }

        try {
            if (job.type === 'image/jpeg') {
                // JPEG has no alpha: paint the background under the image.
                if (hasTransparency(ctx, tw, th)) {
                    const flat = makeCanvas(tw, th);
                    const fctx = context(flat);
                    fctx.fillStyle = job.background || '#ffffff';
                    fctx.fillRect(0, 0, tw, th);
                    fctx.drawImage(canvas, 0, 0);
                    releaseCanvas(canvas);
                    canvas = flat; ctx = fctx;
                }
                return { blob: await encode(canvas, 'image/jpeg', job.quality), width: tw, height: th };
            }

            if (job.type === 'image/png' && job.pngColors > 0) {
                await loadUpng();
                const rgba = ctx.getImageData(0, 0, tw, th).data.buffer;
                const png = root.UPNG.encode([rgba], tw, th, job.pngColors);
                return { blob: new Blob([png], { type: 'image/png' }), width: tw, height: th };
            }

            return { blob: await encode(canvas, job.type, job.quality), width: tw, height: th };
        } catch (e) {
            if (e && e.code) throw e;
            if (e && (e.name === 'RangeError' || /memory|allocation|too large/i.test(String(e.message)))) {
                throw fail('memory', String(e.message));
            }
            throw fail('encode', String(e && e.message));
        } finally {
            releaseCanvas(canvas);
        }
    }

    root.ImageEngine = { process };
})(typeof self !== 'undefined' ? self : this);
