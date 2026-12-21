const FILES = n => Array.from({ length: n }, (_, i) => String.fromCharCode(97 + i));
const square = (x, y) => FILES(26)[x] + (y + 1);
const coords = (value, width) => [FILES(width).indexOf(value.replace(/[0-9]/g, '')), Number(value.match(/[0-9]+$/)?.[0]) - 1];
const inside = (x, y, width, height) => x >= 0 && x < width && y >= 0 && y < height;
const DIAGONALS = [[1,1],[1,-1],[-1,1],[-1,-1]];

const isChecker = piece => piece?.type === 's' || (piece?.type === 'c' && (piece.abilities || []).includes('s'));
function capturePaths(board, from, width, height, holes = []) {
  const original = board[from];
  if (!isChecker(original)) return [];
  const piece = original.type === 'c' ? { ...original, king: true } : original;
  const [sx, sy] = coords(from, width);
  const initial = { ...board };
  delete initial[from];
  const results = [];

  const visit = (position, x, y, isKing, captured, visited) => {
    const options = [];
    for (const [dx, dy] of DIAGONALS) {
      let nx = x + dx, ny = y + dy;
      if (!inside(nx, ny, width, height)) continue;
      if (isKing) {
        while (inside(nx, ny, width, height) && !position[square(nx, ny)] && !holes.includes(square(nx, ny))) {
          nx += dx; ny += dy;
        }
        if (!inside(nx, ny, width, height) || holes.includes(square(nx, ny))) continue;
        const victimSquare = square(nx, ny), victim = position[victimSquare];
        if (!victim || victim.color === piece.color || victim.type === 'k' || victim.type === 'c' || victim.type === 'i') continue;
        let lx = nx + dx, ly = ny + dy;
        while (inside(lx, ly, width, height) && !position[square(lx, ly)] && !holes.includes(square(lx, ly))) {
          options.push({ victimSquare, lx, ly, dx, dy });
          lx += dx; ly += dy;
        }
      } else {
        const victimSquare = square(nx, ny), victim = position[victimSquare];
        const lx = nx + dx, ly = ny + dy;
        if (!inside(lx, ly, width, height) || holes.includes(victimSquare) || holes.includes(square(lx, ly))) continue;
        if (victim && victim.color !== piece.color && victim.type !== 'k' && victim.type !== 'c' && victim.type !== 'i' && !position[square(lx, ly)]) {
          options.push({ victimSquare, lx, ly, dx, dy });
        }
      }
    }

    if (!options.length) {
      if (captured.length) results.push({ to: square(x, y), captures: [...captured], king: isKing });
      return;
    }

    for (const option of options) {
      const landing = square(option.lx, option.ly);
      if (visited.has(landing)) continue;
      const next = { ...position };
      delete next[square(x, y)];
      delete next[option.victimSquare];
      const promoted = isKing || (piece.color === 'w' ? option.ly === height - 1 : option.ly === 0);
      next[landing] = { ...piece, ...(promoted ? { king: true } : {}) };
      const nextVisited = new Set(visited);
      nextVisited.add(landing);
      visit(next, option.lx, option.ly, promoted, [...captured, option.victimSquare], nextVisited);
    }
  };

  visit(initial, sx, sy, !!piece.king, [], new Set([from]));
  return results;
}

export function checkerCapturePaths(board, from, width, height, holes = []) {
  return capturePaths(board, from, width, height, holes);
}

export function hasCheckerCapture(board, color, width, height, holes = []) {
  return Object.entries(board).some(([from, piece]) =>
    piece.color === color && isChecker(piece) && capturePaths(board, from, width, height, holes).length > 0
  );
}

export function checkerMoves(board, from, width, height, holes = []) {
  const piece = board[from];
  if (!isChecker(piece)) return [];
  const captures = capturePaths(board, from, width, height, holes);
  if (captures.length) return [...new Set(captures.map(path => path.to))];

  const [x, y] = coords(from, width), out = [];
  if (piece.king || piece.type === 'c') {
    for (const [dx, dy] of DIAGONALS) {
      let nx = x + dx, ny = y + dy;
      while (inside(nx, ny, width, height)) {
        const to = square(nx, ny);
        if (board[to] || holes.includes(to)) break;
        out.push(to);
        nx += dx; ny += dy;
      }
    }
  } else {
    const dy = piece.color === 'w' ? 1 : -1;
    for (const dx of [-1, 1]) {
      const nx = x + dx, ny = y + dy;
      if (!inside(nx, ny, width, height)) continue;
      const to = square(nx, ny);
      if (!board[to] && !holes.includes(to)) out.push(to);
    }
  }
  return out;
}

export function applyCheckerMove(board, from, to, width, height, holes = []) {
  const piece = board[from];
  if (!isChecker(piece)) return null;
  const paths = capturePaths(board, from, width, height, holes)
    .filter(path => path.to === to)
    .sort((a, b) => b.captures.length - a.captures.length);
  const next = { ...board };
  delete next[from];
  let captures = [];
  let king = !!piece.king;
  if (paths.length) {
    captures = paths[0].captures;
    king = paths[0].king;
    for (const victim of captures) delete next[victim];
  } else {
    const [x, y] = coords(to, width);
    if (!checkerMoves(board, from, width, height, holes).includes(to)) return null;
    king = king || (piece.color === 'w' ? y === height - 1 : y === 0);
  }
  next[to] = { ...piece, ...(piece.type === 'c' || king ? { king: true } : {}) };
  return { board: next, captures, king };
}

export function checkerAttacksSquare(board, target, color, width, height, holes = []) {
  if (!target) return false;
  const [tx, ty] = coords(target, width);
  for (const [from, piece] of Object.entries(board)) {
    if (!isChecker(piece) || piece.color !== color) continue;
    const [x, y] = coords(from, width), dx = tx - x, dy = ty - y;
    if (Math.abs(dx) !== Math.abs(dy) || dx === 0) continue;
    const sx = Math.sign(dx), sy = Math.sign(dy);
    if (!piece.king && piece.type !== 'c') {
      if (Math.abs(dx) !== 1) continue;
      const lx = tx + sx, ly = ty + sy;
      if (inside(lx, ly, width, height) && !board[square(lx, ly)] && !holes.includes(square(lx, ly))) return true;
      continue;
    }
    let cx = x + sx, cy = y + sy, clear = true;
    while (cx !== tx || cy !== ty) {
      const at = square(cx, cy);
      if (board[at] || holes.includes(at)) { clear = false; break; }
      cx += sx; cy += sy;
    }
    if (!clear) continue;
    cx = tx + sx; cy = ty + sy;
    while (inside(cx, cy, width, height) && !holes.includes(square(cx, cy))) {
      if (board[square(cx, cy)]) break;
      return true;
    }
  }
  return false;
}
