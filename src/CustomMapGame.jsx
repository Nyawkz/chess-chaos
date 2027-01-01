import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,RotateCcw,RotateCw,Home,ChevronRight,ClipboardCopy} from 'lucide-react';
import PieceIcon from './PieceIcon.jsx';
import AuthControls from './AuthControls.jsx';
import { beamRaySquares, beamCornerSquares, fireBeam, beamCanFire, beamThreatensSquare } from './beamRules.js';
import { pawnMoves, pawnAttacksSquare } from './pawnRules.js';
import { checkerMoves, checkerCapturePaths, applyCheckerMove, checkerAttacksSquare, hasCheckerCapture } from './checkerRules.js';
import { identifyPieces, findFusionPair, chooseFallingSquare } from './customRules.js';
import { specialPieceMoves, assassinMoves, inheritCannibalAbilities, guardianAt, guardianCapture, guardianCheckerCapture, expireRevivedPieces, revivePiece, recordOpponentCaptures } from './specialPieceRules.js';
import { promotionChoices, promoteAdvancedPawn } from './advancedPawnRules.js';
import { canCaptureRoyalTarget } from './royalRules.js';
import { formatPgnLine } from './pgn.js';

function formatMove(move,board,w,h){
 const p=board[move.from],letters={p:'',u:'!',n:'N',b:'B',r:'R',q:'Q',k:'K',s:'C',a:'A',g:'G',z:'M',i:'S',t:'T',m:'V'};
 if(move.kind==='beam'){
  const [x,y]=coords(move.from,w),axis=move.dx?'s'+files(w)[x]+files(w).at(-1):'s'+(y+1)+h;
  return (p?.type==='c'?'CnV':'V')+axis;
 }
 if(move.kind==='fusion')return 'F'+move.from+'+'+move.mergeFrom+'='+move.to;
 if(!p)return move.to||'';
 if(move.kind==='tele'){
  const target=board[move.from],code=letters[target?.type]||'';
  return (board[move.teleFrom]?.type==='c'?'CnT':'T')+code+move.from.replace(/[0-9]/g,'')+move.to;
 }
 if(p.type==='c'){
  const ability=(p.abilities||[]).find(type=>letters[type])||'k';
  return 'Cn'+(letters[ability]||'K')+move.from.replace(/[0-9]/g,'')+move.to;
 }
 if(p.type==='a'||(p.type==='c'&&(p.abilities||[]).includes('a')))return (p.type==='c'?'CnA':'A')+move.from.replace(/[0-9]/g,'')+move.to;
 if(p.type==='p'||p.type==='u'){const capture=!!board[move.to]&&board[move.to].color!==p.color;const san=(capture?move.from.replace(/[0-9]/g,'')+'x':'')+move.to;const promotion=move.promotion?'='+({t:'T',m:'V',s:'C',a:'A',g:'G',z:'M',i:'S',q:'Q',r:'R',b:'B',n:'N'}[move.promotion]||move.promotion.toUpperCase()):'';return (p.type==='u'?'!':'')+san+promotion;}
 return (letters[p.type]??'')+move.to;
}

const VALUE={p:100,u:300,s:100,n:320,b:330,r:500,m:800,q:900,t:560,a:800,g:1000,z:1200,i:1800,c:20000,k:20000};
const files=n=>Array.from({length:n},(_,i)=>{let v=i+1,s='';while(v){s=String.fromCharCode(97+(v-1)%26)+s;v=Math.floor((v-1)/26)}return s});
const square=(x,y,w)=>files(w)[x]+(y+1);
const coords=(s,w)=>[files(w).indexOf(s.replace(/[0-9]/g,'')),Number(s.match(/[0-9]+$/)?.[0])-1];
const clone=board=>Object.fromEntries(Object.entries(board||{}).map(([square,piece])=>[square,{...piece,...(Array.isArray(piece.abilities)?{abilities:[...piece.abilities]}:{})}]));
const isTelePiece=piece=>piece?.type==='t'||(piece?.type==='c'&&(piece.abilities||[]).includes('t'));
const isBeamPiece=piece=>piece?.type==='m'||(piece?.type==='c'&&(piece.abilities||[]).includes('m'));

