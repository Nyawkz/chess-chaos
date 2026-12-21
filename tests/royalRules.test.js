import test from 'node:test';
import assert from 'node:assert/strict';
import { canCaptureRoyalTarget } from '../src/royalRules.js';

test('no piece may capture either royal king, including its own king', () => {
  const board = { e1: { type: 'k', color: 'w' }, e8: { type: 'c', color: 'b' }, d4: { type: 'p', color: 'b' } };
  assert.equal(canCaptureRoyalTarget(board, 'e1'), false);
  assert.equal(canCaptureRoyalTarget(board, 'e8'), false);
  assert.equal(canCaptureRoyalTarget(board, 'd4'), true);
  assert.equal(canCaptureRoyalTarget(board, 'a1'), true);
});
