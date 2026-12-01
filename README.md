# serhandemirel.com

My personal website featuring smooth scroll animations and a modern, minimalist design.

## Features
- Smooth scroll animations with CSS scroll-driven animations
- Responsive design
- Dark mode support
- Modern UI with subtle interactions
- Performance optimized
- Multi-language support (EN, TR, FR, NL, IT, ES) with a flag-based language switcher

## Technologies
- HTML5
- CSS3 (with modern features like scroll-driven animations)
- JavaScript
- Bootstrap for layout

## Development
Styles are Tailwind CSS compiled ahead of time (no CDN at runtime):

```
npm install
npm run build:css   # src/main.css -> assets/css/main.css (commit the output)
```

Re-run `build:css` after adding new Tailwind classes to `index.html`, `assets/js/i18n.js` or anything under `tools/`, and bump the `?v=` on the stylesheet link.

## Tools
Small utilities live under `/tools/`, each in its own folder named after the tool (`/tools/<tool-name>/index.html`). They are English only for now and run fully in the browser.

- `/tools/pdf-compressor/` – compresses PDFs locally with [pdf-lib](https://github.com/Hopding/pdf-lib) (vendored in `assets/js/vendor/`, MIT). Embedded images are downscaled and re-encoded as JPEG; text and vectors are left untouched. Levels are set in `tools/pdf-compressor/compress.js`; each file runs in a Web Worker (`worker.js`) so it can be cancelled or timed out. Limits (20 files / 300 MB per file / 500 MB total; 10 / 100 MB / 200 MB on phones and low-memory devices) live at the top of `app.js`. GTM events: `pdf_compress_file`, `pdf_compress_error`, `pdf_compress_rejected`, `pdf_compress_download_all` (sizes and counts only, never file names).
- `/tools/image-compressor/`, `/tools/image-converter/`, `/tools/image-resizer/` – three image tools sharing one engine in `assets/js/image-tools/` (`app.js` UI/limits/errors/ZIP, `engine.js` resize + encode, `worker.js` runs it in a Web Worker per image so it can be cancelled or timed out). Each page's options live in its own `page.js`. PNG compression uses [UPNG.js](https://github.com/photopea/UPNG.js) + [pako](https://github.com/nodeca/pako) (vendored, MIT), loaded only when a PNG is compressed. Limits (50 images / 50 MB / 100 MP per image / 500 MB total; 20 / 25 MB / 16.7 MP / 150 MB on phones and low-memory devices) live at the top of `app.js`. GTM events: `image_compress_*`, `image_convert_*`, `image_resize_*` with suffixes `file`, `error`, `rejected`, `download_all` (sizes, formats and counts only, never file names).
