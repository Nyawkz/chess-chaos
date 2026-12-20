import { defineConfig } from 'vite';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SW_TEMPLATE = "const CACHE='chess-chaos-__BUILD_ID__';\nconst BASE_PATH=new URL(self.registration.scope).pathname;\nconst CORE=['','index.html','manifest.webmanifest','icon.svg','version.json'].map(path=>new URL(path, self.registration.scope).href);\n\nself.addEventListener('install',event=>{\n event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)));\n});\n\nself.addEventListener('message',event=>{\n const type=event.data&&event.data.type;\n if(type==='SKIP_WAITING'){self.skipWaiting();return;}\n if(type==='GET_APP_VERSION'){\n  event.waitUntil((async()=>{\n   const cache=await caches.open(CACHE);\n   const response=await cache.match(new URL('version.json',self.registration.scope).href);\n   const version=response?await response.json().catch(()=>null):null;\n   event.ports[0]?.postMessage(version);\n  })());\n  return;\n }\n if(type==='APPLY_UPDATE'){\n  event.waitUntil((async()=>{\n   try{\n    const cache=await caches.open(CACHE);\n    const fresh=await Promise.all(CORE.map(async url=>{\n     const response=await fetch(new Request(url,{cache:'no-store'}));\n     if(!response.ok)throw new Error('Failed to refresh '+url);\n     return [url,response];\n    }));\n    await Promise.all(fresh.map(([url,response])=>cache.put(url,response)));\n    event.source?.postMessage({type:'UPDATE_APPLIED'});\n   }catch(error){event.source?.postMessage({type:'UPDATE_FAILED'});}\n  })());\n }\n});\n\nself.addEventListener('activate',event=>{\n event.waitUntil((async()=>{\n  const keys=await caches.keys();\n  await Promise.all(keys.filter(key=>key.startsWith('chess-chaos-')&&key!==CACHE).map(key=>caches.delete(key)));\n  await self.clients.claim();\n })());\n});\n\nself.addEventListener('fetch',event=>{\n if(event.request.method!=='GET')return;\n const url=new URL(event.request.url);\n if(url.origin!==self.location.origin||!url.pathname.startsWith(BASE_PATH))return;\n const versionUrl=new URL('version.json',self.registration.scope);\n if(url.pathname===versionUrl.pathname){\n  event.respondWith((async()=>{\n   const cache=await caches.open(CACHE);\n   try{\n    const response=await fetch(new Request(event.request,{cache:'no-store'}));\n    if(response.ok)await cache.put(versionUrl.href,response.clone());\n    return response;\n   }catch(error){return (await cache.match(versionUrl.href))||Response.error();}\n  })());\n  return;\n }\n event.respondWith((async()=>{\n  const cache=await caches.open(CACHE);\n  const cached=await cache.match(event.request);\n  if(cached)return cached;\n  try{\n   const response=await fetch(event.request);\n   if(response.ok&&response.type==='basic')cache.put(event.request,response.clone());\n   return response;\n  }catch(error){\n   if(event.request.mode==='navigate')return (await cache.match(new URL('',self.registration.scope).href))||Response.error();\n   return cached||Response.error();\n  }\n })());\n});\n";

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
    writeBundle(outputOptions) {
      const outDir = outputOptions.dir || resolve(process.cwd(), 'dist');
      mkdirSync(outDir, { recursive: true });
      const swPath = resolve(outDir, 'sw.js');
      const buildId = (process.env.GITHUB_SHA || String(Date.now())).replace(/[^a-zA-Z0-9_-]/g, '');
      writeFileSync(swPath, SW_TEMPLATE.replaceAll('__BUILD_ID__', buildId));
    }
  };
}

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/chess-chaos/' : '/',
  plugins: [stockfishAssets(), appVersion()]
});
