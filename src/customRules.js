const fileNames = width => Array.from({length:width},(_,i)=>{let value=i+1,file='';while(value){file=String.fromCharCode(97+(value-1)%26)+file;value=Math.floor((value-1)/26)}return file});
const coords = (square,width) => [fileNames(width).indexOf(square.replace(/[0-9]/g,'')),Number(square.match(/[0-9]+$/)?.[0])-1];
const squareAt = (x,y,width) => fileNames(width)[x]+(y+1);

export function identifyPieces(board){
 return Object.fromEntries(Object.entries(board||{}).map(([square,piece])=>[square,{...piece,id:piece.id||`piece-${square}-${piece.color}-${piece.type}`}]));
}

export function findFusionPair(board,bishopSquare,color,width,movedIds=new Set(),clickedSquare=null){
 const bishop=board[bishopSquare];if(!bishop||bishop.type!=='b'||bishop.color!==color||movedIds.has(bishop.id))return null;
 const [bx,by]=coords(bishopSquare,width),pairs=[];
 for(const [rookSquare,rook] of Object.entries(board)){
  if(rook.type!=='r'||rook.color!==color||movedIds.has(rook.id))continue;
  const [rx,ry]=coords(rookSquare,width),sameLine=bx===rx||by===ry,distance=Math.max(Math.abs(rx-bx),Math.abs(ry-by));
  if(!sameLine||distance<2)continue;
  const dx=Math.sign(rx-bx),dy=Math.sign(ry-by);
  if(clickedSquare){const [cx,cy]=coords(clickedSquare,width),clickDistance=Math.max(Math.abs(cx-bx),Math.abs(cy-by));if(!clickDistance||Math.sign(cx-bx)!==dx||Math.sign(cy-by)!==dy||clickDistance>distance)continue;}
  let x=bx+dx,y=by+dy,clear=true;while(x!==rx||y!==ry){if(board[squareAt(x,y,width)]){clear=false;break}x+=dx;y+=dy;}
  if(!clear)continue;
  const middle=squareAt(Math.floor((bx+rx)/2),Math.floor((by+ry)/2),width);
  if(board[middle])continue;
  pairs.push({bishopSquare,rookSquare,middle,distance});
 }
 return pairs.sort((a,b)=>a.distance-b.distance)[0]||null;
}

export function chooseFallingSquare(board,width,height,holes=[],random=Math.random){
 const royalSquares=new Set(Object.entries(board).filter(([,piece])=>piece.type==='k'||piece.type==='c'||piece.type==='i').map(([square])=>square));
 const candidates=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const square=squareAt(x,y,width);if(!holes.includes(square)&&!royalSquares.has(square))candidates.push(square)}
 if(!candidates.length)return null;
 const index=Math.max(0,Math.min(candidates.length-1,Math.floor(random()*candidates.length)));
 return candidates[index];
}
