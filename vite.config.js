import { defineConfig } from 'vite';
import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

function stockfishAssets() {
  return {
    name: 'copy-stockfish-wasm-assets',
    buildStart() {
      const source = resolve(process.cwd(), 'node_modules/stockfish/bin');
      const target = resolve(process.cwd(), 'public');
      const files = [
        'stockfish-19-lite-single.js',
        'stockfish-19-lite-single.wasm'
      ];
      for (const file of files) {
        const from = resolve(source, file);
        if (!existsSync(from)) throw new Error('Missing Stockfish asset: ' + from);
        copyFileSync(from, resolve(target, file));
      }
      const license = resolve(process.cwd(), 'node_modules/stockfish/Copying.txt');
      if (existsSync(license)) copyFileSync(license, resolve(target, 'stockfish-license.txt'));
    }
  };
}

export default defineConfig({ plugins: [stockfishAssets()] });
