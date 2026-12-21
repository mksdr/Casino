import { type BaccaratBetTarget, dealBaccaratHand, evaluateBaccaratBet } from './baccarat.ts';
import {
  BLACKJACK_HOUSE_EDGE,
  canSplitHand,
  createBlackjackShoe,
  evaluateBlackjackHand,
  playDealerHand,
  settleBlackjackHand,
} from './blackjack.ts';
import type { Card } from './cards.ts';
import {
  evaluateCrashBet,
  generateCrashPoint,
  multiplierAtSeconds,
  secondsForMultiplier,
} from './crash.ts';
import { evaluateRouletteBets, getWheelOrder, type RouletteBet, spinRoulette } from './roulette.ts';
import { evaluateSicBoBets, rollSicBo, type SicBoBet } from './sicbo.ts';
import { spinSlots } from './slots.ts';
import type { GameType, RouletteVariant } from './types.ts';
import {
  dealVideoPoker,
  drawVideoPoker,
  evaluateVideoPokerHand,
  VIDEO_POKER_HOUSE_EDGE,
} from './videoPoker.ts';

export const MAX_CASHOUT_GRACE_MS = 350;

export type Move = 'hit' | 'stand' | 'split' | 'double';
export type Action =
  | { kind: 'roulette'; bets: RouletteBet[]; variant: RouletteVariant }
  | { kind: 'sicbo'; bets: SicBoBet[] }
  | { kind: 'baccarat'; target: BaccaratBetTarget; wager: number }
  | { kind: 'slots' | 'blackjack' | 'videopoker'; wager: number }
  | { kind: 'crash'; wager: number; auto: number | null }
  | { kind: Move | 'tick' }
  | { kind: 'cashout'; claimedAt?: number }
  | { kind: 'draw'; held: boolean[] };

interface Hand {
  cards: Card[];
  wager: number;
  isSplit: boolean;
  done: boolean;
  outcomeText?: string;
}
export type SoloView =
  | { game: 'blackjack'; wager: number; hands: Hand[]; dealer: Card[]; index: number }
  | { game: 'videopoker'; wager: number; hand: Card[] }
  | { game: 'crash'; wager: number; started: number; auto: number | null };

export type Pending = { view: SoloView; deck?: Card[]; point?: number };
export interface Settlement {
  gameType: GameType;
  wager: number;
  payout: number;
  houseEdge: number;
  outcomeSummary: Record<string, unknown>;
}
export interface Change {
  pending: Pending | null;
  result: Settlement | null;
  debit: number;
}
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('유효하지 않은 베팅 또는 진행 중인 게임입니다.');
}
function validAmount(n: number) {
  return Number.isSafeInteger(n) && n > 0;
}

