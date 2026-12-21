import { randomInt } from './rng.ts';
import type { RouletteVariant } from './types.ts';

export type RoulettePocket = string; // '0', '00', '1'..'36'
export type RouletteColor = 'green' | 'red' | 'black';

export const RED_NUMBERS = new Set<number>([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

// Authentic clockwise wheel pocket order
export const EUROPEAN_WHEEL_ORDER: RoulettePocket[] = [
  '0',
  '32',
  '15',
  '19',
  '4',
  '21',
  '2',
  '25',
  '17',
  '34',
  '6',
  '27',
  '13',
  '36',
  '11',
  '30',
  '8',
  '23',
  '10',
  '5',
  '24',
  '16',
  '33',
  '1',
  '20',
  '14',
  '31',
  '9',
  '22',
  '18',
  '29',
  '7',
  '28',
  '12',
  '35',
  '3',
  '26',
];

export const AMERICAN_WHEEL_ORDER: RoulettePocket[] = [
  '0',
  '28',
  '9',
  '26',
  '30',
  '11',
  '7',
  '20',
  '32',
  '17',
  '5',
  '22',
  '34',
  '15',
  '3',
  '24',
  '36',
  '13',
  '1',
  '00',
  '27',
  '10',
  '25',
  '29',
  '12',
  '8',
  '19',
  '31',
  '18',
  '6',
  '21',
  '33',
  '16',
  '4',
  '23',
  '35',
  '14',
  '2',
];

export type RouletteBetKind =
  | 'red'
  | 'black'
  | 'even'
  | 'odd'
  | 'low' // 1-18
  | 'high' // 19-36
  | 'dozen1' // 1-12
  | 'dozen2' // 13-24
  | 'dozen3' // 25-36
  | 'straight'; // specific pocket value

export interface RouletteBet {
  kind: RouletteBetKind;
  value?: RoulettePocket; // required when kind === 'straight'
  amount: number;
}

export interface RouletteSpinOutcome {
  variant: RouletteVariant;
  pocket: RoulettePocket;
  color: RouletteColor;
  pocketIndex: number;
  totalPockets: number;
}

export interface RouletteResolution {
  outcome: RouletteSpinOutcome;
  totalWager: number;
  totalPayout: number;
  netProfit: number;
  houseEdge: number;
  winningBets: RouletteBet[];
}

export function getPocketColor(pocket: RoulettePocket): RouletteColor {
  if (pocket === '0' || pocket === '00') return 'green';
  const n = Number(pocket);
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

export function getWheelOrder(variant: RouletteVariant): RoulettePocket[] {
  return variant === 'american' ? AMERICAN_WHEEL_ORDER : EUROPEAN_WHEEL_ORDER;
}

export function getRouletteHouseEdge(variant: RouletteVariant): number {
  return variant === 'american' ? 2 / 38 : 1 / 37;
}

export function spinRoulette(variant: RouletteVariant): RouletteSpinOutcome {
  const wheel = getWheelOrder(variant);
  const pocketIndex = randomInt(0, wheel.length - 1);
  const pocket = wheel[pocketIndex];
  return {
    variant,
    pocket,
    color: getPocketColor(pocket),
    pocketIndex,
    totalPockets: wheel.length,
  };
}

export function getBetMultiplier(kind: RouletteBetKind): number {
  switch (kind) {
    case 'straight':
      return 36; // 35:1 + original stake
    case 'dozen1':
    case 'dozen2':
    case 'dozen3':
      return 3; // 2:1 + original stake
    default:
      return 2; // 1:1 + original stake
  }
}

export function isRouletteBetWin(bet: RouletteBet, pocket: RoulettePocket): boolean {
  if (bet.kind === 'straight') {
    return bet.value === pocket;
  }
  if (pocket === '0' || pocket === '00') {
    return false;
  }
  const num = Number(pocket);
  switch (bet.kind) {
    case 'red':
      return RED_NUMBERS.has(num);
    case 'black':
      return !RED_NUMBERS.has(num);
    case 'even':
      return num % 2 === 0;
    case 'odd':
      return num % 2 === 1;
    case 'low':
      return num >= 1 && num <= 18;
    case 'high':
      return num >= 19 && num <= 36;
    case 'dozen1':
      return num >= 1 && num <= 12;
    case 'dozen2':
      return num >= 13 && num <= 24;
    case 'dozen3':
      return num >= 25 && num <= 36;
    default:
      return false;
  }
}

export function evaluateRouletteBets(
  bets: RouletteBet[],
  outcome: RouletteSpinOutcome,
): RouletteResolution {
  let totalWager = 0;
  let totalPayout = 0;
  const winningBets: RouletteBet[] = [];

  for (const bet of bets) {
    if (bet.amount <= 0) continue;
    totalWager += bet.amount;
    if (isRouletteBetWin(bet, outcome.pocket)) {
      totalPayout += bet.amount * getBetMultiplier(bet.kind);
      winningBets.push(bet);
    }
  }

  return {
    outcome,
    totalWager,
    totalPayout,
    netProfit: totalPayout - totalWager,
    houseEdge: getRouletteHouseEdge(outcome.variant),
    winningBets,
  };
}

export function formatRouletteBetLabel(bet: Pick<RouletteBet, 'kind' | 'value'>): string {
  switch (bet.kind) {
    case 'red':
      return '빨강 (1:1)';
    case 'black':
      return '검정 (1:1)';
    case 'even':
      return '짝수 (1:1)';
    case 'odd':
      return '홀수 (1:1)';
    case 'low':
      return '1~18 (1:1)';
    case 'high':
      return '19~36 (1:1)';
    case 'dozen1':
      return '1~12 (2:1)';
    case 'dozen2':
      return '13~24 (2:1)';
    case 'dozen3':
      return '25~36 (2:1)';
    case 'straight':
      return `숫자 ${bet.value ?? '?'} (35:1)`;
  }
}
