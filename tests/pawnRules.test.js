import test from 'node:test';
import assert from 'node:assert/strict';
import { pawnMoves, pawnAttacksSquare } from '../src/pawnRules.js';

test('12x8 pawns move forward one or two ranks from their own starting rank', () => {
  const board = {
    c2: { color: 'w', type: 'p' },
    j7: { color: 'b', type: 'p' }
  };
  assert.deepEqual(pawnMoves(board, 'c2', 12, 8), ['c3', 'c4']);
  assert.deepEqual(pawnMoves(board, 'j7', 12, 8), ['j6', 'j5']);
});

test('pawns cannot move diagonally into empty squares', () => {
  const board = { f4: { color: 'w', type: 'p' } };
  assert.deepEqual(pawnMoves(board, 'f4', 12, 8), ['f5']);
  assert.equal(pawnAttacksSquare('f4', 'e5', 'w'), true);
  assert.equal(pawnAttacksSquare('f4', 'g5', 'w'), true);
});

test('pawns capture diagonally only occupied enemy non-royal pieces', () => {
  const board = {
    f4: { color: 'w', type: 'p' },
    e5: { color: 'b', type: 'n' },
    g5: { color: 'w', type: 'n' },
    f5: { color: 'b', type: 'n' },
    g3: { color: 'b', type: 'k' }
  };
  assert.deepEqual(pawnMoves(board, 'f4', 12, 8), ['e5']);
});

test('black pawns capture downwards and holes block forward and capture movement', () => {
  const board = {
    d6: { color: 'b', type: 'p' },
    c5: { color: 'w', type: 'n' },
    e5: { color: 'w', type: 'n' }
  };
  assert.deepEqual(pawnMoves(board, 'd6', 12, 8, ['d5', 'c5']), ['e5']);
  assert.equal(pawnAttacksSquare('d6', 'c5', 'b'), true);
});

test('pawn coordinates support multi-letter files', () => {
  const board = { aa2: { color: 'w', type: 'p' } };
  assert.deepEqual(pawnMoves(board, 'aa2', 30, 8), ['aa3', 'aa4']);
});


test('12x8 black pawn on k7 cannot move backwards diagonally to l8', () => {
  const board = {
    k7: { color: 'b', type: 'p' },
    l8: { color: 'w', type: 'n' }
  };
  assert.deepEqual(pawnMoves(board, 'k7', 12, 8), ['k6', 'k5']);
  assert.equal(pawnMoves(board, 'k7', 12, 8).includes('l8'), false);
  assert.equal(pawnAttacksSquare('k7', 'l8', 'b'), false);
});

test('12x8 white pawn on k7 may capture diagonally forward to l8', () => {
  const board = {
    k7: { color: 'w', type: 'p' },
    l8: { color: 'b', type: 'n' }
  };
  assert.deepEqual(pawnMoves(board, 'k7', 12, 8), ['k8', 'l8']);
  assert.equal(pawnAttacksSquare('k7', 'l8', 'w'), true);
});

test('pawns cannot capture the immortal snail', () => {
  const board = {
    f4: { color: 'w', type: 'p' },
    e5: { color: 'b', type: 'i' },
    g5: { color: 'b', type: 'n' }
  };
  assert.deepEqual(pawnMoves(board, 'f4', 12, 8), ['f5', 'g5']);
});
