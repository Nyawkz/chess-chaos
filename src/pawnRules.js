const fileIndex = (square) => {
  const file = square.replace(/[0-9]/g, '');
  return [...file].reduce((value, char) => value * 26 + char.charCodeAt(0) - 96, 0) - 1;
};

const rankIndex = (square) => Number(square.match(/[0-9]+$/)?.[0]) - 1;
const squareAt = (x, y) => {
  let value = x + 1;
  let file = '';
  while (value > 0) {
    file = String.fromCharCode(97 + (value - 1) % 26) + file;
    value = Math.floor((value - 1) / 26);
  }
  return file + (y + 1);
};

/** Legal pawn movement destinations. Diagonal movement is capture-only. */
export function pawnMoves(board, from, width, height, holes = []) {
  const pawn = board[from];
  if (!pawn) return [];
  const x = fileIndex(from);
  const y = rankIndex(from);
  const direction = pawn.color === 'w' ? 1 : -1;
  const destinations = [];
  const isOpen = (xx, yy) => {
    if (xx < 0 || xx >= width || yy < 0 || yy >= height) return false;
    const square = squareAt(xx, yy);
    return !holes.includes(square) && !board[square];
  };

  if (isOpen(x, y + direction)) {
    destinations.push(squareAt(x, y + direction));
    const startingRank = pawn.color === 'w' ? 1 : height - 2;
    if (y === startingRank && isOpen(x, y + direction * 2)) {
      destinations.push(squareAt(x, y + direction * 2));
    }
  }

  for (const dx of [-1, 1]) {
    const xx = x + dx;
    const yy = y + direction;
    if (xx < 0 || xx >= width || yy < 0 || yy >= height) continue;
    const target = squareAt(xx, yy);
    const piece = board[target];
    if (piece && piece.color !== pawn.color && piece.type !== 'k' && piece.type !== 'c' && piece.type !== 'i' && !holes.includes(target)) {
      destinations.push(target);
    }
  }

  return destinations;
}

/** Pawn attack geometry, independent of whether the target square is occupied. */
export function pawnAttacksSquare(from, target, color) {
  const dx = Math.abs(fileIndex(target) - fileIndex(from));
  const dy = rankIndex(target) - rankIndex(from);
  return dx === 1 && dy === (color === 'w' ? 1 : -1);
}
