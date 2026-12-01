/* UI for /tools/pdf-compressor/ — the compression itself lives in compress.js. */
(function () {
    'use strict';

    const PDF_LIB_SRC = '/assets/js/vendor/pdf-lib.min.js?v=1.17.1';
    const MB = 1024 * 1024;

    // Phones and tablets (or any device reporting <= 4 GB RAM) get tighter limits,
    // since the original and compressed copies both have to fit in the tab's memory.
    const constrained = (function () {
        try {
            const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
            const small = Math.min(screen.width, screen.height) < 820;
            const lowMem = navigator.deviceMemory && navigator.deviceMemory <= 4;
            return (coarse && small) || !!lowMem;
        } catch (e) { return false; }
    })();
    const LIMITS = constrained
        ? { maxFiles: 10, maxFileBytes: 100 * MB, maxTotalBytes: 200 * MB }
        : { maxFiles: 20, maxFileBytes: 300 * MB, maxTotalBytes: 500 * MB };
    const SLOW_FILE_MS = 20000; // show a "still working" hint after this long
    // Give up on a single file after 3 minutes plus 2 seconds per MB (damaged files can stall the parser).
    const timeoutFor = (bytes) => 180000 + Math.round(bytes / MB) * 2000;
    const canUseWorker = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';

    const $ = (id) => document.getElementById(id);
    const picker = $('picker');
    const workspace = $('workspace');
    const dropzone = $('dropzone');
    const list = $('file-list');
    const notices = $('notices');
    const usage = $('usage');
    const summary = $('summary');
    const compressBtn = $('compress-btn');
    const compressLabel = compressBtn.querySelector('span.relative');
    const downloadAllBtn = $('download-all-btn');
    const resetBtn = $('reset-btn');

    let items = [];
    let nextId = 1;
    let busy = false;
    let libPromise = null;

    $('current-year').textContent = new Date().getFullYear();
    $('limits-line').textContent = 'Up to ' + LIMITS.maxFiles + ' files · ' + mb(LIMITS.maxFileBytes) + ' per file · '
        + mb(LIMITS.maxTotalBytes) + ' in total' + (constrained ? ' on this device' : '');

    // --- Helpers ---
    function mb(n) { return Math.round(n / MB) + ' MB'; }

    function formatBytes(n) {
        if (n < 1024) return n + ' B';
        if (n < MB) return (n / 1024).toFixed(n < 10 * 1024 ? 1 : 0) + ' KB';
        return (n / MB).toFixed(n < 10 * MB ? 2 : 1) + ' MB';
    }

    // "37%", but never "0%" or "100%" for a file that did change.
    function percentLabel(fraction) {
        const pct = Math.round(fraction * 100);
        if (pct < 1) return '<1%';
        return Math.min(pct, 99) + '%';
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function outName(name) {
        return name.replace(/\.pdf$/i, '') + '-compressed.pdf';
    }

    function level() {
        const el = document.querySelector('input[name="level"]:checked');
        return el ? el.value : 'recommended';
    }

    function track(event, data) {
        try {
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push(Object.assign({ event: event, device_class: constrained ? 'constrained' : 'desktop' }, data));
        } catch (e) { /* analytics must never break the tool */ }
    }

    function log(kind, err, extra) {
        if (window.console && console.error) console.error('[pdf-compressor] ' + kind, extra || '', err);
    }

    // --- Notices (warnings / errors shown above the tool) ---
    const NOTICE_STYLES = {
        error:   { box: 'border-rose-400/30 bg-rose-500/10', icon: 'text-rose-300', path: 'M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z' },
        warning: { box: 'border-amber-300/30 bg-amber-400/10', icon: 'text-amber-300', path: 'M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z' },
        info:    { box: 'border-sky-300/30 bg-sky-400/10', icon: 'text-sky-300', path: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' }
    };

    // type: error | warning | info. lines: optional list of details (e.g. skipped file names).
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
        // Keep at most 4 notices on screen.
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
        track('pdf_compress_error', { error_type: 'unsupported_browser' });
        return;
    }

    function loadLib() {
        if (window.PDFLib) return Promise.resolve();
        if (!libPromise) {
            libPromise = new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = PDF_LIB_SRC;
                s.onload = () => (window.PDFLib ? resolve() : reject(new Error('engine missing')));
                s.onerror = () => { s.remove(); reject(new Error('engine load failed')); };
                document.head.appendChild(s);
            }).catch(err => { libPromise = null; throw err; });
        }
        return libPromise;
    }

    // --- Adding files ---
    async function looksLikePdf(file) {
        try {
            const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
            for (let i = 0; i < head.length - 4; i++) {
                // "%PDF-"
                if (head[i] === 0x25 && head[i + 1] === 0x50 && head[i + 2] === 0x44 && head[i + 3] === 0x46 && head[i + 4] === 0x2d) return true;
            }
            return false;
        } catch (e) {
            return false;
        }
    }

    function totalBytes() {
        return items.reduce((s, i) => s + i.file.size, 0);
    }

    async function addFiles(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length || busy) return;

        const rejected = { notPdf: [], empty: [], tooBig: [], duplicate: [], overCount: [], overTotal: [] };
        let added = 0;
        let total = totalBytes();

        for (const file of files) {
            const label = file.name + ' (' + formatBytes(file.size) + ')';
            if (items.some(i => i.file.name === file.name && i.file.size === file.size && i.file.lastModified === file.lastModified)) { rejected.duplicate.push(file.name); continue; }
            if (file.size === 0) { rejected.empty.push(file.name); continue; }
            if (!(await looksLikePdf(file))) { rejected.notPdf.push(file.name); continue; }
            if (file.size > LIMITS.maxFileBytes) { rejected.tooBig.push(label); continue; }
            if (items.length >= LIMITS.maxFiles) { rejected.overCount.push(file.name); continue; }
            if (total + file.size > LIMITS.maxTotalBytes) { rejected.overTotal.push(label); continue; }
            items.push({ id: nextId++, file, status: 'ready', progress: 0, note: '', out: null, url: null });
            total += file.size;
            added++;
        }

        // One notice that lists every skipped file with its reason.
        const reasons = []
            .concat(rejected.notPdf.map(n => n + ': not a PDF file'))
            .concat(rejected.empty.map(n => n + ': the file is empty'))
            .concat(rejected.tooBig.map(n => n + ': over the ' + mb(LIMITS.maxFileBytes) + ' per-file limit' + (constrained ? ' on this device' : '')))
            .concat(rejected.overCount.map(n => n + ': over the ' + LIMITS.maxFiles + '-file limit'))
            .concat(rejected.overTotal.map(n => n + ': would go over the ' + mb(LIMITS.maxTotalBytes) + ' total limit'));
        if (reasons.length) {
            notify('warning', reasons.length === 1 ? '1 file was not added' : reasons.length + ' files were not added', reasons);
        }
        if (rejected.overTotal.length || rejected.overCount.length) {
            notify('info', 'Tip: compress and download these files first, then click Start over to do the rest.');
        }
        if (rejected.duplicate.length) notify('info', 'Already in the list, so not added again:', rejected.duplicate);

        const rejectedCount = Object.values(rejected).reduce((s, a) => s + a.length, 0);
        if (rejectedCount) track('pdf_compress_rejected', {
            rejected_count: rejectedCount,
            rejected_not_pdf: rejected.notPdf.length,
            rejected_too_big: rejected.tooBig.length,
            rejected_over_limit: rejected.overCount.length + rejected.overTotal.length
        });

        if (items.length) {
            picker.classList.add('hidden');
            workspace.classList.remove('hidden');
            if (!canUseWorker) loadLib().catch(() => { /* reported when compressing */ });
        }
        if (added) render();
    }

    $('file-input').addEventListener('change', (e) => { const f = e.target.files; addFiles(f).finally(() => { e.target.value = ''; }); });
    $('file-input-more').addEventListener('change', (e) => { const f = e.target.files; addFiles(f).finally(() => { e.target.value = ''; }); });

    ['dragenter', 'dragover'].forEach(ev => dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropzone.classList.add('is-over');
    }));
    ['dragleave', 'drop'].forEach(ev => dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropzone.classList.remove('is-over');
    }));
    // Dropping anywhere on the page adds the files instead of navigating away.
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => {
        e.preventDefault();
        if (busy) { notify('info', 'Please wait until the current files are done before adding more.'); return; }
        addFiles(e.dataTransfer && e.dataTransfer.files);
    });

    // --- Rendering ---
    const ICON_RETRY = '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>';

    function rowHtml(item) {
        const original = formatBytes(item.file.size);
        let sizes = '<span class="text-gray-400">' + original + '</span>';
        let extra = '';
        let right = '';
        let bar = '';

        if (item.status === 'done') {
            const pct = percentLabel(1 - item.outSize / item.file.size);
            if (item.unchanged) {
                sizes = '<span class="text-gray-400">' + original + ' · already optimized, kept as is</span>';
            } else {
                sizes = '<span class="text-gray-400 line-through decoration-gray-500">' + original + '</span>'
                    + '<svg class="inline w-3.5 h-3.5 mx-1.5 text-gray-500 align-[-2px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>'
                    + '<span class="text-white font-semibold">' + formatBytes(item.outSize) + '</span>'
                    + ' <span class="ml-1 px-2 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300 text-xs font-bold">−' + pct + '</span>';
            }
            if (item.warning) extra = '<p class="text-xs text-amber-200 mt-1">' + escapeHtml(item.warning) + '</p>';
            right = '<a href="' + item.url + '" download="' + escapeHtml(outName(item.file.name)) + '" class="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-black text-sm font-bold hover:bg-gray-200 transition-colors">'
                + '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>'
                + '<span>Download</span></a>';
        } else if (item.status === 'working') {
            sizes = '<span class="text-gray-400">' + original + ' · ' + escapeHtml(item.note || 'Working') + '…</span>';
            if (item.slow) extra = '<p class="text-xs text-gray-400 mt-1">Large file, this can take a minute. Please keep this tab open.</p>';
            right = '<button type="button" data-cancel="' + item.id + '" class="shrink-0 px-3 py-2 rounded-full border border-white/15 text-sm font-semibold text-gray-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer">Cancel</button>';
            bar = '<div class="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(item.progress * 100) + '"><div class="h-full rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 transition-[width] duration-300" style="width:' + Math.round(item.progress * 100) + '%"></div></div>';
        } else if (item.status === 'error') {
            extra = '<p class="text-sm text-rose-300 mt-1">' + escapeHtml(item.note) + '</p>';
        } else if (item.status === 'ready') {
            sizes = '<span class="text-gray-400">' + original + ' · ready</span>';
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
            + '<span class="shrink-0 w-10 h-10 rounded-xl bg-rose-500/15 text-rose-300 flex items-center justify-center text-[10px] font-black tracking-wider">PDF</span>'
            + '<div class="min-w-0 flex-1"><p class="text-white font-medium truncate" title="' + escapeHtml(item.file.name) + '">' + escapeHtml(item.file.name) + '</p>'
            + '<p class="text-sm mt-0.5">' + sizes + '</p>' + extra + '</div>'
            + right
            + '</div>' + bar + '</li>';
    }

    function render() {
        list.innerHTML = items.map(rowHtml).join('');

        const total = totalBytes();
        usage.textContent = items.length + '/' + LIMITS.maxFiles + ' · ' + formatBytes(total) + ' of ' + mb(LIMITS.maxTotalBytes);
        usage.classList.toggle('text-amber-300', total > LIMITS.maxTotalBytes * 0.9 || items.length >= LIMITS.maxFiles);

        const pending = items.filter(i => i.status === 'ready').length;
        const done = items.filter(i => i.status === 'done');
        compressBtn.disabled = busy || pending === 0;
        compressLabel.textContent = busy ? 'Compressing…' : (done.length && !pending ? 'Compressed' : 'Compress PDF');
        downloadAllBtn.classList.toggle('hidden', busy || done.length < 2);
        resetBtn.disabled = busy;
        resetBtn.classList.toggle('opacity-50', busy);

        if (!busy && done.length) {
            const before = done.reduce((s, i) => s + i.file.size, 0);
            const after = done.reduce((s, i) => s + i.outSize, 0);
            summary.innerHTML = after < before
                ? '<p class="text-gray-400 text-sm">Your ' + (done.length > 1 ? 'PDFs are' : 'PDF is') + ' now <span class="text-white font-bold">' + percentLabel(1 - after / before) + ' smaller</span></p>'
                  + '<p class="mt-1 text-2xl md:text-3xl font-black tracking-tight text-white">' + formatBytes(before) + ' <span class="text-gray-500">→</span> <span class="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400">' + formatBytes(after) + '</span></p>'
                : '<p class="text-gray-300">' + (done.length > 1 ? 'These files were' : 'This file was') + ' already well optimized, so ' + (done.length > 1 ? 'they were' : 'it was') + ' kept as is.</p>';
            summary.classList.remove('hidden');
        } else {
            summary.classList.add('hidden');
        }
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
            if (item) { item.status = 'ready'; item.note = ''; item.retryable = false; render(); compressAll(); }
            return;
        }
        const btn = e.target.closest('[data-remove]');
        if (!btn) return;
        const id = Number(btn.getAttribute('data-remove'));
        items = items.filter(i => i.id !== id);
        if (!items.length) return reset();
        render();
    });

    // Changing the level after a run lets the user compress the same files again.
    document.querySelectorAll('input[name="level"]').forEach(r => r.addEventListener('change', () => {
        if (busy) return;
        items.forEach(i => {
            if (i.status === 'done') {
                if (i.url) URL.revokeObjectURL(i.url);
                i.status = 'ready'; i.out = null; i.outSize = 0; i.url = null; i.unchanged = false; i.warning = '';
            }
        });
        render();
    }));

    // --- Compressing ---
    function classifyError(err) {
        const msg = String(err && ((err.name || '') + ' ' + (err.message || '')));
        if (err && err.name === 'EngineLoadError') return { type: 'engine_load_failed', retryable: true, note: 'The PDF engine could not be loaded. Check your internet connection and retry.' };
        if (err && err.name === 'AbortError') return { type: 'cancelled', retryable: true, note: 'Cancelled.' };
        if (err && err.name === 'TimeoutError') return { type: 'timeout', retryable: true, note: 'This file took too long and was stopped. It may be damaged, or too complex for this device.' };
        if (err && err.name === 'WorkerCrash') return { type: 'out_of_memory', retryable: true, note: 'Your device ran out of memory on this file. Close other tabs and retry, or try it on a computer.' };
        if (/encrypt/i.test(msg)) return { type: 'encrypted', retryable: false, note: 'This PDF is password-protected. Remove the password (e.g. print it to a new PDF) and try again.' };
        if (err instanceof RangeError || /memory|allocation|array buffer/i.test(msg)) return { type: 'out_of_memory', retryable: true, note: 'Your device ran out of memory on this file. Close other tabs and retry, or try it on a computer.' };
        if (err && err.name === 'NotReadableError') return { type: 'file_unreadable', retryable: true, note: 'The file could not be read. It may have been moved or changed. Add it again and retry.' };
        return { type: 'invalid_pdf', retryable: false, note: 'This PDF could not be read. It may be damaged or use an unsupported format.' };
    }

    // Runs one file in a Web Worker (cancellable, keeps the page responsive);
    // falls back to the main thread on browsers without OffscreenCanvas.
    function runJob(item, buffer, lvl, onProgress) {
        if (!canUseWorker) {
            item.cancel = null;
            return loadLib().then(() => window.PdfCompressor.compress(buffer, lvl, onProgress));
        }
        return new Promise((resolve, reject) => {
            const worker = new Worker('worker.js?v=1');
            let finished = false;
            const finish = (fn, val) => {
                if (finished) return;
                finished = true;
                clearTimeout(timer);
                worker.terminate(); // frees all memory the job used
                item.cancel = null;
                fn(val);
            };
            const fail = (name, message) => { const e = new Error(message); e.name = name; return e; };
            const timer = setTimeout(() => finish(reject, fail('TimeoutError', 'took too long')), timeoutFor(item.file.size));
            item.cancel = () => finish(reject, fail('AbortError', 'cancelled'));
            worker.onmessage = (e) => {
                const m = e.data;
                if (m.type === 'progress') onProgress(m.p, m.note);
                else if (m.type === 'done') finish(resolve, { bytes: m.bytes, stats: m.stats });
                else if (m.type === 'error') finish(reject, fail(m.name, m.message));
            };
            // A worker that dies without a message has almost always run out of memory.
            worker.onerror = (e) => { e.preventDefault(); finish(reject, fail('WorkerCrash', e.message || 'out of memory')); };
            worker.postMessage({ buffer: buffer, level: lvl }, [buffer]);
        });
    }

    function beforeUnload(e) { e.preventDefault(); e.returnValue = ''; }

    async function compressAll() {
        if (busy) return;
        if (!items.some(i => i.status === 'ready')) return;
        busy = true;
        window.addEventListener('beforeunload', beforeUnload);
        render();

        try {
            if (!canUseWorker) await loadLib();
        } catch (err) {
            log('engine load failed', err);
            track('pdf_compress_error', { error_type: 'engine_load_failed' });
            notify('error', 'The PDF engine could not be loaded.', ['Check your internet connection and try again.'], { action: { label: 'Try again', run: compressAll } });
            busy = false;
            window.removeEventListener('beforeunload', beforeUnload);
            render();
            return;
        }

        const lvl = level();
        let failures = 0;
        for (const item of items) {
            if (item.status !== 'ready') continue;
            item.status = 'working';
            item.progress = 0;
            item.note = 'Reading';
            item.slow = false;
            item.warning = '';
            render();
            const started = performance.now();
            const slowTimer = setTimeout(() => { item.slow = true; render(); }, SLOW_FILE_MS);
            let input = null;
            try {
                input = await item.file.arrayBuffer();
                let lastPaint = 0;
                const result = await runJob(item, input, lvl, (p, note) => {
                    item.progress = p;
                    item.note = note;
                    const now = performance.now();
                    if (now - lastPaint > 80) { lastPaint = now; render(); }
                });
                const smaller = result.bytes.length < item.file.size;
                // Not smaller? Hand back the original file itself.
                item.out = smaller ? new Blob([result.bytes], { type: 'application/pdf' }) : item.file;
                item.outSize = item.out.size;
                item.unchanged = !smaller;
                if (result.stats.failed) item.warning = result.stats.failed + ' image' + (result.stats.failed > 1 ? 's' : '') + ' could not be optimized and ' + (result.stats.failed > 1 ? 'were' : 'was') + ' kept as is.';
                item.url = URL.createObjectURL(item.out);
                item.status = 'done';
                track('pdf_compress_file', {
                    compress_level: lvl,
                    size_in_kb: Math.round(item.file.size / 1024),
                    size_out_kb: Math.round(item.outSize / 1024),
                    saved_pct: Math.round((1 - item.outSize / item.file.size) * 100),
                    pages: result.stats.pages,
                    images: result.stats.images,
                    images_optimized: result.stats.optimized,
                    images_failed: result.stats.failed,
                    unchanged: item.unchanged,
                    duration_ms: Math.round(performance.now() - started)
                });
            } catch (err) {
                const c = classifyError(err);
                item.status = 'error';
                item.note = c.note;
                item.retryable = c.retryable;
                if (c.type !== 'cancelled') failures++;
                log(c.type, err, { sizeKb: Math.round(item.file.size / 1024), level: lvl });
                track('pdf_compress_error', { error_type: c.type, compress_level: lvl, size_in_kb: Math.round(item.file.size / 1024) });
            } finally {
                clearTimeout(slowTimer);
                item.cancel = null;
                input = null;
            }
            render();
        }

        busy = false;
        window.removeEventListener('beforeunload', beforeUnload);
        render();
        if (failures && items.some(i => i.status === 'done')) {
            notify('warning', failures === 1 ? '1 file could not be compressed.' : failures + ' files could not be compressed.', ['The reason is shown next to each file. The other files are ready to download.']);
        }
    }

    compressBtn.addEventListener('click', compressAll);

    downloadAllBtn.addEventListener('click', () => {
        items.filter(i => i.status === 'done').forEach((item, idx) => {
            setTimeout(() => {
                const a = document.createElement('a');
                a.href = item.url;
                a.download = outName(item.file.name);
                document.body.appendChild(a);
                a.click();
                a.remove();
            }, idx * 400);
        });
        track('pdf_compress_download_all', { files: items.filter(i => i.status === 'done').length });
    });

    function reset() {
        items.forEach(i => { if (i.url) URL.revokeObjectURL(i.url); });
        items = [];
        clearNotices();
        workspace.classList.add('hidden');
        picker.classList.remove('hidden');
        render();
    }
    resetBtn.addEventListener('click', () => { if (!busy) reset(); });

    // Last-resort safety net: anything unexpected is reported instead of failing silently.
    window.addEventListener('unhandledrejection', (e) => {
        log('unexpected', e.reason);
        track('pdf_compress_error', { error_type: 'unexpected' });
        notify('error', 'Something went wrong.', ['Please reload the page and try again.']);
    });
})();
