const DIRECTIONS = [[1,0],[-1,0],[0,1],[0,-1]];

const coords = (square, width) => {
  const file = square.replace(/[0-9]/g, '');
  return [file.charCodeAt(0) - 97, Number(square.match(/[0-9]+$/)?.[0]) - 1];
};
const nameAt = (x, y) => {
  let n = x + 1, file = '';
  while (n) { file = String.fromCharCode(97 + (n - 1) % 26) + file; n = Math.floor((n - 1) / 26); }
  return file + (y + 1);
};

export function beamRaySquares(from, dx, dy, width, height) {
  const [x, y] = coords(from, width), result = [];
  for (let cx = x + dx, cy = y + dy; cx >= 0 && cx < width && cy >= 0 && cy < height; cx += dx, cy += dy) result.push(nameAt(cx, cy));
  return result;
}

export function beamCornerSquares(from, width, height) {
  const [x, y] = coords(from, width);
  return [[-1,-1],[-1,1],[1,-1],[1,1]]
    .map(([dx,dy]) => [x+dx,y+dy])
    .filter(([cx,cy]) => cx>=0 && cx<width && cy>=0 && cy<height)
    .map(([cx,cy]) => nameAt(cx,cy));
}

export function fireBeam(board, from, dx, dy, width, height) {
  const next = Object.fromEntries(Object.entries(board).map(([square,piece]) => [square, {...piece, ...(piece.abilities ? {abilities:[...piece.abilities]} : {})}]));
  for (const square of beamRaySquares(from, dx, dy, width, height)) {
    const piece = next[square];
    if (piece && piece.type !== 'k' && piece.type !== 'c' && piece.type !== 'i') delete next[square];
  }
  return next;
}

export function beamCanFire(board, from, dx, dy, width, height, color, holes = []) {
  const ray = beamRaySquares(from, dx, dy, width, height);
  if (!ray.some(square => board[square] && board[square].type !== 'k' && board[square].type !== 'c')) return false;
  const next = fireBeam(board, from, dx, dy, width, height);
  const ownKing = Object.entries(next).find(([,piece]) => piece.color === color && (piece.type === 'k' || piece.type === 'c'))?.[0];
  if (!ownKing) return true;
  const [kx,ky] = coords(ownKing,width);
  for (const [square,piece] of Object.entries(next)) {
    if (piece.color === (color === 'w' ? 'b' : 'w')) {
      const [x,y] = coords(square,width), dx2=kx-x, dy2=ky-y;
      const types = piece.type === 'c' ? ['k',...(piece.abilities||[]).map(t=>t==='m'?'r':t)] : piece.type === 'm' ? ['r'] : piece.type === 't' ? ['k'] : [piece.type];
      if (types.includes('p') && Math.abs(dx2)===1 && dy2===(piece.color==='w'?1:-1)) return false;
      if (types.includes('n') && Math.abs(dx2)*Math.abs(dy2)===2) return false;
      if (types.includes('k') && Math.max(Math.abs(dx2),Math.abs(dy2))===1) return false;
      const diagonal=Math.abs(dx2)===Math.abs(dy2)&&dx2!==0, straight=(dx2===0)!==(dy2===0);
      if ((types.includes('b')&&diagonal)||(types.includes('r')&&straight)||(types.includes('q')&&(diagonal||straight))) {
        let cx=x+Math.sign(dx2),cy=y+Math.sign(dy2),clear=true;
        while(cx!==kx||cy!==ky){const blocker=nameAt(cx,cy);if(next[blocker]||holes.includes(blocker)){clear=false;break;}cx+=Math.sign(dx2);cy+=Math.sign(dy2);}
        if(clear)return false;
      }
    }
  }
  return true;
}

export function beamThreatensSquare(board, beamSquare, targetSquare, width) {
  const [bx,by]=coords(beamSquare,width),[tx,ty]=coords(targetSquare,width);
  return (bx===tx || by===ty) && (bx!==tx || by!==ty);
}
