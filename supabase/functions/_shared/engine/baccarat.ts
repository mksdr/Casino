import { type Card, createShuffledDeck } from './cards.ts';

export type BaccaratBetTarget = 'player' | 'banker' | 'tie';

export interface BaccaratHandOutcome {
  playerCards: Card[];
  bankerCards: Card[];
  playerScore: number;
  bankerScore: number;
  winner: BaccaratBetTarget;
  natural: boolean;
}

export interface BaccaratResolution {
  outcome: BaccaratHandOutcome;
  target: BaccaratBetTarget;
  wager: number;
  payout: number;
  netProfit: number;
  houseEdge: number;
  isPush: boolean;
}

export function baccaratCardValue(card: Card): number {
  if (card.rank === 'A') return 1;
  if (card.rank === '10' || card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') return 0;
  return Number(card.rank);
}

export function baccaratScore(cards: Card[]): number {
  return cards.reduce((sum, c) => sum + baccaratCardValue(c), 0) % 10;
}

export function getBaccaratHouseEdge(target: BaccaratBetTarget): number {
  switch (target) {
    case 'banker':
      return 0.0106;
    case 'player':
      return 0.0124;
    case 'tie':
      return 0.1436;
  }
}

export function dealBaccaratHand(customDeck?: Card[]): BaccaratHandOutcome {
  const deck = customDeck ? [...customDeck] : createShuffledDeck(6);
  const draw = () => deck.pop()!;

  const playerCards: Card[] = [draw(), draw()];
  const bankerCards: Card[] = [draw(), draw()];

  let pScore = baccaratScore(playerCards);
  let bScore = baccaratScore(bankerCards);
  const natural = pScore >= 8 || bScore >= 8;

  if (!natural) {
    let playerThirdVal: number | null = null;

    if (pScore <= 5) {
      const p3 = draw();
      playerCards.push(p3);
      playerThirdVal = baccaratCardValue(p3);
      pScore = baccaratScore(playerCards);
    }

    let bankerDraws = false;
    if (playerThirdVal === null) {
      bankerDraws = bScore <= 5;
    } else {
      if (bScore <= 2) bankerDraws = true;
      else if (bScore === 3) bankerDraws = playerThirdVal !== 8;
      else if (bScore === 4) bankerDraws = playerThirdVal >= 2 && playerThirdVal <= 7;
      else if (bScore === 5) bankerDraws = playerThirdVal >= 4 && playerThirdVal <= 7;
      else if (bScore === 6) bankerDraws = playerThirdVal === 6 || playerThirdVal === 7;
    }

    if (bankerDraws) {
      bankerCards.push(draw());
      bScore = baccaratScore(bankerCards);
    }
  }

  const winner: BaccaratBetTarget =
    pScore > bScore ? 'player' : bScore > pScore ? 'banker' : 'tie';

  return {
    playerCards,
    bankerCards,
    playerScore: pScore,
    bankerScore: bScore,
    winner,
    natural,
  };
}

export function evaluateBaccaratBet(
  target: BaccaratBetTarget,
  wager: number,
  outcome: BaccaratHandOutcome,
): BaccaratResolution {
  let payout = 0;
  let isPush = false;

  if (outcome.winner === 'tie') {
    if (target === 'tie') {
      payout = wager * 9; // 8:1 + stake
    } else {
      payout = wager; // Push on Player/Banker when Tie occurs
      isPush = true;
    }
  } else if (outcome.winner === target) {
    if (target === 'player') {
      payout = wager * 2; // 1:1
    } else if (target === 'banker') {
      payout = Math.round(wager * 1.95); // 0.95:1 (5% commission)
    }
  }

  return {
    outcome,
    target,
    wager,
    payout,
    netProfit: payout - wager,
    houseEdge: getBaccaratHouseEdge(target),
    isPush,
  };
}

export function formatBaccaratTarget(target: BaccaratBetTarget): string {
  switch (target) {
    case 'player':
      return '플레이어 (1:1)';
    case 'banker':
      return '뱅커 (0.95:1)';
    case 'tie':
      return '타이 (8:1)';
  }
}
