import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseFallingSquare, findFusionPair, identifyPieces } from '../src/customRules.js';

test('Falling Empire never selects a king or king-cannibal square', () => {
  const board = {
    a1: { color: 'w', type: 'k' },
    d4: { color: 'b', type: 'c' },
    a2: { color: 'w', type: 'r' },
    b2: { color: 'w', type: 'i' }
  };
  const fallen = chooseFallingSquare(board, 4, 4, [], () => 4/14);
  assert.notEqual(fallen, 'a1');
  assert.notEqual(fallen, 'd4');
  assert.notEqual(fallen, 'b2');
});

test('Falling Empire only chooses existing board cells that have not already fallen', () => {
  const fallen = chooseFallingSquare({}, 4, 4, ['a1','b1'], () => 0);
  assert.equal(fallen, 'c1');
});

test('an unmoved rook and bishop on a clear rank fuse into a queen at the midpoint', () => {
  const board = {
    b1: { color: 'w', type: 'b', id: 'bishop' },
    g1: { color: 'w', type: 'r', id: 'rook' }
  };
  assert.deepEqual(findFusionPair(board, 'b1', 'w', 8, new Set()), {
    bishopSquare: 'b1', rookSquare: 'g1', middle: 'd1', distance: 5
  });
});

test('fusion requires a click toward the rook and rejects moved or blocked pieces', () => {
  const board = {
    b1: { color: 'w', type: 'b', id: 'bishop' },
    g1: { color: 'w', type: 'r', id: 'rook' }
  };
  assert.equal(findFusionPair(board, 'b1', 'w', 8, new Set(), 'a1'), null);
  assert.equal(findFusionPair(board, 'b1', 'w', 8, new Set(['rook'])), null);
  assert.equal(findFusionPair({ ...board, d1: { color: 'w', type: 'p' } }, 'b1', 'w', 8, new Set()), null);
});

test('fusion is restricted to pieces of the same color and one rank or file', () => {
  const board = {
    b1: { color: 'w', type: 'b', id: 'bishop' },
    g1: { color: 'b', type: 'r', id: 'rook' },
    h6: { color: 'w', type: 'r', id: 'other-rook' }
  };
  assert.equal(findFusionPair(board, 'b1', 'w', 8, new Set()), null);
});

test('custom map initialization assigns stable IDs to every piece and preserves existing IDs', () => {
  const board = {
    a1: { color: 'w', type: 'k' },
    b1: { color: 'w', type: 'b', id: 'existing-bishop' }
  };
  const identified = identifyPieces(board);
  assert.equal(typeof identified.a1.id, 'string');
  assert.ok(identified.a1.id.length > 0);
  assert.equal(identified.b1.id, 'existing-bishop');
  assert.deepEqual(identified.a1, { color: 'w', type: 'k', id: 'piece-a1-w-k' });
});
