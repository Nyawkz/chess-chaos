const files = width => Array.from({length:width},(_,i)=>{let n=i+1,s='';while(n){s=String.fromCharCode(97+(n-1)%26)+s;n=Math.floor((n-1)/26)}return s});
const coords = (square,width) => [files(width).indexOf(square.replace(/[0-9]/g,'')),Number(square.match(/[0-9]+$/)?.[0])-1];
const at = (x,y,width) => files(width)[x]+(y+1);
const inside = (x,y,w,h) => x>=0&&x<w&&y>=0&&y<h;

export function guardianAt(board,target,color,width){
 const [x,y]=coords(target,width);
 return Object.entries(board).some(([square,p])=>{
  if(!(p.type==='g'||(p.type==='c'&&(p.abilities||[]).includes('g')))||p.color!==color||square===target)return false;
  const [gx,gy]=coords(square,width);
  return Math.abs(gx-x)<=1&&Math.abs(gy-y)<=1;
 });
}
export function guardianCapture(board,from,to,width){
 const attacker=board[from],victim=board[to];
 if(!attacker||!victim||victim.type==='k'||victim.type==='c'||victim.type==='i')return null;
 if(guardianAt(board,to,victim.color,width)&&attacker.color!==victim.color&&attacker.type==='i'){const next={...board};delete next[from];delete next[to];next[to]=attacker;return {board:next,captured:[victim],annihilated:false};}
 if(guardianAt(board,to,victim.color,width)&&attacker.color!==victim.color){
  const next={...board};delete next[from];delete next[to];
  return {board:next,captured:[attacker,victim],annihilated:true};
 }
 return null;
}
export function specialPieceMoves(board,from,width,height,holes=[],assassinNext='b',snailReady=true){
 const p=board[from];if(!p)return [];
 const [x,y]=coords(from,width),out=[];
 const add=(xx,yy)=>{
  if(!inside(xx,yy,width,height))return false;
  const to=at(xx,yy,width);if(holes.includes(to))return false;
  const target=board[to];
  if(!target){out.push(to);return true;}
  if(p.type==='i'){if(target.color===p.color||target.type==='i'||target.type==='k'||target.type==='c')return false;out.push(to);return false;}
  if(target.type==='i'||target.type==='k'||target.type==='c')return false;
  if(p.type==='z')return false;
  if(target.color!==p.color)out.push(to);
  return false;
 };
 if(p.type==='a'){
  const dirs=assassinNext==='r'?[[1,0],[-1,0],[0,1],[0,-1]]:[[1,1],[1,-1],[-1,1],[-1,-1]];
  for(const [dx,dy] of dirs)for(let step=1;step<=3;step++){if(!add(x+dx*step,y+dy*step))break;}
 }else if(p.type==='g'){
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])for(let step=1;step<width+height;step++){if(!add(x+dx*step,y+dy*step))break;}
 }else if(p.type==='z'){
  for(const [dx,dy] of [[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]])for(let step=1;step<width+height;step++){if(!add(x+dx*step,y+dy*step))break;}
 }else if(p.type==='i'&&snailReady){
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)if(dx||dy)add(x+dx,y+dy);
 }
 return [...new Set(out)];
}
export function expireRevivedPieces(board,ply){
 const next={...board};
 for(const [square,piece] of Object.entries(next))if(piece.revivedUntil!=null&&piece.revivedUntil<=ply)delete next[square];
 return next;
}
export function revivePiece(board,graveyard,index,color,to,ply){
 const dead=graveyard[index];if(!dead||dead.color!==color||board[to])return null;
 return {...board,[to]:{...dead,revivedUntil:ply+5,revived:true,id:'revived-'+color+'-'+ply+'-'+to}};
}
export function assassinDoubleEligible(rage,piece){return rage>=3&&piece?.type==='a';}

export function guardianCheckerCapture(board,from,capturedSquares,width){
 const protectedSquare=capturedSquares.find(square=>{const victim=board[square];return victim&&guardianAt(board,square,victim.color,width);});
 if(!protectedSquare)return null;
 const next={...board};delete next[from];
 for(const square of capturedSquares)delete next[square];
 return {board:next,captured:[board[from],...capturedSquares.map(square=>board[square]).filter(Boolean)],annihilated:true};
}

export function assassinMoves(board,from,width,height,holes=[],assassinNext='b'){
 const piece=board[from];if(!piece)return [];
 return specialPieceMoves({...board,[from]:{...piece,type:'a'}},from,width,height,holes,assassinNext,true);
}

export const CANNIBAL_INHERITABLE_TYPES = Object.freeze(['p','n','b','r','q','t','m','s','a','g','z','i']);
export function inheritCannibalAbilities(cannibal, capturedPieces = []) {
 if(cannibal?.type!=='c')return cannibal;
 const gained=capturedPieces.flatMap(piece=>piece?[piece.type,...(piece.abilities||[])]:[]);
 const abilities=[...new Set([...(cannibal.abilities||[]),...gained].filter(type=>CANNIBAL_INHERITABLE_TYPES.includes(type)))];
 const gainsChecker=capturedPieces.some(piece=>piece?.type==='s'||piece?.king);
 return {...cannibal,abilities,...(gainsChecker?{king:true}:{})};
}

export function recordOpponentCaptures(graveyard, capturedPieces, capturerColor) {
 const previous = Array.isArray(graveyard) ? graveyard : [];
 const captured = Array.isArray(capturedPieces) ? capturedPieces : [];
 return [...previous, ...captured.filter(piece => piece && piece.color !== capturerColor)];
}
