import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLoyaltyTier,
  calculatePointsEarned,
  calculateRedemption
} from '../src/utils/loyalty.js';

describe('Loyalty Domain Logic', () => {
  it('assigns Bronze, Silver, and Gold tiers based on cumulative spend', () => {
    assert.equal(calculateLoyaltyTier(0), 'Bronze');
    assert.equal(calculateLoyaltyTier(149999), 'Bronze');
    assert.equal(calculateLoyaltyTier(150000), 'Silver');
    assert.equal(calculateLoyaltyTier(349999), 'Silver');
    assert.equal(calculateLoyaltyTier(350000), 'Gold');
  });

  it('caps point redemption by available points and subtotal', () => {
    assert.deepEqual(
      calculateRedemption({ subtotal: 5000, availablePoints: 200, requestedPoints: 150 }),
      { pointsRedeemed: 100, discountAmount: 5000 }
    );

    assert.deepEqual(
      calculateRedemption({ subtotal: 10000, availablePoints: 30, requestedPoints: 100 }),
      { pointsRedeemed: 30, discountAmount: 1500 }
    );
  });

  it('awards 1 point per 1000 RWF spent', () => {
    assert.equal(calculatePointsEarned(999), 0);
    assert.equal(calculatePointsEarned(1000), 1);
    assert.equal(calculatePointsEarned(19500), 19);
  });
});