const inBounds=(x,y,w,h)=>x>=0&&x<w&&y>=0&&y<h;
function attacked(board,target,color,w,h,holes=[]){
 if(!target||board[target]?.type==='i')return false;const [tx,ty]=coords(target,w);
 for(const [s,p] of Object.entries(board)){if(p.color!==color)continue;if((p.type==='s'||(p.type==='c'&&(p.abilities||[]).includes('s')))&&checkerAttacksSquare(board,target,color,w,h,holes))return true;if(board[target]?.type==='i')return false;const [x,y]=coords(s,w),dx=tx-x,dy=ty-y,ax=Math.abs(dx),ay=Math.abs(dy);
  const types=p.type==='c'?['k',...(p.abilities||[]).map(t=>t==='m'?'r':t)]:['p','u','n','b','r','m','q','k'].includes(p.type)?[p.type==='u'?'p':p.type==='m'?'r':p.type]:p.type==='t'?['k']:p.type==='a'?(p.assassinNext==='r'?['r']:['b']):p.type==='g'?['r']:p.type==='z'?['q']:p.type==='i'?((p.snailCooldown??3)===0?['k']:[]):[];
  if((p.type==='a'||(p.type==='c'&&(p.abilities||[]).includes('a')))&&Math.max(ax,ay)>3)continue;
  if(p.type==='c'&&(p.abilities||[]).includes('a')){const assassinDirs=p.assassinNext==='r'?((dx===0)!==(dy===0)):ax===ay&&ax>0;if(assassinDirs&&Math.max(ax,ay)<=3){let xx=x+Math.sign(dx),yy=y+Math.sign(dy),clear=true;while(xx!==tx||yy!==ty){const at=square(xx,yy,w);if(board[at]||holes.includes(at)){clear=false;break}xx+=Math.sign(dx);yy+=Math.sign(dy)}if(clear)return true;}}
  if(types.includes('p')&&pawnAttacksSquare(s,target,p.color))return true;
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
function hasLegalCheckerCapture(board,color,w,h,holes=[]){const king=Object.entries(board).find(([,p])=>p.color===color&&(p.type==='k'||p.type==='c'))?.[0];for(const [from,piece] of Object.entries(board)){if(piece.color!==color||!(piece.type==='s'||(piece.type==='c'&&(piece.abilities||[]).includes('s'))))continue;const paths=checkerCapturePaths(board,from,w,h,holes);for(const to of new Set(paths.map(path=>path.to))){const result=applyCheckerMove(board,from,to,w,h,holes);const nextKing=Object.entries(result?.board||{}).find(([,p])=>p.color===color&&(p.type==='k'||p.type==='c'))?.[0];if(result&&(!nextKing||!attacked(result.board,nextKing,color==='w'?'b':'w',w,h,holes)))return true}}return false}
function pseudo(board,from,w,h,holes=[]){
 const p=board[from];if(!p)return[];if(p.type==='s')return checkerMoves(board,from,w,h,holes);if(['a','g','z','i'].includes(p.type))return specialPieceMoves(board,from,w,h,holes,p.assassinNext||'b',(p.snailCooldown??3)===0);const [x,y]=coords(from,w),out=[];
 if(p.type==='c'&&(p.abilities||[]).includes('a'))out.push(...assassinMoves(board,from,w,h,holes,p.assassinNext||'b'));
 if(p.type==='c'&&(p.abilities||[]).includes('s'))out.push(...checkerMoves(board,from,w,h,holes));
 const types=p.type==='c'?['k',...(p.abilities||[]).map(t=>t==='m'?'r':t)]:['p','u','n','b','r','m','q','k'].includes(p.type)?[p.type==='u'?'p':p.type==='m'?'r':p.type]:p.type==='t'?['k']:[];
 const add=(xx,yy)=>{if(!inBounds(xx,yy,w,h))return false;const to=square(xx,yy,w);if(holes.includes(to))return false;const q=board[to];if(!q){out.push(to);return true}if((q.color!==p.color&&q.type!=='k'&&q.type!=='c'&&q.type!=='i')||(p.type==='c'&&q.color===p.color&&q.type!=='k'&&q.type!=='c'&&q.type!=='i'))out.push(to);return false};
 if(types.includes('p'))out.push(...pawnMoves(board,from,w,h,holes));
 if(types.includes('n'))for(const [dx,dy] of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]])add(x+dx,y+dy);
 if(types.includes('k'))for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)if(dx||dy)add(x+dx,y+dy);
 const dirs=[];if(types.some(t=>'bq'.includes(t)))dirs.push([1,1],[1,-1],[-1,1],[-1,-1]);if(types.some(t=>'rq'.includes(t)))dirs.push([1,0],[-1,0],[0,1],[0,-1]);
 for(const [dx,dy] of dirs){let xx=x+dx,yy=y+dy;while(inBounds(xx,yy,w,h)){if(!add(xx,yy))break;xx+=dx;yy+=dy}}
 return [...new Set(out)];
}
function legalMoves(board,from,w,h,holes=[],shouldStop=null){const p=board[from];if(!p)return[];const king=Object.entries(board).find(([,v])=>v.color===p.color&&(v.type==='k'||v.type==='c'))?.[0],out=[];
 if(p.type==='s'||(p.type==='c'&&(p.abilities||[]).includes('s'))){const paths=checkerCapturePaths(board,from,w,h,holes);if(hasCheckerCapture(board,p.color,w,h,holes)&&!paths.length)return [];const checkerOptions=paths.length?[...new Set(paths.map(path=>path.to))]:checkerMoves(board,from,w,h,holes);const options=p.type==='s'?checkerOptions:[...new Set([...checkerOptions,...pseudo(board,from,w,h,holes)])];return options.filter(to=>{if(!canCaptureRoyalTarget(board,to))return false;const path=paths.find(v=>v.to===to);let next;if(path){const result=applyCheckerMove(board,from,to,w,h,holes);if(!result)return false;const guardian=guardianCheckerCapture(board,from,path.captures,w);next=guardian?.board||result.board;}else{const guard=guardianCapture(board,from,to,w);if(guard)next=guard.board;else{next=clone(board);next[to]={...p};delete next[from];}}return !king||!attacked(next,(p.type==='c'?to:king),p.color==='w'?'b':'w',w,h,holes)})}
 
 for(const to of pseudo(board,from,w,h,holes)){if(shouldStop?.())break;if(!canCaptureRoyalTarget(board,to))continue;if(p.type==='p'||p.type==='u'){const dy=coords(to,w)[1]-coords(from,w)[1],direction=p.color==='w'?1:-1;if(dy*direction<=0)continue;}let next=clone(board);const guardian=guardianCapture(board,from,to,w);if(guardian)next=guardian.board;else{next[to]={...p,...(p.type==='p'&&((p.color==='w'&&coords(to,w)[1]===h-1)||(p.color==='b'&&coords(to,w)[1]===0)?{type:'q'}:{}) )};delete next[from];}if(!king||!attacked(next,(p.type==='k'||p.type==='c')?to:king,p.color==='w'?'b':'w',w,h,holes))out.push(to)}return out;
}
function allMoves(board,color,w,h,holes=[],cooldown={w:0,b:0},rage=0,shouldStop=null){
 const out=[];
 for(const [from,p] of Object.entries(board)){if(shouldStop?.())break;if(p.color===color)for(const to of legalMoves(board,from,w,h,holes,shouldStop)){const path=(p.type==='s'||(p.type==='c'&&(p.abilities||[]).includes('s')))?checkerCapturePaths(board,from,w,h,holes).filter(v=>v.to===to).sort((a,b)=>b.captures.length-a.captures.length)[0]:null;const captureValue=path?path.captures.reduce((sum,s)=>sum+(VALUE[board[s]?.type]||100),0):0;const captureCount=path?.captures.length||((board[to]&&board[to].color!==color)?1:0);out.push({from,to,capture:!!board[to]||!!path,piece:p.type,captureValue,captureCount});}}
 if(rage>=5&&!hasLegalCheckerCapture(board,color,w,h,holes)){
  for(const [from,p] of Object.entries(board)){if(shouldStop?.())break;if(p.color===color&&isBeamPiece(p)){
   for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const ray=beamRaySquares(from,dx,dy,w,h);
    const targets=ray.filter(s=>board[s]&&board[s].type!=='k'&&board[s].type!=='c');
    if(!targets.length||targets.some(s=>board[s].color===color))continue;
    if(beamCanFire(board,from,dx,dy,w,h,color,holes))out.push({kind:'beam',from,dx,dy,piece:'m',capture:false});
   }
  }}
 }
 if((cooldown[color]||0)===0&&!hasLegalCheckerCapture(board,color,w,h,holes)) for(const [teleFrom] of Object.entries(board).filter(([,p])=>p.color===color&&(p.type==='t'||(p.type==='c'&&(p.abilities||[]).includes('t'))))){
  if(shouldStop?.())break;const [tx,ty]=coords(teleFrom,w);
  const range=s=>{const [x,y]=coords(s,w);return Math.max(Math.abs(x-tx),Math.abs(y-ty))<=2};
  for(const [from,piece] of Object.entries(board)){
   if(shouldStop?.())return out;if(!range(from)||piece.type==='k'||piece.type==='c'||from===teleFrom)continue;
   for(let y=Math.max(0,ty-2);y<=Math.min(h-1,ty+2);y++)for(let x=Math.max(0,tx-2);x<=Math.min(w-1,tx+2);x++){
    const to=square(x,y,w);if(to===from||board[to]||holes.includes(to))continue;
    const next=clone(board);delete next[from];next[to]=piece;
    const king=Object.entries(next).find(([,v])=>v.color===color&&(v.type==='k'||v.type==='c'))?.[0];
    if(!king||!attacked(next,king,color==='w'?'b':'w',w,h,holes))out.push({from,to,kind:'tele',teleFrom,piece:piece.type,capture:false});
   }
  }
 }
 return out;
}
function apply(board,move,w,h,holes=[]){if(move.kind==='beam')return fireBeam(board,move.from,move.dx,move.dy,w,h);if(move.kind!=='tele'&&(board[move.from]?.type==='s'||(board[move.from]?.type==='c'&&(board[move.from].abilities||[]).includes('s')))&&checkerMoves(board,move.from,w,h,holes).includes(move.to)){const piece=board[move.from],result=applyCheckerMove(board,move.from,move.to,w,h,holes);if(!result)return clone(board);const path=checkerCapturePaths(board,move.from,w,h,holes).find(v=>v.to===move.to),guardian=path&&guardianCheckerCapture(board,move.from,path.captures,w);if(guardian)return guardian.board;if(piece.type==='c'&&path){const inherited=inheritCannibalAbilities(piece,path.captures.map(sq=>board[sq]));result.board[move.to]={...result.board[move.to],abilities:inherited.abilities,king:true};}return result.board;}const next=clone(board),p=next[move.from],captured=move.kind==='tele'?null:next[move.to];if(p?.type==='i'&&captured)delete next[move.to];else{const guardian=guardianCapture(board,move.from,move.to,w);if(guardian)return guardian.board;}delete next[move.from];const rank=coords(move.to,w)[1];const cannibalState=p.type==='c'&&captured?inheritCannibalAbilities(p,[captured]):p;const abilities=cannibalState.abilities;next[move.to]={...p,...(p.type==='p'&&((p.color==='w'&&rank===h-1)||(p.color==='b'&&rank===0)?{type:'q'}:{}) ),...(p.type==='c'?{abilities,...(cannibalState.king?{king:true}:{})}:{}),...((p.type==='a'||(p.type==='c'&&(p.abilities||[]).includes('a')))?{assassinNext:p.assassinNext==='r'?'b':'r'}:{}),...(p.type==='i'?{snailCooldown:3}:{})};return next;}
function evaluate(board,color,w,h,holes=[],rage=0){
 let score=0;
 for(const [s,p] of Object.entries(board)){
  const [x,y]=coords(s,w),center=1-(Math.abs(x-(w-1)/2)/(Math.max(1,w/2))+Math.abs(y-(h-1)/2)/(Math.max(1,h/2)))/2;
  const abilities=p.type==='c'?(p.abilities||[]).reduce((v,t)=>v+(VALUE[t]||0)*.85+120,0):0;
  const beamPotential=isBeamPiece(p)&&rage>=4&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>beamCanFire(board,s,dx,dy,w,h,p.color,holes))?(rage>=5?700:320):0;
  const base=VALUE[p.type]+abilities+beamPotential,enemyThreat=attacked(board,s,p.color==='w'?'b':'w',w,h,holes),defended=attacked(board,s,p.color,w,h,holes);
  const beamThreat=p.type!=='k'&&p.type!=='c'&&p.type!=='i'&&rage>=3&&Object.entries(board).some(([beamSquare,beam])=>isBeamPiece(beam)&&beam.color!==p.color&&beamThreatensSquare(board,beamSquare,s,w));
  const risk=enemyThreat&&!defended?Math.min(VALUE[p.type]||100,900)*.42:0;
  const beamRisk=beamThreat?(rage>=5?1800:rage===4?1100:650):0;
  score+=(p.color===color?1:-1)*(base-risk-beamRisk+(p.type==='p'?center*12:(p.type==='n'||p.type==='b'?center*22:0)));
 }
 return score;
}
function adaptationScore(board,aiColor,w,h,holes,styleMemory={}){
 let score=0;const enemy=aiColor==='w'?'b':'w';
 for(const [squareName,piece] of Object.entries(board)){
  if(piece.color!==enemy)continue;
  const repeated=Object.entries(styleMemory).filter(([key])=>key.startsWith(piece.type+':')).reduce((n,[,count])=>Math.max(n,count),0);
  if(repeated>1&&attacked(board,squareName,aiColor,w,h,holes))score+=Math.min(repeated,5)*28;
 }
 return score;
}
function chooseAiMove(board,color,w,h,level,holes=[],initialCooldown={w:0,b:0},initialRage=0,styleMemory={},aiMode='normal'){
 const started=Date.now(),idx=Math.max(0,Math.min(9,Number(level)-1));
 const depth=[1,1,1,2,2,2,2,2,2,3][idx],budget=[130,150,180,220,260,300,340,380,440,520][idx];
 const deadline=started+budget,maxNodes=[180,220,280,360,440,520,600,680,820,1000][idx];
 let nodes=0;
 const stop=()=>Date.now()>=deadline||nodes>=maxNodes;
 const filterMode=(list,pos=board,turnColor=color)=>aiMode==='vegan'?list.filter(m=>m.kind!=='beam'&&(m.captureCount||0)===0&&!(pos[m.to]&&pos[m.to].color!==turnColor)):list;
 let moves=filterMode(allMoves(board,color,w,h,holes,initialCooldown,initialRage,()=>Date.now()>=deadline));
 if(!moves.length){const fallback=[];for(const [from,piece] of Object.entries(board)){if(piece.color!==color)continue;for(const to of legalMoves(board,from,w,h,holes))fallback.push({from,to,capture:!!board[to],captureCount:board[to]&&board[to].color!==color?1:0,piece:piece.type})}moves=filterMode(fallback);}
 if(!moves.length)return null;
 const rank=(m,pos)=>m.kind==='beam'?1400:m.kind==='tele'?700:m.capture?(m.captureValue||VALUE[pos[m.to]?.type]||100):0;
 moves=moves.map(move=>({...move,_tie:Math.random()})).sort((a,b)=>(aiMode==='anti'?rank(a,board)-rank(b,board):rank(b,board)-rank(a,board))||a._tie-b._tie);
 let best=moves[0],bestScore=aiMode==='anti'?Infinity:-Infinity;
 const nextCooldown=(cd,turn,m)=>({...cd,[turn]:m.kind==='tele'?2:Math.max(0,(cd[turn]||0)-1)});
 const nextRage=(pos,turn,m,rage)=>m.kind==='beam'?Math.max(0,rage-5):m.kind==='tele'?rage:((m.captureCount>0)||(pos[m.to]&&pos[m.to].color!==turn)?Math.min(5,rage+(m.captureCount||1)):rage);
 const search=(pos,turn,d,alpha,beta,cd,rage)=>{
  if(stop())return evaluate(pos,color,w,h,holes,rage);
  nodes++;
  const rawList=allMoves(pos,turn,w,h,holes,cd,rage,stop);const list=filterMode(rawList,pos,turn);
  if(stop())return evaluate(pos,color,w,h,holes,rage);
  if(!list.length){const king=Object.entries(pos).find(([,p])=>p.color===turn&&(p.type==='k'||p.type==='c'))?.[0];return king&&attacked(pos,king,turn==='w'?'b':'w',w,h,holes)?(turn===color?-50000-d*10:50000+d*10):0}
  if(d===0)return evaluate(pos,color,w,h,holes,rage);
  list.sort((a,b)=>rank(b,pos)-rank(a,pos));
  const max=turn===color;let v=max?-Infinity:Infinity;
  for(const m of list.slice(0,12)){
   if(stop())break;
   const r2=nextRage(pos,turn,m,rage),next=apply(pos,m,w,h,holes),score=search(next,turn==='w'?'b':'w',d-1,alpha,beta,nextCooldown(cd,turn,m),r2);
   if(max){v=Math.max(v,score);alpha=Math.max(alpha,v)}else{v=Math.min(v,score);beta=Math.min(beta,v)}
   if(beta<=alpha)break;
  }
  return Number.isFinite(v)?v:evaluate(pos,color,w,h,holes,rage);
 };
 for(const m of moves.slice(0,[8,10,12,14,16,18,22,26,32,40][idx])){
  if(stop())break;
  const r2=nextRage(board,color,m,initialRage),next=apply(board,m,w,h,holes);
  const score=search(next,color==='w'?'b':'w',depth-1,-Infinity,Infinity,nextCooldown(initialCooldown,color,m),r2)
   +adaptationScore(next,color,w,h,holes,styleMemory)+Math.random()*0.35;
  if(aiMode==='anti'?score<bestScore:score>bestScore){bestScore=score;best=m}
 }
 const {_tie,...result}=best;return result;
}
export default function CustomMapGame({map,mode='bot',side='w',level='5',engine='custom',aiMode='normal',aiDuelConfig={w:{mode:'normal',level:'5'},b:{mode:'anti',level:'5'}},onBack,onHome}){
 const w=map.width,h=map.height,fs=useMemo(()=>files(w),[w]),ranks=useMemo(()=>Array.from({length:h},(_,i)=>h-i),[h]);
 const [board,setBoard]=useState(()=>identifyPieces(map.board||{})),[fallenHoles,setFallenHoles]=useState([]),[movedIds,setMovedIds]=useState(()=>new Set()),[turn,setTurn]=useState('w'),[selected,setSelected]=useState(null),[last,setLast]=useState(null),[thinking,setThinking]=useState(false),[history,setHistory]=useState([]),[future,setFuture]=useState([]),[moveList,setMoveList]=useState([]),[pendingPromotion,setPendingPromotion]=useState(null),[reviewing,setReviewing]=useState(false),[flipped,setFlipped]=useState(mode==='bot'&&side==='b'),[engineError,setEngineError]=useState(''),[teleTarget,setTeleTarget]=useState(null),[teleSource,setTeleSource]=useState(null),[teleChoice,setTeleChoice]=useState(null),[teleCooldown,setTeleCooldown]=useState({w:2,b:2}),[rage,setRage]=useState(0),[beamAiming,setBeamAiming]=useState(false),[animatingMove,setAnimatingMove]=useState(null),[beamEffect,setBeamEffect]=useState(null),[premove,setPremove]=useState(null),[restartConfirm,setRestartConfirm]=useState(false),[cannibalAction,setCannibalAction]=useState(null),[graveyard,setGraveyard]=useState([]),[necroCooldown,setNecroCooldown]=useState({w:0,b:0}),[ply,setPly]=useState(0),[reviveMode,setReviveMode]=useState(false),[reviveIndex,setReviveIndex]=useState(null),[assassinDouble,setAssassinDouble]=useState(null);
 const holes=useMemo(()=>[...(Array.isArray(map.holes)?map.holes:[]),...fallenHoles],[map.holes,fallenHoles]);
 const timer=useRef(null),animationTimer=useRef(null),beamTimer=useRef(null),tickerRef=useRef(null),opponentPatterns=useRef({}),lastHumanMove=useRef(null),filesView=flipped?[...fs].reverse():fs,ranksView=flipped?[...ranks].reverse():ranks;
 useEffect(()=>{const el=tickerRef.current;if(el)el.scrollTo({left:el.scrollWidth,behavior:'smooth'});},[moveList.length]);
 const kingAt=color=>Object.entries(board).find(([,p])=>p.color===color&&(p.type==='k'||p.type==='c'))?.[0];
 const legal=useMemo(()=>selected?legalMoves(board,selected,w,h,holes):[],[selected,board,w,h,holes]);
 const moves=useMemo(()=>allMoves(board,turn,w,h,holes,teleCooldown,rage),[board,turn,w,h,holes,teleCooldown,rage]);
 const check=useMemo(()=>{const king=kingAt(turn);return !!king&&attacked(board,king,turn==='w'?'b':'w',w,h,holes)},[board,turn,w,h,holes]);
 const isTele=isTelePiece;
 const teleSquares=Object.entries(board).filter(([,p])=>p.color===turn&&isTele(p)).map(([s])=>s);
 const selectedCannibal=!!(selected&&board[selected]?.type==='c'&&board[selected].color===turn);
 const cannibalAbilities=selectedCannibal?board[selected].abilities||[]:[];
 const cannibalActionRequired=selectedCannibal&&cannibalAbilities.some(a=>['t','m','a','z'].includes(a));
 const selectedAssassin=!!(selected&&board[selected]?.color===turn&&(board[selected]?.type==='a'||(board[selected]?.type==='c'&&(board[selected].abilities||[]).includes('a')))),selectedNecromancer=!!(selected&&board[selected]?.color===turn&&(board[selected]?.type==='z'||(board[selected]?.type==='c'&&(board[selected].abilities||[]).includes('z'))));
 const fusionTargets=map.rules?.fusion&&selected&&board[selected]?.type==='b'?Array.from({length:h},(_,y)=>Array.from({length:w},(_,x)=>square(x,y,w))).flat().filter(sq=>!!findFusionPair(board,selected,turn,w,movedIds,sq)):[];
 const activeTeleSquare=selected&&isTele(board[selected])&&board[selected].color===turn&&(!selectedCannibal||cannibalAction==='tele')?selected:null;
 const inTeleRange=(s,source=activeTeleSquare)=>{if(!source)return false;const [ax,ay]=coords(source,w),[bx,by]=coords(s,w);return Math.max(Math.abs(ax-bx),Math.abs(ay-by))<=2};
 const canTeleTarget=(s,source=activeTeleSquare)=>!!source&&s!==source&&!!board[s]&&board[s].type!=='k'&&board[s].type!=='c'&&inTeleRange(s,source)&&(teleCooldown[turn]||0)===0;
 const canEatNormally=(source,target)=>legalMoves(board,source,w,h,holes).includes(target)&&board[target]?.color!==turn;
 const hasTeleMove=useMemo(()=>{if((teleCooldown[turn]||0)>0||hasLegalCheckerCapture(board,turn,w,h,holes))return false;for(const [source] of Object.entries(board).filter(([,p])=>p.color===turn&&isTele(p))){const [sx,sy]=coords(source,w);for(const [from,piece] of Object.entries(board)){const [fx,fy]=coords(from,w);if(Math.max(Math.abs(fx-sx),Math.abs(fy-sy))>2||piece.type==='k'||piece.type==='c'||from===source)continue;for(let y=Math.max(0,sy-2);y<=Math.min(h-1,sy+2);y++)for(let x=Math.max(0,sx-2);x<=Math.min(w-1,sx+2);x++){const to=square(x,y,w);if(to===from||board[to]||holes.includes(to))continue;const next=clone(board);delete next[from];next[to]=piece;const king=Object.entries(next).find(([,p])=>p.color===turn&&(p.type==='k'||p.type==='c'))?.[0];if(!king||!attacked(next,king,turn==='w'?'b':'w',w,h,holes))return true}}}return false},[board,turn,teleCooldown,w,h,holes]);
 const eliminationMode=!Object.values(map.board||{}).some(p=>p.type==='k'||p.type==='c'),eliminationWinner=eliminationMode?(Object.values(board).some(p=>p.color==='w')&&!Object.values(board).some(p=>p.color==='b')?'Белые победили':Object.values(board).some(p=>p.color==='b')&&!Object.values(board).some(p=>p.color==='w')?'Чёрные победили':null):null;
 const hasFusionMove=!!(map.rules?.fusion&&(mode!=='bot'||turn===side)&&Object.entries(board).some(([sq,p])=>p.color===turn&&p.type==='b'&&!!findFusionPair(board,sq,turn,w,movedIds))),hasReviveMove=necroCooldown[turn]===0&&graveyard.some(p=>p.color===turn)&&Object.values(board).some(p=>p.color===turn&&(p.type==='z'||(p.type==='c'&&(p.abilities||[]).includes('z'))))&&Object.keys(board).length<w*h,royalWinner=Object.values(map.board||{}).some(p=>p.type==='k'||p.type==='c')&&(!kingAt('w')&&kingAt('b')?'Чёрные победили':!kingAt('b')&&kingAt('w')?'Белые победили':null),ended=!!eliminationWinner||!!royalWinner||(moves.length===0&&!hasTeleMove&&!hasFusionMove&&!hasReviveMove),winner=eliminationWinner||royalWinner||(ended?(check?(turn==='w'?'Чёрные победили':'Белые победили'):'Ничья'):null);
 const teleAvailable=teleSquares.length>0&&(teleCooldown[turn]||0)===0&&!hasLegalCheckerCapture(board,turn,w,h,holes)&&!thinking&&!ended&&(mode!=='bot'||turn===side);
 const beamSquares=Object.entries(board).filter(([,p])=>isBeamPiece(p)).map(([s])=>s);
 const beamSource=selected&&isBeamPiece(board[selected])&&board[selected].color===turn&&(!selectedCannibal||cannibalAction==='beam')?selected:null;
 const beamAvailable=rage>=5&&!hasCheckerCapture(board,turn,w,h,holes)&&!thinking&&!ended&&(mode!=='bot'||turn===side);
 const beamDirections=beamSource&&beamAvailable?[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy])=>beamCanFire(board,beamSource,dx,dy,w,h,turn,holes)):[];
 const beamCorners=beamDirections.length?beamCornerSquares(beamSource,w,h):[];
 const beamAimSquares=beamAiming&&beamSource?beamDirections.flatMap(([dx,dy])=>beamRaySquares(beamSource,dx,dy,w,h)):[];
 const animate=(move,piece)=>{if(move.kind==='beam'||move.kind==='revive')return;const from=coords(move.from,w),to=coords(move.to,w),fx=filesView.indexOf(fs[from[0]]),fy=ranksView.indexOf(from[1]+1),tx=filesView.indexOf(fs[to[0]]),ty=ranksView.indexOf(to[1]+1);setAnimatingMove({piece:{...piece},left:fx/w*100,top:fy/h*100,toLeft:tx/w*100,toTop:ty/h*100});clearTimeout(animationTimer.current);animationTimer.current=setTimeout(()=>setAnimatingMove(null),300)};
 const commitMove=(next,move,oldBoard,oldTurn,oldCooldown)=>{
  const piece=oldBoard[move.from];animate(move,piece);
  if((mode==='bot'&&oldTurn===side||mode==='ai-duel')&&piece){lastHumanMove.current={from:move.from,to:move.to,type:piece.type}};
  if(mode==='bot'&&oldTurn===side&&piece&&move.kind!=='beam'&&move.kind!=='tele'){
   const [fx,fy]=coords(move.from,w),[tx,ty]=coords(move.to,w),key=piece.type+':'+Math.sign(tx-fx)+','+Math.sign(ty-fy);
   opponentPatterns.current[key]=Math.min(12,(opponentPatterns.current[key]||0)+1);
  }
  if(move.kind==='beam'){
   const squares=beamRaySquares(move.from,move.dx,move.dy,w,h),hits=squares.filter(s=>oldBoard[s]&&oldBoard[s].type!=='k'&&oldBoard[s].type!=='c');
   setBeamEffect({squares,hits,color:piece?.color||oldTurn,horizontal:move.dx!==0});
   clearTimeout(beamTimer.current);beamTimer.current=setTimeout(()=>setBeamEffect(null),460);
  }else setBeamEffect(null);
  const doubleActive=assassinDouble&&(piece?.type==='a'||(piece?.type==='c'&&(piece.abilities||[]).includes('a')))&&piece.id===assassinDouble.id&&assassinDouble.remaining>0;if(!doubleActive)setHistory(v=>[...v,{board:oldBoard,turn:oldTurn,teleCooldown:oldCooldown,rage,last,moveList,movedIds:new Set(movedIds),fallenHoles:[...fallenHoles],graveyard:[...graveyard],necroCooldown:{...necroCooldown},ply,assassinDouble}]);setFuture([]);setReviewing(false);
  const nextMoved=new Set(movedIds);if(piece?.id)nextMoved.add(piece.id);if(move.kind==='fusion'&&oldBoard[move.mergeFrom]?.id)nextMoved.add(oldBoard[move.mergeFrom].id);setMovedIds(nextMoved);
  let finalBoard=next,finalHoles=fallenHoles;const nextPly=ply+1;finalBoard=expireRevivedPieces(finalBoard,nextPly);setPly(nextPly);
  if(map.rules?.fallingEmpire&&(moveList.length+1)%3===0){
   const fallen=chooseFallingSquare(finalBoard,w,h,holes);if(fallen){finalHoles=[...fallenHoles,fallen];finalBoard=clone(finalBoard);delete finalBoard[fallen];setFallenHoles(finalHoles);}
  }
  setBoard(finalBoard);setLast(move);setTeleCooldown(v=>({...v,[oldTurn]:move.kind==='tele'?2:Math.max(0,(v[oldTurn]||0)-1)}));setNecroCooldown(v=>({...v,[oldTurn]:Math.max(0,(v[oldTurn]||0)-1)}));setBoard(current=>Object.fromEntries(Object.entries(finalBoard).map(([sq,p])=>p.color===oldTurn&&p.type==='i'&&(p.snailCooldown??3)>0?[sq,{...p,snailCooldown:(p.snailCooldown??3)-1}]:[sq,p])));
  const captured=move.kind==='beam'||move.kind==='tele'?null:oldBoard[move.to];const guardianTriggered=move.kind!=='beam'&&move.kind!=='tele'&&!!guardianCapture(oldBoard,move.from,move.to,w);const checkerPath=(piece?.type==='s'||(piece?.type==='c'&&(piece.abilities||[]).includes('s')))&&move.kind!=='tele'?checkerCapturePaths(oldBoard,move.from,w,h,holes).find(path=>path.to===move.to):null;const checkerCaptures=checkerPath?.captures.map(s=>oldBoard[s]).filter(Boolean)||[];const checkerGuard=checkerPath?guardianCheckerCapture(oldBoard,move.from,checkerPath.captures,w):null;const opponentCaptures=guardianTriggered||checkerGuard?[]:checkerCaptures.length?checkerCaptures:(captured?[captured]:[]);const captureCount=opponentCaptures.filter(p=>p.color!==oldTurn).length;const nextGraveyard=recordOpponentCaptures(graveyard,opponentCaptures,oldTurn);setGraveyard(nextGraveyard);const nextRage=move.kind==='beam'?Math.max(0,rage-5):captureCount?Math.min(5,rage+captureCount):rage;setRage(nextRage);setBeamAiming(false);
  const continuesAssassinTurn=!!(doubleActive&&assassinDouble.remaining>1&&Object.values(finalBoard).some(v=>v.id===assassinDouble.id));const nextTurn=continuesAssassinTurn?oldTurn:(oldTurn==='w'?'b':'w');const nextTeleCooldown={...teleCooldown,[oldTurn]:move.kind==='tele'?2:Math.max(0,(teleCooldown[oldTurn]||0)-1)};const nextNecroCooldown={...necroCooldown,[oldTurn]:Math.max(0,(necroCooldown[oldTurn]||0)-1)};const nextHoles=[...(Array.isArray(map.holes)?map.holes:[]),...finalHoles];const royalSquare=Object.entries(finalBoard).find(([,v])=>v.color===nextTurn&&(v.type==='k'||v.type==='c'))?.[0];const givesCheck=nextTurn!==oldTurn&&!!royalSquare&&attacked(finalBoard,royalSquare,oldTurn,w,h,nextHoles);const replies=nextTurn!==oldTurn&&givesCheck?allMoves(finalBoard,nextTurn,w,h,nextHoles,nextTeleCooldown,nextRage):[];const canFuse=!!(map.rules?.fusion&&Object.entries(finalBoard).some(([sq,v])=>v.color===nextTurn&&v.type==='b'&&!!findFusionPair(finalBoard,sq,nextTurn,w,nextMoved)));const canRevive=nextNecroCooldown[nextTurn]===0&&nextGraveyard.some(v=>v.color===nextTurn)&&Object.values(finalBoard).some(v=>v.color===nextTurn&&(v.type==='z'||(v.type==='c'&&(v.abilities||[]).includes('z'))))&&Object.keys(finalBoard).length<w*h-nextHoles.length;const suffix=givesCheck?(replies.length===0&&!canFuse&&!canRevive?'#':'+'):'';setMoveList(v=>[...v,formatMove(move,oldBoard,w,h)+suffix]);if(continuesAssassinTurn){setAssassinDouble({...assassinDouble,remaining:assassinDouble.remaining-1});setTurn(oldTurn);setSelected(move.to);}else{setAssassinDouble(null);setTurn(nextTurn);setSelected(null);}setTeleTarget(null);setTeleSource(null);setTeleChoice(null);setPendingPromotion(null);
 };
 const finishMove=(next,move,oldBoard,oldTurn,oldCooldown,promotionChoice=null)=>{
  const pawn=oldBoard[move.from],rank=coords(move.to,w)[1],lastRank=pawn?.color==='w'?h-1:0;
  if((pawn?.type==='p'||pawn?.type==='u')&&rank===lastRank&&!promotionChoice){const choices=promotionChoices(pawn.type,map.rules?.promotionFilter);if(!choices.length)return;setPendingPromotion({next,move,oldBoard,oldTurn,oldCooldown,color:pawn.color,advanced:pawn.type==='u',choices});return}
  if(promotionChoice&&rank===lastRank&&(pawn?.type==='p'||pawn?.type==='u')){next=clone(next);if(pawn.type==='u'){const promoted=promoteAdvancedPawn(next[move.to],promotionChoice);if(!promoted)return;next[move.to]=promoted;}else next[move.to]={...next[move.to],type:promotionChoice};move={...move,promotion:promotionChoice};}
  commitMove(next,move,oldBoard,oldTurn,oldCooldown);
 };
 const choosePromotion=type=>{if(!pendingPromotion)return;const p=pendingPromotion;if(!p.choices.includes(type))return;finishMove(p.next,p.move,p.oldBoard,p.oldTurn,p.oldCooldown,type)};
 useEffect(()=>{const duel=mode==='ai-duel';if((mode!=='bot'&&!duel)||(!duel&&turn===side)||ended||reviewing)return;const config=duel?(aiDuelConfig?.[turn]||{mode:'normal',level:'5'}):{mode:aiMode,level};const personality=config.mode||'normal',strength=config.level||level;setThinking(true);timer.current=window.setTimeout(()=>{let move=null;try{if(!duel&&engine!=='custom'&&Object.values(board).some(p=>['c','t','m','s','a','g','z','i','u'].includes(p.type)))throw new Error('Для карт с особыми фигурами используется Chaos AI.');if(personality==='copycat'&&lastHumanMove.current){const mirror=sq=>{const [x,y]=coords(sq,w);return inBounds(x,h-1-y,w,h)?square(x,h-1-y,w):null};const from=mirror(lastHumanMove.current.from),to=mirror(lastHumanMove.current.to),candidate=from&&to&&board[from]?.color===turn&&board[from]?.type===lastHumanMove.current.type&&legalMoves(board,from,w,h,holes).includes(to)?{from,to}:null;move=candidate||chooseAiMove(board,turn,w,h,strength,holes,teleCooldown,rage,opponentPatterns.current,'normal');}else move=chooseAiMove(board,turn,w,h,strength,holes,teleCooldown,rage,opponentPatterns.current,personality);setEngineError('')}catch(error){setEngineError(error.message||'Ошибка ИИ');move=chooseAiMove(board,turn,w,h,strength,holes,teleCooldown,rage,{},personality)}if(move){const pawn=board[move.from],rank=coords(move.to,w)[1],promotes=(pawn?.type==='p'||pawn?.type==='u')&&(pawn.color==='w'?rank===h-1:rank===0);finishMove(apply(board,move,w,h,holes),move,board,turn,teleCooldown,promotes?(pawn.type==='u'?'t':'q'):null)}else if(necroCooldown[turn]===0&&graveyard.some(p=>p.color===turn)&&Object.values(board).some(p=>p.color===turn&&(p.type==='z'||(p.type==='c'&&(p.abilities||[]).includes('z'))))){const index=graveyard.findIndex(p=>p.color===turn),free=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++){const sq=square(x,y,w);if(!board[sq]&&!holes.includes(sq))free.push(sq)}if(index>=0&&free.length){const target=free[Math.floor(Math.random()*free.length)],next=revivePiece(board,graveyard,index,turn,target,ply+1);setHistory(v=>[...v,snapshot()]);setBoard(expireRevivedPieces(next,ply+1));setGraveyard(v=>v.filter((_,i)=>i!==index));setPly(v=>v+1);setNecroCooldown(v=>({...v,[turn]:4}));setMoveList(v=>[...v,'M+'+target]);setTurn(turn==='w'?'b':'w')}}setThinking(false)},duel?350:220);return()=>clearTimeout(timer.current)},[board,turn,mode,side,ended,w,h,level,engine,aiMode,aiDuelConfig,holes,teleCooldown,rage,reviewing,graveyard,necroCooldown,ply]);
 useEffect(()=>()=>{clearTimeout(timer.current);clearTimeout(animationTimer.current);clearTimeout(beamTimer.current)},[]);
 const play=(from,to)=>{if(thinking||ended||pendingPromotion)return;const nextMoves=legalMoves(board,from,w,h,holes);if(!nextMoves.includes(to))return;const move={from,to},next=apply(board,move,w,h,holes);finishMove(next,move,board,turn,teleCooldown)};
 useEffect(()=>{
  if(!premove)return;
  if(ended){setPremove(null);return}
  if(mode==='bot'&&!thinking&&turn===side){
   const pending=premove;setPremove(null);
   const piece=board[pending.from],valid=piece?.color===side&&legalMoves(board,pending.from,w,h,holes).includes(pending.to);
   if(valid){
    const move={from:pending.from,to:pending.to},next=apply(board,move,w,h,holes),rank=coords(pending.to,w)[1],promotes=(piece.type==='p'||piece.type==='u')&&(piece.color==='w'?rank===h-1:rank===0);
    finishMove(next,move,board,turn,teleCooldown,promotes?(piece.type==='u'?'t':'q'):null);
   }
  }
 },[premove,thinking,turn,side,mode,ended,board,w,h,holes,teleCooldown]);
 const chooseTeleAction=action=>{if(!teleChoice)return;const {source,target}=teleChoice,piece=board[target];if(action==='eat'){if(!piece||piece.color===turn||!canEatNormally(source,target))return;const move={from:source,to:target},next=apply(board,move,w,h,holes);finishMove(next,move,board,turn,teleCooldown)}else if(action==='telekinesis'&&(teleCooldown[turn]||0)===0){setSelected(null);setTeleSource(source);setTeleTarget(target)}setTeleChoice(null)};
 const click=s=>{
  if(mode==='ai-duel')return;
  if(thinking&&mode==='bot'&&turn!==side&&!ended&&!pendingPromotion&&!holes.includes(s)){
   if(premove&&(premove.from===s||premove.to===s)){setPremove(null);setSelected(null);return}
   const piece=board[s];
   if(piece?.color===side){setSelected(s);setPremove(null);return}
   if(selected&&board[selected]?.color===side&&selected!==s){setPremove({from:selected,to:s});setSelected(null)}
   return;
  }
  if(thinking||ended||pendingPromotion||(mode==='bot'&&turn!==side)||mode==='ai-duel'||holes.includes(s)||teleChoice)return;
  if(reviveMode){if(reviveIndex===null)return;if(!board[s]){const next=revivePiece(board,graveyard,reviveIndex,turn,s,ply+1);if(next){setHistory(v=>[...v,snapshot()]);setFuture([]);const nextPly=ply+1;let final=expireRevivedPieces(next,nextPly);if(map.rules?.fallingEmpire&&(moveList.length+1)%3===0){const fallen=chooseFallingSquare(final,w,h,holes);if(fallen){final=clone(final);delete final[fallen];setFallenHoles(v=>[...v,fallen]);}}final=Object.fromEntries(Object.entries(final).map(([sq,p])=>p.color===turn&&p.type==='i'&&(p.snailCooldown??3)>0?[sq,{...p,snailCooldown:(p.snailCooldown??3)-1}]:[sq,p]));setBoard(final);setPly(nextPly);setGraveyard(v=>v.filter((_,i)=>i!==reviveIndex));setNecroCooldown(v=>({...v,[turn]:4}));setTeleCooldown(v=>({...v,[turn]:Math.max(0,(v[turn]||0)-1)}));setMoveList(v=>[...v,'M+'+s]);setLast({kind:'revive',to:s});setTurn(turn==='w'?'b':'w');setSelected(null);setReviveMode(false);setReviveIndex(null);setEngineError('');}}return;}
  if(beamAiming&&beamSource){if(s===beamSource){setBeamAiming(false);return;}const [sx,sy]=coords(beamSource,w),[tx,ty]=coords(s,w);if((sx===tx)!==(sy===ty)){const dx=Math.sign(tx-sx),dy=Math.sign(ty-sy);if(beamAimSquares.includes(s)&&beamCanFire(board,beamSource,dx,dy,w,h,turn,holes)){const move={kind:'beam',from:beamSource,dx,dy,to:s};finishMove(apply(board,move,w,h,holes),move,board,turn,teleCooldown);return;}}setBeamAiming(false);}
  if(beamSource&&beamAvailable&&beamCorners.includes(s)){setBeamAiming(true);return;}
  if(teleTarget){
   if(s===teleTarget){setTeleTarget(null);setTeleSource(null);return;}
   if(teleSource&&!board[s]&&inTeleRange(s,teleSource)){
    const next=clone(board),piece=next[teleTarget];
    if(!piece){setTeleTarget(null);setTeleSource(null);return;}
    delete next[teleTarget];next[s]=piece;
    const king=Object.entries(next).find(([,p])=>p.color===turn&&(p.type==='k'||p.type==='c'))?.[0];
    if(!king||!attacked(next,king,turn==='w'?'b':'w',w,h,holes)){
     const move={from:teleTarget,to:s,kind:'tele',teleFrom:teleSource};finishMove(next,move,board,turn,teleCooldown);
    }
    setTeleTarget(null);setTeleSource(null);return;
   }
   // Пока выбрана переносимая фигура, клик не должен превращаться в обычный ход телекинетика.
   return;
  }
  if(activeTeleSquare&&teleAvailable&&canTeleTarget(s,activeTeleSquare)){
   const source=activeTeleSquare;
   if(canEatNormally(source,s)){setTeleChoice({source,target:s});return;}
   setSelected(null);setTeleSource(source);setTeleTarget(s);return;
  }
  if(selected&&legal.includes(s)){if(selectedCannibal&&cannibalActionRequired&&cannibalAction!=='move')return;play(selected,s);return;}
  if(map.rules?.fusion&&selected&&board[selected]?.type==='b'){const pair=findFusionPair(board,selected,turn,w,movedIds,s);if(pair){const next=clone(board),bishop=next[selected];delete next[selected];delete next[pair.rookSquare];next[pair.middle]={color:bishop.color,type:'q',id:'fusion-'+Date.now()};const king=Object.entries(next).find(([,p])=>p.color===turn&&(p.type==='k'||p.type==='c'))?.[0];if(!king||!attacked(next,king,turn==='w'?'b':'w',w,h,holes)){finishMove(next,{kind:'fusion',from:selected,to:pair.middle,mergeFrom:pair.rookSquare},board,turn,teleCooldown);return;}}}
  if(board[s]?.color===turn){if(assassinDouble&&board[s].id!==assassinDouble.id)return;setSelected(s);setCannibalAction(null);setTeleChoice(null);setBeamAiming(false);setTeleTarget(null);setTeleSource(null);}else{setSelected(null);setCannibalAction(null);setTeleChoice(null);setBeamAiming(false);}
 };
 const snapshot=()=>({board:clone(board),turn,teleCooldown:{...teleCooldown},rage,last,movedIds:new Set(movedIds),fallenHoles:[...fallenHoles],graveyard:[...graveyard],necroCooldown:{...necroCooldown},ply,assassinDouble});
 const restore=entry=>{setReviewing(true);setBoard(clone(entry.board));setTurn(entry.turn);setTeleCooldown(entry.teleCooldown||{w:2,b:2});setRage(entry.rage||0);setMovedIds(new Set(entry.movedIds||[]));setFallenHoles(entry.fallenHoles||[]);setGraveyard(entry.graveyard||[]);setNecroCooldown(entry.necroCooldown||{w:0,b:0});setPly(entry.ply||0);setAssassinDouble(entry.assassinDouble||null);setReviveMode(false);setReviveIndex(null);setSelected(null);setBeamAiming(false);setTeleTarget(null);setTeleSource(null);setTeleChoice(null);setPendingPromotion(null);setLast(entry.last||null);setMoveList(entry.moveList||[]);setAnimatingMove(null);setBeamEffect(null)};
 const undo=()=>{if(!history.length||thinking||pendingPromotion)return;const steps=assassinDouble?1:(mode==='bot'&&history.length>=2?2:1),removed=history.slice(-steps),entry=removed[0];setFuture(v=>[...removed.slice(1),snapshot(),...v]);restore(entry);setHistory(v=>v.slice(0,-steps))};
 const stepBack=()=>{if(!history.length||thinking||pendingPromotion)return;const entry=history[history.length-1];setFuture(v=>[snapshot(),...v]);restore(entry);setHistory(v=>v.slice(0,-1))};
 const stepForward=()=>{if(!future.length||thinking||pendingPromotion)return;const entry=future[0];setHistory(v=>[...v,snapshot()]);restore(entry);setFuture(v=>v.slice(1))};
 const reset=()=>{clearTimeout(timer.current);setBoard(identifyPieces(map.board||{}));setMovedIds(new Set());setFallenHoles([]);setTurn('w');setSelected(null);setLast(null);setThinking(false);setHistory([]);setFuture([]);setMoveList([]);setPendingPromotion(null);setReviewing(false);setTeleCooldown({w:2,b:2});setRage(0);setBeamAiming(false);setTeleTarget(null);setTeleSource(null);setTeleChoice(null);setAnimatingMove(null);setBeamEffect(null);setPremove(null);setRestartConfirm(false);setGraveyard([]);setNecroCooldown({w:0,b:0});setPly(0);setReviveMode(false);setReviveIndex(null);setAssassinDouble(null);opponentPatterns.current={}};
 const activateAssassinDouble=()=>{if(!selected||!(board[selected]?.type==='a'||(board[selected]?.type==='c'&&(board[selected].abilities||[]).includes('a')))||rage<3||thinking||ended)return;setHistory(v=>[...v,snapshot()]);setFuture([]);setRage(v=>v-3);setCannibalAction('move');setAssassinDouble({id:board[selected].id,remaining:2});setEngineError('Ассасин получил два действия за ход');};
 const startRevive=()=>{if(!selected||!(board[selected]?.type==='z'||(board[selected]?.type==='c'&&(board[selected].abilities||[]).includes('z')))||necroCooldown[turn]>0||!graveyard.some(p=>p.color===turn))return;setReviveMode(true);setReviveIndex(null);setEngineError('Выбери павшую фигуру, затем свободную клетку');};
 const copyPgn=async()=>{
  const result=!ended?'*':winner==='Ничья'?'0-0':(winner?.includes('Белые')?'w':'b')===(mode==='bot'?side:'w')?'1-0':'0-1';const pgn=formatPgnLine(moveList,result);
  if(!pgn){setEngineError('Пока нет ходов для копирования');return;}
  try{
   if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(pgn);
   else{const area=document.createElement('textarea');area.value=pgn;area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();const copied=document.execCommand('copy');area.remove();if(!copied)throw new Error('copy failed');}
   setEngineError('PGN скопирован');
  }catch{setEngineError('Не удалось скопировать PGN');}
 };
 const status=winner||(beamAiming?'ЛУЧ · ВЫБЕРИ НАПРАВЛЕНИЕ':thinking?(engine==='fairy'?'Fairy-Stockfish думает…':engine==='stockfish'?'Stockfish думает…':'Chaos AI думает…'):(engineError|| (check?'Шах — король под атакой':turn==='w'?'Ход белых':'Ход чёрных')));
 return <main className="app-shell custom-game-shell"><header className="custom-game-topbar"><button onClick={onBack}><ArrowLeft size={16}/> НАСТРОЙКИ</button><div>CHESS<span>CHAOS</span><i>/ {map.name||'CUSTOM MAP'}</i></div><button onClick={onHome}><Home size={15}/></button><AuthControls/></header><section className="custom-game-content"><div className="custom-game-heading"><span>ПОЛЬЗОВАТЕЛЬСКАЯ КАРТА · {w} × {h}</span><h1>{map.name||'Своя карта'}</h1><p>{mode==='bot'?'Партия против Chaos AI':mode==='ai-duel'?'Белый ИИ против чёрного ИИ · наблюдение за партией':'Локальная партия на одном устройстве'}</p></div><div className="custom-board-frame"><div className="custom-board" style={{'--custom-cols':w,'--custom-rows':h,aspectRatio:w+'/'+h}}>{ranksView.map((rank,ri)=><React.Fragment key={rank}>{filesView.map((file,fi)=>{const s=file+rank,p=board[s],light=(ri+fi)%2===0;if(holes.includes(s))return <div key={s} className="custom-square hole" aria-hidden="true"/>;return <button key={s} className={'custom-square '+(light?'light':'dark')+(selected===s?' selected':'')+(premove?.from===s?' premove-source':'')+(premove?.to===s?' premove-target':'')+(last&&(last.from===s||last.to===s)?' last':'')+(fusionTargets.includes(s)?' fusion-target':'')+(check&&(p?.type==='k'||p?.type==='c')&&p.color===turn?' check':'')+(p&&guardianAt(board,s,p.color,w)?' guardian-aura':'')+(activeTeleSquare&&teleAvailable&&canTeleTarget(s,activeTeleSquare)?' tele-piece-target':'')+(teleTarget===s?' tele-piece-selected':'')+(teleTarget&&!p&&inTeleRange(s,teleSource)?' tele-destination-cell':'')+(beamEffect?.squares.includes(s)?' beam-shot-cell':'')+(beamEffect?.hits.includes(s)?' beam-hit-cell':'')} onClick={()=>click(s)}>{(fi===0||w>10&&fi%2===0)&&<small className="custom-rank">{rank}</small>}{fusionTargets.includes(s)&&<i className="fusion-target-dot"/>}{(ri===ranksView.length-1||h>10&&ri%2===0)&&<small className="custom-file">{file}</small>}{activeTeleSquare&&teleAvailable&&canTeleTarget(s,activeTeleSquare)&&<i className="tele-target"/>}{teleTarget&&!p&&inTeleRange(s,teleSource)&&<i className="tele-destination"/>}{p&&!(animatingMove&&animatingMove.to===s)&&<span className={'custom-piece '+(p.color==='w'?'white':'black')+(p.revived?' revived-piece':'')}><PieceIcon color={p.color} type={p.type} king={p.king} size="86%"/></span>}{beamEffect?.squares.includes(s)&&<i className={'beam-shot '+(beamEffect.horizontal?'horizontal':'vertical')+(beamEffect.color==='w'?' beam-red':' beam-blue')}/>}{beamSource&&beamAvailable&&beamCorners.includes(s)&&<i className={'beam-corner '+(board[beamSource].color==='w'?'beam-red':'beam-blue')}/>}{beamAiming&&beamAimSquares.includes(s)&&<i className={'beam-direction '+(board[beamSource].color==='w'?'beam-red':'beam-blue')}/>}{legal.includes(s)&&(!selectedCannibal||!cannibalActionRequired||cannibalAction==='move')&&<i className={p?'capture':'dot'}/>}</button>})}</React.Fragment>)}{animatingMove&&<div key={animatingMove.left+','+animatingMove.top+','+animatingMove.toLeft+','+animatingMove.toTop} className={'custom-moving-piece '+(animatingMove.piece.color==='w'?'white':'black')} style={{left:animatingMove.left+'%',top:animatingMove.top+'%',width:(100/w)+'%',height:(100/h)+'%','--to-left':animatingMove.toLeft+'%','--to-top':animatingMove.toTop+'%'}}><PieceIcon color={animatingMove.piece.color} type={animatingMove.piece.type} king={animatingMove.piece.king} size="86%"/></div>}</div></div><div className="custom-game-status"><i/><b>{reviveMode?'ВОСКРЕШЕНИЕ: ВЫБЕРИ КЛЕТКУ':status}</b>{premove&&<em className="premove-label">ПРЕДХОД {premove.from.toUpperCase()} → {premove.to.toUpperCase()}</em>}<span>{turn==='w'?'WHITE':'BLACK'} TO MOVE</span></div>{(beamSquares.length>0||Object.values(board).some(p=>p.type==='a'||(p.type==='c'&&(p.abilities||[]).includes('a'))))&&<div className="rage-meter" aria-label={'Ярость '+rage+' из 5'}><b>RAGE</b><div>{[1,2,3,4,5].map(n=><i key={n} className={rage>=n?'filled':''}/>)}</div><span>{rage}/5</span></div>}<div className="custom-game-actions"><button onClick={copyPgn} disabled={!moveList.length}><ClipboardCopy size={15}/> PGN</button><button onClick={undo} disabled={!history.length||thinking||!!pendingPromotion}><RotateCcw size={15}/> ОТМЕНА</button><button onClick={stepBack} disabled={!history.length||thinking||!!pendingPromotion} aria-label="Шаг назад"><ArrowLeft size={15}/> НАЗАД</button><button onClick={stepForward} disabled={!future.length||thinking||!!pendingPromotion} aria-label="Шаг вперёд">ВПЕРЁД <ArrowRight size={15}/></button><button onClick={()=>setFlipped(v=>!v)}>ПЕРЕВЕРНУТЬ</button><button onClick={()=>setRestartConfirm(true)}><RotateCcw size={15}/> ЗАНОВО</button></div>{selectedAssassin&&<div className="custom-special-menu"><span>ASSASSIN · {board[selected].assassinNext==='r'?'ЛАДЬЯ':'СЛОН'}</span><button disabled={rage<3||!!assassinDouble} onClick={activateAssassinDouble}>RAGE −3 · ДВА ХОДА</button>{assassinDouble&&<button onClick={()=>{setAssassinDouble(null);setTurn(turn==='w'?'b':'w');setSelected(null)}}>ЗАКОНЧИТЬ ХОД</button>}</div>}{selectedNecromancer&&!selectedCannibal&&<div className="custom-special-menu"><span>NECROMANCER · {necroCooldown[turn]>0?'ПЕРЕЗАРЯДКА '+necroCooldown[turn]+'/5':'ВОСКРЕШЕНИЕ ДОСТУПНО'}</span><button disabled={necroCooldown[turn]>0||!graveyard.some(p=>p.color===turn)} onClick={startRevive}>ВОСКРЕСИТЬ ФИГУРУ</button>{reviveMode&&graveyard.map((piece,index)=>piece.color===turn?<button key={index} className={reviveIndex===index?'active':''} onClick={()=>setReviveIndex(index)}><PieceIcon color={piece.color} type={piece.type} size="22px"/> {piece.type.toUpperCase()} · ВЫБРАТЬ</button>:null)}{reviveMode&&reviveIndex!==null&&<small>Выбрана фигура. Нажми на свободную клетку.</small>}{reviveMode&&<button onClick={()=>{setReviveMode(false);setReviveIndex(null)}}>ОТМЕНА</button>}</div>}{selectedCannibal&&cannibalActionRequired&&<div className="custom-cannibal-menu" role="group" aria-label="Выбор действия каннибала"><span>КАННИБАЛ · ВЫБЕРИ ДЕЙСТВИЕ</span><button className={cannibalAction==='move'?'active':''} onClick={()=>{setCannibalAction('move');setBeamAiming(false);setTeleTarget(null);setTeleSource(null)}}>ХОД</button>{cannibalAbilities.includes('t')&&<button className={cannibalAction==='tele'?'active':''} disabled={!teleAvailable} onClick={()=>{setCannibalAction('tele');setBeamAiming(false);setTeleTarget(null);setTeleSource(null)}}>ТЕЛЕКИНЕЗ</button>}{cannibalAbilities.includes('m')&&<button className={cannibalAction==='beam'?'active':''} disabled={!beamAvailable} onClick={()=>{setCannibalAction('beam');setBeamAiming(false);setTeleTarget(null);setTeleSource(null)}}>ЛУЧ</button>}{cannibalAbilities.includes('a')&&<button disabled={rage<3||!!assassinDouble} onClick={activateAssassinDouble}>ДВА ХОДА · −3 ЯРОСТИ</button>}{cannibalAbilities.includes('z')&&<button className={reviveMode?'active':''} disabled={necroCooldown[turn]>0||!graveyard.some(p=>p.color===turn)} onClick={startRevive}>ВОСКРЕСИТЬ</button>}{reviveMode&&graveyard.map((dead,index)=>dead.color===turn?<button key={dead.id||index} className={reviveIndex===index?'active':''} onClick={()=>setReviveIndex(index)}><PieceIcon color={dead.color} type={dead.type} size="22px"/> {dead.type.toUpperCase()} · ВЫБРАТЬ</button>:null)}{reviveMode&&reviveIndex!==null&&<small>Выбрана фигура. Нажми на свободную клетку.</small>}{reviveMode&&<button onClick={()=>{setReviveMode(false);setReviveIndex(null)}}>ОТМЕНА</button>}</div>}{teleSquares.length>0&&<div className="custom-tele-status">{teleCooldown[turn]>0?'ТЕЛЕКИНЕЗ · ПЕРЕЗАРЯДКА '+teleCooldown[turn]+'/2':teleAvailable?'ТЕЛЕКИНЕЗ · ДОСТУПЕН':'ТЕЛЕКИНЕЗ · НЕДОСТУПЕН'}</div>}{beamAiming&&<div className="custom-tele-status">ЛУЧ: выбери красную/голубую точку на линии ладьи. Все фигуры на линии будут уничтожены, кроме королей.</div>}{teleTarget&&<div className="custom-tele-status">ТЕЛЕКИНЕЗ: выбери свободную клетку в радиусе 5×5.</div>}{teleChoice&&<div className="custom-tele-choice"><span>{teleChoice.target===teleChoice.source?'Телекинетик':`Фигура ${teleChoice.target}`}</span><button onClick={()=>chooseTeleAction('telekinesis')} disabled={(teleCooldown[turn]||0)>0}>ТЕЛЕКИНЕЗ</button><button onClick={()=>chooseTeleAction('eat')} disabled={!board[teleChoice.target]||board[teleChoice.target].color===turn||!legalMoves(board,teleChoice.source,w,h,holes).includes(teleChoice.target)}>СЪЕСТЬ</button><button className="cancel" onClick={()=>setTeleChoice(null)}>ОТМЕНА</button></div>}{pendingPromotion&&<div className="promotion-backdrop"><div className="promotion-dialog"><div className="promotion-title">{pendingPromotion.advanced?'УЛУЧШЕННАЯ ПЕШКА':'ПРЕВРАЩЕНИЕ ПЕШКИ'}</div><p>Выбери фигуру для превращения</p><div className="promotion-choices">{pendingPromotion.choices.map(type=><button key={type} onClick={()=>choosePromotion(type)}><PieceIcon color={pendingPromotion.color} type={type} king={type==='s'} size="34px"/><small>{{q:'Ферзь',r:'Ладья',b:'Слон',n:'Конь',t:'Телекинетик',m:'Луч',s:'Дамка-шашка',a:'Ассасин',g:'Страж',z:'Некромант',i:'Бессмертная улитка'}[type]}</small></button>)}</div></div></div>}{restartConfirm&&<div className="restart-backdrop" role="dialog" aria-modal="true" aria-labelledby="custom-restart-title"><div className="restart-dialog"><span className="eyebrow">CHESS CHAOS / CONFIRM</span><h2 id="custom-restart-title">Начать заново?</h2><p>Текущая партия и история ходов будут сброшены.</p><div className="restart-actions"><button onClick={()=>setRestartConfirm(false)}>ОСТАТЬСЯ</button><button className="confirm" onClick={()=>{setRestartConfirm(false);reset()}}>ДА, ЗАНОВО</button></div></div></div>}{ended&&<div className="custom-result"><b>{winner}</b><button onClick={()=>setRestartConfirm(true)}>НОВАЯ ПАРТИЯ <ChevronRight size={15}/></button></div>}<div className="custom-move-row"><div className="custom-move-ticker" ref={tickerRef} aria-label="История ходов">{moveList.length?moveList.map((move,i)=><span key={i} className={i===moveList.length-1?'current':''}><small>{Math.floor(i/2)+1}{i%2?'…':'.'}</small>{move}</span>):<em>Ходы появятся здесь</em>}</div><button className="custom-copy-pgn" onClick={copyPgn} disabled={!moveList.length}><ClipboardCopy size={14}/> PGN</button></div><div className="custom-game-foot"><span>{history.length} ПОЛУХОДОВ</span><span>{Object.keys(board).length} ФИГУР · {holes.length} ДЫР</span><span>{mode==='bot'?'CHAOS AI':'LOCAL MATCH'}</span></div></section></main>;
}
