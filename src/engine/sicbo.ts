import { randomInt } from './rng.ts';

export type SicBoBetKind =
  | 'small' // sum 4..10, not triple (1:1)
  | 'big' // sum 11..17, not triple (1:1)
  | 'odd' // odd sum, not triple (1:1)
  | 'even' // even sum, not triple (1:1)
  | 'any_triple' // any triple (30:1)
  | 'specific_triple' // specific 1..6 triple (150:1)
  | 'sum'; // specific sum 4..17

export interface SicBoBet {
  kind: SicBoBetKind;
  value?: number; // target sum (4..17) or specific triple die face (1..6)
  amount: number;
}

export interface SicBoOutcome {
  dice: [number, number, number];
  sum: number;
  isTriple: boolean;
}

// Total return multiplier (profit + original stake)
export const SICBO_SUM_MULTIPLIERS: Record<number, { odds: number; ways: number }> = {
  4: { odds: 50, ways: 3 },
  5: { odds: 18, ways: 6 },
  6: { odds: 14, ways: 10 },
  7: { odds: 12, ways: 15 },
  8: { odds: 8, ways: 21 },
  9: { odds: 6, ways: 25 },
  10: { odds: 6, ways: 27 },
  11: { odds: 6, ways: 27 },
  12: { odds: 6, ways: 25 },
  13: { odds: 8, ways: 21 },
  14: { odds: 12, ways: 15 },
  15: { odds: 14, ways: 10 },
  16: { odds: 18, ways: 6 },
  17: { odds: 50, ways: 3 },
};

export function rollSicBo(): SicBoOutcome {
  const d1 = randomInt(1, 6);
  const d2 = randomInt(1, 6);
  const d3 = randomInt(1, 6);
  return {
    dice: [d1, d2, d3],
    sum: d1 + d2 + d3,
    isTriple: d1 === d2 && d2 === d3,
  };
}

export function getSicBoBetMultiplier(bet: Pick<SicBoBet, 'kind' | 'value'>): number {
  switch (bet.kind) {
    case 'small':
    case 'big':
    case 'odd':
    case 'even':
      return 2; // 1:1
    case 'any_triple':
      return 31; // 30:1
    case 'specific_triple':
      return 151; // 150:1
    case 'sum': {
      const info = SICBO_SUM_MULTIPLIERS[bet.value ?? 10];
      return info ? info.odds + 1 : 7;
    }
  }
}

export function getSicBoBetHouseEdge(bet: Pick<SicBoBet, 'kind' | 'value'>): number {
  switch (bet.kind) {
    case 'small':
    case 'big':
    case 'odd':
    case 'even':
      return 6 / 216; // 2.78%
    case 'any_triple':
      return 1 - (6 * 31) / 216; // 13.89%
    case 'specific_triple':
      return 1 - 151 / 216; // 30.09%
    case 'sum': {
      const info = SICBO_SUM_MULTIPLIERS[bet.value ?? 10];
      if (!info) return 0.125;
      return 1 - (info.ways * (info.odds + 1)) / 216;
    }
  }
}

export function isSicBoBetWin(bet: SicBoBet, outcome: SicBoOutcome): boolean {
  switch (bet.kind) {
    case 'small':
      return !outcome.isTriple && outcome.sum >= 4 && outcome.sum <= 10;
    case 'big':
      return !outcome.isTriple && outcome.sum >= 11 && outcome.sum <= 17;
    case 'odd':
      return !outcome.isTriple && outcome.sum % 2 === 1;
    case 'even':
      return !outcome.isTriple && outcome.sum % 2 === 0;
    case 'any_triple':
      return outcome.isTriple;
    case 'specific_triple':
      return outcome.isTriple && outcome.dice[0] === bet.value;
    case 'sum':
      return outcome.sum === bet.value;
  }
}

export function evaluateSicBoBets(bets: SicBoBet[], outcome: SicBoOutcome) {
  let totalWager = 0;
  let totalPayout = 0;
  let weightedEdgeSum = 0;

  for (const bet of bets) {
    if (bet.amount <= 0) continue;
    totalWager += bet.amount;
    weightedEdgeSum += bet.amount * getSicBoBetHouseEdge(bet);
    if (isSicBoBetWin(bet, outcome)) {
      totalPayout += bet.amount * getSicBoBetMultiplier(bet);
    }
  }

  return {
    outcome,
    totalWager,
    totalPayout,
    netProfit: totalPayout - totalWager,
    houseEdge: totalWager > 0 ? weightedEdgeSum / totalWager : 6 / 216,
  };
}

export function formatSicBoBetLabel(bet: Pick<SicBoBet, 'kind' | 'value'>): string {
  switch (bet.kind) {
    case 'small':
      return '소 Small (4~10 · 1:1)';
    case 'big':
      return '대 Big (11~17 · 1:1)';
    case 'odd':
      return '홀 Odd (1:1)';
    case 'even':
      return '짝 Even (1:1)';
    case 'any_triple':
      return '임의 트리플 (30:1)';
    case 'specific_triple':
      return `트리플 ${bet.value}-${bet.value}-${bet.value} (150:1)`;
    case 'sum': {
      const odds = SICBO_SUM_MULTIPLIERS[bet.value ?? 10]?.odds ?? 6;
      return `합계 ${bet.value} (${odds}:1)`;
    }
  }
}
