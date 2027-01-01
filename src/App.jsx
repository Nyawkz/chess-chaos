import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Chess} from 'chess.js';
import {loadOpeningBook} from './openingBook.js';
import MapEditor from './MapEditor.jsx';
import CustomMapGame from './CustomMapGame.jsx';
import PieceIcon from './PieceIcon.jsx';
import AuthControls from './AuthControls.jsx';
import AdminPanel from './AdminPanel.jsx';
import OnlineLobby from './OnlineLobby.jsx';
import { readSavedMaps } from './mapSecurity.js';
import {formatPgnLine} from './pgn.js';
import {fairyBestMove} from './fairyEngine.js';
import {ArrowLeft,ArrowRight,ArrowLeftRight,Brain,Crown,Users,Zap,RotateCcw,Flag,Settings,Volume2,VolumeX,ChevronRight,Home,Play,Check,Download,Swords,ClipboardCopy} from 'lucide-react';

const glyph={w:{k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'},b:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}};
const newGame=()=>new Chess();
const CLASSIC_BACK=['r','n','b','q','k','b','n','r'];
function standardizeUnsupportedPieces(map){if(!map)return map;const board={...map.board};for(const [square,piece] of Object.entries(board)){if(['p','n','b','r','q','k'].includes(piece.type))continue;const match=square.match(/^([a-z]+)(\d+)$/),rank=Number(match?.[2]),file=match?.[1]||'a';let x=0;for(const ch of file)x=x*26+ch.charCodeAt(0)-96;x--;let type='p';if(rank===1||rank===8)type=CLASSIC_BACK[x]||'p';board[square]={...piece,type}}return {...map,board}}
const LEVELS=[['1','Beginner','Самый мягкий'],['2','Casual','Для разминки'],['3','Club','Первые комбинации'],['4','Tactician','Тактика важнее'],['5','Challenger','Равный бой'],['6','Expert','Сильный соперник'],['7','Master','Точные решения'],['8','Candidate','Очень сложно'],['9','Grandmaster','Почти максимум'],['10','Maximum','Полная сила']].map(([id,name,desc])=>({id,name,desc}));
const PIECE_VALUE={p:100,n:320,b:335,r:500,q:900,k:0};
const MOVE_QUALITY={
 book:{key:'book',label:'Теоретический',symbol:'🕮︎'},
 only:{key:'only',label:'Единственный возможный',symbol:'➜'},
 good:{key:'good',label:'Хороший',symbol:'✓'},
 best:{key:'best',label:'Лучший',symbol:'★'},
 inaccuracy:{key:'inaccuracy',label:'Неточность',symbol:'!?'},
 mistake:{key:'mistake',label:'Ошибка',symbol:'?'},
 blunder:{key:'blunder',label:'Зевок',symbol:'??'},
 great:{key:'great',label:'Замечательный',symbol:'!'},
 brilliant:{key:'brilliant',label:'Бриллиантовый',symbol:'!!'}
};
function evaluatePosition(game){
 if(game.isCheckmate()) return game.turn()==='w'?-100000:100000;
 if(game.isDraw()) return 0;
 const board=game.board(); let score=0;
 for(let r=0;r<8;r++) for(let f=0;f<8;f++){
  const p=board[r][f]; if(!p) continue;
  const sign=p.color==='w'?1:-1, center=7-(Math.abs(3.5-r)+Math.abs(3.5-f));
  let positional=0;
  if(p.type==='p') positional=(p.color==='w'?(6-r):(r-1))*7+center*1.5;
  else if(p.type==='n'||p.type==='b') positional=center*5;
  else if(p.type==='q') positional=center*1.5;
  score+=sign*(PIECE_VALUE[p.type]+positional);
 }
 return game.turn()==='w'?score:-score;
}
function orderMoves(moves){
 const value={p:100,n:320,b:335,r:500,q:900};
 return moves.sort((a,b)=>(b.captured?value[b.captured]+1000:0)-(a.captured?value[a.captured]+1000:0)+(b.promotion?800:0)-(a.promotion?800:0));
}
function chooseMove(game,level){
 const n=Math.max(1,Math.min(10,Number(level)||1));
 const maxDepth=[1,1,2,2,3,3,4,4,5,6][n-1];
 const budget=[90,130,180,240,320,420,550,700,900,1200][n-1];
 const deadline=Date.now()+budget;
 let best=orderMoves(game.moves({verbose:true}))[0]||null;
 function search(depth,alpha,beta,ply){
  if(Date.now()>deadline) throw new Error('search-timeout');
  if(game.isCheckmate()) return -100000+ply;
  if(game.isDraw()) return 0;
  if(depth===0) return evaluatePosition(game);
  const moves=orderMoves(game.moves({verbose:true}));
  if(!moves.length) return evaluatePosition(game);
  let value=-Infinity;
  for(const move of moves){
   game.move(move);
   let score;
   try{score=-search(depth-1,-beta,-alpha,ply+1)}finally{game.undo()}
   if(score>value)value=score;
   if(value>alpha)alpha=value;
   if(alpha>=beta)break;
  }
  return value;
 }
 for(let depth=1;depth<=maxDepth;depth++){
  try{
   let alpha=-Infinity, beta=Infinity, candidate=best, bestScore=-Infinity;
   const moves=orderMoves(game.moves({verbose:true}));
   for(const move of moves){
    if(Date.now()>deadline)throw new Error('search-timeout');
    game.move(move);
    let score;
    try{score=-search(depth-1,-beta,-alpha,1)}finally{game.undo()}
    if(score>bestScore){bestScore=score;candidate=move}
    if(score>alpha)alpha=score;
   }
   best=candidate;
  }catch(e){if(e.message!=='search-timeout')throw e;break}
 }
 return best;
}
class CustomMapErrorBoundary extends React.Component{
 constructor(props){super(props);this.state={error:null};}
 static getDerivedStateFromError(error){return {error};}
 componentDidCatch(error,info){console.error('Custom map crashed:',error,info.componentStack);}
 render(){if(this.state.error)return <main className="app-shell"><section className="flow-screen"><div className="eyebrow">CHESS CHAOS / CUSTOM MAP</div><h2>Не удалось запустить карту</h2><p>{this.state.error.message||String(this.state.error)}</p><button className="primary-cta" onClick={this.props.onBack}>НАЗАД К НАСТРОЙКАМ</button></section></main>;return this.props.children;}
}

export default function App(){
 const [page,setPage]=useState('home'),[mode,setMode]=useState('bot'),[aiMode,setAiMode]=useState('normal'),[engine,setEngine]=useState('custom'),[level,setLevel]=useState('5'),[side,setSide]=useState('w'),[randomSide,setRandomSide]=useState(false),[aiDuelConfig,setAiDuelConfig]=useState({w:{mode:'normal',level:'5'},b:{mode:'anti',level:'5'}}); const [savedMaps,setSavedMaps]=useState(readSavedMaps),[selectedMapId,setSelectedMapId]=useState('classic'); const [analysis,setAnalysis]=useState([]),[analyzing,setAnalyzing]=useState(false),[analysisError,setAnalysisError]=useState(''),[updateReady,setUpdateReady]=useState(false),[liveAnalysis,setLiveAnalysis]=useState(false),[openingName,setOpeningName]=useState(''),[moveAnalysisBusy,setMoveAnalysisBusy]=useState(false),[celebration,setCelebration]=useState(null); const waitingWorker=useRef(null),registrationRef=useRef(null);
 useEffect(()=>{if(page==='setup')setSavedMaps(readSavedMaps())},[page]);


 const [game,setGame]=useState(newGame),[history,setHistory]=useState([]),[timeline,setTimeline]=useState([newGame().fen()]),[reviewIndex,setReviewIndex]=useState(null),[selected,setSelected]=useState(null),[last,setLast]=useState(null),[thinking,setThinking]=useState(false),[tab,setTab]=useState('moves'),[flipped,setFlipped]=useState(false),[orientationOverride,setOrientationOverride]=useState(null),[muted,setMuted]=useState(false),[installPrompt,setInstallPrompt]=useState(null),[showInstallHelp,setShowInstallHelp]=useState(false),[engineStatus,setEngineStatus]=useState('idle'),[promotion,setPromotion]=useState(null),[animatingMove,setAnimatingMove]=useState(null),[premove,setPremove]=useState(null),[restartConfirm,setRestartConfirm]=useState(false),[engineError,setEngineError]=useState(''),[stockfishEval,setStockfishEval]=useState(null);
 const worker=useRef(null); const animationTimer=useRef(null); const movesStripRef=useRef(null); const historyRef=useRef([]); const liveAnalysisQueue=useRef(Promise.resolve()); const liveAnalysisRef=useRef(false); const analysisLockRef=useRef(false); const fen=game.fen(),turn=game.turn(),check=game.isCheck(),over=game.isGameOver(); const reviewing=reviewIndex!==null; const shownGame=useMemo(()=>reviewing?new Chess(timeline[reviewIndex]):game,[reviewing,reviewIndex,timeline,fen]);
 const winner=game.isCheckmate()?(turn==='w'?'Чёрные победили':'Белые победили'):game.isDraw()?'Ничья':null; const isMatedKing=shownGame.isCheckmate(); const currentMoveQuality=analysis.find(a=>a&&a.index===(reviewing?reviewIndex-1:history.length-1));
 const boardFlipped=orientationOverride??(mode==='bot'&&page==='game'?side==='b':flipped);
 const files=boardFlipped?['h','g','f','e','d','c','b','a']:['a','b','c','d','e','f','g','h'];
 const ranks=boardFlipped?[1,2,3,4,5,6,7,8]:[8,7,6,5,4,3,2,1];
 const legal=useMemo(()=>selected?game.moves({square:selected,verbose:true}).map(m=>m.to):[],[selected,fen]);
 useEffect(()=>{
  if(!('serviceWorker'in navigator))return;
  let reg,disposed=false;
  const readCachedVersion=()=>new Promise(resolve=>{
   const target=navigator.serviceWorker.controller||reg?.active;
   if(!target){resolve(null);return}
   const channel=new MessageChannel();
   const timeout=window.setTimeout(()=>{channel.port1.close();resolve(null)},1200);
   channel.port1.onmessage=event=>{window.clearTimeout(timeout);channel.port1.close();resolve(event.data||null)};
   try{target.postMessage({type:'GET_APP_VERSION'},[channel.port2])}catch{window.clearTimeout(timeout);resolve(null)}
  });
  const compareVersions=(a,b)=>{
   const left=String(a).split('.').map(Number),right=String(b).split('.').map(Number);
   for(let i=0;i<Math.max(left.length,right.length);i++){const delta=(left[i]||0)-(right[i]||0);if(delta)return delta}
   return 0;
  };
  const check=async()=>{
   try{
    reg=await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL});
    registrationRef.current=reg;
    if(disposed)return;
    const onUpdateFound=()=>{
     const installing=reg.installing;
     if(!installing)return;
     installing.addEventListener('statechange',()=>{
      if(installing.state==='installed'&&navigator.serviceWorker.controller){
       waitingWorker.current=reg.waiting||installing;
       setUpdateReady(true);
      }
     });
    };
    reg.addEventListener('updatefound',onUpdateFound);
    if(reg.waiting&&navigator.serviceWorker.controller){waitingWorker.current=reg.waiting;setUpdateReady(true)}
    const local=await readCachedVersion();
    const response=await fetch(`${import.meta.env.BASE_URL}version.json?check=${Date.now()}`,{cache:'no-store'});
    if(response.ok){
     const remote=await response.json();
     if(local?.version&&remote?.version&&compareVersions(remote.version,local.version)>0)setUpdateReady(true);
    }
    reg.update().catch(()=>{});
   }catch{}
  };
  check();
  let reloadStarted=false;
  const reloadOnce=()=>{if(reloadStarted)return;reloadStarted=true;window.location.reload()};
  const onController=()=>reloadOnce();
  const onMessage=event=>{
   if(event.data?.type==='UPDATE_APPLIED')reloadOnce();
   if(event.data?.type==='UPDATE_FAILED')setUpdateReady(true);
  };
  navigator.serviceWorker.addEventListener('controllerchange',onController);
  navigator.serviceWorker.addEventListener('message',onMessage);
  return()=>{
   disposed=true;
   navigator.serviceWorker.removeEventListener('controllerchange',onController);
   navigator.serviceWorker.removeEventListener('message',onMessage);
  };
 },[]);
 useEffect(()=>{const h=e=>{e.preventDefault();setInstallPrompt(e)};window.addEventListener('beforeinstallprompt',h);return()=>window.removeEventListener('beforeinstallprompt',h)},[]);
 useEffect(()=>()=>worker.current?.terminate(),[]);
 useEffect(()=>{liveAnalysisRef.current=liveAnalysis},[liveAnalysis]);
 useEffect(()=>{if(tab==='moves'&&movesStripRef.current)movesStripRef.current.scrollTo({left:movesStripRef.current.scrollWidth,behavior:'smooth'})},[history.length,tab]);
 async function copyPgn(){const history=historyRef.current||[];const winnerColor=game.isCheckmate()?(game.turn()==='w'?'b':'w'):null;const perspectiveColor=mode==='bot'?side:'w';const result=game.isDraw()?'0-0':winnerColor?(winnerColor===perspectiveColor?'1-0':'0-1'):'*';const text=formatPgnLine(history.map(entry=>entry.san),result);try{await navigator.clipboard.writeText(text);setEngineError('PGN скопирован')}catch{const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();try{document.execCommand('copy');setEngineError('PGN скопирован')}catch{setEngineError('Не удалось скопировать PGN')}area.remove()} }
 
 function acceptUpdate(){
  const waiting=waitingWorker.current||registrationRef.current?.waiting;
  if(waiting){waiting.postMessage({type:'SKIP_WAITING'});setUpdateReady(false);return}
  const active=navigator.serviceWorker?.controller||registrationRef.current?.active;
  if(active){active.postMessage({type:'APPLY_UPDATE'});setUpdateReady(false)}
 }
 function reset(){worker.current?.terminate();worker.current=null;clearTimeout(animationTimer.current);historyRef.current=[];liveAnalysisQueue.current=Promise.resolve();analysisLockRef.current=false;const fresh=newGame();setGame(fresh);setHistory([]);setTimeline([fresh.fen()]);setAnalysis([]);setAnalysisError('');setAnalyzing(false);setMoveAnalysisBusy(false);setOpeningName('');setCelebration(null);setReviewIndex(null);setSelected(null);setLast(null);setThinking(false);setEngineStatus('idle');setEngineError('');setStockfishEval(null);setPromotion(null);setAnimatingMove(null);setPremove(null);setRestartConfirm(false);setTab('moves')}
 function startGame(){const chosenSide=mode==='bot'&&randomSide?(Math.random()<0.5?'w':'b'):side;setSide(chosenSide);setFlipped(chosenSide==='b');setOrientationOverride(null);if(mode==='ai-duel'){setPage('custom-game');return}if(selectedMapId!=='classic'){const chosen=savedMaps.find(m=>m.id===selectedMapId);if(chosen){setPage('custom-game');return}}reset();setPage('game');if(mode==='bot'&&chosenSide==='b'){setThinking(true);window.setTimeout(()=>botMove(newGame()),350)}}
 function record(next,m,before=game){const p=before.get(m.from);const fromCol=files.indexOf(m.from[0]),fromRow=ranks.indexOf(Number(m.from[1])),toCol=files.indexOf(m.to[0]),toRow=ranks.indexOf(Number(m.to[1]));setAnimatingMove({piece:p.type,color:p.color,from:m.from,to:m.to,left:fromCol*12.5,top:fromRow*12.5,dx:(toCol-fromCol)*100,dy:(toRow-fromRow)*100});clearTimeout(animationTimer.current);animationTimer.current=setTimeout(()=>setAnimatingMove(null),260);setGame(next);setTimeline(t=>[...t,next.fen()]);setReviewIndex(null);setLast({from:m.from,to:m.to});const entry={san:m.san,color:m.color,uci:m.from+m.to+(m.promotion||''),beforeFen:before.fen(),afterFen:next.fen(),from:m.from,to:m.to,promotion:m.promotion||null,piece:p.type,captured:m.captured||null};const nextHistory=[...historyRef.current,entry];historyRef.current=nextHistory;setHistory(nextHistory);if(liveAnalysisRef.current){const index=nextHistory.length-1;liveAnalysisQueue.current=liveAnalysisQueue.current.then(()=>analyzeLiveMove(entry,index)).catch(error=>setAnalysisError(error.message||'Ошибка анализа хода.'))}setSelected(null)}
 function botMove(position){if(engine==='stockfish'){stockfishMove(position);return}if(engine==='fairy'){fairyMove(position);return}fallbackMove(position)}
 async function fairyMove(position){try{setEngineError('');const depth=[4,5,6,7,8,10,12,14,16,18][Math.max(0,Math.min(9,Number(level)-1))];const uci=await fairyBestMove(position.fen(),depth,import.meta.env.BASE_URL);const next=new Chess(position.fen());const played=next.move({from:uci.slice(0,2),to:uci.slice(2,4),...(uci.length>4?{promotion:uci[4]}:{})});if(!played)throw new Error('Fairy-Stockfish вернул недопустимый ход.');record(next,played,position)}catch(error){setEngineError((error.message||'Fairy-Stockfish недоступен.')+' Используется Chaos AI.');fallbackMove(position)}finally{setThinking(false)}}
 function stockfishMove(position){
  const depths=[4,5,6,7,8,10,12,14,16,18],depth=depths[Math.max(0,Math.min(9,Number(level)-1))];
  const w=new Worker(`${import.meta.env.BASE_URL}stockfish-19-lite-single.js`);worker.current=w;let stage='init',timer;
  const fail=message=>{clearTimeout(timer);if(worker.current===w)worker.current=null;w.terminate();setThinking(false);setEngineError(message);setStockfishEval(null)};
  const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>fail('Stockfish не ответил вовремя.'),30000)};
  w.onmessage=event=>{const line=String(event.data);
   if(line.startsWith('info ')&&stage==='search'){
    const scoreMatch=line.match(/\bscore (cp|mate) (-?\d+)/),depthMatch=line.match(/\bdepth (\d+)/);
    if(scoreMatch){
     const raw=Number(scoreMatch[2]),whitePerspective=position.turn()==='w'?raw:-raw;
     setStockfishEval({text:scoreMatch[1]==='mate'?(whitePerspective>0?'M'+Math.abs(raw):'-M'+Math.abs(raw)):(whitePerspective>=0?'+':'')+(whitePerspective/100).toFixed(2),depth:depthMatch?Number(depthMatch[1]):0});
    }
   }
   if(line==='uciok'){w.postMessage('isready');arm();return}
   if(line==='readyok'&&stage==='init'){stage='search';w.postMessage('position fen '+position.fen());w.postMessage('go depth '+depth);arm();return}
   if(line.startsWith('bestmove')&&stage==='search'){clearTimeout(timer);const uci=line.split(/\\s+/)[1]||'';if(worker.current===w)worker.current=null;w.terminate();const next=new Chess(position.fen());
    if(uci.length>=4&&uci!=='(none)'&&!next.isGameOver()){try{const played=next.move({from:uci.slice(0,2),to:uci.slice(2,4),...(uci.length>4?{promotion:uci[4]}:{})});if(played)record(next,played,position)}catch{}}
    setThinking(false);
   }
  };
  w.onerror=()=>fail('Не удалось запустить Stockfish. Проверь WASM-файл.');w.postMessage('uci');arm();
 }
 function fallbackMove(position){const next=new Chess(position.fen()),m=chooseMove(next,level);if(m){const played=next.move(m);record(next,played,position)}setThinking(false)}
 function makeMove(from,to,promotionChoice){if(thinking||over)return;const candidates=game.moves({square:from,verbose:true}).filter(m=>m.to===to);if(!candidates.length)return;const needsPromotion=candidates.some(m=>m.promotion);if(needsPromotion&&!promotionChoice){setPromotion({from,to});return}const next=new Chess(game.fen());try{const m=next.move({from,to,...(needsPromotion?{promotion:promotionChoice||'q'}:{})});if(!m)return;record(next,m,game);setPromotion(null);if(mode==='bot'&&next.turn()!==side&&!next.isGameOver()){setThinking(true);window.setTimeout(()=>botMove(next),280)}}catch{}}
 function undoMove(){if(reviewing||!history.length)return;setPremove(null);worker.current?.terminate();worker.current=null;clearTimeout(animationTimer.current);setThinking(false);setEngineError('');setStockfishEval(null);const plies=mode==='bot'&&history.length>=2?2:1;const target=Math.max(0,history.length-plies);const restored=new Chess(timeline[target]);const kept=history.slice(0,target);historyRef.current=kept;setGame(restored);setHistory(kept);setAnalysis(a=>a.slice(0,target));setTimeline(t=>t.slice(0,target+1));setReviewIndex(null);setSelected(null);setPromotion(null);setCelebration(null);setAnimatingMove(null);const prev=target>0?new Chess(timeline[target-1]).history({verbose:true}).slice(-1)[0]:null;setLast(prev?{from:prev.from,to:prev.to}:null);setPage('game')}
 function stepReview(delta){const current=reviewIndex===null?history.length:reviewIndex;const next=Math.max(0,Math.min(history.length,current+delta));setReviewIndex(next===history.length?null:next);setSelected(null)}
 function squareClick(sq){
  if(reviewing||over||promotion)return;
  if(thinking){
   if(mode!=='bot'||turn===side)return;
   if(premove&&(premove.from===sq||premove.to===sq)){setPremove(null);setSelected(null);return}
   const piece=game.get(sq);
   if(piece?.color===side){setSelected(sq);setPremove(null);return}
   if(selected&&game.get(selected)?.color===side&&selected!==sq){setPremove({from:selected,to:sq});setSelected(null)}
   return;
  }
  if(selected&&legal.includes(sq)){makeMove(selected,sq);return}
  const p=game.get(sq);if(p&&p.color===turn&&(mode==='local'||turn===side))setSelected(sq);else setSelected(null)
 }
 useEffect(()=>{
  if(!premove)return;
  if(over||reviewing){setPremove(null);return}
  if(mode==='bot'&&!thinking&&turn===side){
   const pending=premove;setPremove(null);
   if(game.get(pending.from)?.color===side&&game.moves({square:pending.from,verbose:true}).some(m=>m.to===pending.to))makeMove(pending.from,pending.to,'q');
  }
 },[premove,thinking,turn,side,mode,over,reviewing,fen]);
 const status=reviewing?'ПРОСМОТР ПАРТИИ · '+(reviewIndex===0?'НАЧАЛО':reviewIndex+' ПОЛУХОДОВ'):winner||(engineError|| (check?'Шах — король под атакой':thinking?'Соперник думает…':mode==='local'?(turn==='w'?'Ход белых':'Ход чёрных'):turn===side?'Ваш ход':'Ход соперника'));
 async function analyzeLiveMove(entry,index){
  setMoveAnalysisBusy(true);
  while(analysisLockRef.current)await new Promise(resolve=>window.setTimeout(resolve,80));
  let book=null;
  try{book=await loadOpeningBook()}catch(error){setAnalysisError('База дебютов временно недоступна: '+(error.message||'ошибка загрузки'))}
  const publish=result=>{
   setAnalysis(previous=>{const next=previous.slice();next[index]=result;return next});
   if(result.opening){setOpeningName(result.opening)}
   if((result.key==='great'||result.key==='brilliant')&&index===historyRef.current.length-1){
    const id=String(index)+'-'+String(Date.now());
    setCelebration({id,to:entry.to,key:result.key,label:result.label,symbol:result.symbol});
    window.setTimeout(()=>setCelebration(current=>current&&current.id===id?null:current),2200);
   }
  };
  if(book&&book.isBookMove(entry.beforeFen,entry.uci)){
   const opening=book.openingAt(entry.afterFen);
   publish({...MOVE_QUALITY.book,index,san:entry.san,color:entry.color,to:entry.to,loss:0,opening:opening?opening.eco+' · '+opening.name:''});
   setMoveAnalysisBusy(false);
   return;
  }
  let w;
  try{
   w=new Worker(`${import.meta.env.BASE_URL}stockfish-19-lite-single.js`);
   worker.current=w;
   await new Promise((resolve,reject)=>{
    let stage='init',beforeScore=0,afterScore=0,bestMove='',timer;
    const cleanup=()=>{clearTimeout(timer);w.terminate();if(worker.current===w)worker.current=null};
    const fail=message=>{cleanup();reject(new Error(message))};
    const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>fail('Stockfish не ответил вовремя. Проверь доступность WASM-файла.'),30000)};
    const startBefore=()=>{stage='before';beforeScore=0;bestMove='';w.postMessage('position fen '+entry.beforeFen);w.postMessage('go depth 16');arm()};
    w.onmessage=event=>{
     const line=String(event.data);
     if(line==='uciok'){w.postMessage('isready');arm();return}
     if(line==='readyok'&&stage==='init'){startBefore();return}
     const scoreMatch=line.match(/score (cp|mate) (-?\d+)/);
     if(scoreMatch){const score=scoreMatch[1]==='mate'?(Number(scoreMatch[2])>0?100000:-100000):Number(scoreMatch[2]);if(stage==='before')beforeScore=score;else if(stage==='after')afterScore=score}
     if(line.startsWith('bestmove')){
      if(stage==='before'){bestMove=line.split(' ')[1]||'';stage='after';w.postMessage('position fen '+entry.afterFen);w.postMessage('go depth 16');arm();return}
      if(stage==='after'){
       const moverScore=-afterScore;
       const loss=Math.max(0,beforeScore-moverScore);
       const legalCount=new Chess(entry.beforeFen).moves().length;
       const afterGame=new Chess(entry.afterFen);
       const opponent=entry.color==='w'?'b':'w';
       const sacrifice=afterGame.isAttacked(entry.to,opponent)&&PIECE_VALUE[entry.piece]>=320&&(!entry.captured||PIECE_VALUE[entry.piece]>PIECE_VALUE[entry.captured]);
       let key='blunder';
       if(legalCount===1)key='only';
       else if(bestMove===entry.uci&&sacrifice&&loss<=20)key='brilliant';
       else if(bestMove===entry.uci&&loss<=12&&(beforeScore<-120||afterGame.isCheck()))key='great';
       else if(bestMove===entry.uci&&loss<=15)key='best';
       else if(loss<=35)key='good';
       else if(loss<=75)key='inaccuracy';
       else if(loss<=150)key='mistake';
       const quality=MOVE_QUALITY[key];
       publish({...quality,index,san:entry.san,color:entry.color,to:entry.to,loss,bestMove,evalBefore:beforeScore,evalAfter:moverScore,opening:''});
       cleanup();resolve();
      }
     }
    };
    w.onerror=()=>fail('Не удалось загрузить Stockfish. Проверь файлы /stockfish-19-lite-single.js и /stockfish-19-lite-single.wasm.');
    w.onmessageerror=()=>fail('Stockfish вернул некорректное сообщение.');
    w.postMessage('uci');arm();
   });
  }catch(error){setAnalysisError(error.message||'Ошибка анализа хода.')}
  finally{setMoveAnalysisBusy(false)}
 }
 async function runAnalysis(){
  if(!history.length||analyzing||worker.current)return;
  analysisLockRef.current=true;
  setAnalyzing(true);setAnalysisError('');setAnalysis([]);setOpeningName('');
  let w,book=null;
  try{book=await loadOpeningBook()}catch(error){setAnalysisError('База дебютов недоступна; продолжен анализ Stockfish без неё.')}
  const results=[];
  try{
   await new Promise((resolve,reject)=>{
    let stage='init',idx=0,beforeScore=0,afterScore=0,bestMove='',timer;
    const finish=()=>{clearTimeout(timer);w.terminate();if(worker.current===w)worker.current=null;resolve()};
    const fail=message=>{clearTimeout(timer);w.terminate();if(worker.current===w)worker.current=null;reject(new Error(message))};
    const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>fail('Stockfish не ответил вовремя. Проверь доступность WASM-файла.'),30000)};
    const publish=result=>{results[idx]=result;setAnalysis(results.slice())};
    const startBefore=()=>{
     if(idx>=history.length){finish();return}
     const entry=history[idx];
     if(book&&book.isBookMove(entry.beforeFen,entry.uci)){
      const opening=book.openingAt(entry.afterFen);
      publish({...MOVE_QUALITY.book,index:idx,san:entry.san,color:entry.color,to:entry.to,loss:0,opening:opening?opening.eco+' · '+opening.name:''});
      if(opening)setOpeningName(opening.eco+' · '+opening.name);
      idx++;startBefore();return;
     }
     stage='before';beforeScore=0;afterScore=0;bestMove='';
     w.postMessage('position fen '+entry.beforeFen);w.postMessage('go depth 16');arm();
    };
    w=new Worker(`${import.meta.env.BASE_URL}stockfish-19-lite-single.js`);worker.current=w;
    w.onmessage=event=>{
     const line=String(event.data);
     if(line==='uciok'){w.postMessage('isready');arm();return}
     if(line==='readyok'&&stage==='init'){startBefore();return}
     const scoreMatch=line.match(/score (cp|mate) (-?\d+)/);
     if(scoreMatch){const score=scoreMatch[1]==='mate'?(Number(scoreMatch[2])>0?100000:-100000):Number(scoreMatch[2]);if(stage==='before')beforeScore=score;else if(stage==='after')afterScore=score}
     if(line.startsWith('bestmove')){
      if(stage==='before'){bestMove=line.split(' ')[1]||'';stage='after';w.postMessage('position fen '+history[idx].afterFen);w.postMessage('go depth 16');arm();return}
      if(stage==='after'){
       const entry=history[idx],moverScore=-afterScore,loss=Math.max(0,beforeScore-moverScore),legalCount=new Chess(entry.beforeFen).moves().length,afterGame=new Chess(entry.afterFen),opponent=entry.color==='w'?'b':'w';
       const sacrifice=afterGame.isAttacked(entry.to,opponent)&&PIECE_VALUE[entry.piece]>=320&&(!entry.captured||PIECE_VALUE[entry.piece]>PIECE_VALUE[entry.captured]);
       let key='blunder';
       if(legalCount===1)key='only';
       else if(bestMove===entry.uci&&sacrifice&&loss<=20)key='brilliant';
       else if(bestMove===entry.uci&&loss<=12&&(beforeScore<-120||afterGame.isCheck()))key='great';
       else if(bestMove===entry.uci&&loss<=15)key='best';
       else if(loss<=35)key='good';
       else if(loss<=75)key='inaccuracy';
       else if(loss<=150)key='mistake';
       publish({...MOVE_QUALITY[key],index:idx,san:entry.san,color:entry.color,to:entry.to,loss,bestMove,evalBefore:beforeScore,evalAfter:moverScore,opening:''});
       idx++;startBefore();
      }
     }
    };
    w.onerror=()=>fail('Не удалось загрузить Stockfish. Проверь файлы /stockfish-19-lite-single.js и /stockfish-19-lite-single.wasm.');
    w.onmessageerror=()=>fail('Stockfish вернул некорректное сообщение.');
    w.postMessage('uci');arm();
   });
  }catch(error){setAnalysisError(error.message||'Ошибка анализа.')}
  finally{setAnalyzing(false);analysisLockRef.current=false}
 }
 const QUALITY_ROWS=['blunder','inaccuracy','mistake','book','only','good','best','great','brilliant'];
 const qualityCounts=QUALITY_ROWS.map(key=>({key,label:MOVE_QUALITY[key].label,white:analysis.filter(a=>a&&a.key===key&&a.color==='w').length,black:analysis.filter(a=>a&&a.key===key&&a.color==='b').length}));
 const accuracyFor=color=>{const moves=analysis.filter(a=>a&&a.color===color&&a.key!=='book'&&Number.isFinite(a.loss));if(!moves.length)return '—';const avg=moves.reduce((sum,a)=>sum+a.loss,0)/moves.length;return Math.round(100*Math.exp(-avg/180))+'%';};
 async function install(){if(isStandalone){const reg=await navigator.serviceWorker?.getRegistration();await reg?.update().catch(()=>{});if(reg?.waiting){waitingWorker.current=reg.waiting;setUpdateReady(true)}else setShowInstallHelp(true);return;}if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;setInstallPrompt(null);return;}setShowInstallHelp(true)}
 const isStandalone=window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true;
 function backHome(){worker.current?.terminate();worker.current=null;setThinking(false);setPage('home')}
 const Header=({back=false})=><header className="topbar">{updateReady&&<div className="update-banner"><span>Доступно обновление Chess Chaos</span><button onClick={acceptUpdate}>ОБНОВИТЬ</button><button onClick={()=>setUpdateReady(false)} aria-label="Игнорировать обновление">ПОЗЖЕ</button></div>}<button className="brand" onClick={back?backHome:()=>setPage('home')}><span className="brand-mark">♞</span><span>CHESS<span className="brand-accent">CHAOS</span></span></button><AuthControls onOpenAdmin={()=>setPage('admin')}/><div className="top-actions"><span className="live"><i/> ONLINE</span><button className="head-icon" onClick={()=>setMuted(v=>!v)} aria-label="Звук">{muted?<VolumeX/>:<Volume2/>}</button><button className="install-btn" onClick={install} aria-label={isStandalone?'Проверить обновления Chess Chaos':'Установить Chess Chaos'} title={isStandalone?'Проверить обновления':'Установить приложение'}>{isStandalone?<RotateCcw size={15}/>:<Download size={15}/>}</button></div></header>;
 {showInstallHelp&&<div className="install-help-backdrop" onClick={()=>setShowInstallHelp(false)}><section className="install-help" role="dialog" aria-modal="true" aria-label="Установка Chess Chaos" onClick={e=>e.stopPropagation()}><button className="install-help-close" onClick={()=>setShowInstallHelp(false)} aria-label="Закрыть">×</button><div className="install-help-icon"><Download/></div><h2>{isStandalone?'Chess Chaos уже установлена':'Добавить Chess Chaos'}</h2><p>{isStandalone?'Приложение уже установлено. Нажми на кнопку обновления ещё раз после появления уведомления, чтобы проверить новую версию.':/iphone|ipad|ipod/i.test(navigator.userAgent)?'В Safari нажми «Поделиться» ↑, затем выбери «На экран Домой» и подтверди добавление.': 'В Chrome или Edge открой меню браузера и выбери «Установить Chess Chaos» или «Установить страницу как приложение». Если такого пункта нет, браузер пока не поддерживает установку этого сайта.'}</p><button className="primary-cta" onClick={()=>setShowInstallHelp(false)}>ПОНЯТНО</button></section></div>}
 if(page==='maps')return <MapEditor onBack={()=>setPage('home')}/>;
 if(page==='admin')return <main className="app-shell"><Header back/><AdminPanel onBack={()=>setPage('home')}/></main>;
 if(page==='online')return <OnlineLobby onBack={()=>setPage('mode')} onRequestUpdate={acceptUpdate} savedMaps={savedMaps}/>;
 if(page==='custom-game'){const storedMap=savedMaps.find(m=>m.id===selectedMapId),classicMap={id:'classic',name:'Классическая',width:8,height:8,board:Object.fromEntries([...CLASSIC_BACK.map((type,i)=>[[String.fromCharCode(97+i)+'1',{type,color:'w'}],[String.fromCharCode(97+i)+'8',{type,color:'b'}]]),...Array.from({length:8},(_,i)=>[[String.fromCharCode(97+i)+'2',{type:'p',color:'w'}],[String.fromCharCode(97+i)+'7',{type:'p',color:'b'}]])].flat())},chosen=engine==='stockfish'&&mode!=='ai-duel'?standardizeUnsupportedPieces(storedMap):storedMap||(mode==='ai-duel'?classicMap:null);return chosen?<CustomMapErrorBoundary onBack={()=>setPage('setup')}><CustomMapGame map={chosen} mode={mode} side={side} level={level} engine={engine} aiMode={aiMode} aiDuelConfig={aiDuelConfig} onBack={()=>setPage('setup')} onHome={backHome}/></CustomMapErrorBoundary>:<main className="app-shell"><section className="flow-screen"><p>Карта не найдена. Возможно, она была удалена.</p><button className="primary-cta" onClick={()=>setPage('setup')}>К НАСТРОЙКАМ</button></section></main>};
 if(page==='home')return <main className="app-shell"><Header/><section className="home-screen"><div className="home-copy"><div className="eyebrow"><i/> THE NEXT MOVE IS YOURS</div><h1>PLAY YOUR<br/><em>OWN GAME.</em></h1><p>Одна доска. Бесконечные сценарии.<br/>Выбирай соперника. Меняй правила игры.</p><button className="primary-cta" onClick={()=>setPage('mode')}><Play size={17} fill="currentColor"/> НАЧАТЬ ИГРУ <ArrowRight size={17}/></button><button className="map-home-link" onClick={()=>setPage('maps')}>РЕДАКТОР КАРТ <ChevronRight size={15}/></button><div className="home-meta"><span>01 — CHOOSE YOUR RIVAL</span><span>EST. 2025</span></div></div><div className="home-visual"><div className="visual-orbit orbit-a"/><div className="visual-orbit orbit-b"/><div className="visual-glow"/><span className="big-knight">♞</span><span className="visual-star">✳</span><span className="visual-coordinate">E4 / ∞</span></div><div className="home-bottom"><span>THINK DIFFERENT. PLAY CHAOTIC.</span><span>CHESS, REIMAGINED <b>✳</b></span></div></section></main>;
 if(page==='mode')return <main className="app-shell"><Header back/><section className="flow-screen"><button className="back-link" onClick={()=>setPage('home')}><ArrowLeft size={16}/> ГЛАВНАЯ</button><div className="flow-heading"><div className="eyebrow">01 / GAME MODE</div><h2>Выбери своего<br/><em>соперника.</em></h2><p>Каждая партия — новая история.</p></div><div className="mode-options"><button className={'mode-option '+(mode==='bot'?'picked':'')} onClick={()=>setMode('bot')}><span className="option-symbol"><Brain/></span><span className="option-text"><b>ПРОТИВ КОМПЬЮТЕРА</b><small>Сразись с интеллектом. Выбери силу соперника.</small></span><ChevronRight/></button><button className={'mode-option '+(mode==='ai-duel'?'picked':'')} onClick={()=>setMode('ai-duel')}><span className="option-symbol"><Swords/></span><span className="option-text"><b>ИИ ПРОТИВ ИИ</b><small>Два движка, две личности. Смотри за партией.</small></span><ChevronRight/></button><button className={'mode-option '+(mode==='local'?'picked':'')} onClick={()=>setMode('local')}><span className="option-symbol"><Users/></span><span className="option-text"><b>ЛОКАЛЬНАЯ ИГРА</b><small>Два игрока. Одно устройство. Честная битва.</small></span><ChevronRight/></button><button className={'mode-option online-mode-option '+(mode==='online'?'picked':'')} onClick={()=>setMode('online')}><span className="option-symbol"><Swords/></span><span className="option-text"><b>ОНЛАЙН</b><small>Случайные соперники, кастомные партии и просмотр игр.</small></span><ChevronRight/></button></div><div className="flow-bottom"><span>{mode==='online'?'02 / ONLINE SECTIONS':'02 / NEXT — GAME SETUP'}</span><button className="primary-cta" onClick={()=>setPage(mode==='online'?'online':'setup')}>ПРОДОЛЖИТЬ <ArrowRight size={17}/></button></div></section></main>;
 if(page==='setup')return <main className="app-shell"><Header back/><section className="flow-screen setup-screen"><button className="back-link" onClick={()=>setPage('mode')}><ArrowLeft size={16}/> НАЗАД К РЕЖИМАМ</button><div className="flow-heading"><div className="eyebrow">02 / GAME SETUP</div><h2>Настрой<br/><em>партию.</em></h2><p>{mode==='local'?'Вы готовы к дуэли?':'Подбери соперника под свой темп.'}</p></div>{mode==='ai-duel'&&<div className="setup-groups"><div className="setup-group"><div className="section-label">БЕЛЫЙ ИИ</div><div className="choice-row">{[['normal','ОБЫЧНЫЙ'],['vegan','ВЕГАН'],['anti','АНТИ-ИИ'],['copycat','COPYCAT']].map(([v,l])=><button key={v} className={aiDuelConfig.w.mode===v?'choice active':'choice'} onClick={()=>setAiDuelConfig(s=>({...s,w:{...s.w,mode:v}}))}>{l}</button>)}</div><div className="difficulty-row">{LEVELS.map(l=><button key={l.id} className={aiDuelConfig.w.level===l.id?'difficulty active':'difficulty'} onClick={()=>setAiDuelConfig(s=>({...s,w:{...s.w,level:l.id}}))}><small>{l.id.padStart(2,'0')}</small><b>{l.name}</b></button>)}</div></div><div className="setup-group"><div className="section-label">ЧЁРНЫЙ ИИ</div><div className="choice-row">{[['normal','ОБЫЧНЫЙ'],['vegan','ВЕГАН'],['anti','АНТИ-ИИ'],['copycat','COPYCAT']].map(([v,l])=><button key={v} className={aiDuelConfig.b.mode===v?'choice active':'choice'} onClick={()=>setAiDuelConfig(s=>({...s,b:{...s.b,mode:v}}))}>{l}</button>)}</div><div className="difficulty-row">{LEVELS.map(l=><button key={l.id} className={aiDuelConfig.b.level===l.id?'difficulty active':'difficulty'} onClick={()=>setAiDuelConfig(s=>({...s,b:{...s.b,level:l.id}}))}><small>{l.id.padStart(2,'0')}</small><b>{l.name}</b></button>)}</div></div></div>}{mode==='bot'&&<div className="setup-groups"><div className="setup-group"><div className="section-label">OPPONENT</div><div className="choice-row"><button className={engine==='custom'?'choice active':'choice'} onClick={()=>setEngine('custom')}><Zap/> CHAOS AI</button><button className={engine==='stockfish'?'choice active':'choice'} onClick={()=>setEngine('stockfish')}><Crown/> STOCKFISH</button><button className={engine==='fairy'?'choice active':'choice'} onClick={()=>setEngine('fairy')}><Brain/> FAIRY STOCKFISH</button></div><small className="analysis-note">{engine==='stockfish'?'Обычный Stockfish не понимает пользовательские фигуры. На таких картах они автоматически заменяются по классической расстановке.':engine==='fairy'?<>Fairy-Stockfish · движок для шахматных вариантов. Сейчас передаются классические правила; особые механики подключим через конфигурацию фигур. На GitHub Pages отсутствуют COOP/COEP-заголовки, поэтому сейчас будет использоваться Chaos AI; Fairy заработает после переноса на хостинг с cross-origin isolation. <a href="https://github.com/fairy-stockfish/Fairy-Stockfish" target="_blank" rel="noreferrer">Исходный код и GPL-3.0</a>.</>:'Chaos AI · Alpha-beta search.'}</small></div>{selectedMapId!=='classic'&&<div className="setup-group"><div className="section-label">AI PERSONALITY</div><div className="choice-row"><button className={aiMode==='normal'?'choice active':'choice'} onClick={()=>setAiMode('normal')}>ОБЫЧНЫЙ</button><button className={aiMode==='vegan'?'choice active':'choice'} onClick={()=>setAiMode('vegan')}>ВЕГАН</button><button className={aiMode==='anti'?'choice active':'choice'} onClick={()=>setAiMode('anti')}>АНТИ-ИИ</button><button className={aiMode==='copycat'?'choice active':'choice'} onClick={()=>setAiMode('copycat')}>COPYCAT</button></div><small className="analysis-note">{aiMode==='vegan'?'Не захватывает фигуры соперника.':aiMode==='anti'?'Ищет худший для себя ход; с ростом уровня анализирует больше вариантов и глубже просчитывает последствия.':aiMode==='copycat'?'Пытается повторить твой последний ход, отражая его относительно центра доски.':'Играет без дополнительных ограничений.'}</small></div>}<div className="setup-group"><div className="section-label">DIFFICULTY</div><div className="difficulty-row">{LEVELS.map((l,i)=><button key={l.id} className={level===l.id?'difficulty active':'difficulty'} onClick={()=>setLevel(l.id)}><small>0{i+1}</small><b>{l.name}</b><span>{l.desc}</span></button>)}</div></div></div>}<div className="setup-group map-select-group"><div className="section-label">CHOOSE BOARD</div><div className="map-choice-grid"><button className={selectedMapId==='classic'?'map-choice active':'map-choice'} onClick={()=>setSelectedMapId('classic')}><span className="map-choice-icon"><PieceIcon color="w" type="p" size="30px"/></span><span><b>КЛАССИЧЕСКАЯ</b><small>8 × 8 · Стандартные правила</small></span></button>{savedMaps.map(m=><button key={m.id} className={selectedMapId===m.id?'map-choice active':'map-choice'} onClick={()=>{setSelectedMapId(m.id);if(mode==='bot')setEngine('custom')}}><span className="map-choice-icon">▦</span><span><b>{m.name||'Без названия'}</b><small>{m.width} × {m.height} · {Object.keys(m.board||{}).length} фигур</small></span></button>)}</div>{!savedMaps.length&&<small className="analysis-note">Сохранённых карт пока нет. Создай их в редакторе карт — они появятся здесь автоматически.</small>}</div><div className="setup-group side-group"><div className="section-label">YOUR COLOR</div><div className="choice-row"><button className={!randomSide&&side==='w'?'choice active':'choice'} onClick={()=>{setRandomSide(false);setSide('w');setOrientationOverride(null)}}><span className="side-piece"><PieceIcon color="w" type="k"/></span> WHITE</button><button className={!randomSide&&side==='b'?'choice active':'choice'} onClick={()=>{setRandomSide(false);setSide('b');setOrientationOverride(null)}}><span className="side-piece"><PieceIcon color="b" type="k"/></span> BLACK</button>{mode==='bot'&&<button className={randomSide?'choice active':'choice'} onClick={()=>setRandomSide(true)}><span className="side-piece random-side-icon">?</span> RANDOM</button>}</div></div><div className="flow-bottom"><span>03 / READY TO PLAY</span><button className="primary-cta" onClick={startGame}>НАЧАТЬ ПАРТИЮ <Play size={16} fill="currentColor"/></button></div></section></main>;
 if(page==='result')return <main className="app-shell"><Header back/><section className="result-screen"><div className="result-emblem">{winner==='Ничья'?'½':winner?.includes('Белые')?'♔':'♚'}</div><div className="eyebrow">MATCH COMPLETE / #CC-001</div><h2>{winner==='Ничья'?'НИЧЬЯ':winner?.toUpperCase()}</h2><p>{winner==='Ничья'?'На этот раз силы равны.':'Хорошая партия. Но следующая может быть твоей.'}</p>{analysis.length>0&&<div className="result-stats"><div className="result-accuracy"><b>ACCURACY</b><span><strong>{accuracyFor('w')}</strong><small>БЕЛЫЕ</small></span><span><strong>{accuracyFor('b')}</strong><small>ЧЁРНЫЕ</small></span></div><table className="quality-table"><thead><tr><th>ТИП ХОДА</th><th>БЕЛЫЕ</th><th>ЧЁРНЫЕ</th></tr></thead><tbody>{qualityCounts.map(row=><tr key={row.key}><td><i className={'table-quality '+row.key}>{MOVE_QUALITY[row.key].symbol}</i>{row.label}</td><td>{row.white}</td><td>{row.black}</td></tr>)}</tbody></table></div>}<div className="result-actions"><button className="primary-cta" onClick={startGame}><RotateCcw size={17}/> ЕЩЁ ПАРТИЯ</button><button className="secondary-cta" onClick={backHome}><Home size={17}/> В ГЛАВНОЕ МЕНЮ</button><button className="secondary-cta" onClick={()=>{setPage('game');setTab('info')}}><Brain size={17}/> АНАЛИЗ ПАРТИИ</button></div>{analysis.length>0&&<div className="result-analysis">{analysis.map((a,i)=>a&&<button key={i} className={'analysis-item '+a.key} onClick={()=>{setReviewIndex(i+1);setPage('game')}}><small>{i+1}.</small><b>{a.san}</b><span>{a.label}</span></button>)}</div>}{!analysis.length&&<button className="analysis-run result-analyze" onClick={async()=>{await runAnalysis()}} disabled={analyzing||!history.length}>{analyzing?'АНАЛИЗИРУЮ…':'АНАЛИЗИРОВАТЬ ПАРТИЮ'}</button>}</section></main>;
 return <main className="app-shell game-shell"><header className="game-topbar"><button className="brand" onClick={backHome}><span className="brand-mark">♞</span><span>CHESS<span className="brand-accent">CHAOS</span></span></button><div className="game-top-actions"><span className="match-tag">MATCH / #CC-001</span><button className="head-icon" onClick={()=>setOrientationOverride(v=>!(v??(mode==='bot'?side==='b':flipped)))} aria-label="Перевернуть доску"><ArrowLeftRight/></button><button className="head-icon" onClick={()=>setRestartConfirm(true)} aria-label="Новая партия"><RotateCcw/></button><button className="head-icon exit-icon" onClick={backHome} aria-label="В меню"><Home/></button></div><AuthControls onOpenAdmin={()=>setPage('admin')}/></header><section className="game-screen"><div className="game-opponent"><span className="player-piece"><PieceIcon color="b" type={mode==='local'?'k':'n'} size="28px"/></span><span><b>{mode==='local'?'BLACK PLAYER':engine==='stockfish'?'STOCKFISH 19':engine==='fairy'?'FAIRY STOCKFISH':'CHAOS AI'}</b><small>{mode==='local'?'Локальная дуэль':engine==='stockfish'?'Stockfish · depth '+[4,5,6,7,8,10,12,14,16,18][Math.max(0,Math.min(9,Number(level)-1))]:engine==='fairy'?'Fairy-Stockfish · WASM':'10 уровней · Alpha-beta search'}</small></span><span className="ply-count">{history.filter(x=>x.color==='w').length} <small>PLY</small></span></div><div className="board-holder"><div className="board-frame"><div className="board">{ranks.map((rank,ri)=><React.Fragment key={rank}>{files.map((file,fi)=>{const sq=file+rank,p=shownGame.get(sq),light=(ri+fi)%2===0,isLast=last&&(last.from===sq||last.to===sq),isKing=p?.type==='k'&&p.color===shownGame.turn()&&shownGame.isCheck();return <button key={sq} className={['square',light?'light':'dark',isLast?'last':'',selected===sq?'selected':'',legal.includes(sq)?'legal':'',premove?.from===sq?'premove-source':'',premove?.to===sq?'premove-target':'',isKing?(isMatedKing?'checkmated':'in-check'):'',celebration&&celebration.to===sq?'special-'+celebration.key:''].join(' ')} onClick={()=>squareClick(sq)}>{fi===0&&<span className="coord rank">{rank}</span>}{ri===7&&<span className="coord file">{file}</span>}{p&&!(animatingMove&&animatingMove.to===sq)&&<span className={'piece '+(p.color==='w'?'white-piece':'black-piece')}><PieceIcon color={p.color} type={p.type} size="86%"/></span>}{currentMoveQuality&&currentMoveQuality.to===sq&&p&&p.color===currentMoveQuality.color&&<span className={'move-quality '+currentMoveQuality.key}>{currentMoveQuality.symbol}</span>}{celebration&&celebration.to===sq&&<span className={'special-square-symbol '+celebration.key}>{celebration.symbol}</span>}{legal.includes(sq)&&<span className={p?'capture-ring':'move-dot'}/>}</button>})}</React.Fragment>)}</div>{animatingMove&&<div key={animatingMove.from+animatingMove.to+history.length} className={'moving-piece '+(animatingMove.color==='w'?'white-piece':'black-piece')} style={{left:animatingMove.left+'%',top:animatingMove.top+'%','--dx':animatingMove.dx+'%','--dy':animatingMove.dy+'%'}} ><PieceIcon color={animatingMove.color} type={animatingMove.piece} size="100%"/></div>}{celebration&&<div key={celebration.id} className={'move-ceremony '+celebration.key}><span className="ceremony-pill">{celebration.label}</span><span className="ceremony-badge">{celebration.symbol}</span></div>}</div></div><div className="game-opponent self"><span className="player-piece own"><PieceIcon color={mode==='local'||side==='w'?'w':'b'} type="k" size="28px"/></span><span><b>{mode==='local'?'WHITE PLAYER':'YOU · '+(side==='w'?'WHITE':'BLACK')}</b><small>{mode==='local'?'Белые':'Ваши фигуры'}</small></span><span className="ply-count">{history.filter(x=>x.color==='b').length} <small>PLY</small></span></div><div className={'game-status '+(shownGame.isCheck()?'checking':'')}><span className="status-led"/><b>{status}</b>{thinking&&<span className="thinking-label">THINKING</span>}{premove&&<span className="premove-label">ПРЕДХОД {premove.from.toUpperCase()} → {premove.to.toUpperCase()}</span>}{engine==='stockfish'&&stockfishEval&&<span className="stockfish-eval" title="Оценка Stockfish с точки зрения белых">SF {stockfishEval.text} · D{stockfishEval.depth}</span>}<span className="turn-label">{shownGame.turn()==='w'?'WHITE':'BLACK'} TO MOVE</span></div>{over&&!reviewing&&<button className="endgame-button" onClick={()=>setPage('result')}>ПОКАЗАТЬ ИТОГИ <ChevronRight size={16}/></button>}<div className="game-controls"><button className="review-control undo-control" onClick={undoMove} disabled={!history.length||reviewing||thinking} aria-label="Отменить ход"><RotateCcw size={15}/><span>ОТМЕНА</span></button><button className="review-control review-step" onClick={()=>stepReview(-1)} disabled={history.length===0||reviewIndex===0} aria-label="Предыдущий ход"><ArrowLeft size={15}/><span>НАЗАД</span></button><span className="review-position">{reviewing?reviewIndex:history.length} / {history.length}</span><button className="review-control review-step" onClick={()=>stepReview(1)} disabled={!reviewing} aria-label="Следующий ход"><span>ВПЕРЁД</span><ArrowRight size={15}/></button></div><div className="game-lower"><div className="lower-tabs"><button className={tab==='moves'?'active':''} onClick={()=>setTab('moves')}>ХОДЫ <span>{history.length}</span></button><button className={tab==='info'?'active':''} onClick={()=>setTab('info')}>АНАЛИЗ</button><button className={tab==='settings'?'active':''} onClick={()=>setTab('settings')}><Settings size={12}/> НАСТРОЙКИ</button><button className="lower-action" onClick={copyPgn} disabled={!history.length} title="Скопировать партию в формате PGN"><ClipboardCopy size={14}/> PGN</button><button className="lower-action" onClick={()=>setRestartConfirm(true)}><RotateCcw size={14}/> ЗАНОВО</button></div>{tab==='moves'?<div className="moves-strip" ref={movesStripRef}>{history.length===0?<span className="moves-empty">Первый ход за тобой.</span>:history.map((m,i)=><button className={'move-chip '+(reviewIndex===i+1?'reviewed':'')} key={i} onClick={()=>setReviewIndex(i+1)}><small>{Math.floor(i/2)+1}{i%2?'…':'.'}</small>{analysis[i]&&<b className={'chip-quality '+analysis[i].key}>{analysis[i].symbol}</b>}{m.san}</button>)}</div>:tab==='info'?<div className="analysis-panel">{!analysis.length?<><span>{analysisError||'Stockfish оценивает каждый ход, а база Lichess отмечает продолжения, совпадающие с известной теорией.'}</span><button className="analysis-run" onClick={runAnalysis} disabled={analyzing||moveAnalysisBusy||!history.length}>{analyzing?'АНАЛИЗИРУЮ…':'АНАЛИЗИРОВАТЬ ПАРТИЮ'}</button></>:<div className="analysis-results">{analysis.map((a,i)=>a&&<button key={i} className={'analysis-item '+a.key} onClick={()=>setReviewIndex(i+1)}><small>{i+1}.</small><b>{a.symbol} {a.san}</b><span>{a.label}</span><em>{a.key==='book'?'BOOK':a.loss+' cp'}</em></button>)}</div>}</div>:<div className="settings-panel"><div className="live-setting"><span><b>АНАЛИЗ ВО ВРЕМЯ ПАРТИИ</b><small>Проверять каждый ход сразу после его совершения с помощью Stockfish и дебютной базы.</small></span><button className={'setting-switch '+(liveAnalysis?'enabled':'')} onClick={()=>{const enabled=!liveAnalysis;setLiveAnalysis(enabled);if(enabled&&history.length)runAnalysis()}} aria-label="Включить анализ во время партии" aria-pressed={liveAnalysis}><i/></button></div><div className="setting-status">{liveAnalysis?(moveAnalysisBusy||analyzing?'АНАЛИЗ АКТИВЕН · РАСЧЁТ…':'АНАЛИЗ АКТИВЕН'):'АНАЛИЗ ВЫКЛЮЧЕН'} <span>{openingName||'Дебют пока не определён'}</span></div><div className="quality-legend">{[['blunder','??','Зевок'],['inaccuracy','!?','Неточность'],['mistake','?','Ошибка'],['book','🕮︎','Теоретический'],['only','➜','Единственный возможный'],['good','✓','Хороший'],['best','★','Лучший'],['great','!','Замечательный'],['brilliant','!!','Бриллиантовый']].map(([key,symbol,label])=><div className={'legend-item '+key} key={key}><b>{symbol}</b><span>{label}</span></div>)}</div><div className="opening-credit">Дебютная база: <a href="https://github.com/lichess-org/chess-openings" target="_blank" rel="noreferrer">Lichess Chess Openings</a> · CC0</div></div>}</div>{restartConfirm&&<div className="restart-backdrop" role="dialog" aria-modal="true" aria-labelledby="restart-title"><div className="restart-dialog"><span className="eyebrow">CHESS CHAOS / CONFIRM</span><h2 id="restart-title">Начать заново?</h2><p>Текущая партия, история ходов и анализ будут сброшены.</p><div className="restart-actions"><button onClick={()=>setRestartConfirm(false)}>ОСТАТЬСЯ</button><button className="confirm" onClick={()=>{setRestartConfirm(false);reset()}}>ДА, ЗАНОВО</button></div></div></div>}{promotion&&<div className="promotion-backdrop"><div className="promotion-dialog"><div className="promotion-title">ПРЕВРАЩЕНИЕ ПЕШКИ</div><p>Выбери фигуру для превращения</p><div className="promotion-choices">{['q','r','b','n'].map(type=><button key={type} onClick={()=>makeMove(promotion.from,promotion.to,type)}><PieceIcon color={turn} type={type} size="34px"/><small>{{q:'Ферзь',r:'Ладья',b:'Слон',n:'Конь'}[type]}</small></button>)}</div></div></div>}</section></main>;
}
