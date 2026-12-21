import test from 'node:test';
import assert from 'node:assert/strict';
import { parseImportedMap, sanitizeSavedMap, readSavedMaps } from '../src/mapSecurity.js';

const validBoard = { a1: { color: 'w', type: 'k' }, d4: { color: 'b', type: 'k' }, b2: { color: 'w', type: 'p' } };
const validMap = { format: 'chess-chaos-map', version: 1, name: 'Test', width: 4, height: 4, board: validBoard };

test('accepts a valid imported map and copies only supported piece fields', () => {
  const result = parseImportedMap({ ...validMap, board: { ...validBoard, a2: { color: 'w', type: 'p', injected: true } } });
  assert.equal(result.width, 4);
  assert.deepEqual(result.board.a2, { color: 'w', type: 'p' });
  assert.equal(result.board.a2.injected, undefined);
});

test('rejects unsupported format, version and dimensions', () => {
  assert.equal(parseImportedMap({ ...validMap, format: 'other' }), null);
  assert.equal(parseImportedMap({ ...validMap, version: 2 }), null);
  assert.equal(parseImportedMap({ ...validMap, width: 17 }), null);
  assert.equal(parseImportedMap({ ...validMap, height: 4.5 }), null);
  assert.equal(parseImportedMap({ ...validMap, width: 3 }), null);
});

test('rejects malformed, out-of-bounds and non-piece board entries', () => {
  assert.equal(parseImportedMap({ ...validMap, board: [] }), null);
  assert.equal(parseImportedMap({ ...validMap, board: { z99: { color: 'w', type: 'k' } } }), null);
  assert.equal(parseImportedMap({ ...validMap, board: { a5: { color: 'w', type: 'k' } } }), null);
  assert.equal(parseImportedMap({ ...validMap, board: { a1: { color: 'admin', type: 'k' } } }), null);
  assert.equal(parseImportedMap({ ...validMap, board: { a1: { color: 'w', type: 'script' } } }), null);
  assert.equal(parseImportedMap({ ...validMap, board: { a1: 'king' } }), null);
});

test('rejects oversized boards and prototype-shaped keys', () => {
  const many = {};
  for (let i = 0; i < 17; i++) many[String.fromCharCode(97 + i) + '1'] = { color: 'w', type: 'p' };
  assert.equal(parseImportedMap({ ...validMap, width: 16, board: many }), null);
  assert.equal(parseImportedMap({ ...validMap, board: JSON.parse('{"__proto__":{"color":"w","type":"k"}}') }), null);
});

test('sanitizes stored maps and ignores malformed local storage data', () => {
  assert.equal(sanitizeSavedMap({ id: 'x', width: 8, height: 8, board: { a1: { color: 'w', type: 'k' } } }).name, 'Без названия');
  assert.equal(sanitizeSavedMap({ id: 'x', width: 8, height: 8, board: { a1: { color: 'w', type: 'admin' } } }), null);
  globalThis.localStorage = { getItem: () => JSON.stringify([ { id: 'ok', width: 4, height: 4, board: validBoard }, { id: 'bad', width: 99, height: 4, board: {} } ]) };
  const maps = readSavedMaps();
  assert.equal(maps.length, 1);
  assert.equal(maps[0].id, 'ok');
  delete globalThis.localStorage;
});

test('preserves explicit missing cells and rejects collisions with pieces', () => {
  const withHole = parseImportedMap({ ...validMap, holes: ['c3', 'd2'] });
  assert.deepEqual(withHole.holes, ['c3', 'd2']);
  assert.equal(parseImportedMap({ ...validMap, holes: ['a1'] }), null);
  assert.equal(parseImportedMap({ ...validMap, holes: ['z99'] }), null);
  assert.equal(parseImportedMap({ ...validMap, holes: 'c3' }), null);
});

test('repairs the old inverted default setup in saved and imported maps', () => {
  const board = {};
  const back = ['r','n','b','q','k','b','n','r'];
  for (let x = 0; x < 8; x++) {
    const file = String.fromCharCode(97 + x);
    board[file + '1'] = { color: 'b', type: back[x] };
    board[file + '2'] = { color: 'b', type: 'p' };
    board[file + '7'] = { color: 'w', type: 'p' };
    board[file + '8'] = { color: 'w', type: back[x] };
  }
  const fixed = parseImportedMap({ format: 'chess-chaos-map', version: 1, width: 8, height: 8, board });
  assert.deepEqual(fixed.board.a1, { color: 'w', type: 'r' });
  assert.deepEqual(fixed.board.e1, { color: 'w', type: 'k' });
  assert.deepEqual(fixed.board.a8, { color: 'b', type: 'r' });
  assert.deepEqual(fixed.board.e8, { color: 'b', type: 'k' });
  const saved = sanitizeSavedMap({ id: 'legacy', width: 8, height: 8, board });
  assert.deepEqual(saved.board.h2, { color: 'w', type: 'p' });
});

