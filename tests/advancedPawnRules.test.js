import test from 'node:test';
import assert from 'node:assert/strict';
import { ADVANCED_PAWN_PROMOTIONS, STANDARD_PAWN_PROMOTIONS, DEFAULT_PROMOTION_FILTER, promotionChoices, promoteAdvancedPawn } from '../src/advancedPawnRules.js';

test('Advanced Pawn can promote to every supported special piece and nothing else', () => {
  const pawn = { color: 'w', type: 'u', id: 'advanced-1' };
  assert.deepEqual(ADVANCED_PAWN_PROMOTIONS, ['t', 'm', 's', 'a', 'g', 'z', 'i', 'c']);
  for (const type of ADVANCED_PAWN_PROMOTIONS) {
    const promoted = promoteAdvancedPawn(pawn, type);
    assert.equal(promoted.type, type);
    assert.equal(promoted.color, 'w');
    assert.equal(promoted.id, 'advanced-1');
    assert.equal(promoted.king, type === 's' ? true : undefined);
  }
  for (const type of ['p', 'q', 'r', 'b', 'n', 'k', 'u', 'x']) {
    assert.equal(promoteAdvancedPawn(pawn, type), null);
  }
  assert.equal(promoteAdvancedPawn({ color: 'w', type: 'p' }, 't'), null);
});

test('promotion filter exposes only enabled targets for each pawn type', () => {
  assert.deepEqual(STANDARD_PAWN_PROMOTIONS, ['q','r','b','n','k']);
  assert.deepEqual(promotionChoices('p', DEFAULT_PROMOTION_FILTER), ['q','r','b','n']);
  assert.deepEqual(promotionChoices('u', DEFAULT_PROMOTION_FILTER), ['t','m','s','a','g','z','i']);
  const filter = { p: { q: false, r: true, b: false, n: false, k: true }, u: { t: false, m: false, s: false, a: false, g: false, z: false, i: false, c: true } };
  assert.deepEqual(promotionChoices('p', filter), ['r','k']);
  assert.deepEqual(promotionChoices('u', filter), ['c']);
});
