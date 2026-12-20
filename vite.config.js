import { defineConfig } from 'vite';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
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

function appVersion() {
  const versionJson = () => {
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
    return JSON.stringify({ version: pkg.version });
  };
  return {
    name: 'chess-chaos-app-version',
    configureServer(server) {
      server.middlewares.use('/version.json', (req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(versionJson());
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: versionJson()
      });
    },
    closeBundle() {
      const swPath = resolve(process.cwd(), 'dist/sw.js');
      if (!existsSync(swPath)) {
        const templatePath = resolve(process.cwd(), 'sw-template.js');
        if (!existsSync(templatePath)) throw new Error('Missing source service worker template: ' + templatePath);
        copyFileSync(templatePath, swPath);
      }
      const buildId = (process.env.GITHUB_SHA || String(Date.now())).replace(/[^a-zA-Z0-9_-]/g, '');
      const source = readFileSync(swPath, 'utf8');
      if (!source.includes('__BUILD_ID__')) throw new Error('Service worker build ID placeholder is missing');
      writeFileSync(swPath, source.replaceAll('__BUILD_ID__', buildId));
    }
  };
}

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/chess-chaos/' : '/',
  plugins: [stockfishAssets(), appVersion()]
});
