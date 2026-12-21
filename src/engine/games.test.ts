import { describe, expect, it } from 'vitest';
import { dealBaccaratHand, evaluateBaccaratBet } from './baccarat';
import {
  canSplitHand,
  estimateBustProbabilityOnHit,
  evaluateBlackjackHand,
  settleBlackjackHand,
} from './blackjack';
import type { Card } from './cards';
import { CRASH_HOUSE_EDGE, evaluateCrashBet, generateCrashPoint } from './crash';
import { getGameMathCard } from './mathInsights';
import { evaluateSicBoBets, getSicBoBetHouseEdge, SICBO_SUM_MULTIPLIERS } from './sicbo';
import { computeExactSlotRtp, evaluateSlotReels, SLOT_TOTAL_WEIGHT } from './slots';
import { evaluateVideoPokerHand, isFourCardFlushDraw } from './videoPoker';

describe('Baccarat Engine', () => {
  it('pays banker at 0.95:1, player at 1:1, tie at 8:1, and pushes on tie', () => {
    const tieHand = {
      playerCards: [
        { suit: 'spades', rank: '4' },
        { suit: 'hearts', rank: '4' },
      ] as Card[],
      bankerCards: [
        { suit: 'clubs', rank: '3' },
        { suit: 'diamonds', rank: '5' },
      ] as Card[],
      playerScore: 8,
      bankerScore: 8,
      winner: 'tie' as const,
      natural: true,
    };

    expect(evaluateBaccaratBet('player', 1000, tieHand).payout).toBe(1000);
    expect(evaluateBaccaratBet('banker', 1000, tieHand).payout).toBe(1000);
    expect(evaluateBaccaratBet('tie', 1000, tieHand).payout).toBe(9000);

    const bankerWin = { ...tieHand, bankerScore: 9, winner: 'banker' as const };
    expect(evaluateBaccaratBet('banker', 1000, bankerWin).payout).toBe(1950);
    expect(evaluateBaccaratBet('player', 1000, bankerWin).payout).toBe(0);
  });

  it('always produces valid Punto Banco hands with 2 or 3 cards per side', () => {
    for (let i = 0; i < 200; i++) {
      const h = dealBaccaratHand();
      expect(h.playerCards.length).toBeGreaterThanOrEqual(2);
      expect(h.playerCards.length).toBeLessThanOrEqual(3);
      expect(h.bankerCards.length).toBeGreaterThanOrEqual(2);
      expect(h.bankerCards.length).toBeLessThanOrEqual(3);
      expect(h.playerScore).toBeGreaterThanOrEqual(0);
      expect(h.playerScore).toBeLessThanOrEqual(9);
    }
  });
});

describe('Crash Engine', () => {
  it('maintains ~3% house edge regardless of target multiplier (Pareto invariance)', () => {
    const trials = 40000;
    const wager = 100;
    let returnAt15 = 0;
    let returnAt40 = 0;

    for (let i = 0; i < trials; i++) {
      const cp = generateCrashPoint();
      returnAt15 += evaluateCrashBet(wager, cp, 1.5).payout;
      returnAt40 += evaluateCrashBet(wager, cp, 4.0).payout;
    }

    const rtp15 = returnAt15 / (trials * wager);
    const rtp40 = returnAt40 / (trials * wager);
    expect(CRASH_HOUSE_EDGE).toBe(0.03);
    expect(rtp15).toBeGreaterThan(0.94);
    expect(rtp15).toBeLessThan(1.0);
    expect(rtp40).toBeGreaterThan(0.92);
    expect(rtp40).toBeLessThan(1.02);
  });
});

describe('Sic Bo Engine', () => {
  it('matches exact 216-outcome combinatorics for Big/Small and sum distribution', () => {
    let smallWins = 0;
    let bigWins = 0;
    let triples = 0;

    for (let d1 = 1; d1 <= 6; d1++) {
      for (let d2 = 1; d2 <= 6; d2++) {
        for (let d3 = 1; d3 <= 6; d3++) {
          const outcome = {
            dice: [d1, d2, d3] as [number, number, number],
            sum: d1 + d2 + d3,
            isTriple: d1 === d2 && d2 === d3,
          };
          if (outcome.isTriple) triples += 1;
          if (evaluateSicBoBets([{ kind: 'small', amount: 1 }], outcome).totalPayout > 0) {
            smallWins += 1;
          }
          if (evaluateSicBoBets([{ kind: 'big', amount: 1 }], outcome).totalPayout > 0) {
            bigWins += 1;
          }
        }
      }
    }

    expect(triples).toBe(6);
    expect(smallWins).toBe(105);
    expect(bigWins).toBe(105);
    expect(getSicBoBetHouseEdge({ kind: 'big' })).toBeCloseTo(6 / 216, 6);

    const totalSumWays = Object.values(SICBO_SUM_MULTIPLIERS).reduce((s, v) => s + v.ways, 0);
    // 216 minus sum 3 (1 way) and sum 18 (1 way) = 214
    expect(totalSumWays).toBe(214);
  });
});

