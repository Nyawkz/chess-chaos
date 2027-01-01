import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPgnLine } from '../src/pgn.js';

test('PGN includes all white and black moves and the result', () => {
  assert.equal(formatPgnLine(['d4', 'e5', 'Kd2'], '1-0'), '1. d4 e5 2. Kd2 1-0');
  assert.equal(formatPgnLine(['!f4', 'Si8', 'Kd2', 'e6'], '0-1'), '1. !f4 Si8 2. Kd2 e6 0-1');
  assert.equal(formatPgnLine(['e4+', 'e5', 'Qh5#'], '1-0'), '1. e4+ e5 2. Qh5# 1-0');
  assert.equal(formatPgnLine([], '0-0'), '');
});

test('PGN does not truncate long games', () => {
  const moves = Array.from({ length: 42 }, (_, index) => `M${index + 1}`);
  const pgn = formatPgnLine(moves, '0-0');
  assert.match(pgn, /M1/);
  assert.match(pgn, /M42/);
  assert.equal((pgn.match(/\d+\./g) || []).length, 21);
  assert.ok(pgn.endsWith('0-0'));
});
