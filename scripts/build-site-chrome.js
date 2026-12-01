// Copies the home page's menu, footer and project modal into assets/js/site-chrome.js
// so /tools/* pages share them 1:1. Run: npm run build:chrome
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function between(start, end, includeEnd) {
    const a = html.indexOf(start);
    const b = html.indexOf(end, a);
    if (a < 0 || b < 0) throw new Error('Marker not found in index.html: ' + (a < 0 ? start : end));
    return html.slice(a, includeEnd ? b + end.length : b);
}

// Links that point at home-page sections must go back to the home page.
function absolutize(chunk) {
    return chunk
        .replace(/href="#(expertise|brands)"/g, 'href="/#$1"')
        .replace(/<a href="#" class="text-xl font-extrabold/, '<a href="/" class="text-xl font-extrabold');
}

const header = absolutize(between('<!-- Fullscreen Premium Mobile Menu -->', '</nav>', true));
const footer = absolutize(between('<footer id="contact"', '</footer>', true));
const modal = between('<!-- Project Modal (Lightbox Style) -->', '<!-- Modal Logic -->', false);

const template = fs.readFileSync(path.join(__dirname, 'site-chrome.template.js'), 'utf8');
const out = template
    .replace('/*HEADER*/', () => JSON.stringify(header))
    .replace('/*FOOTER*/', () => JSON.stringify(footer))
    .replace('/*MODAL*/', () => JSON.stringify(modal));

fs.writeFileSync(path.join(root, 'assets/js/site-chrome.js'), out);
console.log('assets/js/site-chrome.js written (' + out.length + ' bytes)');
