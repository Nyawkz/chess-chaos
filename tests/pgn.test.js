import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPgnLine } from '../src/pgn.js';

test('PGN is copied as one standard line with paired white and black moves', () => {
  assert.equal(formatPgnLine(['d4', 'e5', 'Kd2']), '1. d4 e5 2. Kd2');
  assert.equal(formatPgnLine(['!f4', 'Si8', 'Kd2', 'e6']), '1. !f4 Si8 2. Kd2 e6');
  assert.equal(formatPgnLine([]), '');
});
