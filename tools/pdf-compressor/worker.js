/* Runs one compression job off the main thread so the page stays responsive
   and a stuck job can be cancelled (terminated) from app.js. */
/* global PdfCompressor */
let loadError = null;
try {
    importScripts('/assets/js/vendor/pdf-lib.min.js?v=1.17.1', 'compress.js?v=4');
} catch (err) {
    loadError = err;
}

self.onmessage = async (e) => {
    if (loadError) {
        self.postMessage({ type: 'error', name: 'EngineLoadError', message: String(loadError.message || loadError) });
        return;
    }
    const { buffer, level } = e.data;
    try {
        const result = await PdfCompressor.compress(buffer, level, (p, note) => {
            self.postMessage({ type: 'progress', p: p, note: note });
        });
        self.postMessage({ type: 'done', bytes: result.bytes, stats: result.stats }, [result.bytes.buffer]);
    } catch (err) {
        self.postMessage({ type: 'error', name: (err && err.name) || 'Error', message: String((err && err.message) || err) });
    }
};
