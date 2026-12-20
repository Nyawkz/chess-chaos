const KEY = 'cc-map-library-v1';
const PIECES = new Set(['p', 'n', 'b', 'r', 'q', 'k', 'c', 't']);
const FILE_INDEX = file => file.charCodeAt(0) - 97;
function cleanBoard(board, width, height) {
  if (!board || typeof board !== 'object' || Array.isArray(board)) return null;
  const entries = Object.entries(board);
  if (entries.length > width * height) return null;
  const clean = {};
  for (const [square, piece] of entries) {
    if (!/^[a-p](?:[1-9]|1[0-6])$/.test(square)) return null;
    const file = FILE_INDEX(square[0]), rank = Number(square.slice(1));
    if (file < 0 || file >= width || rank < 1 || rank > height) return null;
    if (!piece || typeof piece !== 'object' || Array.isArray(piece)) return null;
    if (!['w', 'b'].includes(piece.color) || !PIECES.has(piece.type)) return null;
    const abilities = Array.isArray(piece.abilities) ? [...new Set(piece.abilities.filter(type => ['p','n','b','r','q','t'].includes(type)))].slice(0,5) : [];
    clean[square] = { color: piece.color, type: piece.type, ...(piece.type === 'c' && abilities.length ? { abilities } : {}) };
  }
  for (const color of ['w', 'b']) {
    if (Object.values(clean).filter(piece => piece.color === color && (piece.type === 'k' || piece.type === 'c')).length > 1) return null;
  }
  return clean;
}
function normalizeLegacyStartingBoard(board, width, height) {
  if (width !== 8 || height !== 8 || Object.keys(board).length !== 32) return board;
  if (board.e8?.color !== 'w' || board.e8?.type !== 'k' || board.e1?.color !== 'b' || board.e1?.type !== 'k') return board;
  for (let file = 0; file < 8; file++) {
    const letter = String.fromCharCode(97 + file);
    if (board[letter + '7']?.color !== 'w' || board[letter + '7']?.type !== 'p' ||
        board[letter + '2']?.color !== 'b' || board[letter + '2']?.type !== 'p') return board;
  }
  const normalized = {};
  for (const [square, piece] of Object.entries(board)) normalized[square[0] + String(9 - Number(square.slice(1)))] = piece;
  return normalized;
}
function normalizeLegacyHoles(holes, board, width, height) {
  if (width !== 8 || height !== 8 || Object.keys(board).length !== 32) return holes;
  return holes;
}
function validSize(width, height) {
  return Number.isInteger(width) && Number.isInteger(height) && width >= 4 && width <= 16 && height >= 4 && height <= 16;
}
export function sanitizeSavedMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (typeof value.id !== 'string' || value.id.length < 1 || value.id.length > 80) return null;
  if (!validSize(value.width, value.height)) return null;
  const board = cleanBoard(value.board, value.width, value.height);
  if (!board) return null;
  const normalizedBoard = normalizeLegacyStartingBoard(board, value.width, value.height);
  const holes = cleanHoles(value.holes, value.width, value.height, normalizedBoard);
  if (!holes) return null;
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 40) : '';
  return { id: value.id, name: name || 'Без названия', width: value.width, height: value.height, board: normalizedBoard, holes };
}
function cleanHoles(value, width, height, board) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > width * height) return null;
  const result = [...new Set(value)];
  for (const square of result) {
    if (typeof square !== 'string' || !/^[a-p](?:[1-9]|1[0-6])$/.test(square)) return null;
    const file = FILE_INDEX(square[0]), rank = Number(square.slice(1));
    if (file < 0 || file >= width || rank < 1 || rank > height || board[square]) return null;
  }
  return result;
}
export function readSavedMaps() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.slice(-100).map(sanitizeSavedMap).filter(Boolean);
  } catch { return []; }
}
export function parseImportedMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (value.format !== 'chess-chaos-map' || value.version !== 1) return null;
  if (!validSize(value.width, value.height)) return null;
  const board = cleanBoard(value.board, value.width, value.height);
  if (!board) return null;
  const normalizedBoard = normalizeLegacyStartingBoard(board, value.width, value.height);
  const holes = cleanHoles(value.holes, value.width, value.height, normalizedBoard);
  if (!holes) return null;
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 40) : '';
  return { name: name || 'Импорт', width: value.width, height: value.height, board: normalizedBoard, holes };
}
