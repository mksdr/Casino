import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalBroadcastAdapter } from './localAdapter';
import { SupabaseAdapter } from './supabaseAdapter';
import { advance, type Pending, type Action } from '../engine/solo';
import { EXACT_SLOT_HOUSE_EDGE } from '../engine/slots';
import type { Card } from '../engine/cards';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { LawOfLargeNumbersChart } from '../components/LawOfLargeNumbersChart';

const pin = '2026';
beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => data.get(k),
      setItem: (k: string, v: string) => data.set(k, v),
    },
    addEventListener: () => {},
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('solo transitions', () => {
  it.each<Action>([
    { kind: 'roulette', bets: [{ amount: 100, kind: 'red' }], variant: 'european' },
    { kind: 'sicbo', bets: [{ amount: 100, kind: 'big' }] },
    { kind: 'baccarat', wager: 100, target: 'player' },
    { kind: 'slots', wager: 100 },
  ])('computes $kind without trusting client payouts', (action) => {
    const input = { ...action, payout: 999999, houseEdge: -1 };
    const r = advance(input, null, 100, 0);
    expect(r.debit).toBe(100);
    expect(r.result!.payout).toBeLessThan(999999);
    expect(r.result!.houseEdge).toBeGreaterThan(0);
    expect(() => advance(input, null, 99, 0)).toThrow();
  });
  it('rejects mixed negative stakes', () => {
    expect(() =>
      advance(
        {
          kind: 'sicbo',
          bets: [
            { kind: 'big', amount: 200 },
            { kind: 'small', amount: -100 },
          ],
        },
        null,
        100,
        0,
      ),
    ).toThrow();
  });
  it('reserves the entire balance and resumes the same poker hand after reload', async () => {
    const db = new LocalBroadcastAdapter();
    await db.hostUpdateConfig(pin, { initialChips: 500 });
    const p = await db.createOrResumePlayer('visitor');
    await db.playSolo(p, { kind: 'videopoker', wager: 500 });
    const next = new LocalBroadcastAdapter();
    const current = (await next.getPlayer(p.id))!;
    expect(current.balance).toBe(0);
    expect(current.isBankrupt).toBe(false);
    expect(current.solo).toEqual((await db.getPlayer(p.id))!.solo);
    expect(current.solo).not.toHaveProperty('deck');
    await expect(next.playSolo(current, { kind: 'slots', wager: 100 })).rejects.toThrow();
    const draw = { kind: 'draw' as const, held: [true, true, true, true, true] };
    const r = await next.playSolo(current, draw);
    expect((await next.getPlayer(p.id))!.balance).toBe(r!.payout);
    await expect(db.playSolo(current, draw)).rejects.toThrow();
    expect((await db.getSnapshot()).rounds).toHaveLength(1);
  });
  it('reserves only additional stakes for split and double', () => {
    const c = (rank: Card['rank']): Card => ({ rank, suit: 'clubs' });
    const p: Pending = {
      view: {
        game: 'blackjack',
        wager: 100,
        index: 0,
        hands: [{ cards: [c('8'), c('8')], wager: 100, isSplit: false, done: false }],
        dealer: [c('10'), { ...c('2'), faceDown: true }],
      },
      deck: [c('10'), c('2'), c('3'), c('8')],
    };
    const split = advance({ kind: 'split' }, p, 200, 0);
    expect(split.debit).toBe(100);
    const doubled = advance({ kind: 'double' }, split.pending, 200, 0);
    expect(doubled.debit).toBe(100);
    const end = advance({ kind: 'stand' }, doubled.pending, 200, 0);
    expect(end.debit).toBe(0);
    expect(end.result).toMatchObject({ wager: 300, payout: 400 });
  });
  it('applies the original deadline after returning to crash', () => {
    const p: Pending = { view: { game: 'crash', started: 1000, auto: null, wager: 200 }, point: 2 };
    expect(advance({ kind: 'tick' }, p, 200, 2000).result).toBeNull();
    expect(advance({ kind: 'cashout' }, p, 200, 15000).result!.payout).toBe(0);
    if (p.view.game === 'crash') p.view.auto = 1.5;
    expect(advance({ kind: 'tick' }, p, 200, 15000).result!.payout).toBe(300);
  });
});

it('fails the snapshot on group bet query error', async () => {
  const db = new SupabaseAdapter('https://example.invalid', 'anon');
  const rows: Record<string, unknown> = {
    casino_config: { session_id: 's' },
    players: [],
    game_rounds: [],
    group_rounds: [{ id: 'r', status: 'revealing' }],
  };
  const client = {
    from: (name: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        single: () => chain,
        order: () => chain,
        limit: () => chain,
        data: rows[name],
        error: name === 'group_bets' ? { message: 'offline' } : null,
      };
      return chain;
    },
  };
  Object.assign(db, { client });
  await expect(db.getSnapshot()).rejects.toThrow('offline');
});

it('rolls back partial settlement and permits a complete retry', async () => {
  const db = new LocalBroadcastAdapter();
  const p = await db.createOrResumePlayer('visitor');
  const g = await db.hostOpenGroupRound(pin, 'roulette');
  const input = { groupRoundId: g.id, playerId: p.id, wager: 100, betPayload: { kind: 'red' } };
  await db.placeGroupBet(input);
  await db.placeGroupBet(input);
  await db.hostRevealGroupRound(pin, g.id);
  const items = (await db.getSnapshot()).activeGroupBets.map((b) => ({
    betId: b.id,
    playerId: p.id,
    wager: 100,
    payout: 200,
    houseEdge: 1 / 37,
    outcomeSummary: {},
  }));
  await expect(db.hostSettleGroupRound(pin, g.id, {}, items.slice(1))).rejects.toThrow();
  expect((await db.getPlayer(p.id))!.balance).toBe(9800);
  await db.hostSettleGroupRound(pin, g.id, {}, items);
  await db.hostSettleGroupRound(pin, g.id, {}, items);
  expect((await db.getPlayer(p.id))!.balance).toBe(10200);
});

it('recovers crash without the host and settles exactly once', async () => {
  vi.useFakeTimers();
  const host = new LocalBroadcastAdapter();
  const p = await host.createOrResumePlayer('visitor');
  const g = await host.hostOpenGroupRound(pin, 'crash');
  await host.placeGroupBet({ groupRoundId: g.id, playerId: p.id, wager: 100, betPayload: {} });
  const reveal = await host.hostRevealGroupRound(pin, g.id);
  expect(reveal.result).toBeNull();
  expect(reveal.config).not.toHaveProperty('point');
  vi.advanceTimersByTime(100000);
  const display = new LocalBroadcastAdapter();
  await display.settleDueCrash(g.id);
  await display.settleDueCrash(g.id);
  expect((await display.getSnapshot()).activeGroupRound?.status).toBe('settled');
  expect((await display.getPlayer(p.id))!.balance).toBe(9900);
});

it('keeps full totals beyond the 300-round display window', async () => {
  const db = new LocalBroadcastAdapter();
  let p = await db.createOrResumePlayer('visitor');
  for (let i = 0; i < 305; i++) {
    await db.playSolo(p, { kind: 'slots', wager: 10 });
    p = (await db.getPlayer(p.id))!;
  }
  const { rounds, players } = await db.getSnapshot();
  expect(rounds).toHaveLength(300);
  expect(p.totalEv).toBeCloseTo(-3050 * EXACT_SLOT_HOUSE_EDGE);
  const html = renderToStaticMarkup(createElement(LawOfLargeNumbersChart, { rounds, players }));
  expect(html).toContain('전체 누적 305판');
  expect(html).toContain((3050).toLocaleString());
});
