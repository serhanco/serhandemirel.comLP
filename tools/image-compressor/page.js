/* Options for /tools/image-compressor/ — shared UI in /assets/js/image-tools/app.js. */
(function () {
    'use strict';

    // quality: JPEG/WebP/AVIF re-encode quality. pngColors: 0 = lossless re-encode,
    // otherwise the palette size PNGs are reduced to (like TinyPNG; keeps transparency).
    const LEVELS = {
        extreme:     { quality: 0.5,  pngColors: 64 },
        recommended: { quality: 0.72, pngColors: 256 },
        low:         { quality: 0.85, pngColors: 0 }
    };
    const NAMES = { webp: 'WebP', avif: 'AVIF' };

    window.ImageToolPage = {
        tool: 'image-compressor',
        event: 'image_compress',
        actionLabel: 'Compress images',
        busyLabel: 'Compressing…',
        doneLabel: 'Compressed',
        zipName: 'compressed-images.zip',
        neverLarger: true,

        rejectFormat(fmt) {
            if (['jpeg', 'png', 'webp', 'avif'].includes(fmt)) return null;
            return fmt.toUpperCase() + ' can’t be compressed here, convert it to JPG or WebP with the Image Converter first';
        },
        rejectAnimated: 'animated images aren’t supported (they would lose their animation)',

        readOptions() {
            const el = document.querySelector('input[name="level"]:checked');
            return { level: el ? el.value : 'recommended' };
        },

        plan(item, opts, encoders) {
            const lvl = LEVELS[opts.level] || LEVELS.recommended;
            if (!encoders[item.fmt]) {
                return { fmt: item.fmt, error: 'This browser can’t save ' + NAMES[item.fmt] + ' files. Use Chrome, Edge or Firefox, or convert it to JPG with the Image Converter.' };
            }
            return { fmt: item.fmt, quality: lvl.quality, pngColors: item.fmt === 'png' ? lvl.pngColors : 0, width: item.w, height: item.h };
        },

        outName(item, ext, base) { return base + '-compressed.' + ext; },
        trackOptions(opts) { return { compress_level: opts.level }; }
    };
})();
