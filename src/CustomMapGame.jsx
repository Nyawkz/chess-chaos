import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,RotateCcw,Home,ChevronRight} from 'lucide-react';
import PieceIcon from './PieceIcon.jsx';
import AuthControls from './AuthControls.jsx';

const VALUE={p:100,n:320,b:330,r:500,q:900,t:560,c:20000,k:20000};
const files=n=>Array.from({length:n},(_,i)=>{let v=i+1,s='';while(v){s=String.fromCharCode(97+(v-1)%26)+s;v=Math.floor((v-1)/26)}return s});
const square=(x,y,w)=>files(w)[x]+(y+1);
const coords=(s,w)=>[files(w).indexOf(s.replace(/[0-9]/g,'')),Number(s.match(/[0-9]+$/)?.[0])-1];
const clone=b=>Object.fromEntries(Object.entries(b).map(([s,p])=>[s,{...p,abilities:p.abilities?[...p.abilities]:undefined}]));
const inBounds=(x,y,w,h)=>x>=0&&x<w&&y>=0&&y<h;
function attacked(board,target,color,w,h,holes=[]){
 if(!target)return false;const [tx,ty]=coords(target,w);
 for(const [s,p] of Object.entries(board)){if(p.color!==color)continue;const [x,y]=coords(s,w),dx=tx-x,dy=ty-y,ax=Math.abs(dx),ay=Math.abs(dy);
  const types=p.type==='c'?['k',...(p.abilities||[])]:['p','n','b','r','q','k'].includes(p.type)?[p.type]:p.type==='t'?['k']:[];
  if(types.includes('p')&&ax===1&&dy===(color==='w'?1:-1))return true;
  if(types.includes('n')&&ax*ay===2)return true;
  if(types.includes('k')&&Math.max(ax,ay)===1)return true;
  const diagonal=ax===ay&&ax>0,straight=(dx===0)!==(dy===0);
  if((types.includes('b')&&diagonal)||(types.includes('r')&&straight)||(types.includes('q')&&(diagonal||straight))){
   let xx=x+Math.sign(dx),yy=y+Math.sign(dy),clear=true;
   while(xx!==tx||yy!==ty){const at=square(xx,yy,w);if(board[at]||holes.includes(at)){clear=false;break}xx+=Math.sign(dx);yy+=Math.sign(dy)}
   if(clear)return true;
  }
 }return false;
}
function pseudo(board,from,w,h,holes=[]){
 const p=board[from];if(!p)return[];const [x,y]=coords(from,w),out=[];
 const types=p.type==='c'?['k',...(p.abilities||[])]:['p','n','b','r','q','k'].includes(p.type)?[p.type]:p.type==='t'?['k']:[];
 const add=(xx,yy)=>{if(!inBounds(xx,yy,w,h))return false;const to=square(xx,yy,w);if(holes.includes(to))return false;const q=board[to];if(!q){out.push(to);return true}if(p.type!=='t'&&((q.color!==p.color&&q.type!=='k'&&q.type!=='c')||(p.type==='c'&&q.color===p.color&&q.type!=='k'&&q.type!=='c')))out.push(to);return false};
 if(types.includes('p')){const d=p.color==='w'?1:-1;if(inBounds(x,y+d,w,h)&&!holes.includes(square(x,y+d,w))&&!board[square(x,y+d,w)]){add(x,y+d);const start=p.color==='w'?1:h-2;if(y===start&&inBounds(x,y+2*d,w,h)&&!holes.includes(square(x,y+2*d,w))&&!board[square(x,y+2*d,w)])add(x,y+2*d)}
  for(const dx of [-1,1]){const xx=x+dx,yy=y+d;if(inBounds(xx,yy,w,h)){const to=square(xx,yy,w),q=board[to];if(q&&!holes.includes(to)&&q.color!==p.color&&q.type!=='k'&&q.type!=='c')out.push(to)}}}
 if(types.includes('n'))for(const [dx,dy] of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]])add(x+dx,y+dy);
 if(types.includes('k'))for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)if(dx||dy)add(x+dx,y+dy);
 const dirs=[];if(types.some(t=>'bq'.includes(t)))dirs.push([1,1],[1,-1],[-1,1],[-1,-1]);if(types.some(t=>'rq'.includes(t)))dirs.push([1,0],[-1,0],[0,1],[0,-1]);
 for(const [dx,dy] of dirs){let xx=x+dx,yy=y+dy;while(inBounds(xx,yy,w,h)){if(!add(xx,yy))break;xx+=dx;yy+=dy}}
 return [...new Set(out)];
}
function legalMoves(board,from,w,h,holes=[]){const p=board[from];if(!p)return[];const king=Object.entries(board).find(([,v])=>v.color===p.color&&(v.type==='k'||v.type==='c'))?.[0];
 return pseudo(board,from,w,h,holes).filter(to=>{const next=clone(board);next[to]={...p,...(p.type==='p'&&((p.color==='w'&&coords(to,w)[1]===h-1)||(p.color==='b'&&coords(to,w)[1]===0)?{type:'q'}:{}) )};delete next[from];return !king||!attacked(next,(p.type==='k'||p.type==='c')?to:king,p.color==='w'?'b':'w',w,h,holes)});
}
function allMoves(board,color,w,h,holes=[]){const out=[];for(const [from,p] of Object.entries(board))if(p.color===color)for(const to of legalMoves(board,from,w,h,holes))out.push({from,to,capture:!!board[to],piece:p.type});return out}
function apply(board,move,w,h){const next=clone(board),p=next[move.from],captured=next[move.to];delete next[move.from];const rank=coords(move.to,w)[1];
 const abilities=p.type==='c'&&captured?[...new Set([...(p.abilities||[]),captured.type,...(captured.abilities||[])].filter(t=>['p','n','b','r','q','t'].includes(t)))]:p.abilities;
 next[move.to]={...p,...(p.type==='p'&&((p.color==='w'&&rank===h-1)||(p.color==='b'&&rank===0)?{type:'q'}:{}) ),...(p.type==='c'?{abilities}:{})};return next;
}
function evaluate(board,color,w,h){let score=0;for(const [s,p] of Object.entries(board)){const [x,y]=coords(s,w),center=1-(Math.abs(x-(w-1)/2)/(Math.max(1,w/2))+Math.abs(y-(h-1)/2)/(Math.max(1,h/2)))/2;score+=(p.color===color?1:-1)*(VALUE[p.type]+(p.type==='p'?center*12:(p.type==='n'||p.type==='b'?center*22:0)))}return score}
function chooseAiMove(board,color,w,h,level,holes=[]){const moves=allMoves(board,color,w,h,holes);if(!moves.length)return null;const depth=[1,1,1,2,2,2,2,2,3,3][Math.max(0,Math.min(9,Number(level)-1))],deadline=Date.now()+[100,130,160,220,280,340,420,500,650,800][Math.max(0,Math.min(9,Number(level)-1))];moves.sort((a,b)=>(b.capture?VALUE[board[b.to]?.type]||100:0)-(a.capture?VALUE[board[a.to]?.type]||100:0));let best=moves[0],bestScore=-Infinity;
 const search=(pos,turn,d,alpha,beta)=>{if(Date.now()>deadline)throw Error('timeout');const next=allMoves(pos,turn,w,h,holes);if(!next.length){const king=Object.entries(pos).find(([,p])=>p.color===turn&&(p.type==='k'||p.type==='c'))?.[0];return king&&attacked(pos,king,turn==='w'?'b':'w',w,h,holes)?-50000-d*10:0}if(d===0)return evaluate(pos,color,w,h);next.sort((a,b)=>(b.capture?VALUE[pos[b.to]?.type]||100:0)-(a.capture?VALUE[pos[a.to]?.type]||100:0));const maximizing=turn===color;let value=maximizing?-Infinity:Infinity;for(const move of next.slice(0,36)){const score=search(apply(pos,move,w,h),turn==='w'?'b':'w',d-1,alpha,beta);if(maximizing){value=Math.max(value,score);alpha=Math.max(alpha,value)}else{value=Math.min(value,score);beta=Math.min(beta,value)}if(beta<=alpha)break}return value};
 for(const move of moves){try{const score=search(apply(board,move,w,h),color==='w'?'b':'w',depth-1,-Infinity,Infinity);if(score>bestScore){bestScore=score;best=move}}catch{break}}return best;
}
export default function CustomMapGame({map,mode='bot',side='w',level='5',engine='custom',onBack,onHome}){
 const w=map.width,h=map.height,holes=useMemo(()=>Array.isArray(map.holes)?map.holes:[],[map.holes]),fs=useMemo(()=>files(w),[w]),ranks=useMemo(()=>Array.from({length:h},(_,i)=>h-i),[h]);
 const [board,setBoard]=useState(()=>clone(map.board||{})),[turn,setTurn]=useState('w'),[selected,setSelected]=useState(null),[last,setLast]=useState(null),[thinking,setThinking]=useState(false),[history,setHistory]=useState([]),[flipped,setFlipped]=useState(mode==='bot'&&side==='b'),[engineError,setEngineError]=useState(''),[teleTarget,setTeleTarget]=useState(null),[teleCooldown,setTeleCooldown]=useState({w:0,b:0}),[animatingMove,setAnimatingMove]=useState(null);
 const timer=useRef(null),animationTimer=useRef(null),filesView=flipped?[...fs].reverse():fs,ranksView=flipped?[...ranks].reverse():ranks;
 const kingAt=color=>Object.entries(board).find(([,p])=>p.color===color&&(p.type==='k'||p.type==='c'))?.[0];
 const legal=useMemo(()=>selected?legalMoves(board,selected,w,h,holes):[],[selected,board,w,h,holes]);
 const moves=useMemo(()=>allMoves(board,turn,w,h,holes),[board,turn,w,h,holes]);
 const check=useMemo(()=>{const king=kingAt(turn);return !!king&&attacked(board,king,turn==='w'?'b':'w',w,h,holes)},[board,turn,w,h,holes]);
 const teleSquare=Object.entries(board).find(([,p])=>p.color===turn&&(p.type==='t'||(p.type==='c'&&(p.abilities||[]).includes('t'))))?.[0];
 const inTeleRange=s=>{if(!teleSquare)return false;const [ax,ay]=coords(teleSquare,w),[bx,by]=coords(s,w);return Math.max(Math.abs(ax-bx),Math.abs(ay-by))<=2};
 const canTeleTarget=s=>!!board[s]&&board[s].type!=='k'&&board[s].type!=='c'&&inTeleRange(s);
 const hasTeleMove=useMemo(()=>{
  if(!teleSquare||(teleCooldown[turn]||0)>0)return false;
  const ownKing=kingAt(turn);
  for(const [from,piece] of Object.entries(board)){
   if(!inTeleRange(from)||piece.type==='k'||piece.type==='c')continue;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const to=square(x,y,w);if(board[to]||holes.includes(to)||!inTeleRange(to)||to===from)continue;
    const next=clone(board);delete next[from];next[to]=piece;
    const kingAfter=Object.entries(next).find(([,p])=>p.color===turn&&(p.type==='k'||p.type==='c'))?.[0];
    if(!ownKing||!attacked(next,kingAfter,turn==='w'?'b':'w',w,h,holes))return true;
   }
  }
  return false;
 },[board,turn,teleSquare,teleCooldown,w,h,holes]);
 const ended=moves.length===0&&!hasTeleMove,winner=ended?(check?(turn==='w'?'Чёрные победили':'Белые победили'):'Ничья'):null;
 const teleAvailable=!!teleSquare&&(teleCooldown[turn]||0)===0&&!thinking&&!ended&&(mode!=='bot'||turn===side);
 const animate=(move,piece)=>{const from=coords(move.from,w),to=coords(move.to,w),fx=filesView.indexOf(fs[from[0]]),fy=ranksView.indexOf(from[1]+1),tx=filesView.indexOf(fs[to[0]]),ty=ranksView.indexOf(to[1]+1);setAnimatingMove({piece:{...piece},left:fx/w*100,top:fy/h*100,toLeft:tx/w*100,toTop:ty/h*100});clearTimeout(animationTimer.current);animationTimer.current=setTimeout(()=>setAnimatingMove(null),300)};
 const finishMove=(next,move,oldBoard,oldTurn,oldCooldown)=>{const piece=oldBoard[move.from];animate(move,piece);setHistory(v=>[...v,{board:oldBoard,turn:oldTurn,teleCooldown:oldCooldown}]);setBoard(next);setLast(move);setTeleCooldown(v=>({...v,[oldTurn]:Math.max(0,(v[oldTurn]||0)-1)}));setTurn(oldTurn==='w'?'b':'w');setSelected(null);setTeleMode(false);setTeleTarget(null)};
 useEffect(()=>{if(mode!=='bot'||turn===side||ended)return;setThinking(true);timer.current=window.setTimeout(()=>{let move=null;try{if(engine!=='custom'&&Object.values(board).some(p=>p.type==='c'||p.type==='t'))throw new Error('Для карт с особыми фигурами используется Chaos AI.');move=chooseAiMove(board,turn,w,h,level,holes);setEngineError('')}catch(error){setEngineError(error.message||'Ошибка ИИ');move=chooseAiMove(board,turn,w,h,level,holes)}if(move)finishMove(apply(board,move,w,h),move,board,turn,teleCooldown);setThinking(false)},220);return()=>clearTimeout(timer.current)},[board,turn,mode,side,ended,w,h,level,engine,holes]);
 useEffect(()=>()=>{clearTimeout(timer.current);clearTimeout(animationTimer.current)},[]);
 const play=(from,to)=>{if(thinking||ended)return;const nextMoves=legalMoves(board,from,w,h,holes);if(!nextMoves.includes(to))return;const move={from,to},next=apply(board,move,w,h);finishMove(next,move,board,turn,teleCooldown)};
 const click=s=>{
  if(thinking||ended||(mode==='bot'&&turn!==side)||holes.includes(s))return;
  if(teleTarget){
   if(s===teleTarget){setTeleTarget(null);setSelected(s);return}
   if(!board[s]&&inTeleRange(s)){
    const next=clone(board),piece=next[teleTarget];delete next[teleTarget];next[s]=piece;
    const ownKing=kingAt(turn),ownKingAfter=Object.entries(next).find(([,p])=>p.color===turn&&(p.type==='k'||p.type==='c'))?.[0];
    if(!ownKing||!attacked(next,ownKingAfter,turn==='w'?'b':'w',w,h,holes)){
     animate({from:teleTarget,to:s},piece);
     setHistory(v=>[...v,{board,turn,teleCooldown}]);setBoard(next);setLast({from:teleTarget,to:s});
     setTeleCooldown(v=>({...v,[turn]:2}));setTurn(turn==='w'?'b':'w');setSelected(null);
    }
    setTeleTarget(null);return;
   }
   if(canTeleTarget(s)){setTeleTarget(s);setSelected(null);return}
   setTeleTarget(null);
  }
  if(teleAvailable&&canTeleTarget(s)){setTeleTarget(s);setSelected(null);return}
  if(selected&&legal.includes(s)){play(selected,s);return}
  if(board[s]?.color===turn)setSelected(s);else setSelected(null);
 };
 const undo=()=>{if(!history.length||thinking)return;const steps=mode==='bot'&&history.length>=2?2:1,entry=history[history.length-steps];setBoard(entry.board);setTurn(entry.turn);setTeleCooldown(entry.teleCooldown||{w:0,b:0});setHistory(v=>v.slice(0,-steps));setSelected(null);setTeleMode(false);setTeleTarget(null);setLast(null);setAnimatingMove(null)};
 const reset=()=>{clearTimeout(timer.current);setBoard(clone(map.board||{}));setTurn('w');setSelected(null);setLast(null);setThinking(false);setHistory([]);setTeleCooldown({w:0,b:0});setTeleMode(false);setTeleTarget(null);setAnimatingMove(null)};
 const status=winner||(thinking?(engine==='fairy'?'Fairy-Stockfish думает…':engine==='stockfish'?'Stockfish думает…':'Chaos AI думает…'):(engineError|| (check?'Шах — король под атакой':turn==='w'?'Ход белых':'Ход чёрных')));
 return <main className="app-shell custom-game-shell"><header className="custom-game-topbar"><button onClick={onBack}><ArrowLeft size={16}/> НАСТРОЙКИ</button><div>CHESS<span>CHAOS</span><i>/ {map.name||'CUSTOM MAP'}</i></div><button onClick={onHome}><Home size={15}/></button><AuthControls/></header><section className="custom-game-content"><div className="custom-game-heading"><span>ПОЛЬЗОВАТЕЛЬСКАЯ КАРТА · {w} × {h}</span><h1>{map.name||'Своя карта'}</h1><p>{mode==='bot'?'Партия против Chaos AI':'Локальная партия на одном устройстве'}</p></div><div className="custom-board-frame"><div className="custom-board" style={{'--custom-cols':w,'--custom-rows':h,aspectRatio:w+'/'+h}}>{ranksView.map((rank,ri)=><React.Fragment key={rank}>{filesView.map((file,fi)=>{const s=file+rank,p=board[s],light=(ri+fi)%2===0;if(holes.includes(s))return <div key={s} className="custom-square hole" aria-hidden="true"/>;return <button key={s} className={'custom-square '+(light?'light':'dark')+(selected===s?' selected':'')+(last&&(last.from===s||last.to===s)?' last':'')+(check&&(p?.type==='k'||p?.type==='c')&&p.color===turn?' check':'')+(teleAvailable&&!teleTarget&&canTeleTarget(s)?' tele-piece-target':'')+(teleTarget===s?' tele-piece-selected':'')+(teleTarget&&!p&&inTeleRange(s)?' tele-destination-cell':'')} onClick={()=>click(s)}>{(fi===0||w>10&&fi%2===0)&&<small className="custom-rank">{rank}</small>}{(ri===ranksView.length-1||h>10&&ri%2===0)&&<small className="custom-file">{file}</small>}{teleAvailable&&!teleTarget&&canTeleTarget(s)&&<i className="tele-target"/>}{teleTarget&&!p&&inTeleRange(s)&&<i className="tele-destination"/>}{p&&!(animatingMove&&animatingMove.to===s)&&<span className={'custom-piece '+(p.color==='w'?'white':'black')}><PieceIcon color={p.color} type={p.type} size="86%"/></span>}{legal.includes(s)&&<i className={p?'capture':'dot'}/ >}</button>})}</React.Fragment>)}{animatingMove&&<div key={animatingMove.left+','+animatingMove.top+','+animatingMove.toLeft+','+animatingMove.toTop} className={'custom-moving-piece '+(animatingMove.piece.color==='w'?'white':'black')} style={{left:animatingMove.left+'%',top:animatingMove.top+'%',width:(100/w)+'%',height:(100/h)+'%','--to-left':animatingMove.toLeft+'%','--to-top':animatingMove.toTop+'%'}}><PieceIcon color={animatingMove.piece.color} type={animatingMove.piece.type} size="86%"/></div>}</div></div><div className="custom-game-status"><i/><b>{status}</b><span>{turn==='w'?'WHITE':'BLACK'} TO MOVE</span></div><div className="custom-game-actions"><button onClick={undo} disabled={!history.length||thinking}><RotateCcw size={15}/> ОТМЕНИТЬ ХОД</button><button onClick={()=>setFlipped(v=>!v)}>ПЕРЕВЕРНУТЬ</button><button onClick={reset}><RotateCcw size={15}/> ЗАНОВО</button></div>{teleSquare&&<div className="custom-tele-status">{teleCooldown[turn]>0?'ТЕЛЕКИНЕЗ · ПЕРЕЗАРЯДКА '+teleCooldown[turn]+'/2':teleAvailable?'ТЕЛЕКИНЕЗ · ДОСТУПЕН':'ТЕЛЕКИНЕЗ · НЕДОСТУПЕН'}</div>}{teleTarget&&<div className="custom-tele-status">Выбрана фигура: {teleTarget}. Выбери пустую голубую клетку.</div>}{ended&&<div className="custom-result"><b>{winner}</b><button onClick={reset}>НОВАЯ ПАРТИЯ <ChevronRight size={15}/></button></div>}<div className="custom-game-foot"><span>{history.length} ПОЛУХОДОВ</span><span>{Object.keys(board).length} ФИГУР · {holes.length} ДЫР</span><span>{mode==='bot'?'CHAOS AI':'LOCAL MATCH'}</span></div></section></main>;
}