export function advance(
  action: Action,
  previous: Pending | null,
  limit: number,
  now: number,
): Change {
  const prior = previous?.view.wager ?? 0;
  function finish(
    gameType: GameType,
    wager: number,
    payout: number,
    houseEdge: number,
    outcomeSummary: Record<string, unknown>,
  ): Change {
    check(
      validAmount(wager) &&
        Number.isSafeInteger(payout) &&
        payout >= 0 &&
        Number.isFinite(houseEdge),
    );
    return {
      pending: null,
      debit: wager - prior,
      result: { gameType, wager, payout, houseEdge, outcomeSummary },
    };
  }
  function hold(pending: Pending): Change {
    return { pending, result: null, debit: pending.view.wager - prior };
  }
  function blackjack(hands: Hand[], dealer: Card[], deck: Card[]): Change {
    const wager = hands.reduce((sum, h) => sum + h.wager, 0);
    const index = hands.findIndex((h) => !h.done);
    if (index >= 0) {
      // Store the hole card in the private deck until settlement.
      return hold({
        view: {
          game: 'blackjack',
          wager,
          hands,
          index,
          dealer: [dealer[0], { rank: '2', suit: 'clubs', faceDown: true }],
        },
        deck: [...deck, dealer[1]],
      });
    }
    const played = playDealerHand(dealer, deck).dealerCards;
    const labels = {
      win: '승리',
      lose: '패배',
      push: '무승부',
      blackjack: '블랙잭 3:2!',
      bust: '버스트',
    };
    let payout = 0;
    for (const h of hands) {
      const r = settleBlackjackHand(h.cards, played, h.wager, h.isSplit);
      payout += r.payout;
      h.outcomeText = labels[r.outcome];
    }
    return finish('blackjack', wager, payout, BLACKJACK_HOUSE_EDGE, { hands, dealer: played });
  }
  if (previous) {
    const { view, deck, point } = structuredClone(previous);
    const { game, wager } = view;
    if (game === 'videopoker') {
      check(
        action.kind === 'draw' &&
          Array.isArray(action.held) &&
          action.held.length === 5 &&
          action.held.every((x) => typeof x === 'boolean'),
      );
      const hand = drawVideoPoker(view.hand, action.held, deck!);
      const rank = evaluateVideoPokerHand(hand);
      return finish(game, wager, wager * rank.multiplier, VIDEO_POKER_HOUSE_EDGE, {
        hand,
        rank: rank.rankId,
      });
    }
    if (game === 'crash') {
      check(action.kind === 'tick' || action.kind === 'cashout');
      const deadlineMs = view.started + Math.round(secondsForMultiplier(point!) * 1000);
      const autoMs =
        view.auto !== null
          ? view.started + Math.round(secondsForMultiplier(view.auto) * 1000)
          : null;
      const effectiveMs =
        action.kind === 'cashout' &&
        typeof action.claimedAt === 'number' &&
        Number.isFinite(action.claimedAt)
          ? Math.max(
              view.started,
              Math.min(now, Math.max(now - MAX_CASHOUT_GRACE_MS, action.claimedAt)),
            )
          : now;
      const elapsed = effectiveMs >= deadlineMs;
      let cashout: number | null = null;
      if (
        view.auto !== null &&
        autoMs !== null &&
        view.auto <= point! &&
        (effectiveMs >= autoMs || now >= deadlineMs)
      ) {
        cashout = view.auto;
      } else if (!elapsed && action.kind === 'cashout' && point! > 1) {
        const seconds = Math.max(0, (effectiveMs - view.started) / 1000);
        cashout = Math.min(point!, Math.max(1.01, multiplierAtSeconds(seconds)));
      } else if (!elapsed) {
        return hold(previous);
      }
      const r = evaluateCrashBet(wager, point!, cashout);
      return finish(game, wager, r.payout, r.houseEdge, {
        crashPoint: point,
        cashedOutAt: cashout,
      });
    }
    const { hands, index, dealer } = view;
    dealer[1] = deck!.pop()!;
    const h = hands[index];
    if (action.kind === 'split') {
      check(hands.length === 1 && canSplitHand(h.cards));
      return blackjack(
        h.cards.map((c) => ({
          cards: [c, deck!.pop()!],
          wager: h.wager,
          isSplit: true,
          done: false,
        })),
        dealer,
        deck!,
      );
    }
    check(action.kind === 'stand' || action.kind === 'hit' || action.kind === 'double');
    if (action.kind === 'double') {
      check(h.cards.length === 2);
      h.wager *= 2;
    }
    if (action.kind !== 'stand') h.cards.push(deck!.pop()!);
    h.done = action.kind !== 'hit' || evaluateBlackjackHand(h.cards).total >= 21;
    return blackjack(hands, dealer, deck!);
  }
  if (action.kind === 'sicbo' || action.kind === 'roulette') {
    check(Array.isArray(action.bets) && action.bets.every((b) => validAmount(b.amount)));
    const wager = action.bets.reduce((s, b) => s + b.amount, 0);
    check(validAmount(wager) && wager <= limit);
    if (action.kind === 'roulette') {
      check(['american', 'european'].includes(action.variant));
      check(
        action.bets.every(
          (b) =>
            ['red', 'black', 'odd', 'even', 'high', 'low', 'dozen1', 'dozen2', 'dozen3'].includes(
              b.kind,
            ) ||
            (b.kind === 'straight' && getWheelOrder(action.variant).includes(b.value!)),
        ),
      );
      const outcome = spinRoulette(action.variant);
      const r = evaluateRouletteBets(action.bets, outcome);
      return finish(action.kind, wager, r.totalPayout, r.houseEdge, {
        ...outcome,
        betsCount: action.bets.length,
      });
    }
    check(
      action.bets.every(
        (b) =>
          ['big', 'small', 'odd', 'even', 'any_triple'].includes(b.kind) ||
          (Number.isInteger(b.value) &&
            (b.kind === 'sum'
              ? b.value! >= 4 && b.value! <= 17
              : b.kind === 'specific_triple' && b.value! >= 1 && b.value! <= 6)),
      ),
    );
    const outcome = rollSicBo();
    const r = evaluateSicBoBets(action.bets, outcome);
    return finish(action.kind, wager, r.totalPayout, r.houseEdge, { ...outcome });
  }
  check('wager' in action && validAmount(action.wager) && action.wager <= limit);
  const wager = action.wager;
  switch (action.kind) {
    case 'slots': {
      const r = spinSlots(wager);
      return finish(action.kind, wager, r.payout, r.houseEdge, { ...r });
    }
    case 'baccarat': {
      check(['player', 'banker', 'tie'].includes(action.target));
      const hand = dealBaccaratHand();
      const r = evaluateBaccaratBet(action.target, wager, hand);
      return finish(action.kind, wager, r.payout, r.houseEdge, { ...hand, target: action.target });
    }
    case 'videopoker': {
      const { hand, deck } = dealVideoPoker();
      return hold({ view: { game: action.kind, wager, hand }, deck });
    }
    case 'blackjack': {
      const deck = createBlackjackShoe();
      const cards = [deck.pop()!, deck.pop()!],
        dealer = [deck.pop()!, deck.pop()!];
      const done =
        evaluateBlackjackHand(cards).isBlackjack || evaluateBlackjackHand(dealer).isBlackjack;
      return blackjack([{ cards, wager, isSplit: false, done }], dealer, deck);
    }
    case 'crash': {
      const auto = action.auto;
      check(auto === null || (Number.isFinite(auto) && auto >= 1.05));
      const point = generateCrashPoint();
      if (point === 1)
        return finish('crash', wager, 0, evaluateCrashBet(wager, 1, null).houseEdge, {
          crashPoint: 1,
          cashedOutAt: null,
        });
      return hold({ view: { game: 'crash', wager, auto, started: now }, point });
    }
    default:
      throw new Error('지원하지 않는 게임입니다.');
  }
}
