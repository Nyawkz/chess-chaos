import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBoardDimension } from '../src/boardDimensions.js';

test('board dimensions clamp only when committed', () => {
  assert.equal(normalizeBoardDimension('3', 8), 4);
  assert.equal(normalizeBoardDimension('20', 8), 16);
  assert.equal(normalizeBoardDimension('11', 8), 11);
});

test('board dimensions are rounded to whole squares', () => {
  assert.equal(normalizeBoardDimension('7.6', 8), 8);
  assert.equal(normalizeBoardDimension('4.4', 8), 4);
});

test('empty or invalid input preserves the current dimension', () => {
  assert.equal(normalizeBoardDimension('', 12), 12);
  assert.equal(normalizeBoardDimension('abc', 10), 10);
});
