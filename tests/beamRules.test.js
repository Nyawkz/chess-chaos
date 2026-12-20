import test from 'node:test';
import assert from 'node:assert/strict';
import { beamRaySquares, beamCornerSquares, fireBeam, beamCanFire } from '../src/beamRules.js';

test('Beam ray runs to the edge through occupied squares', () => {
  assert.deepEqual(beamRaySquares('d4', 1, 0, 8, 8), ['e4','f4','g4','h4']);
  assert.deepEqual(beamRaySquares('d4', 0, -1, 8, 8), ['d3','d2','d1']);
});

test('Beam has diagonal activation corners, not rook destinations', () => {
  assert.deepEqual(beamCornerSquares('d4', 8, 8).sort(), ['c3','c5','e3','e5']);
});

test('Firing destroys every non-king piece on the ray, including friendly blockers, but does not move Beam', () => {
  const board = {
    d4: { color:'w', type:'m' },
    e4: { color:'w', type:'p' },
    f4: { color:'b', type:'r' },
    g4: { color:'b', type:'k' },
    h4: { color:'b', type:'q' },
    d5: { color:'w', type:'k' }
  };
  const next = fireBeam(board, 'd4', 1, 0, 8, 8);
  assert.deepEqual(Object.keys(next).sort(), ['d4','d5','g4']);
  assert.equal(next.d4.type, 'm');
  assert.equal(next.g4.type, 'k');
  assert.equal(next.d5.type, 'k');
});

test('Beam firing is possible when a target is on the ray and leaves the own king safe', () => {
  const board = {
    a1: { color:'w', type:'k' },
    d4: { color:'w', type:'m' },
    d7: { color:'b', type:'q' },
    h8: { color:'b', type:'k' }
  };
  assert.equal(beamCanFire(board, 'd4', 0, 1, 8, 8, 'w'), true);
});

test('Beam firing cannot expose its own king to a rook attack', () => {
  const board = {
    a1: { color:'w', type:'k' },
    d4: { color:'w', type:'m' },
    a4: { color:'w', type:'p' },
    h4: { color:'b', type:'r' },
    h8: { color:'b', type:'k' }
  };
  assert.equal(beamCanFire(board, 'd4', 1, 0, 8, 8, 'w'), false);
});
