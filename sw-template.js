const CACHE='chess-chaos-__BUILD_ID__';
const BASE_PATH=new URL(self.registration.scope).pathname;
const ASSETS=__PRECACHE_ASSETS__;
const CORE=['','index.html','manifest.webmanifest','icon.svg','version.json',...ASSETS].map(path=>new URL(path,self.registration.scope).href);

self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(CORE);
 })());
});

self.addEventListener('message',event=>{
 const type=event.data&&event.data.type;
 if(type==='SKIP_WAITING'){self.skipWaiting();return;}
 if(type==='GET_APP_VERSION'){
  event.waitUntil((async()=>{
   const cache=await caches.open(CACHE);
   const response=await cache.match(new URL('version.json',self.registration.scope).href);
   const version=response?await response.json().catch(()=>null):null;
   event.ports[0]?.postMessage(version);
  })());
  return;
 }
 if(type==='APPLY_UPDATE'){
  event.waitUntil((async()=>{
   try{
    const cache=await caches.open(CACHE);
    const fresh=await Promise.all(CORE.map(async url=>{
     const response=await fetch(new Request(url,{cache:'no-store'}));
     if(!response.ok)throw new Error('Failed to refresh '+url);
     return [url,response];
    }));
    await Promise.all(fresh.map(([url,response])=>cache.put(url,response)));
    event.source?.postMessage({type:'UPDATE_APPLIED'});
   }catch(error){event.source?.postMessage({type:'UPDATE_FAILED'});}
  })());
 }
});

self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith('chess-chaos-')&&key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
 })());
});

self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||!url.pathname.startsWith(BASE_PATH))return;
 const versionUrl=new URL('version.json',self.registration.scope);
 if(url.pathname===versionUrl.pathname){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   try{
    const response=await fetch(new Request(event.request,{cache:'no-store'}));
    if(response.ok)await cache.put(versionUrl.href,response.clone());
    return response;
   }catch(error){return (await cache.match(versionUrl.href))||Response.error();}
  })());
  return;
 }
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const isDocument=event.request.mode==='navigate'||url.pathname===new URL('index.html',self.registration.scope).pathname;
  if(isDocument){
   try{
    const response=await fetch(new Request(event.request,{cache:'no-store'}));
    if(response.ok)await cache.put(new URL('index.html',self.registration.scope).href,response.clone());
    return response;
   }catch(error){
    return (await cache.match(new URL('index.html',self.registration.scope).href))||Response.error();
   }
  }
  const cached=await cache.match(event.request);
  if(cached)return cached;
  try{
   const response=await fetch(event.request);
   if(response.ok&&response.type==='basic')await cache.put(event.request,response.clone());
   return response;
  }catch(error){return Response.error();}
 })());
});
