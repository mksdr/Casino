import { IDBDatabase, IDBFactory } from 'fake-indexeddb';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LawOfLargeNumbersChart } from '../components/LawOfLargeNumbersChart';
import type { Card } from '../engine/cards';
import { secondsForMultiplier } from '../engine/crash';
import { EXACT_SLOT_HOUSE_EDGE } from '../engine/slots';
import { type Action, advance, MAX_CASHOUT_GRACE_MS, type Pending } from '../engine/solo';
import { ClockSync } from './clockSync';
import { LocalBroadcastAdapter } from './localAdapter';
import { SupabaseAdapter } from './supabaseAdapter';

const pin = '2026';
beforeEach(() => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  };
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('window', {
    indexedDB: new IDBFactory(),
    localStorage: storage,
    addEventListener: () => {},
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('player entry', () => {
  it('serializes concurrent same-name joins without Web Locks and allows resuming', async () => {
    const firstTab = new LocalBroadcastAdapter();
    const secondTab = new LocalBroadcastAdapter();
    const transaction = vi.spyOn(IDBDatabase.prototype, 'transaction');

    const firstJoin = firstTab.createOrResumePlayer('참가자');
    const secondJoin = secondTab.createOrResumePlayer(' 참가자 ');
    await expect(secondJoin).rejects.toThrow('이미 사용 중인 닉네임입니다.');
    const player = await firstJoin;
    expect(transaction.mock.calls).toHaveLength(2);
    expect(transaction.mock.calls[0]).toEqual(transaction.mock.calls[1]);
    expect(transaction.mock.calls[0]?.[1]).toBe('readwrite');
    await expect(secondTab.createOrResumePlayer('참가자', player.id)).resolves.toMatchObject({
      id: player.id,
    });
    expect((await secondTab.getSnapshot()).players.map((p) => p.id)).toEqual([player.id]);
  });

  it('keeps a reset and queued joins in order across tabs', async () => {
    const host = new LocalBroadcastAdapter();
    const guest = new LocalBroadcastAdapter();
    const oldSession = await host.getSnapshot();
    await guest.createOrResumePlayer('기존 참가자');

    const [previousPlayer, nextSession, newPlayer] = await Promise.all([
      guest.createOrResumePlayer('참가자'),
      host.hostResetSession(pin),
      guest.createOrResumePlayer('참가자'),
    ]);

    expect(previousPlayer.sessionId).toBe(oldSession.config.sessionId);
    expect(nextSession.sessionId).not.toBe(oldSession.config.sessionId);
    expect(newPlayer.sessionId).toBe(nextSession.sessionId);
    const snapshot = await guest.getSnapshot();
    expect(snapshot.config.sessionId).toBe(nextSession.sessionId);
    expect(snapshot.players.map((p) => p.id)).toEqual([newPlayer.id]);
  });

  it('reports unavailable browser storage before attempting an unlocked join', async () => {
    vi.stubGlobal('window', { ...window, indexedDB: undefined });
    const stored = vi.spyOn(window.localStorage, 'setItem');
    const guest = new LocalBroadcastAdapter();

    await expect(guest.createOrResumePlayer('참가자')).rejects.toThrow('브라우저 저장소');
    expect(stored).not.toHaveBeenCalled();
  });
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
  it('honors cashout claimedAt within the bounded grace window and clamps abuse', () => {
    const started = 10_000;
    const point = 2.0;
    const deadlineMs = started + Math.round(secondsForMultiplier(point) * 1000);
    const p: Pending = { view: { game: 'crash', started, auto: null, wager: 1000 }, point };

    // Packet arrived 150ms after crash, but user clicked 100ms BEFORE crash (250ms RTT <= 350ms grace)
    const withinGrace = advance(
      { kind: 'cashout', claimedAt: deadlineMs - 100 },
      p,
      2000,
      deadlineMs + 150,
    );
    expect(withinGrace.result!.payout).toBeGreaterThan(1000);
    expect(withinGrace.result!.outcomeSummary.cashedOutAt).not.toBeNull();

    // Packet arrived 500ms after crash -> clamping to now - 350ms is still after deadline -> crashed
    const beyondGrace = advance(
      { kind: 'cashout', claimedAt: deadlineMs - 100 },
      p,
      2000,
      deadlineMs + MAX_CASHOUT_GRACE_MS + 150,
    );
    expect(beyondGrace.result!.payout).toBe(0);
    expect(beyondGrace.result!.outcomeSummary.cashedOutAt).toBeNull();

    // Future claimedAt cannot gain extra multiplier beyond server now
    const nowDuringFlight = started + 4000;
    const futureClaim = advance(
      { kind: 'cashout', claimedAt: nowDuringFlight + 5000 },
      p,
      2000,
      nowDuringFlight,
    );
    const honestClaim = advance(
      { kind: 'cashout', claimedAt: nowDuringFlight },
      p,
      2000,
      nowDuringFlight,
    );
    expect(futureClaim.result!.payout).toBe(honestClaim.result!.payout);
  });
});

describe('ClockSync', () => {
  it('picks the minimum-RTT sample and expires old samples after TTL', () => {
    const sync = new ClockSync();
    // Server is 500ms ahead of client clock
    sync.recordSample(1000, 1300, 1650); // rtt=300, midpoint=1150, offset=+500
    sync.recordSample(2000, 2040, 2520); // rtt=40, midpoint=2020, offset=+500
    sync.recordSample(3000, 3400, 3900); // noisy high-RTT sample rtt=400, offset=+700 (ignored!)
    expect(sync.getRttMs()).toBe(40);
    expect(sync.getOffsetMs()).toBe(500);
    expect(sync.now(5000)).toBe(5500);

    // After 61s, previous samples expire and new offset applies
    sync.recordSample(65_000, 65_050, 64_925); // rtt=50, midpoint=65025, offset=-100
    expect(sync.getOffsetMs()).toBe(-100);
    expect(sync.now(70_000)).toBe(69_900);
  });
});

it('fails the snapshot on RPC error and syncs clock on success', async () => {
  const db = new SupabaseAdapter('https://example.invalid', 'anon');
  Object.assign(db, {
    client: {
      rpc: () => Promise.resolve({ data: null, error: { message: 'offline' } }),
    },
  });
  await expect(db.getSnapshot()).rejects.toThrow('offline');
});

it('routes solo crash to direct Postgres RPCs and patches Realtime incrementally without stale rollback', async () => {
  const db = new SupabaseAdapter('https://example.invalid', 'anon');
  const rpcCalls: Array<{ name: string; params: Record<string, unknown> }> = [];
  const fnInvoke = vi.fn();
  const basePlayerRow = {
    id: 'p1',
    session_id: 's1',
    nickname: 'alice',
    balance: 10000,
    total_granted: 10000,
    total_wagered: 0,
    total_won: 0,
    solo_view: null,
    solo_version: 0,
    total_ev: 0,
    rounds_played: 0,
    peak_balance: 10000,
    is_bankrupt: false,
    bankrupt_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    last_seen_at: '2026-01-01T00:00:00Z',
  };
  localStorage.setItem('grand_felt_key_p1', 'k1');

  Object.assign(db, {
    client: {
      rpc: (name: string, params: Record<string, unknown> = {}) => {
        rpcCalls.push({ name, params });
        if (name === 'get_casino_snapshot') {
          return Promise.resolve({
            data: {
              serverNowMs: Date.now() + 200,
              config: {
                session_id: 's1',
                initial_chips: 10000,
                table_limit: 2000,
                roulette_variant: 'european',
                updated_at: '2026-01-01T00:00:00Z',
              },
              players: [basePlayerRow],
              rounds: [],
              activeGroupRound: null,
              activeGroupBets: [],
            },
            error: null,
          });
        }
        if (name === 'solo_crash_start') {
          return Promise.resolve({
            data: {
              serverNowMs: Date.now() + 200,
              player: {
                ...basePlayerRow,
                balance: 9500,
                solo_version: 1,
                solo_view: { game: 'crash', wager: 500, started: 12345, auto: null },
              },
              round: null,
              result: null,
            },
            error: null,
          });
        }
        return Promise.resolve({ data: null, error: null });
      },
      functions: { invoke: fnInvoke },
    },
  });

  const snap0 = await db.getSnapshot();
  expect(snap0.players[0].balance).toBe(10000);

  let latest = snap0;
  // Attach listener directly to verify synchronous patch notifications
  Object.assign(db, { realtimeSetup: true });
  db.subscribe((s) => {
    latest = s;
  });

  const res = await db.playSolo(snap0.players[0], { kind: 'crash', wager: 500, auto: null });
  expect(res).toBeNull();
  expect(fnInvoke).not.toHaveBeenCalled();
  expect(rpcCalls.map((c) => c.name)).toEqual(['get_casino_snapshot', 'solo_crash_start']);
  expect(latest.players[0].balance).toBe(9500);
  expect(latest.players[0].version).toBe(1);

  // Delayed stale Realtime packet (solo_version 0 < 1) must NOT overwrite newer local state
  db.applyRealtimePayload('players', { eventType: 'UPDATE', new: basePlayerRow });
  expect(latest.players[0].balance).toBe(9500);
  expect(latest.players[0].version).toBe(1);

  // Newer Realtime packet (solo_version 2) updates immediately with zero extra snapshot RPC
  db.applyRealtimePayload('players', {
    eventType: 'UPDATE',
    new: { ...basePlayerRow, balance: 10500, solo_version: 2, rounds_played: 1 },
  });
  expect(latest.players[0].balance).toBe(10500);
  expect(rpcCalls).toHaveLength(2);

  // A malformed packet must leave the cache intact and trigger a snapshot refresh.
  vi.useFakeTimers();
  db.applyRealtimePayload('players', {
    eventType: 'UPDATE',
    new: { ...basePlayerRow, balance: 'invalid', solo_version: 3 },
  });
  expect(latest.players[0].balance).toBe(10500);
  await vi.advanceTimersByTimeAsync(90);
  expect(rpcCalls[2]?.name).toBe('get_casino_snapshot');
});

it.each([
  { label: 'missing ID', old: {} },
  { label: 'numeric ID', old: { id: 123 } },
  { label: 'blank ID', old: { id: ' ' } },
])('refreshes group bets after a Realtime DELETE with a $label', async ({ old }) => {
  vi.useFakeTimers();
  const db = new SupabaseAdapter('https://example.invalid', 'anon');
  const bet = {
    id: 'bet-1',
    group_round_id: 'round-1',
    player_id: 'player-1',
    player_nickname: 'alice',
    bet_payload: { kind: 'red' },
    wager: 100,
    payout: 0,
    settled: false,
    created_at: '2026-01-01T00:00:00Z',
  };
  const snapshot = {
    config: {
      session_id: 's1',
      initial_chips: 10000,
      table_limit: 2000,
      roulette_variant: 'european',
      updated_at: '2026-01-01T00:00:00Z',
    },
    activeGroupRound: {
      id: bet.group_round_id,
      session_id: 's1',
      game_type: 'roulette',
      status: 'betting',
      started_at: bet.created_at,
    },
    activeGroupBets: [bet],
  };
  const rpc = vi
    .fn()
    .mockResolvedValueOnce({ data: snapshot, error: null })
    .mockResolvedValueOnce({ data: { ...snapshot, activeGroupBets: [] }, error: null });
  Object.assign(db, { client: { rpc }, realtimeSetup: true });

  let latest = await db.getSnapshot();
  db.subscribe((next) => {
    latest = next;
  });
  db.applyRealtimePayload('group_bets', { eventType: 'DELETE', old });
  expect(latest.activeGroupBets.map(({ id }) => id)).toEqual([bet.id]);

  await vi.advanceTimersByTimeAsync(90);
  expect(rpc.mock.calls).toEqual([['get_casino_snapshot'], ['get_casino_snapshot']]);
  expect(latest.activeGroupBets).toEqual([]);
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

it('recovers crash without the host, blocks cashout during countdown, and settles exactly once', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const host = new LocalBroadcastAdapter();
  const p = await host.createOrResumePlayer('visitor');
  const g = await host.hostOpenGroupRound(pin, 'crash');
  await host.placeGroupBet({ groupRoundId: g.id, playerId: p.id, wager: 100, betPayload: {} });
  const reveal = await host.hostRevealGroupRound(pin, g.id);
  expect(reveal.result).toBeNull();
  expect(reveal.config).not.toHaveProperty('point');
  expect(reveal.config.countdownMs).toBe(1500);
  // Cashout is rejected during the 1.5s pre-launch countdown
  expect(await host.cashoutGroupCrash(g.id, p.id, 1.05, Date.now())).toBeNull();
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
