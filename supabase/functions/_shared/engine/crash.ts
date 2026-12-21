import { randomFloat } from './rng.ts';

export const CRASH_HOUSE_EDGE = 0.03;
export const CRASH_GROWTH_RATE = 0.068; // exp(0.068 * t) -> 2x around 10.2s, 5x around 23.7s

/**
 * Generates a mathematically fair crash point with exact 3.00% house edge:
 * P(M >= m) = 0.97 / m for all m > 1, and P(M == 1.00) = 0.03.
 */
export function generateCrashPoint(): number {
  const u = randomFloat();
  if (u < CRASH_HOUSE_EDGE) {
    return 1.0;
  }
  const raw = (1 - CRASH_HOUSE_EDGE) / (1 - u);
  // Floor to 2 decimal places, cap at 500x for display sanity
  return Math.min(500, Math.max(1.0, Math.floor(raw * 100) / 100));
}

export function multiplierAtSeconds(elapsedSeconds: number): number {
  if (elapsedSeconds <= 0) return 1.0;
  return Math.round(Math.exp(CRASH_GROWTH_RATE * elapsedSeconds) * 100) / 100;
}

export function secondsForMultiplier(multiplier: number): number {
  if (multiplier <= 1) return 0;
  return Math.log(multiplier) / CRASH_GROWTH_RATE;
}

export function evaluateCrashBet(
  wager: number,
  crashPoint: number,
  cashoutMultiplier: number | null,
): { payout: number; netProfit: number; won: boolean; houseEdge: number } {
  if (
    cashoutMultiplier !== null &&
    cashoutMultiplier >= 1.01 &&
    cashoutMultiplier <= crashPoint &&
    crashPoint > 1.0
  ) {
    const payout = Math.floor(wager * cashoutMultiplier);
    return {
      payout,
      netProfit: payout - wager,
      won: true,
      houseEdge: CRASH_HOUSE_EDGE,
    };
  }
  return {
    payout: 0,
    netProfit: -wager,
    won: false,
    houseEdge: CRASH_HOUSE_EDGE,
  };
}
