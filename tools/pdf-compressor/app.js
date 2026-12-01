/* UI for /tools/pdf-compressor/ — the compression itself lives in compress.js. */
(function () {
    'use strict';

    const PDF_LIB_SRC = '/assets/js/vendor/pdf-lib.min.js?v=1.17.1';
    const MAX_FILE_BYTES = 300 * 1024 * 1024; // keep the tab from running out of memory

    const $ = (id) => document.getElementById(id);
    const picker = $('picker');
    const workspace = $('workspace');
    const dropzone = $('dropzone');
    const list = $('file-list');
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

    function loadLib() {
        if (window.PDFLib) return Promise.resolve();
        if (!libPromise) {
            libPromise = new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = PDF_LIB_SRC;
                s.onload = resolve;
                s.onerror = () => { libPromise = null; reject(new Error('Could not load the PDF engine. Check your connection and try again.')); };
                document.head.appendChild(s);
            });
        }
        return libPromise;
    }

    function formatBytes(n) {
        if (n < 1024) return n + '\u00a0B';
        if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10 * 1024 ? 1 : 0) + '\u00a0KB';
        return (n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 2 : 1) + '\u00a0MB';
    }

    // "37%", but never "0%" or "100%" for a file that did change.
    function percentLabel(fraction) {
        const pct = Math.round(fraction * 100);
        if (pct < 1) return '<1%';
        return Math.min(pct, 99) + '%';
    }

    function isPdf(file) {
        return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    }

    function outName(name) {
        return name.replace(/\.pdf$/i, '') + '-compressed.pdf';
    }

    function level() {
        const el = document.querySelector('input[name="level"]:checked');
        return el ? el.value : 'recommended';
    }

    // --- Adding files ---
    function addFiles(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length) return;
        files.forEach(file => {
            const item = { id: nextId++, file, status: 'ready', progress: 0, note: '', out: null, url: null };
            if (!isPdf(file)) { item.status = 'error'; item.note = 'Not a PDF file.'; }
            else if (file.size > MAX_FILE_BYTES) { item.status = 'error'; item.note = 'File is larger than ' + formatBytes(MAX_FILE_BYTES) + '.'; }
            items.push(item);
        });
        picker.classList.add('hidden');
        workspace.classList.remove('hidden');
        loadLib().catch(() => { /* reported when compressing */ });
        render();
    }

    $('file-input').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
    $('file-input-more').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });

    ['dragenter', 'dragover'].forEach(ev => dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropzone.classList.add('is-over');
    }));
    ['dragleave', 'drop'].forEach(ev => dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropzone.classList.remove('is-over');
    }));
    dropzone.addEventListener('drop', (e) => addFiles(e.dataTransfer && e.dataTransfer.files));
    // Dropping anywhere else on the page should not navigate away from it.
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => {
        e.preventDefault();
        if (!workspace.classList.contains('hidden') && !busy) addFiles(e.dataTransfer && e.dataTransfer.files);
    });

    // --- Rendering ---
    function rowHtml(item) {
        const original = formatBytes(item.file.size);
        let sizes = '<span class="text-gray-400">' + original + '</span>';
        let right = '';
        let bar = '';

        if (item.status === 'done') {
            const saved = 1 - item.out.length / item.file.size;
            const pct = percentLabel(saved);
            if (item.unchanged) {
                sizes = '<span class="text-gray-400">' + original + '</span> <span class="text-gray-400">· already optimized</span>';
            } else {
                sizes = '<span class="text-gray-400 line-through decoration-gray-500">' + original + '</span>'
                    + '<svg class="inline w-3.5 h-3.5 mx-1.5 text-gray-500 align-[-2px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>'
                    + '<span class="text-white font-semibold">' + formatBytes(item.out.length) + '</span>'
                    + ' <span class="ml-1 px-2 py-0.5 rounded-full bg-emerald-400/10 text-emerald-300 text-xs font-bold">−' + pct + '</span>';
            }
            right = '<a href="' + item.url + '" download="' + escapeAttr(outName(item.file.name)) + '" class="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-black text-sm font-bold hover:bg-gray-200 transition-colors">'
                + '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>'
                + '<span>Download</span></a>';
        } else if (item.status === 'working') {
            sizes = '<span class="text-gray-400">' + original + ' · ' + escapeHtml(item.note || 'Working') + '…</span>';
            bar = '<div class="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden"><div class="h-full rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 transition-[width] duration-300" style="width:' + Math.round(item.progress * 100) + '%"></div></div>';
        } else if (item.status === 'error') {
            sizes = '<span class="text-gray-400">' + original + '</span> <span class="text-rose-300">· ' + escapeHtml(item.note) + '</span>';
        }

        if (item.status !== 'working' && item.status !== 'done' && !busy) {
            right = '<button type="button" data-remove="' + item.id + '" class="shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer" aria-label="Remove ' + escapeAttr(item.file.name) + '">'
                + '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button>';
        }

        return '<li class="glass rounded-2xl border border-white/10 p-4">'
            + '<div class="flex items-center gap-4">'
            + '<span class="shrink-0 w-10 h-10 rounded-xl bg-rose-500/15 text-rose-300 flex items-center justify-center text-[10px] font-black tracking-wider">PDF</span>'
            + '<div class="min-w-0 flex-1"><p class="text-white font-medium truncate" title="' + escapeAttr(item.file.name) + '">' + escapeHtml(item.file.name) + '</p>'
            + '<p class="text-sm mt-0.5">' + sizes + '</p></div>'
            + right
            + '</div>' + bar + '</li>';
    }

    function render() {
        list.innerHTML = items.map(rowHtml).join('');

        const pending = items.filter(i => i.status === 'ready').length;
        const done = items.filter(i => i.status === 'done');
        compressBtn.disabled = busy || pending === 0;
        compressLabel.textContent = busy ? 'Compressing…' : (done.length && !pending ? 'Compressed' : 'Compress PDF');
        downloadAllBtn.classList.toggle('hidden', busy || done.length < 2);
        resetBtn.disabled = busy;

        if (!busy && done.length) {
            const before = done.reduce((s, i) => s + i.file.size, 0);
            const after = done.reduce((s, i) => s + i.out.length, 0);
            const saved = 1 - after / before;
            summary.innerHTML = after < before
                ? '<p class="text-gray-400 text-sm">Your ' + (done.length > 1 ? 'PDFs are' : 'PDF is') + ' now <span class="text-white font-bold">' + percentLabel(saved) + ' smaller</span></p>'
                  + '<p class="mt-1 text-2xl md:text-3xl font-black tracking-tight text-white">' + formatBytes(before) + ' <span class="text-gray-500">→</span> <span class="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400">' + formatBytes(after) + '</span></p>'
                : '<p class="text-gray-300">These files were already well optimized, so they were kept as they were.</p>';
            summary.classList.remove('hidden');
        } else {
            summary.classList.add('hidden');
        }
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    const escapeAttr = escapeHtml;

    list.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-remove]');
        if (!btn || busy) return;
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
                i.status = 'ready'; i.out = null; i.url = null; i.unchanged = false;
            }
        });
        render();
    }));

    // --- Compressing ---
    compressBtn.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        render();
        try {
            await loadLib();
        } catch (err) {
            items.forEach(i => { if (i.status === 'ready') { i.status = 'error'; i.note = err.message; } });
            busy = false;
            render();
            return;
        }

        const lvl = level();
        for (const item of items) {
            if (item.status !== 'ready') continue;
            item.status = 'working';
            item.progress = 0;
            item.note = 'Reading';
            render();
            try {
                const input = await item.file.arrayBuffer();
                let lastPaint = 0;
                const out = await window.PdfCompressor.compress(input, lvl, (p, note) => {
                    item.progress = p;
                    item.note = note;
                    const now = performance.now();
                    if (now - lastPaint > 80) { lastPaint = now; render(); }
                });
                const smaller = out.length < item.file.size;
                item.out = smaller ? out : new Uint8Array(input);
                item.unchanged = !smaller;
                item.url = URL.createObjectURL(new Blob([item.out], { type: 'application/pdf' }));
                item.status = 'done';
            } catch (err) {
                item.status = 'error';
                const msg = String(err && (err.name + ' ' + err.message));
                item.note = /encrypt/i.test(msg)
                    ? 'Password-protected PDFs are not supported.'
                    : 'Could not read this PDF. It may be damaged.';
                if (window.console) console.error(err);
            }
            render();
        }
        busy = false;
        render();
        if (window.dataLayer) window.dataLayer.push({ event: 'pdf_compress', compress_level: lvl });
    });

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
    });

    function reset() {
        items.forEach(i => { if (i.url) URL.revokeObjectURL(i.url); });
        items = [];
        workspace.classList.add('hidden');
        picker.classList.remove('hidden');
        render();
    }
    resetBtn.addEventListener('click', () => { if (!busy) reset(); });
})();
