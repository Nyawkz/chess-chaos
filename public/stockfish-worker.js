// Stockfish.js 19 Lite, single-threaded WASM engine. Assets are copied locally at build time.
self.Module = { locateFile: (path) => '/' + path };
importScripts('/stockfish-19-lite-single.js');
