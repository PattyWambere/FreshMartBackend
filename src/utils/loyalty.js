export const POINT_VALUE_RWF = 50;
export const RWF_PER_POINT_EARNED = 1000;

/**
 * Determine loyalty tier based on cumulative spend in RWF.
 * @param {number} totalSpent
 * @returns {'Bronze' | 'Silver' | 'Gold'}
 */
export function calculateLoyaltyTier(totalSpent) {
  if (totalSpent >= 350000) return 'Gold';
  if (totalSpent >= 150000) return 'Silver';
  return 'Bronze';
}

/**
 * Compute discount RWF and actual points redeemed without exceeding subtotal or available points.
 * @param {{ subtotal: number, availablePoints: number, requestedPoints: number }} params
 * @returns {{ pointsRedeemed: number, discountAmount: number }}
 */
export function calculateRedemption({ subtotal, availablePoints, requestedPoints }) {
  const safeRequested = Math.max(0, Math.floor(Number(requestedPoints) || 0));
  const maxPointsForSubtotal = Math.floor(subtotal / POINT_VALUE_RWF);
  const pointsRedeemed = Math.min(safeRequested, availablePoints, maxPointsForSubtotal);
  return {
    pointsRedeemed,
    discountAmount: pointsRedeemed * POINT_VALUE_RWF
  };
}

/**
 * Compute earned loyalty points from net amount paid.
 * @param {number} totalAmount
 * @returns {number}
 */
export function calculatePointsEarned(totalAmount) {
  return Math.max(0, Math.floor(totalAmount / RWF_PER_POINT_EARNED));
}
