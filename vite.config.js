import { defineConfig } from 'vite';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SW_TEMPLATE = readFileSync(resolve(process.cwd(), 'sw-template.js'), 'utf8');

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
    writeBundle(outputOptions, bundle) {
      const outDir = outputOptions.dir || resolve(process.cwd(), 'dist');
      mkdirSync(outDir, { recursive: true });
      const swPath = resolve(outDir, 'sw.js');
      const buildId = (process.env.GITHUB_SHA || String(Date.now())).replace(/[^a-zA-Z0-9_-]/g, '');
      const precacheAssets = Object.values(bundle)
        .filter(file => file.type === 'chunk' || (file.type === 'asset' && /\\.css$/i.test(file.fileName)))
        .map(file => file.fileName);
      const serviceWorker = SW_TEMPLATE
        .replaceAll('__BUILD_ID__', buildId)
        .replace('__PRECACHE_ASSETS__', JSON.stringify(precacheAssets));
      writeFileSync(swPath, serviceWorker);
    }
  };
}

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/chess-chaos/' : '/',
  plugins: [stockfishAssets(), appVersion()]
});
