import { describe, expect, it } from 'vitest';
import {
  describeBaccaratHand,
  describeBaccaratThirdCard,
  getBlackjackHint,
  getVideoPokerHint,
  summarizeRoulettePayout,
  summarizeSicBoPayout,
} from './beginnerHints';
import type { Card } from './cards';

const c = (rank: Card['rank'], suit: Card['suit'] = 'spades'): Card => ({ rank, suit });

describe('Blackjack Beginner Hints (6-deck S17 Basic Strategy)', () => {
  it('recommends splitting A-A and 8-8 when allowed, and never splits 10-value pairs', () => {
    expect(
      getBlackjackHint([c('A', 'spades'), c('A', 'hearts')], c('10'), {
        canDouble: true,
        canSplit: true,
      })?.action,
    ).toBe('split');

    expect(
      getBlackjackHint([c('8', 'spades'), c('8', 'hearts')], c('10'), {
        canDouble: true,
        canSplit: true,
      })?.action,
    ).toBe('split');

    expect(
      getBlackjackHint([c('10', 'spades'), c('Q', 'hearts')], c('6'), {
        canDouble: true,
        canSplit: true,
      })?.action,
    ).toBe('stand');
  });

  it('handles hard 16, hard 11 double fallback, and soft 18 accurately', () => {
    expect(
      getBlackjackHint([c('10'), c('6')], c('6'), { canDouble: true, canSplit: false })?.action,
    ).toBe('stand');

    expect(
      getBlackjackHint([c('10'), c('6')], c('10'), { canDouble: true, canSplit: false })?.action,
    ).toBe('hit');

    expect(
      getBlackjackHint([c('6'), c('5')], c('10'), { canDouble: true, canSplit: false })?.action,
    ).toBe('double');

    expect(
      getBlackjackHint([c('6'), c('5')], c('10'), { canDouble: false, canSplit: false })?.action,
    ).toBe('hit');

    expect(
      getBlackjackHint([c('6'), c('5')], c('A'), { canDouble: true, canSplit: false })?.action,
    ).toBe('hit');

    // Soft 18 vs 6 -> double if allowed, stand otherwise
    expect(
      getBlackjackHint([c('A'), c('7')], c('6'), { canDouble: true, canSplit: false })?.action,
    ).toBe('double');
    expect(
      getBlackjackHint([c('A'), c('7')], c('6'), { canDouble: false, canSplit: false })?.action,
    ).toBe('stand');
    // Soft 18 vs 9 -> hit
    expect(
      getBlackjackHint([c('A'), c('7')], c('9'), { canDouble: true, canSplit: false })?.action,
    ).toBe('hit');
  });
});

describe('Video Poker Beginner Hold Hints (9/6 Jacks or Better)', () => {
  it('keeps made pat hands, breaks flush for 4-to-royal, and identifies draws cleanly', () => {
    const royal = [c('10'), c('J'), c('Q'), c('K'), c('A')];
    expect(getVideoPokerHint(royal)?.held).toEqual([true, true, true, true, true]);

    // Made flush containing 4 to a Royal Flush -> break flush to chase 800x royal!
    const flushWith4Royal = [
      c('10', 'hearts'),
      c('J', 'hearts'),
      c('Q', 'hearts'),
      c('K', 'hearts'),
      c('3', 'hearts'),
    ];
    expect(getVideoPokerHint(flushWith4Royal)?.held).toEqual([true, true, true, true, false]);

    // Three of a kind -> hold the 3
    const trips = [
      c('7', 'spades'),
      c('7', 'hearts'),
      c('7', 'clubs'),
      c('A', 'diamonds'),
      c('2', 'spades'),
    ];
    expect(getVideoPokerHint(trips)?.held).toEqual([true, true, true, false, false]);

    // High pair -> hold the pair
    const highPair = [
      c('Q', 'spades'),
      c('3', 'hearts'),
      c('Q', 'diamonds'),
      c('8', 'clubs'),
      c('5', 'spades'),
    ];
    expect(getVideoPokerHint(highPair)?.held).toEqual([true, false, true, false, false]);

    // 4 to a flush -> hold the 4 suited cards
    const flushDraw = [
      c('2', 'clubs'),
      c('7', 'clubs'),
      c('9', 'clubs'),
      c('K', 'clubs'),
      c('4', 'hearts'),
    ];
    expect(getVideoPokerHint(flushDraw)?.held).toEqual([true, true, true, true, false]);

    // Low pair -> hold the 2
    const lowPair = [
      c('4', 'spades'),
      c('4', 'hearts'),
      c('9', 'clubs'),
      c('K', 'diamonds'),
      c('2', 'clubs'),
    ];
    expect(getVideoPokerHint(lowPair)?.held).toEqual([true, true, false, false, false]);

    // 4 to outside straight -> hold the 4 consecutive cards
    const outsideStraight = [
      c('5', 'spades'),
      c('6', 'hearts'),
      c('7', 'clubs'),
      c('8', 'diamonds'),
      c('2', 'spades'),
    ];
    expect(getVideoPokerHint(outsideStraight)?.held).toEqual([true, true, true, true, false]);

    // Trash hand -> discard all 5
    const trash = [
      c('2', 'spades'),
      c('4', 'hearts'),
      c('7', 'clubs'),
      c('9', 'diamonds'),
      c('10', 'spades'),
    ];
    expect(getVideoPokerHint(trash)?.held).toEqual([false, false, false, false, false]);
  });
});

describe('Baccarat & Payout Preview Helpers', () => {
  it('formats baccarat hand score formulas clearly for beginners', () => {
    expect(describeBaccaratHand([c('K'), c('9')])).toBe('K(0) + 9 = 9점');
    expect(describeBaccaratHand([c('7'), c('8')])).toBe('7 + 8 = 15 → 일의 자리 5점');
    expect(describeBaccaratHand([c('A'), c('5'), c('9')])).toBe(
      'A(1) + 5 + 9 = 15 → 일의 자리 5점',
    );
  });

  it('explains baccarat natural vs 3rd-card draws', () => {
    expect(
      describeBaccaratThirdCard({
        playerCards: [c('K'), c('9')],
        bankerCards: [c('5'), c('2')],
        playerScore: 9,
        bankerScore: 7,
        winner: 'player',
        natural: true,
      }),
    ).toContain('내추럴');

    expect(
      describeBaccaratThirdCard({
        playerCards: [c('2'), c('2'), c('5')],
        bankerCards: [c('3'), c('4')],
        playerScore: 9,
        bankerScore: 7,
        winner: 'player',
        natural: false,
      }),
    ).toContain('플레이어');
  });

  it('summarizes roulette and sicbo payout ranges accurately', () => {
    expect(summarizeRoulettePayout([])).toBeNull();
    expect(
      summarizeRoulettePayout([
        { kind: 'red', amount: 500 },
        { kind: 'straight', value: '7', amount: 100 },
      ]),
    ).toEqual({ minReturn: 1000, maxReturn: 3600 });

    expect(summarizeSicBoPayout([])).toBeNull();
    expect(
      summarizeSicBoPayout([
        { kind: 'big', amount: 500 },
        { kind: 'any_triple', amount: 100 },
      ]),
    ).toEqual({ minReturn: 1000, maxReturn: 3100 });
  });
});
