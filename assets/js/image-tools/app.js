/*
 * Shared UI for the image tools under /tools/ (image-compressor, image-converter,
 * image-resizer). Each page sets window.ImageToolPage (see its page.js) to describe
 * its options; this file handles files, limits, warnings/errors, the worker,
 * downloads and analytics. The pixel work itself lives in engine.js.
 *
 * Privacy: files are read and processed in this tab only. Results live as Blob URLs
 * in memory and are released on "Start over", when an option changes, when a file is
 * removed and when the tab is closed. Nothing is uploaded, stored or logged on a
 * server. Analytics events hold counts, sizes, formats and timings only, never file
 * names or content.
 */
(function () {
    'use strict';

    const page = window.ImageToolPage;
    const BASE = '/assets/js/image-tools/';
    const MB = 1024 * 1024;
    const SLOW_FILE_MS = 8000;               // show a "still working" hint after this long
    const timeoutFor = (bytes, pixels) => 60000 + Math.round(bytes / MB) * 2000 + Math.round(pixels / 1e6) * 1500;

    // Phones, tablets and low-memory devices get tighter limits: the decoded image
    // needs width × height × 4 bytes (a 24 MP photo is ~100 MB), and iOS Safari
    // refuses canvases above ~16.7 MP.
    const constrained = (function () {
        try {
            const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
            const small = Math.min(screen.width, screen.height) < 820;
            const lowMem = navigator.deviceMemory && navigator.deviceMemory <= 4;
            return (coarse && small) || !!lowMem;
        } catch (e) { return false; }
    })();
    const LIMITS = constrained
        ? { maxFiles: 20, maxFileBytes: 25 * MB, maxTotalBytes: 150 * MB, maxPixels: 16.7e6, maxSide: 8192 }
        : { maxFiles: 50, maxFileBytes: 50 * MB, maxTotalBytes: 500 * MB, maxPixels: 100e6, maxSide: 16384 };

    const FORMATS = {
        jpeg: { label: 'JPG', mime: 'image/jpeg', ext: 'jpg', badge: 'bg-amber-500/15 text-amber-300' },
        png:  { label: 'PNG', mime: 'image/png', ext: 'png', badge: 'bg-sky-500/15 text-sky-300' },
        webp: { label: 'WEBP', mime: 'image/webp', ext: 'webp', badge: 'bg-emerald-500/15 text-emerald-300' },
        avif: { label: 'AVIF', mime: 'image/avif', ext: 'avif', badge: 'bg-violet-500/15 text-violet-300' },
        gif:  { label: 'GIF', mime: 'image/gif', ext: 'gif', badge: 'bg-pink-500/15 text-pink-300' },
        bmp:  { label: 'BMP', mime: 'image/bmp', ext: 'bmp', badge: 'bg-gray-500/15 text-gray-300' },
        ico:  { label: 'ICO', mime: 'image/x-icon', ext: 'ico', badge: 'bg-gray-500/15 text-gray-300' },
        heic: { label: 'HEIC', mime: 'image/heic', ext: 'heic', badge: 'bg-orange-500/15 text-orange-300' },
        tiff: { label: 'TIFF', mime: 'image/tiff', ext: 'tiff', badge: 'bg-gray-500/15 text-gray-300' },
        svg:  { label: 'SVG', mime: 'image/svg+xml', ext: 'svg', badge: 'bg-gray-500/15 text-gray-300' }
    };
    // Shown when the browser cannot open a format at all.
    const CANT_OPEN = {
        heic: 'HEIC photo this browser can’t open (on iPhone: Settings › Camera › Formats › Most Compatible, or share as JPEG)',
        tiff: 'TIFF image this browser can’t open (Safari can)',
        ico: 'icon file this browser can’t open',
        svg: 'SVG vector images aren’t supported',
        other: 'not a supported image (JPG, PNG, WebP, AVIF, GIF, BMP)'
    };

    const $ = (id) => document.getElementById(id);
    const picker = $('picker');
    const workspace = $('workspace');
    const dropzone = $('dropzone');
    const list = $('file-list');
    const notices = $('notices');
    const usage = $('usage');
    const summary = $('summary');
    const runBtn = $('run-btn');
    const runLabel = runBtn.querySelector('span.relative');
    const downloadAllBtn = $('download-all-btn');
    const resetBtn = $('reset-btn');
    const optionsEl = $('options');

    let items = [];
    let nextId = 1;
    let busy = false;
    let adding = false;

    if ($('current-year')) $('current-year').textContent = new Date().getFullYear();

    // --- Helpers ---
    function mb(n) { return Math.round(n / MB) + ' MB'; }
    function formatBytes(n) {
        if (n < 1024) return n + ' B';
        if (n < MB) return (n / 1024).toFixed(n < 10 * 1024 ? 1 : 0) + ' KB';
        return (n / MB).toFixed(n < 10 * MB ? 2 : 1) + ' MB';
    }
    // "37%", but never "0%" or "100%" for a file that did change.
    function percentLabel(fraction) {
        const pct = Math.round(Math.abs(fraction) * 100);
        if (pct < 1) return '<1%';
        return (fraction > 0 ? Math.min(pct, 99) : pct) + '%';
    }
    function mp(n) { return String(Math.round(n / 1e5) / 10) + ' MP'; }
    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    function baseName(name) { return name.replace(/\.[a-z0-9]{2,5}$/i, '') || 'image'; }
    function totalBytes() { return items.reduce((s, i) => s + i.file.size, 0); }

    function track(event, data) {
        try {
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push(Object.assign({ event: page.event + '_' + event, device_class: constrained ? 'constrained' : 'desktop' }, data));
        } catch (e) { /* analytics must never break the tool */ }
    }
    function log(kind, err, extra) {
        if (window.console && console.error) console.error('[' + page.tool + '] ' + kind, extra || '', err);
    }

    // --- Limits, written on the page so they are never a surprise ---
    $('limits-line').textContent = 'Up to ' + LIMITS.maxFiles + ' images · ' + mb(LIMITS.maxFileBytes) + ' each · '
        + mb(LIMITS.maxTotalBytes) + ' in total · ' + mp(LIMITS.maxPixels) + ' max' + (constrained ? ' on this device' : '');
    if ($('limits-detail')) {
        $('limits-detail').textContent = 'On computers: up to 50 images, 50 MB and 100 megapixels per image, 500 MB in total. '
            + 'On phones and tablets: up to 20 images, 25 MB and 16.7 megapixels per image, 150 MB in total, because they have less memory.'
            + (constrained ? ' This device uses the phone limits.' : '');
    }

    // --- Notices (warnings / errors shown above the tool) ---
    const NOTICE_STYLES = {
        error:   { box: 'border-rose-400/30 bg-rose-500/10', icon: 'text-rose-300', path: 'M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z' },
        warning: { box: 'border-amber-300/30 bg-amber-400/10', icon: 'text-amber-300', path: 'M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z' },
        info:    { box: 'border-sky-300/30 bg-sky-400/10', icon: 'text-sky-300', path: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' }
    };
    function notify(type, title, lines, opts) {
        const st = NOTICE_STYLES[type] || NOTICE_STYLES.info;
        const el = document.createElement('div');
        el.className = 'notice flex gap-3 rounded-2xl border px-4 py-3 text-sm ' + st.box;
        el.setAttribute('role', type === 'error' ? 'alert' : 'status');
        el.innerHTML = '<svg class="w-5 h-5 mt-0.5 shrink-0 ' + st.icon + '" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="' + st.path + '"></path></svg>'
            + '<div class="min-w-0 flex-1"><p class="font-semibold text-white">' + escapeHtml(title) + '</p>'
            + (lines && lines.length ? '<ul class="mt-1 text-gray-300 space-y-0.5">' + lines.slice(0, 6).map(l => '<li class="break-words">' + escapeHtml(l) + '</li>').join('')
                + (lines.length > 6 ? '<li>…and ' + (lines.length - 6) + ' more</li>' : '') + '</ul>' : '')
            + (opts && opts.action ? '<button type="button" class="notice-action mt-2 font-semibold text-white underline underline-offset-4 hover:text-gray-200 cursor-pointer">' + escapeHtml(opts.action.label) + '</button>' : '')
            + '</div>'
            + '<button type="button" class="notice-close shrink-0 w-7 h-7 -mr-1 rounded-full flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 cursor-pointer" aria-label="Dismiss">'
            + '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button>';
        el.querySelector('.notice-close').addEventListener('click', () => el.remove());
        if (opts && opts.action) el.querySelector('.notice-action').addEventListener('click', () => { el.remove(); opts.action.run(); });
        notices.appendChild(el);
        while (notices.children.length > 4) notices.firstElementChild.remove();
        return el;
    }
    function clearNotices() { notices.innerHTML = ''; }

    // --- Browser support ---
    const supported = typeof Promise !== 'undefined' && typeof Blob !== 'undefined' && Blob.prototype.arrayBuffer
        && typeof createImageBitmap === 'function' && typeof URL.createObjectURL === 'function';
    if (!supported) {
        notify('error', 'Your browser is too old for this tool.', ['Please open this page in a recent version of Chrome, Edge, Firefox or Safari.']);
        dropzone.classList.add('pointer-events-none', 'opacity-50');
        $('file-input').disabled = true;
        track('error', { error_type: 'unsupported_browser' });
        return;
    }

    // Which formats this browser can write (Safari can't write WebP; few can write AVIF).
    const encoders = { jpeg: true, png: true, webp: false, avif: false };
    const encodersReady = Promise.all(['webp', 'avif'].map(f => new Promise(res => {
        try {
            const c = document.createElement('canvas');
            c.width = c.height = 2;
            c.toBlob(b => { encoders[f] = !!b && b.type === FORMATS[f].mime; res(); }, FORMATS[f].mime, 0.8);
        } catch (e) { res(); }
    }))).then(() => { if (page.onEncoders) page.onEncoders(encoders); });

    // --- Checking files (by content, not by name) ---
    async function sniff(file) {
        const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
        const ascii = (a, b) => String.fromCharCode.apply(null, head.subarray(a, b));
        if (head[0] === 0xFF && head[1] === 0xD8 && head[2] === 0xFF) return 'jpeg';
        if (head[0] === 0x89 && ascii(1, 4) === 'PNG') return 'png';
        if (ascii(0, 4) === 'GIF8') return 'gif';
        if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
        if (ascii(4, 8) === 'ftyp') {
            const brands = ascii(8, 40);
            if (/avi[fs]/.test(brands)) return 'avif';
            if (/hei[cxms]|hev[cxms]|mif1|msf1/.test(brands)) return 'heic';
        }
        if (head[0] === 0x42 && head[1] === 0x4D) return 'bmp';
        if (head[0] === 0 && head[1] === 0 && head[2] === 1 && head[3] === 0) return 'ico';
        if ((head[0] === 0x49 && head[1] === 0x49 && head[2] === 0x2A) || (head[0] === 0x4D && head[1] === 0x4D && head[3] === 0x2A)) return 'tiff';
        if (/svg/.test(file.type) || /<svg|<\?xml/i.test(ascii(0, 64))) return 'svg';
        return null;
    }

    // Animated GIF / APNG / animated WebP would lose their animation.
    async function isAnimated(file, fmt) {
        if (fmt === 'webp') {
            const h = new Uint8Array(await file.slice(0, 32).arrayBuffer());
            return String.fromCharCode(h[12], h[13], h[14], h[15]) === 'VP8X' && (h[20] & 0x02) !== 0;
        }
        if (fmt === 'png') {
            const s = new TextDecoder('latin1').decode(await file.slice(0, 512 * 1024).arrayBuffer());
            const actl = s.indexOf('acTL'), idat = s.indexOf('IDAT');
            return actl !== -1 && (idat === -1 || actl < idat);
        }
        if (fmt === 'gif') {
            const b = new Uint8Array(await file.slice(0, 8 * MB).arrayBuffer());
            let frames = 0;
            for (let i = 0; i < b.length - 2; i++) {
                if (b[i] === 0x21 && b[i + 1] === 0xF9 && b[i + 2] === 0x04 && ++frames > 1) return true;
            }
        }
        return false;
    }

    // Width/height as displayed (EXIF rotation applied), without keeping pixels around.
    function probeSize(file) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            const done = (fn, v) => { URL.revokeObjectURL(url); img.src = ''; fn(v); };
            img.onload = () => done(resolve, { w: img.naturalWidth, h: img.naturalHeight });
            img.onerror = () => done(reject, new Error('decode'));
            img.src = url;
        });
    }

    // --- Adding files ---
    async function addFiles(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length) return;
        if (busy || adding) { notify('info', 'Please wait until the current images are done before adding more.'); return; }
        adding = true;
        render();

        const reasons = [];
        const counts = { unsupported: 0, too_big: 0, over_limit: 0, animated: 0, damaged: 0, duplicate: 0, empty: 0 };
        const reject = (file, why, kind) => { reasons.push(file.name + ': ' + why); counts[kind]++; };
        const duplicates = [];
        let total = totalBytes();
        let added = 0;

        for (const file of files) {
            if (items.some(i => i.file.name === file.name && i.file.size === file.size && i.file.lastModified === file.lastModified)) { duplicates.push(file.name); counts.duplicate++; continue; }
            if (file.size === 0) { reject(file, 'the file is empty', 'empty'); continue; }
            let fmt = null;
            try { fmt = await sniff(file); } catch (e) { reject(file, 'the file could not be read', 'damaged'); continue; }
            if (!fmt || fmt === 'svg') { reject(file, CANT_OPEN[fmt] || CANT_OPEN.other, 'unsupported'); continue; }
            const pageWhy = page.rejectFormat && page.rejectFormat(fmt);
            if (pageWhy) { reject(file, pageWhy, 'unsupported'); continue; }
            if (file.size > LIMITS.maxFileBytes) { reject(file, formatBytes(file.size) + ', over the ' + mb(LIMITS.maxFileBytes) + ' per-image limit' + (constrained ? ' on this device' : ''), 'too_big'); continue; }
            if (items.length >= LIMITS.maxFiles) { reject(file, 'over the ' + LIMITS.maxFiles + '-image limit', 'over_limit'); continue; }
            if (total + file.size > LIMITS.maxTotalBytes) { reject(file, 'would go over the ' + mb(LIMITS.maxTotalBytes) + ' total limit', 'over_limit'); continue; }
            let size;
            try { size = await probeSize(file); } catch (e) {
                reject(file, CANT_OPEN[fmt] || 'the image could not be opened, it may be damaged', CANT_OPEN[fmt] ? 'unsupported' : 'damaged');
                continue;
            }
            if (!size.w || !size.h) { reject(file, 'the image has no size', 'damaged'); continue; }
            if (size.w * size.h > LIMITS.maxPixels) { reject(file, size.w + '×' + size.h + ' (' + mp(size.w * size.h) + ') is over the ' + mp(LIMITS.maxPixels) + ' limit' + (constrained ? ' on this device' : ''), 'too_big'); continue; }
            const animated = await isAnimated(file, fmt).catch(() => false);
            if (animated && page.rejectAnimated) { reject(file, page.rejectAnimated, 'animated'); continue; }
            items.push({ id: nextId++, file, fmt, w: size.w, h: size.h, animated, status: 'ready', note: '', out: null, url: null });
            total += file.size;
            added++;
        }
        adding = false;

        if (reasons.length) notify('warning', reasons.length === 1 ? '1 file was not added' : reasons.length + ' files were not added', reasons);
        if (counts.over_limit) notify('info', 'Tip: process and download these images first, then click Start over to do the rest.');
        if (duplicates.length) notify('info', 'Already in the list, so not added again:', duplicates);
        const rejectedCount = reasons.length + duplicates.length;
        if (rejectedCount) {
            track('rejected', {
                rejected_count: rejectedCount, rejected_unsupported: counts.unsupported, rejected_too_big: counts.too_big,
                rejected_over_limit: counts.over_limit, rejected_animated: counts.animated, rejected_damaged: counts.damaged
            });
        }

        if (items.length) {
            picker.classList.add('hidden');
            workspace.classList.remove('hidden');
        }
        if (added && page.onFilesAdded) page.onFilesAdded(items);
        render();
    }

    $('file-input').addEventListener('change', (e) => { const f = Array.from(e.target.files || []); e.target.value = ''; addFiles(f); });
    $('file-input-more').addEventListener('change', (e) => { const f = Array.from(e.target.files || []); e.target.value = ''; addFiles(f); });
    ['dragenter', 'dragover'].forEach(ev => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach(ev => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove('is-over'); }));
    // Dropping anywhere on the page adds the files instead of navigating away.
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => { e.preventDefault(); addFiles(e.dataTransfer && e.dataTransfer.files); });
    // Paste screenshots straight from the clipboard.
    window.addEventListener('paste', (e) => {
        if (!e.clipboardData || (e.target.closest && e.target.closest('input, textarea'))) return;
        const files = Array.from(e.clipboardData.files || []).filter(f => /^image\//.test(f.type));
        if (files.length) { e.preventDefault(); addFiles(files); }
    });

    // --- Rendering ---
    const ARROW = '<svg class="inline w-3.5 h-3.5 mx-1 text-gray-500 align-[-2px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>';
    const ICON_RETRY = '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>';
    const SEP = '<span class="text-gray-600"> · </span>';

    function rowHtml(item) {
        const f = FORMATS[item.fmt];
        const original = formatBytes(item.file.size);
        const dims = item.w + '×' + item.h;
        let info = '<span class="text-gray-400">' + original + SEP + dims + '</span>';
        let extra = '';
        let right = '';
        let bar = '';

        if (item.status === 'done') {
            const parts = [];
            if (item.unchanged) {
                parts.push('<span class="text-gray-400">' + original + ' · already optimized, kept as is</span>');
            } else {
                const change = 1 - item.out.size / item.file.size;
                parts.push('<span class="text-gray-400 line-through decoration-gray-500">' + original + '</span>' + ARROW
                    + '<span class="text-white font-semibold">' + formatBytes(item.out.size) + '</span>'
                    + (change > 0
                        ? ' <span class="ml-1 px-2 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300 text-xs font-bold">−' + percentLabel(change) + '</span>'
                        : ' <span class="ml-1 px-2 py-0.5 rounded-full bg-white/10 text-gray-300 text-xs font-bold">+' + percentLabel(change) + '</span>'));
                if (item.outW !== item.w || item.outH !== item.h) parts.push('<span class="text-gray-400">' + dims + ARROW + '<span class="text-white">' + item.outW + '×' + item.outH + '</span></span>');
                if (item.outFmt !== item.fmt) parts.push('<span class="text-gray-400">' + f.label + ARROW + '<span class="text-white">' + FORMATS[item.outFmt].label + '</span></span>');
            }
            info = parts.join(SEP);
            if (item.warning) extra = '<p class="text-xs text-amber-200 mt-1">' + escapeHtml(item.warning) + '</p>';
            right = '<a href="' + item.url + '" download="' + escapeHtml(item.outName) + '" class="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-black text-sm font-bold hover:bg-gray-200 transition-colors" aria-label="Download ' + escapeHtml(item.outName) + '">'
                + '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>'
                + '<span class="hidden sm:inline">Download</span></a>';
        } else if (item.status === 'working') {
            info = '<span class="text-gray-400">' + original + SEP + dims + ' · Working…</span>';
            if (item.slow) extra = '<p class="text-xs text-gray-400 mt-1">Large image, this can take a moment. Please keep this tab open.</p>';
            right = '<button type="button" data-cancel="' + item.id + '" class="shrink-0 px-3 py-2 rounded-full border border-white/15 text-sm font-semibold text-gray-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer">Cancel</button>';
            bar = '<div class="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-label="Working"><div class="h-full w-full rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 animate-pulse"></div></div>';
        } else if (item.status === 'error') {
            extra = '<p class="text-sm text-rose-300 mt-1">' + escapeHtml(item.note) + '</p>';
        } else if (item.status === 'ready' && item.animated) {
            extra = '<p class="text-xs text-amber-200 mt-1">Animated image: only the first frame will be kept.</p>';
        }

        if (item.status === 'error' && item.retryable && !busy) {
            right = '<button type="button" data-retry="' + item.id + '" class="shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-full border border-white/15 text-sm font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer">' + ICON_RETRY + '<span>Retry</span></button>';
        }
        if (item.status !== 'working' && item.status !== 'done' && !busy) {
            right += '<button type="button" data-remove="' + item.id + '" class="shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer" aria-label="Remove ' + escapeHtml(item.file.name) + '">'
                + '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button>';
        }

        const border = item.status === 'error' ? 'border-rose-400/25' : 'border-white/10';
        return '<li class="glass rounded-2xl border ' + border + ' p-4">'
            + '<div class="flex items-center gap-3 md:gap-4">'
            + '<span class="shrink-0 w-10 h-10 rounded-xl ' + f.badge + ' flex items-center justify-center text-[10px] font-black tracking-wider">' + f.label + '</span>'
            + '<div class="min-w-0 flex-1"><p class="text-white font-medium truncate" title="' + escapeHtml(item.file.name) + '">' + escapeHtml(item.file.name) + '</p>'
            + '<p class="text-sm mt-0.5 leading-relaxed">' + info + '</p>' + extra + '</div>'
            + right + '</div>' + bar + '</li>';
    }

    function render() {
        list.innerHTML = items.map(rowHtml).join('');

        const total = totalBytes();
        usage.textContent = items.length + '/' + LIMITS.maxFiles + ' · ' + formatBytes(total) + ' of ' + mb(LIMITS.maxTotalBytes);
        usage.classList.toggle('text-amber-300', total > LIMITS.maxTotalBytes * 0.9 || items.length >= LIMITS.maxFiles);

        const ready = items.filter(i => i.status === 'ready').length;
        const done = items.filter(i => i.status === 'done');
        runBtn.disabled = busy || adding || ready === 0;
        runLabel.textContent = busy ? page.busyLabel : (adding ? 'Checking images…' : (done.length && !ready ? page.doneLabel : page.actionLabel));
        downloadAllBtn.classList.toggle('hidden', busy || done.length < 2);
        resetBtn.disabled = busy;
        resetBtn.classList.toggle('opacity-50', busy);
        if (optionsEl) optionsEl.disabled = busy;

        if (!busy && done.length) {
            const before = done.reduce((s, i) => s + i.file.size, 0);
            const after = done.reduce((s, i) => s + i.out.size, 0);
            const n = done.length;
            const subject = n > 1 ? 'Your ' + n + ' images are' : 'Your image is';
            let head;
            if (after < before) head = subject + ' now <span class="text-white font-bold">' + percentLabel(1 - after / before) + ' smaller</span>';
            else if (after > before) head = subject + ' <span class="text-white font-bold">' + percentLabel(1 - after / before) + ' larger</span>' + (page.largerHint ? '. ' + escapeHtml(page.largerHint) : '');
            else head = (n > 1 ? 'These images were' : 'This image was') + ' already well optimized, so ' + (n > 1 ? 'they were' : 'it was') + ' kept as is.';
            summary.innerHTML = '<p class="text-gray-400 text-sm">' + head + '</p>'
                + '<p class="mt-1 text-2xl md:text-3xl font-black tracking-tight text-white">' + formatBytes(before) + ' <span class="text-gray-500">→</span> <span class="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400">' + formatBytes(after) + '</span></p>';
            summary.classList.remove('hidden');
        } else {
            summary.classList.add('hidden');
        }
    }
    page.render = render;

    function release(item) {
        if (item.url) URL.revokeObjectURL(item.url);
        item.url = null; item.out = null;
    }

    list.addEventListener('click', (e) => {
        const cancel = e.target.closest('[data-cancel]');
        if (cancel) {
            const item = items.find(i => i.id === Number(cancel.getAttribute('data-cancel')));
            if (item && item.cancel) item.cancel();
            return;
        }
        if (busy) return;
        const retry = e.target.closest('[data-retry]');
        if (retry) {
            const item = items.find(i => i.id === Number(retry.getAttribute('data-retry')));
            if (item) { item.status = 'ready'; item.note = ''; item.retryable = false; render(); runAll(); }
            return;
        }
        const btn = e.target.closest('[data-remove]');
        if (!btn) return;
        const id = Number(btn.getAttribute('data-remove'));
        items.filter(i => i.id === id).forEach(release);
        items = items.filter(i => i.id !== id);
        if (!items.length) return reset();
        if (page.onFilesAdded) page.onFilesAdded(items);
        render();
    });

    // Changing an option after a run lets the user process the same images again.
    function invalidate() {
        if (busy) return;
        let changed = false;
        items.forEach(i => {
            // Results, and errors caused by the options (size limit, format), are redone.
            if (i.status === 'done' || (i.status === 'error' && (i.errType === 'limit' || i.errType === 'encode_unsupported'))) {
                release(i);
                i.status = 'ready'; i.unchanged = false; i.warning = ''; i.note = ''; i.errType = '';
                changed = true;
            }
        });
        if (changed) render();
    }
    if (optionsEl) {
        optionsEl.addEventListener('change', invalidate);
        optionsEl.addEventListener('input', invalidate);
    }

    // --- Processing ---
    // A fresh Web Worker per image keeps the page responsive, makes Cancel and the
    // timeout instant, and frees all memory when it is terminated. Browsers without
    // OffscreenCanvas (older Safari) fall back to the main thread.
    const canUseWorker = (function () {
        try {
            return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined'
                && 'convertToBlob' in OffscreenCanvas.prototype && !!new OffscreenCanvas(1, 1).getContext('2d');
        } catch (e) { return false; }
    })();

    function named(name, message) { const e = new Error(message || name); e.name = name; return e; }

    let enginePromise = null;
    function loadEngine() {
        if (window.ImageEngine) return Promise.resolve();
        if (!enginePromise) {
            enginePromise = new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = BASE + 'engine.js?v=1';
                s.onload = () => (window.ImageEngine ? resolve() : reject(named('EngineLoadError')));
                s.onerror = () => { s.remove(); reject(named('EngineLoadError')); };
                document.head.appendChild(s);
            }).catch(err => { enginePromise = null; throw err; });
        }
        return enginePromise;
    }

    function runJob(item, bitmap, job) {
        const ms = timeoutFor(item.file.size, item.w * item.h);
        if (!canUseWorker) {
            return loadEngine().then(() => new Promise((resolve, reject) => {
                let finished = false;
                const finish = (fn, v) => { if (!finished) { finished = true; clearTimeout(timer); item.cancel = null; fn(v); } };
                const timer = setTimeout(() => finish(reject, named('TimeoutError')), ms);
                item.cancel = () => finish(reject, named('AbortError'));
                window.ImageEngine.process(bitmap, job).then(v => finish(resolve, v), e => finish(reject, e));
            }));
        }
        return new Promise((resolve, reject) => {
            let worker;
            try { worker = new Worker(BASE + 'worker.js?v=1'); } catch (e) { reject(named('EngineLoadError')); return; }
            let finished = false;
            const finish = (fn, val) => {
                if (finished) return;
                finished = true;
                clearTimeout(timer);
                worker.terminate();
                item.cancel = null;
                fn(val);
            };
            const timer = setTimeout(() => finish(reject, named('TimeoutError')), ms);
            item.cancel = () => finish(reject, named('AbortError'));
            worker.onmessage = (e) => {
                const m = e.data;
                if (m.ok) finish(resolve, m);
                else { const err = named(m.code === 'memory' ? 'MemoryError' : m.code === 'encode-unsupported' ? 'EncodeUnsupported' : m.code === 'engine' ? 'EngineLoadError' : 'ProcessError', m.message); finish(reject, err); }
            };
            // A worker that dies without a message has almost always run out of memory.
            worker.onerror = (e) => { e.preventDefault(); finish(reject, named('WorkerCrash', e.message)); };
            try { worker.postMessage({ id: item.id, bitmap, job }, [bitmap]); }
            catch (e) { finish(reject, e); }
        });
    }

    // Decode with EXIF orientation applied. createImageBitmap is fast and runs off the
    // main thread; if it ignores the orientation (width/height come out swapped) or
    // can't decode the format, go through an <img>, which every modern browser rotates.
    async function decode(item) {
        let bmp = null;
        try { bmp = await createImageBitmap(item.file, { imageOrientation: 'from-image' }); }
        catch (e) { try { bmp = await createImageBitmap(item.file); } catch (e2) { bmp = null; } }
        if (bmp && bmp.width === item.w && bmp.height === item.h) return bmp;
        if (bmp && bmp.close) bmp.close();

        const url = URL.createObjectURL(item.file);
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            const c = document.createElement('canvas');
            c.width = img.naturalWidth; c.height = img.naturalHeight;
            const ctx = c.getContext('2d');
            if (!ctx) throw named('MemoryError');
            ctx.drawImage(img, 0, 0);
            const out = await createImageBitmap(c);
            c.width = c.height = 0;
            return out;
        } catch (e) {
            throw e.name === 'MemoryError' ? e : named('DecodeError', String(e && e.message));
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    function classifyError(err, item) {
        const name = err && err.name;
        const msg = String(err && err.message);
        const memNote = 'Your device ran out of memory on this image. Close other tabs and retry' + (constrained ? ', or use a computer.' : '.');
        if (name === 'LimitError') return { type: 'limit', retryable: false, note: msg };
        if (name === 'EngineLoadError') return { type: 'engine_load_failed', retryable: true, note: 'The image engine could not be loaded. Check your internet connection and retry.' };
        if (name === 'AbortError') return { type: 'cancelled', retryable: true, note: 'Cancelled.' };
        if (name === 'TimeoutError') return { type: 'timeout', retryable: true, note: 'This image took too long and was stopped. It may be damaged, or too large for this device.' };
        if (name === 'WorkerCrash' || name === 'MemoryError' || err instanceof RangeError || /memory|allocation/i.test(msg)) return { type: 'out_of_memory', retryable: true, note: memNote };
        if (name === 'EncodeUnsupported') return { type: 'encode_unsupported', retryable: false, note: 'This browser can’t create ' + FORMATS[item.outFmt].label + ' files. Choose another format, or use Chrome, Edge or Firefox.' };
        if (name === 'NotReadableError') return { type: 'file_unreadable', retryable: true, note: 'The file could not be read. It may have been moved or changed. Add it again and retry.' };
        if (name === 'DecodeError' || name === 'InvalidStateError') return { type: 'invalid_image', retryable: false, note: 'This image could not be opened. It may be damaged.' };
        return { type: 'process_failed', retryable: true, note: 'This image could not be processed. Retry, or try a different browser.' };
    }

    function beforeUnload(e) { e.preventDefault(); e.returnValue = ''; }

    async function runAll() {
        if (busy || !items.some(i => i.status === 'ready')) return;
        busy = true;
        window.addEventListener('beforeunload', beforeUnload);
        await encodersReady;
        const opts = page.readOptions(encoders);
        if (opts.error) {
            busy = false;
            window.removeEventListener('beforeunload', beforeUnload);
            notify('error', opts.error);
            render();
            return;
        }
        render();

        let failures = 0;
        for (const item of items) {
            if (item.status !== 'ready') continue;
            item.status = 'working';
            item.slow = false;
            item.warning = '';
            render();
            const started = performance.now();
            const slowTimer = setTimeout(() => { item.slow = true; render(); }, SLOW_FILE_MS);
            try {
                const plan = page.plan(item, opts, encoders);
                item.outFmt = plan.fmt;
                if (plan.error) throw named('LimitError', plan.error);
                if (plan.width > LIMITS.maxSide || plan.height > LIMITS.maxSide || plan.width * plan.height > LIMITS.maxPixels) {
                    throw named('LimitError', 'The result would be ' + plan.width + '×' + plan.height + ', over the ' + mp(LIMITS.maxPixels) + ' / ' + LIMITS.maxSide + ' px limit' + (constrained ? ' on this device.' : '.'));
                }
                const bitmap = await decode(item);
                const res = await runJob(item, bitmap, {
                    type: FORMATS[plan.fmt].mime, quality: plan.quality, pngColors: plan.pngColors || 0,
                    width: plan.width, height: plan.height, background: plan.background || '#ffffff'
                });
                // A compressor never hands back a bigger file than it was given.
                if (page.neverLarger && res.blob.size >= item.file.size) {
                    item.out = item.file; item.unchanged = true;
                    item.outFmt = item.fmt; item.outW = item.w; item.outH = item.h;
                } else {
                    item.out = res.blob; item.unchanged = false;
                    item.outW = res.width; item.outH = res.height;
                }
                if (plan.warning && !item.unchanged) item.warning = plan.warning;
                item.outName = page.outName(item, FORMATS[item.outFmt].ext, baseName(item.file.name));
                item.url = URL.createObjectURL(item.out);
                item.status = 'done';
                track('file', Object.assign({
                    format_in: item.fmt,
                    format_out: item.outFmt,
                    size_in_kb: Math.round(item.file.size / 1024),
                    size_out_kb: Math.round(item.out.size / 1024),
                    saved_pct: Math.round((1 - item.out.size / item.file.size) * 100),
                    megapixels_in: Math.round(item.w * item.h / 1e5) / 10,
                    megapixels_out: Math.round(item.outW * item.outH / 1e5) / 10,
                    unchanged: !!item.unchanged,
                    duration_ms: Math.round(performance.now() - started)
                }, page.trackOptions ? page.trackOptions(opts) : {}));
            } catch (err) {
                const c = classifyError(err, item);
                item.status = 'error';
                item.note = c.note;
                item.retryable = c.retryable;
                item.errType = c.type;
                if (c.type !== 'cancelled') failures++;
                log(c.type, err, { sizeKb: Math.round(item.file.size / 1024), format: item.fmt });
                track('error', Object.assign({ error_type: c.type, format_in: item.fmt, format_out: item.outFmt, size_in_kb: Math.round(item.file.size / 1024) }, page.trackOptions ? page.trackOptions(opts) : {}));
            } finally {
                clearTimeout(slowTimer);
                item.cancel = null;
            }
            render();
        }

        busy = false;
        window.removeEventListener('beforeunload', beforeUnload);
        render();
        if (failures && items.some(i => i.status === 'done')) {
            notify('warning', failures === 1 ? '1 image could not be processed.' : failures + ' images could not be processed.', ['The reason is shown next to each image. The others are ready to download.']);
        } else if (failures) {
            notify('error', failures === 1 ? 'The image could not be processed.' : 'None of the images could be processed.', ['The reason is shown next to each image.']);
        }
    }
    runBtn.addEventListener('click', runAll);

    // --- Download all as one ZIP (stored, not re-compressed: images already are) ---
    const CRC_TABLE = (function () {
        const t = new Uint32Array(256);
        for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
        return t;
    })();
    function crc32(buf) {
        let c = 0xFFFFFFFF;
        for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }
    async function makeZip(entries) {
        const enc = new TextEncoder();
        const parts = [], central = [];
        let offset = 0;
        const d = new Date();
        const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
        const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
        for (const e of entries) {
            const data = new Uint8Array(await e.blob.arrayBuffer());
            const name = enc.encode(e.name);
            const crc = crc32(data);
            const local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
            local.setUint16(10, time, true); local.setUint16(12, date, true);
            local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
            local.setUint16(26, name.length, true);
            parts.push(local.buffer, name, e.blob);
            const cd = new DataView(new ArrayBuffer(46));
            cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true);
            cd.setUint16(12, time, true); cd.setUint16(14, date, true);
            cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true);
            cd.setUint16(28, name.length, true); cd.setUint32(42, offset, true);
            central.push(cd.buffer, name);
            offset += 30 + name.length + data.length;
        }
        const cdSize = central.reduce((s, p) => s + p.byteLength, 0);
        const end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
        end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
        return new Blob(parts.concat(central, [end.buffer]), { type: 'application/zip' });
    }

    downloadAllBtn.addEventListener('click', async () => {
        const done = items.filter(i => i.status === 'done');
        if (done.length < 2 || downloadAllBtn.disabled) return;
        const used = new Set();
        const entries = done.map(i => {
            let name = i.outName, n = 2;
            while (used.has(name.toLowerCase())) name = i.outName.replace(/(\.[^.]+)$/, '-' + (n++) + '$1');
            used.add(name.toLowerCase());
            return { name, blob: i.out };
        });
        const label = downloadAllBtn.textContent;
        downloadAllBtn.disabled = true;
        downloadAllBtn.textContent = 'Preparing ZIP…';
        try {
            const zip = await makeZip(entries);
            const url = URL.createObjectURL(zip);
            const a = document.createElement('a');
            a.href = url; a.download = page.zipName;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            track('download_all', { files: done.length, zip_kb: Math.round(zip.size / 1024) });
        } catch (e) {
            log('zip_failed', e);
            track('error', { error_type: 'zip_failed', files: done.length });
            notify('error', 'The ZIP file could not be created on this device.', ['Download the images one by one with the buttons next to each file.']);
        } finally {
            downloadAllBtn.disabled = false;
            downloadAllBtn.textContent = label;
        }
    });

    // --- Start over / leaving the page: drop every result from memory ---
    function reset() {
        items.forEach(release);
        items = [];
        clearNotices();
        workspace.classList.add('hidden');
        picker.classList.remove('hidden');
        if (page.onReset) page.onReset();
        render();
    }
    resetBtn.addEventListener('click', () => { if (!busy) reset(); });
    window.addEventListener('pagehide', () => items.forEach(release));

    // Last-resort safety net: anything unexpected is reported instead of failing silently.
    window.addEventListener('unhandledrejection', (e) => {
        log('unexpected', e.reason);
        track('error', { error_type: 'unexpected' });
        notify('error', 'Something went wrong.', ['Please reload the page and try again.']);
    });

    render();
})();
