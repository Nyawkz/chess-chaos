import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Chess} from 'chess.js';
import {ArrowLeft,ArrowRight,ArrowLeftRight,Brain,Crown,Users,Zap,RotateCcw,Flag,Settings,Volume2,VolumeX,ChevronRight,Home,Play,Check,Download} from 'lucide-react';

const glyph={w:{k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'},b:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}};
const newGame=()=>new Chess();
const LEVELS=[['1','Beginner','Самый мягкий'],['2','Casual','Для разминки'],['3','Club','Первые комбинации'],['4','Tactician','Тактика важнее'],['5','Challenger','Равный бой'],['6','Expert','Сильный соперник'],['7','Master','Точные решения'],['8','Candidate','Очень сложно'],['9','Grandmaster','Почти максимум'],['10','Maximum','Полная сила']].map(([id,name,desc])=>({id,name,desc}));
const PIECE_VALUE={p:100,n:320,b:335,r:500,q:900,k:0};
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
export default function App(){
 const [page,setPage]=useState('home'),[mode,setMode]=useState('bot'),[engine,setEngine]=useState('custom'),[level,setLevel]=useState('5'),[side,setSide]=useState('w'); const [analysis,setAnalysis]=useState([]),[analyzing,setAnalyzing]=useState(false),[analysisError,setAnalysisError]=useState(''),[updateReady,setUpdateReady]=useState(false); const waitingWorker=useRef(null);
 const [game,setGame]=useState(newGame),[history,setHistory]=useState([]),[timeline,setTimeline]=useState([newGame().fen()]),[reviewIndex,setReviewIndex]=useState(null),[selected,setSelected]=useState(null),[last,setLast]=useState(null),[thinking,setThinking]=useState(false),[tab,setTab]=useState('moves'),[flipped,setFlipped]=useState(false),[muted,setMuted]=useState(false),[installPrompt,setInstallPrompt]=useState(null),[engineStatus,setEngineStatus]=useState('idle'),[promotion,setPromotion]=useState(null),[animatingMove,setAnimatingMove]=useState(null),[engineError,setEngineError]=useState('');
 const worker=useRef(null); const animationTimer=useRef(null); const fen=game.fen(),turn=game.turn(),check=game.isCheck(),over=game.isGameOver(); const reviewing=reviewIndex!==null; const shownGame=useMemo(()=>reviewing?new Chess(timeline[reviewIndex]):game,[reviewing,reviewIndex,timeline,fen]);
 const winner=game.isCheckmate()?(turn==='w'?'Чёрные победили':'Белые победили'):game.isDraw()?'Ничья':null; const isMatedKing=shownGame.isCheckmate();
 const files=flipped?['h','g','f','e','d','c','b','a']:['a','b','c','d','e','f','g','h'];
 const ranks=flipped?[1,2,3,4,5,6,7,8]:[8,7,6,5,4,3,2,1];
 const legal=useMemo(()=>selected?game.moves({square:selected,verbose:true}).map(m=>m.to):[],[selected,fen]);
 useEffect(()=>{if(!('serviceWorker'in navigator))return;let reg;let dismissed=false;const check=async()=>{try{reg=await navigator.serviceWorker.register('/sw.js');if(reg.waiting&&navigator.serviceWorker.controller)setUpdateReady(true);reg.addEventListener('updatefound',()=>{const installing=reg.installing;if(!installing)return;installing.addEventListener('statechange',()=>{if(installing.state==='installed'&&navigator.serviceWorker.controller){waitingWorker.current=reg.waiting||installing;if(!dismissed)setUpdateReady(true)}})});reg.update().catch(()=>{});}catch{}};check();const onController=()=>window.location.reload();navigator.serviceWorker.addEventListener('controllerchange',onController);return()=>navigator.serviceWorker.removeEventListener('controllerchange',onController)},[]);
 useEffect(()=>{const h=e=>{e.preventDefault();setInstallPrompt(e)};window.addEventListener('beforeinstallprompt',h);return()=>window.removeEventListener('beforeinstallprompt',h)},[]);
 useEffect(()=>()=>worker.current?.terminate(),[]);
 
 function acceptUpdate(){const w=waitingWorker.current;if(w){w.postMessage({type:'SKIP_WAITING'});setUpdateReady(false)}}
 function reset(){worker.current?.terminate();worker.current=null;clearTimeout(animationTimer.current);const fresh=newGame();setGame(fresh);setHistory([]);setTimeline([fresh.fen()]);setAnalysis([]);setAnalysisError('');setAnalyzing(false);setReviewIndex(null);setSelected(null);setLast(null);setThinking(false);setEngineStatus('idle');setEngineError('');setPromotion(null);setAnimatingMove(null);setTab('moves')}
 function startGame(){reset();setFlipped(side==='b');setPage('game');if(mode==='bot'&&side==='b'){setThinking(true);window.setTimeout(()=>botMove(newGame()),350)}}
 function record(next,m,before=game){const p=before.get(m.from);const fromCol=files.indexOf(m.from[0]),fromRow=ranks.indexOf(Number(m.from[1])),toCol=files.indexOf(m.to[0]),toRow=ranks.indexOf(Number(m.to[1]));setAnimatingMove({piece:glyph[p.color][p.type],color:p.color,from:m.from,to:m.to,left:fromCol*12.5,top:fromRow*12.5,dx:(toCol-fromCol)*100,dy:(toRow-fromRow)*100});clearTimeout(animationTimer.current);animationTimer.current=setTimeout(()=>setAnimatingMove(null),260);setGame(next);setTimeline(t=>[...t,next.fen()]);setReviewIndex(null);setLast({from:m.from,to:m.to});setHistory(h=>[...h,{san:m.san,color:m.color,uci:m.from+m.to+(m.promotion||''),beforeFen:before.fen(),afterFen:next.fen(),from:m.from,to:m.to,promotion:m.promotion||null}]);setAnalysis([]);setSelected(null)}
 function botMove(position){fallbackMove(position)}
 function fallbackMove(position){const next=new Chess(position.fen()),m=chooseMove(next,level);if(m){const played=next.move(m);record(next,played,position)}setThinking(false)}
 function makeMove(from,to,promotionChoice){if(thinking||over)return;const candidates=game.moves({square:from,verbose:true}).filter(m=>m.to===to);if(!candidates.length)return;const needsPromotion=candidates.some(m=>m.promotion);if(needsPromotion&&!promotionChoice){setPromotion({from,to});return}const next=new Chess(game.fen());try{const m=next.move({from,to,...(needsPromotion?{promotion:promotionChoice||'q'}:{})});if(!m)return;record(next,m,game);setPromotion(null);if(mode==='bot'&&next.turn()!==side&&!next.isGameOver()){setThinking(true);window.setTimeout(()=>botMove(next),280)}}catch{}}
 function undoMove(){if(reviewing||!history.length)return;worker.current?.terminate();worker.current=null;clearTimeout(animationTimer.current);setThinking(false);setEngineError('');const plies=mode==='bot'&&history.length>=2?2:1;const target=Math.max(0,history.length-plies);const restored=new Chess(timeline[target]);setGame(restored);setHistory(h=>h.slice(0,target));setAnalysis([]);setTimeline(t=>t.slice(0,target+1));setReviewIndex(null);setSelected(null);setPromotion(null);setAnimatingMove(null);const prev=target>0?new Chess(timeline[target-1]).history({verbose:true}).slice(-1)[0]:null;setLast(prev?{from:prev.from,to:prev.to}:null);setPage('game')}
 function stepReview(delta){const current=reviewIndex===null?history.length:reviewIndex;const next=Math.max(0,Math.min(history.length,current+delta));setReviewIndex(next===history.length?null:next);setSelected(null)}
 function squareClick(sq){if(reviewing||thinking||over||promotion)return;if(selected&&legal.includes(sq)){makeMove(selected,sq);return}const p=game.get(sq);if(p&&p.color===turn&&(mode==='local'||turn===side))setSelected(sq);else setSelected(null)}
 const status=reviewing?'ПРОСМОТР ПАРТИИ · '+(reviewIndex===0?'НАЧАЛО':reviewIndex+' ПОЛУХОДОВ'):winner||(engineError|| (check?'Шах — король под атакой':thinking?'Соперник думает…':mode==='local'?(turn==='w'?'Ход белых':'Ход чёрных'):turn===side?'Ваш ход':'Ход соперника'));
 async function runAnalysis(){
  if(!history.length||analyzing)return;
  setAnalyzing(true);setAnalysisError('');setAnalysis([]);
  let w;
  try{
   w=new Worker('/stockfish-19-lite-single.js');
   worker.current=w;
   const results=[];
   await new Promise((resolve,reject)=>{
    let initialized=false,stage='init',idx=0,beforeScore=0,bestMove='',timer;
    const finish=()=>{clearTimeout(timer);w.terminate();worker.current=null;resolve()};
    const fail=msg=>{clearTimeout(timer);w.terminate();worker.current=null;reject(new Error(msg))};
    const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>fail('Stockfish не ответил вовремя. Проверь доступность WASM-файла.'),12000)};
    const startBefore=()=>{if(idx>=history.length){finish();return}stage='before';beforeScore=0;bestMove='';w.postMessage('position fen '+history[idx].beforeFen);w.postMessage('go depth 11');arm()};
    w.onmessage=e=>{
     const line=String(e.data);
     if(line==='uciok'){w.postMessage('isready');arm();return}
     if(line==='readyok'&&!initialized){initialized=true;startBefore();return}
     const sm=line.match(/score (cp|mate) (-?\d+)/);
     if(sm){let cp=sm[1]==='mate'?(Number(sm[2])>0?100000:-100000):Number(sm[2]);if(stage==='before')beforeScore=cp;else if(stage==='after'){const moverScore=-cp;const loss=Math.max(0,beforeScore-moverScore);const legal=new Chess(history[idx].beforeFen).moves().length;let label='Хороший',key='good';if(legal===1){label='Единственный';key='only'}else if(loss<=8){label='Лучший';key='best'}else if(loss<=25){label='Отличный';key='great'}else if(loss<=55){label='Хороший';key='good'}else if(loss<=100){label='Неточность';key='inaccuracy'}else if(loss<=220){label='Ошибка';key='mistake'}else{label='Зевок';key='blunder'};if(beforeScore>250&&moverScore<100){label='Упущение';key='missed'};if(history[idx].uci===bestMove&&key!=='only'){label='Лучший';key='best'};results[idx]={san:history[idx].san,color:history[idx].color,loss,label,key,bestMove,evalBefore:beforeScore,evalAfter:moverScore};setAnalysis([...results]);}}
     if(line.startsWith('bestmove')){
      if(stage==='before'){bestMove=line.split(' ')[1]||'';stage='after';w.postMessage('position fen '+history[idx].afterFen);w.postMessage('go depth 11');arm()}
      else if(stage==='after'){idx++;startBefore()}
     }
    };
    w.onerror=()=>fail('Не удалось загрузить Stockfish. Проверь файлы /stockfish-19-lite-single.js и /stockfish-19-lite-single.wasm.');
    w.onmessageerror=()=>fail('Stockfish вернул некорректное сообщение.');
    w.postMessage('uci');arm();
   });
  }catch(e){setAnalysisError(e.message||'Ошибка анализа.');}
  finally{setAnalyzing(false)}
 }
 async function install(){if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;setInstallPrompt(null)}
 function backHome(){worker.current?.terminate();worker.current=null;setThinking(false);setPage('home')}
 const Header=({back=false})=><header className="topbar">{updateReady&&<div className="update-banner"><span>Доступно обновление Chess Chaos</span><button onClick={acceptUpdate}>ОБНОВИТЬ</button><button onClick={()=>setUpdateReady(false)} aria-label="Игнорировать обновление">ПОЗЖЕ</button></div>}<button className="brand" onClick={back?backHome:()=>setPage('home')}><span className="brand-mark">♞</span><span>CHESS<span className="brand-accent">CHAOS</span></span></button><div className="top-actions"><span className="live"><i/> ONLINE</span><button className="head-icon" onClick={()=>setMuted(v=>!v)} aria-label="Звук">{muted?<VolumeX/>:<Volume2/>}</button>{installPrompt&&<button className="install-btn" onClick={install}><Download size={15}/></button>}</div></header>;
 if(page==='home')return <main className="app-shell"><Header/><section className="home-screen"><div className="home-copy"><div className="eyebrow"><i/> THE NEXT MOVE IS YOURS</div><h1>PLAY YOUR<br/><em>OWN GAME.</em></h1><p>Одна доска. Бесконечные сценарии.<br/>Выбирай соперника. Меняй правила игры.</p><button className="primary-cta" onClick={()=>setPage('mode')}><Play size={17} fill="currentColor"/> НАЧАТЬ ИГРУ <ArrowRight size={17}/></button><div className="home-meta"><span>01 — CHOOSE YOUR RIVAL</span><span>EST. 2025</span></div></div><div className="home-visual"><div className="visual-orbit orbit-a"/><div className="visual-orbit orbit-b"/><div className="visual-glow"/><span className="big-knight">♞</span><span className="visual-star">✳</span><span className="visual-coordinate">E4 / ∞</span></div><div className="home-bottom"><span>THINK DIFFERENT. PLAY CHAOTIC.</span><span>CHESS, REIMAGINED <b>✳</b></span></div></section></main>;
 if(page==='mode')return <main className="app-shell"><Header back/><section className="flow-screen"><button className="back-link" onClick={()=>setPage('home')}><ArrowLeft size={16}/> ГЛАВНАЯ</button><div className="flow-heading"><div className="eyebrow">01 / GAME MODE</div><h2>Выбери своего<br/><em>соперника.</em></h2><p>Каждая партия — новая история.</p></div><div className="mode-options"><button className={'mode-option '+(mode==='bot'?'picked':'')} onClick={()=>setMode('bot')}><span className="option-symbol"><Brain/></span><span className="option-text"><b>ПРОТИВ КОМПЬЮТЕРА</b><small>Сразись с интеллектом. Выбери силу соперника.</small></span><ChevronRight/></button><button className={'mode-option '+(mode==='local'?'picked':'')} onClick={()=>setMode('local')}><span className="option-symbol"><Users/></span><span className="option-text"><b>ЛОКАЛЬНАЯ ИГРА</b><small>Два игрока. Одно устройство. Честная битва.</small></span><ChevronRight/></button></div><div className="flow-bottom"><span>02 / NEXT — GAME SETUP</span><button className="primary-cta" onClick={()=>setPage('setup')}>ПРОДОЛЖИТЬ <ArrowRight size={17}/></button></div></section></main>;
 if(page==='setup')return <main className="app-shell"><Header back/><section className="flow-screen setup-screen"><button className="back-link" onClick={()=>setPage('mode')}><ArrowLeft size={16}/> НАЗАД К РЕЖИМАМ</button><div className="flow-heading"><div className="eyebrow">02 / GAME SETUP</div><h2>Настрой<br/><em>партию.</em></h2><p>{mode==='local'?'Вы готовы к дуэли?':'Подбери соперника под свой темп.'}</p></div>{mode==='bot'&&<div className="setup-groups"><div className="setup-group"><div className="section-label">OPPONENT</div><div className="choice-row"><div className="choice active"><Zap/> CHAOS AI</div><div className="choice" aria-disabled="true"><Crown/> STOCKFISH · ANALYST</div></div><small className="analysis-note">Stockfish больше не играет. Он оценивает каждый ход после партии.</small></div><div className="setup-group"><div className="section-label">DIFFICULTY</div><div className="difficulty-row">{LEVELS.map((l,i)=><button key={l.id} className={level===l.id?'difficulty active':'difficulty'} onClick={()=>setLevel(l.id)}><small>0{i+1}</small><b>{l.name}</b><span>{l.desc}</span></button>)}</div></div></div>}<div className="setup-group side-group"><div className="section-label">YOUR COLOR</div><div className="choice-row"><button className={side==='w'?'choice active':'choice'} onClick={()=>setSide('w')}><span className="side-piece">♔</span> WHITE</button><button className={side==='b'?'choice active':'choice'} onClick={()=>setSide('b')}><span className="side-piece">♚</span> BLACK</button></div></div><div className="flow-bottom"><span>03 / READY TO PLAY</span><button className="primary-cta" onClick={startGame}>НАЧАТЬ ПАРТИЮ <Play size={16} fill="currentColor"/></button></div></section></main>;
 if(page==='result')return <main className="app-shell"><Header back/><section className="result-screen"><div className="result-emblem">{winner==='Ничья'?'½':winner?.includes('Белые')?'♔':'♚'}</div><div className="eyebrow">MATCH COMPLETE / #CC-001</div><h2>{winner==='Ничья'?'НИЧЬЯ':winner?.toUpperCase()}</h2><p>{winner==='Ничья'?'На этот раз силы равны.':'Хорошая партия. Но следующая может быть твоей.'}</p><div className="result-actions"><button className="primary-cta" onClick={startGame}><RotateCcw size={17}/> ЕЩЁ ПАРТИЯ</button><button className="secondary-cta" onClick={backHome}><Home size={17}/> В ГЛАВНОЕ МЕНЮ</button><button className="secondary-cta" onClick={()=>{setPage('game');setTab('info')}}><Brain size={17}/> АНАЛИЗ ПАРТИИ</button></div>{analysis.length>0&&<div className="result-analysis">{analysis.map((a,i)=><button key={i} className={'analysis-item '+a.key} onClick={()=>{setReviewIndex(i+1);setPage('game')}}><small>{i+1}.</small><b>{a.san}</b><span>{a.label}</span></button>)}</div>}{!analysis.length&&<button className="analysis-run result-analyze" onClick={async()=>{await runAnalysis()}} disabled={analyzing||!history.length}>{analyzing?'АНАЛИЗИРУЮ…':'АНАЛИЗИРОВАТЬ ПАРТИЮ'}</button>}</section></main>;
 return <main className="app-shell game-shell"><header className="game-topbar"><button className="brand" onClick={backHome}><span className="brand-mark">♞</span><span>CHESS<span className="brand-accent">CHAOS</span></span></button><div className="game-top-actions"><span className="match-tag">MATCH / #CC-001</span><button className="head-icon" onClick={()=>setFlipped(v=>!v)} aria-label="Перевернуть доску"><ArrowLeftRight/></button><button className="head-icon" onClick={reset} aria-label="Новая партия"><RotateCcw/></button><button className="head-icon exit-icon" onClick={backHome} aria-label="В меню"><Home/></button></div></header><section className="game-screen"><div className="game-opponent"><span className="player-piece">{mode==='local'?'♚':'♞'}</span><span><b>{mode==='local'?'BLACK PLAYER':'CHAOS AI'}</b><small>{mode==='local'?'Локальная дуэль':'10 уровней · Alpha-beta search'}</small></span><span className="ply-count">{history.filter(x=>x.color==='w').length} <small>PLY</small></span></div><div className="board-holder"><div className="board-frame"><div className="board">{ranks.map((rank,ri)=><React.Fragment key={rank}>{files.map((file,fi)=>{const sq=file+rank,p=shownGame.get(sq),light=(ri+fi)%2===0,isLast=last&&(last.from===sq||last.to===sq),isKing=p?.type==='k'&&p.color===shownGame.turn()&&shownGame.isCheck();return <button key={sq} className={['square',light?'light':'dark',isLast?'last':'',selected===sq?'selected':'',legal.includes(sq)?'legal':'',isKing?(isMatedKing?'checkmated':'in-check'):''].join(' ')} onClick={()=>squareClick(sq)}>{fi===0&&<span className="coord rank">{rank}</span>}{ri===7&&<span className="coord file">{file}</span>}{p&&!(animatingMove&&animatingMove.to===sq)&&<span className={'piece '+(p.color==='w'?'white-piece':'black-piece')}>{glyph[p.color][p.type]}</span>}{legal.includes(sq)&&<span className={p?'capture-ring':'move-dot'}/>}</button>})}</React.Fragment>)}</div>{animatingMove&&<div key={animatingMove.from+animatingMove.to+history.length} className={'moving-piece '+(animatingMove.color==='w'?'white-piece':'black-piece')} style={{left:animatingMove.left+'%',top:animatingMove.top+'%','--dx':animatingMove.dx+'%','--dy':animatingMove.dy+'%'}}>{animatingMove.piece}</div>}</div></div><div className="game-opponent self"><span className="player-piece own">{mode==='local'?'♔':side==='w'?'♔':'♚'}</span><span><b>{mode==='local'?'WHITE PLAYER':'YOU · '+(side==='w'?'WHITE':'BLACK')}</b><small>{mode==='local'?'Белые':'Ваши фигуры'}</small></span><span className="ply-count">{history.filter(x=>x.color==='b').length} <small>PLY</small></span></div><div className={'game-status '+(shownGame.isCheck()?'checking':'')}><span className="status-led"/><b>{status}</b>{thinking&&<span className="thinking-label">THINKING</span>}<span className="turn-label">{shownGame.turn()==='w'?'WHITE':'BLACK'} TO MOVE</span></div>{over&&!reviewing&&<button className="endgame-button" onClick={()=>setPage('result')}>ПОКАЗАТЬ ИТОГИ <ChevronRight size={16}/></button>}<div className="game-controls"><button className="review-control undo-control" onClick={undoMove} disabled={!history.length||reviewing||thinking} aria-label="Отменить ход"><RotateCcw size={15}/><span>ОТМЕНА</span></button><button className="review-control review-step" onClick={()=>stepReview(-1)} disabled={history.length===0||reviewIndex===0} aria-label="Предыдущий ход"><ArrowLeft size={15}/><span>НАЗАД</span></button><span className="review-position">{reviewing?reviewIndex:history.length} / {history.length}</span><button className="review-control review-step" onClick={()=>stepReview(1)} disabled={!reviewing} aria-label="Следующий ход"><span>ВПЕРЁД</span><ArrowRight size={15}/></button></div><div className="game-lower"><div className="lower-tabs"><button className={tab==='moves'?'active':''} onClick={()=>setTab('moves')}>ХОДЫ <span>{history.length}</span></button><button className={tab==='info'?'active':''} onClick={()=>setTab('info')}>АНАЛИЗ</button><button className="lower-action" onClick={reset}><RotateCcw size={14}/> ЗАНОВО</button></div>{tab==='moves'?<div className="moves-strip">{history.length===0?<span className="moves-empty">Первый ход за тобой.</span>:history.map((m,i)=><button className={'move-chip '+(reviewIndex===i+1?'reviewed':'')} key={i} onClick={()=>setReviewIndex(i+1)}><small>{Math.floor(i/2)+1}{i%2?'…':'.'}</small>{m.san}</button>)}</div>:<div className="analysis-panel">{!analysis.length?<><span>{analysisError||'Stockfish оценит каждый полуход: точность, ошибки и тактические решения. Теоретические варианты требуют отдельной базы дебютов.'}</span><button className="analysis-run" onClick={runAnalysis} disabled={analyzing||!history.length}>{analyzing?'АНАЛИЗИРУЮ…':'АНАЛИЗИРОВАТЬ ПАРТИЮ'}</button></>:<div className="analysis-results">{analysis.map((a,i)=><button key={i} className={'analysis-item '+a.key} onClick={()=>setReviewIndex(i+1)}><small>{i+1}.</small><b>{a.san}</b><span>{a.label}</span><em>{a.loss} cp</em></button>)}</div>}</div>}</div>{promotion&&<div className="promotion-backdrop"><div className="promotion-dialog"><div className="promotion-title">ПРЕВРАЩЕНИЕ ПЕШКИ</div><p>Выбери фигуру для превращения</p><div className="promotion-choices">{['q','r','b','n'].map(type=><button key={type} onClick={()=>makeMove(promotion.from,promotion.to,type)}>{glyph[turn][type]}<small>{{q:'Ферзь',r:'Ладья',b:'Слон',n:'Конь'}[type]}</small></button>)}</div></div></div>}</section></main>;
}
