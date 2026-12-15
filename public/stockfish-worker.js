// Stockfish.js 19 lite, single-threaded WASM engine.
// The engine and matching WASM binary are loaded from the same pinned CDN release.
const STOCKFISH_BASE='https://cdn.jsdelivr.net/npm/stockfish@19.0.2/bin/';
self.Module={locateFile:(path)=>STOCKFISH_BASE+path};
importScripts(STOCKFISH_BASE+'stockfish-19-lite-single.js');
