import { DEFAULT_PROMOTION_FILTER } from './advancedPawnRules.js';
const KEY = 'cc-map-library-v1';
const PIECES = new Set(['p', 'n', 'b', 'r', 'q', 'k', 'c', 't', 'm', 's', 'a', 'g', 'z', 'i', 'u']);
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
    const abilities = Array.isArray(piece.abilities) ? [...new Set(piece.abilities.filter(type => ['p','n','b','r','q','t','m'].includes(type)))].slice(0,5) : [];
    clean[square] = { color: piece.color, type: piece.type, ...(piece.type === 'c' && abilities.length ? { abilities } : {}), ...(piece.type === 's' && piece.king === true ? { king: true } : {}) };
  }
  for (const color of ['w', 'b']) {
    if (Object.values(clean).filter(piece => piece.color === color && (piece.type === 'k' || piece.type === 'c')).length > 1) return null;
  }
  return clean;
}
function normalizeLegacyStartingBoard(board, width, height, holes = []) {
  if (width !== 8 || height !== 8) return { board, holes };
  const whiteRoyal = Object.entries(board).find(([, piece]) => piece.color === 'w' && (piece.type === 'k' || piece.type === 'c'))?.[0];
  const blackRoyal = Object.entries(board).find(([, piece]) => piece.color === 'b' && (piece.type === 'k' || piece.type === 'c'))?.[0];
  if (!whiteRoyal || !blackRoyal || Number(whiteRoyal.slice(1)) !== 8 || Number(blackRoyal.slice(1)) !== 1) return { board, holes };
  const normalized = {};
  for (const [square, piece] of Object.entries(board)) normalized[square[0] + String(9 - Number(square.slice(1)))] = piece;
  const normalizedHoles = holes.map(square => square[0] + String(9 - Number(square.slice(1))));
  return { board: normalized, holes: normalizedHoles };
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
  const rawHoles = cleanHoles(value.holes, value.width, value.height, board);
  if (!rawHoles) return null;
  const normalized = normalizeLegacyStartingBoard(board, value.width, value.height, rawHoles);
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 40) : '';
  const rawRules = value.rules && typeof value.rules === 'object' && !Array.isArray(value.rules) ? value.rules : {}; const promotionFilter = {}; for (const [pieceType, defaults] of Object.entries(DEFAULT_PROMOTION_FILTER)) { const raw = rawRules.promotionFilter?.[pieceType]; promotionFilter[pieceType] = Object.fromEntries(Object.keys(defaults).map(type => [type, typeof raw?.[type] === 'boolean' ? raw[type] : defaults[type]])); } const rules = { fallingEmpire: rawRules.fallingEmpire === true, fusion: rawRules.fusion === true, promotionFilter };
  return { id: value.id, name: name || 'Без названия', width: value.width, height: value.height, board: normalized.board, holes: normalized.holes, rules };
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
  const rawHoles = cleanHoles(value.holes, value.width, value.height, board);
  if (!rawHoles) return null;
  const normalized = normalizeLegacyStartingBoard(board, value.width, value.height, rawHoles);
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 40) : '';
  const rawRules = value.rules && typeof value.rules === 'object' && !Array.isArray(value.rules) ? value.rules : {}; const promotionFilter = {}; for (const [pieceType, defaults] of Object.entries(DEFAULT_PROMOTION_FILTER)) { const raw = rawRules.promotionFilter?.[pieceType]; promotionFilter[pieceType] = Object.fromEntries(Object.keys(defaults).map(type => [type, typeof raw?.[type] === 'boolean' ? raw[type] : defaults[type]])); } const rules = { fallingEmpire: rawRules.fallingEmpire === true, fusion: rawRules.fusion === true, promotionFilter };
  return { name: name || 'Импорт', width: value.width, height: value.height, board: normalized.board, holes: normalized.holes, rules };
}
