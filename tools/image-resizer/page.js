/* Options for /tools/image-resizer/ — shared UI in /assets/js/image-tools/app.js. */
(function () {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const widthEl = $('width');
    const heightEl = $('height');
    const percentEl = $('percent');
    const keepEl = $('keep-ratio');
    const enlargeEl = $('no-enlarge');
    let first = null; // the first image, used to keep width/height in proportion while typing

    function mode() {
        const el = document.querySelector('input[name="mode"]:checked');
        return el ? el.value : 'size';
    }
    function sync() {
        $('size-fields').classList.toggle('hidden', mode() !== 'size');
        $('percent-fields').classList.toggle('hidden', mode() !== 'percent');
    }
    document.querySelectorAll('input[name="mode"]').forEach(r => r.addEventListener('change', sync));
    sync();

    // With a single image and "keep aspect ratio", typing one side fills in the other.
    function linked() { return first && keepEl.checked && window.ImageToolPage.count === 1; }
    widthEl.addEventListener('input', () => {
        const w = Number(widthEl.value);
        if (linked() && w > 0) heightEl.value = Math.max(1, Math.round(w * first.h / first.w));
    });
    heightEl.addEventListener('input', () => {
        const h = Number(heightEl.value);
        if (linked() && h > 0) widthEl.value = Math.max(1, Math.round(h * first.w / first.h));
    });
    document.querySelectorAll('[data-percent]').forEach(b => b.addEventListener('click', () => {
        percentEl.value = b.getAttribute('data-percent');
        percentEl.dispatchEvent(new Event('input', { bubbles: true }));
    }));

    function int(el) {
        const v = el.value.trim();
        if (!v) return 0;
        const n = Math.round(Number(v));
        return Number.isFinite(n) ? n : NaN;
    }

    // Keep the format when the browser can write it; otherwise pick the closest one.
    function outFormat(fmt, enc) {
        if (fmt === 'jpeg' || fmt === 'png') return fmt;
        if ((fmt === 'webp' || fmt === 'avif') && enc[fmt]) return fmt;
        if (fmt === 'gif' || fmt === 'bmp' || fmt === 'ico') return 'png';
        return 'jpeg';
    }

    window.ImageToolPage = {
        tool: 'image-resizer',
        event: 'image_resize',
        actionLabel: 'Resize images',
        busyLabel: 'Resizing…',
        doneLabel: 'Resized',
        zipName: 'resized-images.zip',
        neverLarger: false,
        count: 0,

        onFilesAdded(items) {
            this.count = items.length;
            first = items[0];
            const multi = items.length > 1;
            $('size-hint').textContent = multi
                ? 'Each image is fitted inside this box, keeping its proportions. Leave one side empty to only limit the other.'
                : 'Original size: ' + first.w + ' × ' + first.h + ' px.';
            if (!multi && !widthEl.value && !heightEl.value) { widthEl.value = first.w; heightEl.value = first.h; }
        },
        onReset() { this.count = 0; first = null; widthEl.value = ''; heightEl.value = ''; $('size-hint').textContent = ''; },

        readOptions() {
            if (mode() === 'percent') {
                const p = int(percentEl);
                if (!(p >= 1 && p <= 400)) return { error: 'Enter a percentage between 1 and 400.' };
                return { mode: 'percent', percent: p };
            }
            const w = int(widthEl), h = int(heightEl);
            if (Number.isNaN(w) || Number.isNaN(h) || w < 0 || h < 0) return { error: 'Width and height must be whole numbers of pixels.' };
            if (!w && !h) return { error: 'Enter a width, a height, or both.' };
            if (!keepEl.checked && (!w || !h)) return { error: 'Enter both width and height, or turn on “Keep aspect ratio”.' };
            return { mode: 'size', w, h, keep: keepEl.checked, noEnlarge: enlargeEl.checked };
        },

        plan(item, opts, enc) {
            const fmt = outFormat(item.fmt, enc);
            let width, height;
            if (opts.mode === 'percent') {
                width = Math.max(1, Math.round(item.w * opts.percent / 100));
                height = Math.max(1, Math.round(item.h * opts.percent / 100));
            } else if (opts.keep) {
                let scale = Math.min(opts.w ? opts.w / item.w : Infinity, opts.h ? opts.h / item.h : Infinity);
                if (opts.noEnlarge) scale = Math.min(scale, 1);
                width = Math.max(1, Math.round(item.w * scale));
                height = Math.max(1, Math.round(item.h * scale));
            } else {
                width = opts.noEnlarge ? Math.min(opts.w, item.w) : opts.w;
                height = opts.noEnlarge ? Math.min(opts.h, item.h) : opts.h;
            }
            const notes = [];
            if (fmt !== item.fmt) notes.push('Saved as ' + fmt.toUpperCase().replace('JPEG', 'JPG') + ': this browser can’t save ' + item.fmt.toUpperCase() + ' files.');
            if (item.animated) notes.push('Only the first frame of the animation was kept.');
            if (opts.mode === 'size' && opts.noEnlarge && width === item.w && height === item.h && (opts.w > item.w || opts.h > item.h)) notes.push('Already smaller than the target, so the size was kept.');
            return { fmt, quality: 0.9, width, height, warning: notes.join(' ') };
        },

        outName(item, ext, base) { return base + '-' + item.outW + 'x' + item.outH + '.' + ext; },
        trackOptions(opts) {
            return opts.mode === 'percent'
                ? { resize_mode: 'percent', resize_percent: opts.percent }
                : { resize_mode: opts.keep ? 'fit' : 'exact', target_width: opts.w || null, target_height: opts.h || null, no_enlarge: opts.noEnlarge };
        }
    };
})();
