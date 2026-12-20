import { type Card, createShuffledDeck } from './cards.ts';

export const BLACKJACK_HOUSE_EDGE = 0.008; // ~0.5% basic strategy, ~0.8-2% typical play

export interface HandEvaluation {
  total: number;
  isSoft: boolean;
  isBlackjack: boolean;
  isBust: boolean;
}

export function blackjackCardValue(card: Card): number {
  if (card.rank === 'A') return 11;
  if (card.rank === 'K' || card.rank === 'Q' || card.rank === 'J' || card.rank === '10') return 10;
  return Number(card.rank);
}

export function evaluateBlackjackHand(cards: Card[]): HandEvaluation {
  let sum = 0;
  let aces = 0;

  for (const c of cards) {
    if (c.faceDown) continue;
    if (c.rank === 'A') {
      aces += 1;
      sum += 11;
    } else {
      sum += blackjackCardValue(c);
    }
  }

  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces -= 1;
  }

  return {
    total: sum,
    isSoft: aces > 0 && sum <= 21,
    isBlackjack: cards.length === 2 && sum === 21,
    isBust: sum > 21,
  };
}

export function canSplitHand(cards: Card[]): boolean {
  return cards.length === 2 && blackjackCardValue(cards[0]) === blackjackCardValue(cards[1]);
}

export function createBlackjackShoe(): Card[] {
  return createShuffledDeck(6);
}

/** Dealer stands on all 17s (S17) */
export function playDealerHand(dealerCards: Card[], shoe: Card[]): { dealerCards: Card[]; shoe: Card[] } {
  const hand: Card[] = dealerCards.map((c) => ({ ...c, faceDown: false }));
  const nextShoe = [...shoe];

  while (evaluateBlackjackHand(hand).total < 17) {
    const next = nextShoe.pop();
    if (!next) break;
    hand.push(next);
  }

  return { dealerCards: hand, shoe: nextShoe };
}

export type BlackjackOutcomeLabel =
  | 'blackjack'
  | 'win'
  | 'push'
  | 'lose'
  | 'bust';

export function settleBlackjackHand(
  playerCards: Card[],
  dealerCards: Card[],
  wager: number,
  isSplitHand = false,
): { payout: number; netProfit: number; outcome: BlackjackOutcomeLabel } {
  const p = evaluateBlackjackHand(playerCards);
  const d = evaluateBlackjackHand(dealerCards);

  if (p.isBust) {
    return { payout: 0, netProfit: -wager, outcome: 'bust' };
  }

  const playerNatural = p.isBlackjack && !isSplitHand;
  const dealerNatural = d.isBlackjack;

  if (playerNatural && !dealerNatural) {
    const payout = Math.floor(wager * 2.5); // 3:2
    return { payout, netProfit: payout - wager, outcome: 'blackjack' };
  }
  if (dealerNatural && !playerNatural) {
    return { payout: 0, netProfit: -wager, outcome: 'lose' };
  }
  if (playerNatural && dealerNatural) {
    return { payout: wager, netProfit: 0, outcome: 'push' };
  }

  if (d.isBust || p.total > d.total) {
    return { payout: wager * 2, netProfit: wager, outcome: 'win' };
  }
  if (p.total === d.total) {
    return { payout: wager, netProfit: 0, outcome: 'push' };
  }
  return { payout: 0, netProfit: -wager, outcome: 'lose' };
}

/** Approximate probability of busting on the next Hit given current player total (infinite-deck approximation) */
export function estimateBustProbabilityOnHit(cards: Card[]): number {
  const ev = evaluateBlackjackHand(cards);
  if (ev.isSoft || ev.total <= 11) return 0;
  if (ev.total >= 21) return 1;
  // Values 2..9 (8 ranks, 1/13 each) and 10/J/Q/K (4/13) and Ace counts as 1 (1/13)
  const safeMax = 21 - ev.total;
  let bustCards = 0;
  // Ace = 1 never busts when total <= 20
  for (let v = 2; v <= 9; v++) {
    if (v > safeMax) bustCards += 1;
  }
  if (10 > safeMax) bustCards += 4;
  return bustCards / 13;
}
