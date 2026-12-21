import { type Card, createShuffledDeck, rankOrder } from './cards.ts';

export type VideoPokerRankId =
  | 'royal_flush'
  | 'straight_flush'
  | 'four_of_a_kind'
  | 'full_house'
  | 'flush'
  | 'straight'
  | 'three_of_a_kind'
  | 'two_pair'
  | 'jacks_or_better'
  | 'nothing';

export interface VideoPokerPayoutRow {
  id: VideoPokerRankId;
  name: string;
  multiplier: number; // Classic 9/6 Jacks or Better total return per 1 chip wagered
  probabilityLabel: string;
}

// Authentic 9/6 Jacks or Better Paytable (99.54% theoretical RTP with optimal strategy)
export const VIDEO_POKER_PAYTABLE: VideoPokerPayoutRow[] = [
  { id: 'royal_flush', name: '로열 플러시', multiplier: 800, probabilityLabel: '0.0025%' },
  { id: 'straight_flush', name: '스트레이트 플러시', multiplier: 50, probabilityLabel: '0.011%' },
  {
    id: 'four_of_a_kind',
    name: '포카드 (Four of a Kind)',
    multiplier: 25,
    probabilityLabel: '0.24%',
  },
  { id: 'full_house', name: '풀 하우스', multiplier: 9, probabilityLabel: '1.15%' },
  { id: 'flush', name: '플러시', multiplier: 6, probabilityLabel: '1.10%' },
  { id: 'straight', name: '스트레이트', multiplier: 4, probabilityLabel: '1.12%' },
  {
    id: 'three_of_a_kind',
    name: '트리플 (Three of a Kind)',
    multiplier: 3,
    probabilityLabel: '7.44%',
  },
  { id: 'two_pair', name: '투 페어', multiplier: 2, probabilityLabel: '12.93%' },
  {
    id: 'jacks_or_better',
    name: '잭스 오어 베터 (J·Q·K·A 페어)',
    multiplier: 1,
    probabilityLabel: '21.46%',
  },
];

export const VIDEO_POKER_HOUSE_EDGE = 0.015; // 0.46% optimal, ~1.5% typical play

export function dealVideoPoker(): { hand: Card[]; deck: Card[] } {
  const deck = createShuffledDeck(1);
  const hand = deck.splice(0, 5);
  return { hand, deck };
}

export function drawVideoPoker(currentHand: Card[], heldMask: boolean[], deck: Card[]): Card[] {
  const nextDeck = [...deck];
  return currentHand.map((card, idx) => (heldMask[idx] ? card : nextDeck.shift()!));
}

export function evaluateVideoPokerHand(cards: Card[]): {
  rankId: VideoPokerRankId;
  name: string;
  multiplier: number;
} {
  if (cards.length !== 5) {
    return { rankId: 'nothing', name: '족보 없음', multiplier: 0 };
  }

  const values = cards.map((c) => rankOrder(c.rank)).sort((a, b) => a - b);
  const suits = cards.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);

  const counts = new Map<number, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const freqEntries = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const freqs = freqEntries.map(([, cnt]) => cnt);

  const uniqueVals = [...new Set(values)];
  const isWheelStraight =
    uniqueVals.length === 5 &&
    uniqueVals[0] === 2 &&
    uniqueVals[1] === 3 &&
    uniqueVals[2] === 4 &&
    uniqueVals[3] === 5 &&
    uniqueVals[4] === 14;
  const isNormalStraight = uniqueVals.length === 5 && uniqueVals[4] - uniqueVals[0] === 4;
  const isStraight = isNormalStraight || isWheelStraight;

  const isRoyal = isFlush && isNormalStraight && uniqueVals[0] === 10 && uniqueVals[4] === 14;

  let rankId: VideoPokerRankId = 'nothing';

  if (isRoyal) rankId = 'royal_flush';
  else if (isFlush && isStraight) rankId = 'straight_flush';
  else if (freqs[0] === 4) rankId = 'four_of_a_kind';
  else if (freqs[0] === 3 && freqs[1] === 2) rankId = 'full_house';
  else if (isFlush) rankId = 'flush';
  else if (isStraight) rankId = 'straight';
  else if (freqs[0] === 3) rankId = 'three_of_a_kind';
  else if (freqs[0] === 2 && freqs[1] === 2) rankId = 'two_pair';
  else if (freqs[0] === 2 && freqEntries[0][0] >= 11) rankId = 'jacks_or_better';

  const row = VIDEO_POKER_PAYTABLE.find((r) => r.id === rankId);
  return row
    ? { rankId: row.id, name: row.name, multiplier: row.multiplier }
    : { rankId: 'nothing', name: '족보 없음 (미당첨)', multiplier: 0 };
}

/** Detects whether held cards represent a 4-card flush draw (for math insight toast) */
export function isFourCardFlushDraw(hand: Card[], heldMask: boolean[]): boolean {
  const heldCards = hand.filter((_, i) => heldMask[i]);
  if (heldCards.length !== 4) return false;
  return heldCards.every((c) => c.suit === heldCards[0].suit);
}
