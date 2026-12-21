import test from 'node:test';
import assert from 'node:assert/strict';
import { checkerMoves, checkerCapturePaths, applyCheckerMove, checkerAttacksSquare, hasCheckerCapture } from '../src/checkerRules.js';

test('a man moves one diagonal forward and captures in all four diagonal directions', () => {
  const board = { d4: { color: 'w', type: 's' }, e5: { color: 'b', type: 'p' }, c5: { color: 'b', type: 'p' }, e3: { color: 'b', type: 'p' } };
  assert.deepEqual(checkerMoves({ d4: board.d4 }, 'd4', 8, 8), ['c5', 'e5']);
  assert.deepEqual(checkerMoves(board, 'd4', 8, 8).sort(), ['b6', 'f6', 'f2'].sort());
});

test('captures are compulsory for the whole side', () => {
  const board = { a1: { color: 'w', type: 'k' }, h8: { color: 'b', type: 'k' }, c3: { color: 'w', type: 's' }, d4: { color: 'b', type: 'p' }, a2: { color: 'w', type: 'r' } };
  assert.equal(hasCheckerCapture(board, 'w', 8, 8), true);
});

test('a capture sequence removes every jumped enemy piece', () => {
  const board = { b2: { color: 'w', type: 's' }, c3: { color: 'b', type: 'p' }, e5: { color: 'b', type: 'p' } };
  const paths = checkerCapturePaths(board, 'b2', 8, 8);
  assert.ok(paths.some(path => path.to === 'f6' && path.captures.length === 2));
  const result = applyCheckerMove(board, 'b2', 'f6', 8, 8);
  assert.deepEqual(result.captures, ['c3', 'e5']);
  assert.deepEqual(Object.keys(result.board).sort(), ['f6']);
});

test('a man becomes a flying king on the far rank', () => {
  const board = { f7: { color: 'w', type: 's' } };
  const result = applyCheckerMove(board, 'f7', 'g8', 8, 8);
  assert.equal(result.board.g8.king, true);
  assert.deepEqual(checkerMoves(result.board, 'g8', 8, 8).sort(), ['a2','b3','c4','d5','e6','f7','h7'].sort());
});

test('a checker gives check only when the king can actually be jumped', () => {
  assert.equal(checkerAttacksSquare({ c3: { color: 'w', type: 's' }, d4: { color: 'b', type: 'k' } }, 'd4', 'w', 8, 8), true);
  assert.equal(checkerAttacksSquare({ c3: { color: 'w', type: 's' }, d4: { color: 'b', type: 'k' }, e5: { color: 'b', type: 'p' } }, 'd4', 'w', 8, 8), false);
});

test('one checker plus its king cannot checkmate a lone king on an 8x8 board', () => {
  const squares = Array.from({ length: 8 }, (_, y) => Array.from({ length: 8 }, (_, x) => String.fromCharCode(97 + x) + (y + 1))).flat();
  const adjacent = (a, b) => {
    const ax = a.charCodeAt(0), ay = Number(a.slice(1)), bx = b.charCodeAt(0), by = Number(b.slice(1));
    return Math.max(Math.abs(ax - bx), Math.abs(ay - by)) === 1;
  };
  for (const promoted of [false, true]) for (const whiteKing of squares) for (const checker of squares) for (const blackKing of squares) {
    if (new Set([whiteKing, checker, blackKing]).size !== 3 || adjacent(whiteKing, blackKing)) continue;
    const board = { [whiteKing]: { color: 'w', type: 'k' }, [checker]: { color: 'w', type: 's', ...(promoted ? { king: true } : {}) }, [blackKing]: { color: 'b', type: 'k' } };
    if (!checkerAttacksSquare(board, blackKing, 'w', 8, 8)) continue;
    let escape = false;
    const x = blackKing.charCodeAt(0) - 97, y = Number(blackKing.slice(1)) - 1;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx > 7 || ny < 0 || ny > 7) continue;
      const to = String.fromCharCode(97 + nx) + (ny + 1);
      if (to === whiteKing) continue;
      const next = { ...board };
      delete next[blackKing];
      if (to === checker) delete next[checker];
      next[to] = { color: 'b', type: 'k' };
      if (adjacent(whiteKing, to)) continue;
      if (checkerAttacksSquare(next, to, 'w', 8, 8)) continue;
      escape = true;
    }
    assert.equal(escape, true, 'Found an unexpected mate: ' + JSON.stringify({ whiteKing, checker, blackKing }));
  }
});

test('Cannibal with checker ability moves as a flying dame and captures multiple pieces', () => {
  const board = {
    d4: { color: 'w', type: 'c', abilities: ['s'] },
    e5: { color: 'b', type: 'p' },
    g7: { color: 'b', type: 'n' }
  };
  assert.ok(checkerMoves(board, 'd4', 8, 8).includes('h8'));
  const paths = checkerCapturePaths(board, 'd4', 8, 8);
  assert.ok(paths.some(path => path.captures.includes('e5')));
  assert.equal(hasCheckerCapture(board, 'w', 8, 8), true);
  const target = paths.find(path => path.captures.includes('e5')).to;
  const result = applyCheckerMove(board, 'd4', target, 8, 8);
  assert.equal(result.board[target].type, 'c');
  assert.equal(result.board[target].king, true);
  assert.equal(result.board.e5, undefined);
});
