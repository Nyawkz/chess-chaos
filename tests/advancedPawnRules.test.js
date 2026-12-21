import test from 'node:test';
import assert from 'node:assert/strict';
import { ADVANCED_PAWN_PROMOTIONS, promoteAdvancedPawn } from '../src/advancedPawnRules.js';

test('Advanced Pawn can promote to every supported special piece and nothing else', () => {
  const pawn = { color: 'w', type: 'u', id: 'advanced-1' };
  assert.deepEqual(ADVANCED_PAWN_PROMOTIONS, ['t', 'm', 's', 'a', 'g', 'z', 'i']);
  for (const type of ADVANCED_PAWN_PROMOTIONS) {
    const promoted = promoteAdvancedPawn(pawn, type);
    assert.equal(promoted.type, type);
    assert.equal(promoted.color, 'w');
    assert.equal(promoted.id, 'advanced-1');
    assert.equal(promoted.king, type === 's' ? true : undefined);
  }
  for (const type of ['p', 'q', 'r', 'b', 'n', 'k', 'c', 'u', 'x']) {
    assert.equal(promoteAdvancedPawn(pawn, type), null);
  }
  assert.equal(promoteAdvancedPawn({ color: 'w', type: 'p' }, 't'), null);
});