describe('Blackjack Engine', () => {
  it('handles soft aces, natural 3:2 blackjack, split eligibility, and bust probability', () => {
    const natural: Card[] = [
      { suit: 'spades', rank: 'A' },
      { suit: 'hearts', rank: 'K' },
    ];
    const evNat = evaluateBlackjackHand(natural);
    expect(evNat.isBlackjack).toBe(true);
    expect(evNat.total).toBe(21);

    const dealer20: Card[] = [
      { suit: 'clubs', rank: '10' },
      { suit: 'diamonds', rank: 'Q' },
    ];
    expect(settleBlackjackHand(natural, dealer20, 1000).payout).toBe(2500);

    const soft17: Card[] = [
      { suit: 'spades', rank: 'A' },
      { suit: 'clubs', rank: '6' },
    ];
    expect(evaluateBlackjackHand(soft17).isSoft).toBe(true);
    expect(estimateBustProbabilityOnHit(soft17)).toBe(0);

    const hard16: Card[] = [
      { suit: 'spades', rank: '10' },
      { suit: 'clubs', rank: '6' },
    ];
    // 6,7,8,9,10,J,Q,K bust -> 8/13
    expect(estimateBustProbabilityOnHit(hard16)).toBeCloseTo(8 / 13, 6);

    expect(
      canSplitHand([
        { suit: 'spades', rank: '10' },
        { suit: 'hearts', rank: 'Q' },
      ]),
    ).toBe(true);
  });
});

describe('Slots Engine', () => {
  it('has exact weight sum 40 and analytical RTP around 95.28%', () => {
    expect(SLOT_TOTAL_WEIGHT).toBe(40);
    const rtp = computeExactSlotRtp();
    expect(rtp).toBeCloseTo(0.9528125, 6);
  });

  it('uses the engine RTP in the slot math card', () => {
    const rtp = computeExactSlotRtp();
    const card = getGameMathCard('slots');
    const label = `${(rtp * 100).toFixed(2)}%`;
    expect(card.rtpLabel).toBe(label);
    expect(card.houseEdgeLabel).toBe(`${((1 - rtp) * 100).toFixed(2)}%`);
    expect(card.formula).toContain(label);
  });

  it('detects near-miss and LDW (single cherry 0.5x) accurately', () => {
    const nm = evaluateSlotReels(['seven', 'seven', 'lemon']);
    expect(nm.multiplier).toBe(0);
    expect(nm.nearMiss).toBe(true);

    const ldw = evaluateSlotReels(['cherry', 'lemon', 'bell']);
    expect(ldw.multiplier).toBe(0.5);
  });
});

describe('Video Poker Engine (9/6 Jacks or Better)', () => {
  it('evaluates all standard poker ranks and ignores pairs below Jacks', () => {
    const royal: Card[] = [
      { suit: 'spades', rank: '10' },
      { suit: 'spades', rank: 'J' },
      { suit: 'spades', rank: 'Q' },
      { suit: 'spades', rank: 'K' },
      { suit: 'spades', rank: 'A' },
    ];
    expect(evaluateVideoPokerHand(royal).rankId).toBe('royal_flush');
    expect(evaluateVideoPokerHand(royal).multiplier).toBe(800);

    const wheel: Card[] = [
      { suit: 'spades', rank: 'A' },
      { suit: 'hearts', rank: '2' },
      { suit: 'clubs', rank: '3' },
      { suit: 'diamonds', rank: '4' },
      { suit: 'spades', rank: '5' },
    ];
    expect(evaluateVideoPokerHand(wheel).rankId).toBe('straight');

    const lowPair: Card[] = [
      { suit: 'spades', rank: '10' },
      { suit: 'hearts', rank: '10' },
      { suit: 'clubs', rank: '3' },
      { suit: 'diamonds', rank: '7' },
      { suit: 'spades', rank: 'K' },
    ];
    expect(evaluateVideoPokerHand(lowPair).rankId).toBe('nothing');

    const jacksPair: Card[] = [
      { suit: 'spades', rank: 'J' },
      { suit: 'hearts', rank: 'J' },
      { suit: 'clubs', rank: '3' },
      { suit: 'diamonds', rank: '7' },
      { suit: 'spades', rank: '2' },
    ];
    expect(evaluateVideoPokerHand(jacksPair).rankId).toBe('jacks_or_better');

    const flushDrawHand: Card[] = [
      { suit: 'hearts', rank: '2' },
      { suit: 'hearts', rank: '7' },
      { suit: 'hearts', rank: '9' },
      { suit: 'hearts', rank: 'K' },
      { suit: 'clubs', rank: '4' },
    ];
    expect(isFourCardFlushDraw(flushDrawHand, [true, true, true, true, false])).toBe(true);
  });
});