test('repairs legacy orientation when the old king was replaced and pieces were removed', () => {
  const board = {};
  const back = ['r','n','b','q','k','b','n','r'];
  for (let x = 0; x < 8; x++) {
    const file = String.fromCharCode(97 + x);
    board[file + '1'] = { color: 'b', type: back[x] };
    board[file + '2'] = { color: 'b', type: 'p' };
    board[file + '7'] = { color: 'w', type: 'p' };
    board[file + '8'] = { color: 'w', type: back[x] };
  }
  board.e8 = { color: 'w', type: 'c', abilities: ['n'] };
  delete board.a7;
  board.a7 = { color: 'w', type: 't' };
  const imported = parseImportedMap({
    format: 'chess-chaos-map', version: 1, width: 8, height: 8,
    board, holes: ['c4']
  });
  assert.equal(imported.board.e1.type, 'c');
  assert.equal(imported.board.a2.type, 't');
  assert.equal(imported.board.e8.color, 'b');
  assert.deepEqual(imported.holes, ['c5']);
});


test('accepts Beam pieces and preserves an inherited Beam ability', () => {
  const board = {
    a1: { color: 'w', type: 'c', abilities: ['m'] },
    d4: { color: 'b', type: 'k' },
    b2: { color: 'w', type: 'm' },
    c2: { color: 'b', type: 'm' }
  };
  const imported = parseImportedMap({ ...validMap, board });
  assert.equal(imported.board.b2.type, 'm');
  assert.equal(imported.board.c2.type, 'm');
  assert.deepEqual(imported.board.a1.abilities, ['m']);
});


test('accepts checkers and preserves the promoted king flag in saved maps', () => {
  const board = {
    a1: { color: 'w', type: 'k' },
    h8: { color: 'b', type: 'k' },
    c3: { color: 'w', type: 's' },
    d4: { color: 'b', type: 's', king: true }
  };
  const imported = parseImportedMap({ format: 'chess-chaos-map', version: 1, width: 8, height: 8, board });
  assert.equal(imported.board.c3.type, 's');
  assert.equal(imported.board.d4.king, true);
  assert.equal(sanitizeSavedMap({ id: 'checkers', width: 8, height: 8, board }).board.d4.king, true);
});


test('preserves supported custom rules when importing and saving maps', () => {
  const imported = parseImportedMap({ ...validMap, rules: { fallingEmpire: true, fusion: true, unknown: true } });
  assert.deepEqual(imported.rules, { fallingEmpire: true, fusion: true, promotionFilter: { p: { q: true, r: true, b: true, n: true, k: false }, u: { t: true, m: true, s: true, a: true, g: true, z: true, i: true, c: false } } });
  const saved = sanitizeSavedMap({ id: 'rules', ...validMap, rules: { fallingEmpire: true, fusion: false } });
  assert.deepEqual(saved.rules, { fallingEmpire: true, fusion: false, promotionFilter: { p: { q: true, r: true, b: true, n: true, k: false }, u: { t: true, m: true, s: true, a: true, g: true, z: true, i: true, c: false } } });
  const legacy = sanitizeSavedMap({ id: 'legacy-rules', width: 4, height: 4, board: validBoard });
  assert.deepEqual(legacy.rules, { fallingEmpire: false, fusion: false, promotionFilter: { p: { q: true, r: true, b: true, n: true, k: false }, u: { t: true, m: true, s: true, a: true, g: true, z: true, i: true, c: false } } });
});

test('accepts Advanced Pawns in imported maps', () => {
  const result = parseImportedMap({ ...validMap, board: { ...validBoard, c3: { color: 'w', type: 'u' } } });
  assert.equal(result.board.c3.type, 'u');
});

test('accepts all four new custom pieces in imported maps', () => {
  const result = parseImportedMap({
    ...validMap,
    board: {
      ...validBoard,
      a2: { color: 'w', type: 'a' },
      b3: { color: 'b', type: 'g' },
      c2: { color: 'w', type: 'z' },
      d3: { color: 'b', type: 'i' }
    }
  });
  assert.equal(result.board.a2.type, 'a');
  assert.equal(result.board.b3.type, 'g');
  assert.equal(result.board.c2.type, 'z');
  assert.equal(result.board.d3.type, 'i');
});
