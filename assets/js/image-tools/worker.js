/* Web Worker for the image tools: keeps resizing and encoding off the main thread. */
'use strict';
importScripts('engine.js?v=1');

self.onmessage = async (e) => {
    const { id, bitmap, job } = e.data;
    try {
        const out = await self.ImageEngine.process(bitmap, job);
        self.postMessage({ id, ok: true, blob: out.blob, width: out.width, height: out.height });
    } catch (err) {
        self.postMessage({ id, ok: false, code: (err && err.code) || 'encode', message: String(err && err.message) });
    }
};
