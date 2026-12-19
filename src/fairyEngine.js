let enginePromise=null;
function waitFor(engine,predicate,timeout=20000){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('Fairy-Stockfish не ответил вовремя.')),timeout);
  const listener=line=>{if(predicate(String(line))){clearTimeout(timer);engine.removeMessageListener?.(listener);resolve(String(line))}};
  engine.addMessageListener(listener);
 });
}
async function loadEngine(baseUrl){
 if(enginePromise)return enginePromise;
 if(!window.crossOriginIsolated||typeof SharedArrayBuffer==='undefined')throw new Error('Fairy-Stockfish WASM требует COOP/COEP и SharedArrayBuffer. GitHub Pages не позволяет настроить эти заголовки; на этом хостинге используется Chaos AI.');
 enginePromise=(async()=>{
  if(!window.Stockfish){
   await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=baseUrl+'fairy/stockfish.js';script.async=true;
    script.onload=resolve;script.onerror=()=>reject(new Error('Не удалось загрузить Fairy-Stockfish.'));
    document.head.appendChild(script);
   });
  }
  if(typeof window.Stockfish!=='function')throw new Error('Фабрика Fairy-Stockfish не найдена.');
  const response=await fetch(baseUrl+'fairy/stockfish.wasm');
  if(!response.ok)throw new Error('Не удалось загрузить WASM Fairy-Stockfish.');
  const wasmBinary=await response.arrayBuffer();
  const engine=await window.Stockfish({wasmBinary});
  const uci=waitFor(engine,line=>line==='uciok');engine.postMessage('uci');await uci;
  engine.postMessage('setoption name Threads value 1');
  engine.postMessage('setoption name UCI_Variant value chess');
  engine.postMessage('setoption name Use NNUE value false');
  const ready=waitFor(engine,line=>line==='readyok');engine.postMessage('isready');await ready;
  return engine;
 })().catch(error=>{enginePromise=null;throw error});
 return enginePromise;
}
export async function fairyBestMove(fen,depth=8,baseUrl='/'){
 const engine=await loadEngine(baseUrl);
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{engine.postMessage('stop');engine.removeMessageListener?.(listener);reject(new Error('Поиск Fairy-Stockfish превысил лимит времени.'))},30000);
  const listener=line=>{
   const text=String(line);
   if(text.startsWith('bestmove')){
    clearTimeout(timer);engine.removeMessageListener?.(listener);
    const move=text.split(/\\s+/)[1];if(!move||move==='(none)')reject(new Error('Fairy-Stockfish не нашёл допустимый ход.'));else resolve(move);
   }
  };
  engine.addMessageListener(listener);
  engine.postMessage('position fen '+fen);
  engine.postMessage('go depth '+Math.max(1,Math.min(18,Number(depth)||8)));
 });
}
