/* Options for /tools/image-converter/ — shared UI in /assets/js/image-tools/app.js. */
(function () {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const quality = $('quality');
    const qualityOut = $('quality-value');
    const qualityRow = $('quality-row');
    const bgRow = $('bg-row');

    function target() {
        const el = document.querySelector('input[name="format"]:checked');
        return el ? el.value : 'jpeg';
    }
    function sync() {
        const t = target();
        qualityRow.classList.toggle('hidden', t === 'png');
        bgRow.classList.toggle('hidden', t !== 'jpeg');
        qualityOut.textContent = quality.value;
    }
    document.querySelectorAll('input[name="format"]').forEach(r => r.addEventListener('change', sync));
    quality.addEventListener('input', sync);
    sync();

    window.ImageToolPage = {
        tool: 'image-converter',
        event: 'image_convert',
        actionLabel: 'Convert images',
        busyLabel: 'Converting…',
        doneLabel: 'Converted',
        zipName: 'converted-images.zip',
        neverLarger: false,
        largerHint: 'PNG is lossless, so it is usually larger than JPG or WebP',

        // Formats this browser can't write are shown but disabled.
        onEncoders(enc) {
            ['webp', 'avif'].forEach(f => {
                const input = document.querySelector('input[name="format"][value="' + f + '"]');
                if (!input || enc[f]) return;
                input.disabled = true;
                const card = input.closest('label');
                card.classList.add('opacity-40', 'cursor-not-allowed');
                card.classList.remove('cursor-pointer');
                card.querySelector('.fmt-note').textContent = 'Not supported by this browser';
                if (input.checked) { document.querySelector('input[name="format"][value="jpeg"]').checked = true; sync(); }
            });
        },

        readOptions() {
            return { fmt: target(), quality: Number(quality.value) / 100, background: $('bg-color').value || '#ffffff' };
        },

        plan(item, opts) {
            return {
                fmt: opts.fmt, quality: opts.quality, width: item.w, height: item.h, background: opts.background,
                warning: item.animated ? 'Only the first frame of the animation was kept.' : ''
            };
        },

        outName(item, ext, base) { return ext === item.fmt || (ext === 'jpg' && item.fmt === 'jpeg') ? base + '-converted.' + ext : base + '.' + ext; },
        trackOptions(opts) { return { target_format: opts.fmt, quality: Math.round(opts.quality * 100) }; }
    };
})();
