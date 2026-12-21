import {
  evaluateCrashBet,
  generateCrashPoint,
  multiplierAtSeconds,
  secondsForMultiplier,
} from '../engine/crash';
import { generateId } from '../engine/rng';
import { type Action, advance, MAX_CASHOUT_GRACE_MS, type Pending } from '../engine/solo';
import {
  type CasinoBackend,
  type CasinoConfig,
  type CasinoSnapshot,
  DEFAULT_INITIAL_CHIPS,
  DEFAULT_LOCAL_HOST_PIN,
  DEFAULT_TABLE_LIMIT,
  type GameRoundRecord,
  type GroupBet,
  type GroupGameType,
  type GroupRound,
  type GroupSettlementItem,
  type PlaceGroupBetInput,
  type Player,
} from './types';

const STORAGE_KEY = 'grand_felt_local_state_v1';
const CHANNEL_NAME = 'grand_felt_local_sync_v1';
const LOCK_STORE = 'state_lock';
const STORAGE_UNAVAILABLE = '브라우저 저장소를 사용할 수 없어 로컬 세션을 열 수 없습니다.';

interface LocalState {
  pending?: Record<string, Pending | null>;
  crash?: { id: string; point: number; deadline: number };
  config: CasinoConfig;
  players: Player[];
  rounds: GameRoundRecord[];
  groupRounds: GroupRound[];
  groupBets: GroupBet[];
}

function createInitialState(): LocalState {
  const now = new Date().toISOString();
  return {
    config: {
      sessionId: generateId(),
      initialChips: DEFAULT_INITIAL_CHIPS,
      tableLimit: DEFAULT_TABLE_LIMIT,
      rouletteVariant: 'european',
      updatedAt: now,
    },
    players: [],
    rounds: [],
    groupRounds: [],
    groupBets: [],
  };
}

function readState(): LocalState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalState;
    if (!parsed.config || !Array.isArray(parsed.players)) return null;
    for (const p of parsed.players) {
      p.version ??= 0;
      p.solo ??= null;
      p.totalEv ??= parsed.rounds
        .filter((r) => r.playerId === p.id)
        .reduce((v, r) => v + r.theoreticalEv, 0);
    }
    return parsed;
  } catch {
    return null;
  }
}

function toSnapshot(state: LocalState): CasinoSnapshot {
  const sid = state.config.sessionId;
  const sessionPlayers = state.players.filter((p) => p.sessionId === sid);
  const sessionRounds = state.rounds.filter((r) => r.sessionId === sid).slice(-300);
  const sessionGroupRounds = state.groupRounds.filter((g) => g.sessionId === sid);
  const activeGroupRound =
    sessionGroupRounds.find((g) => g.status !== 'settled') ??
    sessionGroupRounds[sessionGroupRounds.length - 1] ??
    null;
  const activeGroupBets = activeGroupRound
    ? state.groupBets.filter((b) => b.groupRoundId === activeGroupRound.id)
    : [];

  return {
    mode: 'local',
    config: state.config,
    players: sessionPlayers,
    rounds: sessionRounds,
    activeGroupRound,
    activeGroupBets,
  };
}

export class LocalBroadcastAdapter implements CasinoBackend {
  public readonly mode = 'local' as const;
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<(snapshot: CasinoSnapshot) => void>();
  private lockDb?: Promise<IDBDatabase>;

  constructor() {
    if (typeof window !== 'undefined') {
      if (typeof BroadcastChannel !== 'undefined') {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = () => {
          this.emit();
        };
      }
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) {
          this.emit();
        }
      });
    }
  }

  private writeState(state: LocalState): void {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    this.channel?.postMessage({ type: 'sync', ts: Date.now() });
    this.emit();
  }

  private emit(): void {
    const state = readState();
    if (!state) return;
    const snap = toSnapshot(state);
    for (const fn of this.listeners) fn(snap);
  }

  private async withStateLock<T>(run: (state: LocalState, initialized: boolean) => T): Promise<T> {
    this.lockDb ??= new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        reject(new Error(STORAGE_UNAVAILABLE));
        return;
      }
      const open = window.indexedDB.open(STORAGE_KEY, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(LOCK_STORE);
      open.onsuccess = () => {
        const db = open.result;
        db.onversionchange = () => {
          db.close();
          this.lockDb = undefined;
        };
        resolve(db);
      };
      open.onerror = () => reject(new Error(STORAGE_UNAVAILABLE, { cause: open.error }));
    }).catch((error) => {
      this.lockDb = undefined;
      throw error;
    });
    const db = await this.lockDb;

    return new Promise<T>((resolve, reject) => {
      // A readwrite transaction queues behind other tabs using the same store.
      // Keep the localStorage read, change, and write synchronous in its callback.
      const tx = db.transaction(LOCK_STORE, 'readwrite');
      tx.onabort = () => reject(new Error(STORAGE_UNAVAILABLE, { cause: tx.error }));
      const lock = tx.objectStore(LOCK_STORE).get(0);
      lock.onsuccess = () => {
        try {
          const current = readState();
          resolve(run(current ?? createInitialState(), current !== null));
        } catch (error) {
          reject(error);
        }
      };
    });
  }

  private assertPin(pin: string): void {
    if (pin.trim() !== DEFAULT_LOCAL_HOST_PIN) {
      throw new Error('호스트 PIN이 올바르지 않습니다. (로컬 기본 PIN: 2026)');
    }
  }

  public getServerNow(): number {
    return Date.now();
  }

  public async getSnapshot(): Promise<CasinoSnapshot> {
    const current = readState();
    if (current) return toSnapshot(current);
    return this.withStateLock((state, initialized) => {
      if (!initialized) this.writeState(state);
      return toSnapshot(state);
    });
  }

  public subscribe(listener: (snapshot: CasinoSnapshot) => void): () => void {
    this.listeners.add(listener);
    const current = readState();
    if (current) listener(toSnapshot(current));
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async createOrResumePlayer(nickname: string, existingPlayerId?: string): Promise<Player> {
    return this.withStateLock((state) => this.joinPlayer(state, nickname, existingPlayerId));
  }

  private joinPlayer(state: LocalState, nickname: string, existingPlayerId?: string): Player {
    const now = new Date().toISOString();
    const trimmed = nickname.trim().slice(0, 20).trimEnd();
    if (!trimmed) throw new Error('닉네임을 입력해 주세요.');

    if (existingPlayerId) {
      const existing = state.players.find(
        (p) => p.id === existingPlayerId && p.sessionId === state.config.sessionId,
      );
      if (existing) {
        existing.lastSeenAt = now;
        this.writeState(state);
        return existing;
      }
    }

    if (
      state.players.some(
        (p) => p.sessionId === state.config.sessionId && p.nickname.trim() === trimmed,
      )
    ) {
      throw new Error('이미 사용 중인 닉네임입니다. 다른 닉네임을 입력해 주세요.');
    }

    const player: Player = {
      id: generateId(),
      sessionId: state.config.sessionId,
      nickname: trimmed,
      balance: state.config.initialChips,
      totalGranted: state.config.initialChips,
      totalWagered: 0,
      totalWon: 0,
      solo: null,
      version: 0,
      totalEv: 0,
      roundsPlayed: 0,
      peakBalance: state.config.initialChips,
      isBankrupt: false,
      bankruptCount: 0,
      createdAt: now,
      lastSeenAt: now,
    };

    state.players.push(player);
    this.writeState(state);
    return player;
  }

  public async getPlayer(playerId: string): Promise<Player | null> {
    const state = readState();
    return (
      state?.players.find((p) => p.id === playerId && p.sessionId === state.config.sessionId) ??
      null
    );
  }

  public async playSolo(expected: Player, action: Action) {
    return this.withStateLock((state) => {
      const player = state.players.find(
        (p) => p.id === expected.id && p.sessionId === state.config.sessionId,
      );
      if (!player || player.version !== expected.version)
        throw new Error('게임 상태가 변경되었습니다.');
      state.pending ??= {};
      const change = advance(
        action,
        state.pending[player.id] ?? null,
        state.config.tableLimit,
        Date.now(),
      );
      if (action.kind === 'tick' && !change.result) return null;
      if (player.isBankrupt || player.balance < change.debit)
        throw new Error('보유 칩이 부족합니다.');
      player.balance -= change.debit;
      player.version++;
      player.solo = change.pending?.view ?? null;
      state.pending[player.id] = change.pending;
      const input = change.result;
      if (!input) {
        this.writeState(state);
        return null;
      }
      const now = new Date().toISOString();
      const netProfit = input.payout - input.wager;
      const newBalance = Math.max(0, player.balance + input.payout);
      const becameBankrupt =
        newBalance <= 0 &&
        !player.solo &&
        !state.groupBets.some((b) => b.playerId === player.id && !b.settled);

      player.balance = newBalance;
      player.totalWagered += input.wager;
      player.totalWon += input.payout;
      player.roundsPlayed += 1;
      player.peakBalance = Math.max(player.peakBalance, newBalance);
      if (becameBankrupt && !player.isBankrupt) {
        player.bankruptCount += 1;
      }
      player.isBankrupt = becameBankrupt;
      player.lastSeenAt = now;

      const round: GameRoundRecord = {
        id: generateId(),
        sessionId: player.sessionId,
        playerId: player.id,
        playerNickname: player.nickname,
        gameType: input.gameType,
        mode: 'solo',
        groupRoundId: null,
        wager: input.wager,
        payout: input.payout,
        netProfit,
        theoreticalEv: -(input.wager * input.houseEdge),
        houseEdge: input.houseEdge,
        outcomeSummary: input.outcomeSummary,
        createdAt: now,
      };

      state.rounds.push(round);
      player.totalEv += round.theoreticalEv;
      state.rounds = state.rounds.slice(-300);
      this.writeState(state);
      return input;
    });
  }

  public async placeGroupBet(
    input: PlaceGroupBetInput,
  ): Promise<{ player: Player; bet: GroupBet }> {
    return this.withStateLock((state) => {
      const gr = state.groupRounds.find((g) => g.id === input.groupRoundId);
      if (!gr || gr.status !== 'betting') {
        throw new Error('현재 단체전 베팅 시간이 마감되었습니다.');
      }
      const player = state.players.find((p) => p.id === input.playerId);
      if (!player) throw new Error('참가자 정보를 찾을 수 없습니다.');
      if (player.isBankrupt || player.balance < input.wager) {
        throw new Error('보유 칩이 부족합니다.');
      }

      const bets = state.groupBets.filter(
        (b) => b.groupRoundId === gr.id && b.playerId === player.id,
      );
      if (
        !Number.isSafeInteger(input.wager) ||
        input.wager <= 0 ||
        player.sessionId !== state.config.sessionId ||
        gr.sessionId !== player.sessionId ||
        (gr.gameType === 'crash' && bets.length > 0) ||
        bets.reduce((n, b) => n + b.wager, input.wager) > state.config.tableLimit
      )
        throw new Error('잘못된 베팅입니다.');
      const now = new Date().toISOString();
      player.balance -= input.wager;
      player.lastSeenAt = now;

      const bet: GroupBet = {
        id: generateId(),
        groupRoundId: gr.id,
        playerId: player.id,
        playerNickname: player.nickname,
        betPayload: input.betPayload,
        wager: input.wager,
        cashoutMultiplier: null,
        payout: 0,
        settled: false,
        createdAt: now,
      };

      state.groupBets.push(bet);
      this.writeState(state);
      return { player: { ...player }, bet };
    });
  }

  public async cashoutGroupCrash(
    groupRoundId: string,
    playerId: string,
    _multiplier: number,
    claimedAtMs?: number,
  ): Promise<GroupBet | null> {
    return this.withStateLock((state) => {
      const gr = state.groupRounds.find((g) => g.id === groupRoundId);
      if (!gr || gr.gameType !== 'crash' || gr.status !== 'revealing') return null;

      const bet = state.groupBets.find(
        (b) =>
          b.groupRoundId === groupRoundId &&
          b.playerId === playerId &&
          b.cashoutMultiplier == null &&
          !b.settled,
      );
      if (!bet) return null;

      const nowMs = Date.now();
      const startedAtMs = Number(gr.config.startedAtMs);
      if (!Number.isFinite(startedAtMs) || nowMs < startedAtMs) return null;
      if (state.crash?.id !== gr.id || state.crash.point <= 1.0) return null;

      const effectiveMs =
        typeof claimedAtMs === 'number' && Number.isFinite(claimedAtMs)
          ? Math.max(
              startedAtMs,
              Math.min(nowMs, Math.max(nowMs - MAX_CASHOUT_GRACE_MS, claimedAtMs)),
            )
          : nowMs;
      if (effectiveMs >= state.crash.deadline) return null;

      bet.cashoutMultiplier = Math.min(
        state.crash.point,
        Math.max(1.01, multiplierAtSeconds((effectiveMs - startedAtMs) / 1000)),
      );
      this.writeState(state);
      return { ...bet };
    });
  }

  public async verifyHostPin(pin: string): Promise<boolean> {
    return pin.trim() === DEFAULT_LOCAL_HOST_PIN;
  }

  public async hostGrantChips(pin: string, playerId: string, amount: number): Promise<Player> {
    this.assertPin(pin);
    if (amount <= 0) throw new Error('지급 금액은 0보다 커야 합니다.');
    return this.withStateLock((state) => {
      const player = state.players.find((p) => p.id === playerId);
      if (!player) throw new Error('참가자를 찾을 수 없습니다.');

      player.balance += amount;
      player.totalGranted += amount;
      player.peakBalance = Math.max(player.peakBalance, player.balance);
      player.isBankrupt = false;
      player.lastSeenAt = new Date().toISOString();

      this.writeState(state);
      return { ...player };
    });
  }

  public async hostUpdateConfig(
    pin: string,
    patch: Partial<Pick<CasinoConfig, 'rouletteVariant' | 'tableLimit' | 'initialChips'>>,
  ): Promise<CasinoConfig> {
    this.assertPin(pin);
    return this.withStateLock((state) => {
      state.config = {
        ...state.config,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      this.writeState(state);
      return { ...state.config };
    });
  }

  public async hostResetSession(pin: string): Promise<CasinoConfig> {
    this.assertPin(pin);
    return this.withStateLock((state) => {
      state.config = {
        ...state.config,
        sessionId: generateId(),
        updatedAt: new Date().toISOString(),
      };
      this.writeState(state);
      return { ...state.config };
    });
  }

  public async hostOpenGroupRound(
    pin: string,
    gameType: GroupGameType,
    config: Record<string, unknown> = {},
  ): Promise<GroupRound> {
    this.assertPin(pin);
    return this.withStateLock((state) => {
      const now = new Date().toISOString();

      if (
        state.groupRounds.some(
          (g) => g.sessionId === state.config.sessionId && g.status !== 'settled',
        )
      )
        throw new Error('진행 중인 단체전이 있습니다.');

      const round: GroupRound = {
        id: generateId(),
        sessionId: state.config.sessionId,
        gameType,
        status: 'betting',
        config,
        result: null,
        startedAt: now,
        settledAt: null,
      };

      state.groupRounds.push(round);
      this.writeState(state);
      return { ...round };
    });
  }

  public async hostLockGroupRound(pin: string, roundId: string): Promise<GroupRound> {
    this.assertPin(pin);
    return this.withStateLock((state) => {
      const gr = state.groupRounds.find((g) => g.id === roundId);
      if (!gr) throw new Error('단체전 라운드를 찾을 수 없습니다.');
      if (gr.status !== 'betting') throw new Error('베팅이 마감되었습니다.');
      gr.status = 'locked';
      this.writeState(state);
      return { ...gr };
    });
  }

  public async hostRevealGroupRound(
    pin: string,
    roundId: string,
    revealConfig?: Record<string, unknown>,
    result?: Record<string, unknown> | null,
  ): Promise<GroupRound> {
    this.assertPin(pin);
    return this.withStateLock((state) => {
      const gr = state.groupRounds.find((g) => g.id === roundId);
      if (!gr) throw new Error('단체전 라운드를 찾을 수 없습니다.');
      if (!['betting', 'locked'].includes(gr.status)) throw new Error('이미 공개된 라운드입니다.');
      if (gr.gameType === 'crash') {
        const point = generateCrashPoint(),
          countdownMs = 1500,
          startedAtMs = Date.now() + countdownMs;
        state.crash = {
          id: gr.id,
          point,
          deadline: startedAtMs + secondsForMultiplier(point) * 1000,
        };
        revealConfig = { startedAtMs, countdownMs };
        result = null;
      }
      gr.status = 'revealing';
      if (revealConfig) {
        gr.config = { ...gr.config, ...revealConfig };
      }
      if (result !== undefined) {
        gr.result = result;
      }
      this.writeState(state);
      return { ...gr };
    });
  }

  public async settleDueCrash(id: string) {
    return this.withStateLock((state) => {
      const crash = state.crash;
      if (
        !crash ||
        crash.id !== id ||
        Date.now() < crash.deadline + MAX_CASHOUT_GRACE_MS ||
        !state.groupRounds.some((g) => g.id === id && g.status === 'revealing')
      )
        return;
      const result = { crashPoint: crash.point };
      const items = state.groupBets
        .filter((b) => b.groupRoundId === id && !b.settled)
        .map((b) => {
          const r = evaluateCrashBet(b.wager, crash.point, b.cashoutMultiplier ?? null);
          return {
            betId: b.id,
            playerId: b.playerId,
            wager: b.wager,
            payout: r.payout,
            houseEdge: r.houseEdge,
            outcomeSummary: { ...result, cashoutMultiplier: b.cashoutMultiplier },
          };
        });
      this.settleGroupRound(state, id, result, items);
    });
  }

  public async hostSettleGroupRound(
    pin: string,
    roundId: string,
    result: Record<string, unknown>,
    settlements: GroupSettlementItem[],
  ): Promise<GroupRound> {
    this.assertPin(pin);
    return this.withStateLock((state) =>
      this.settleGroupRound(state, roundId, result, settlements),
    );
  }

  private settleGroupRound(
    state: LocalState,
    roundId: string,
    result: Record<string, unknown>,
    settlements: GroupSettlementItem[],
  ): GroupRound {
    const gr = state.groupRounds.find((g) => g.id === roundId);
    if (!gr) throw new Error('단체전 라운드를 찾을 수 없습니다.');
    if (gr.status === 'settled') return { ...gr };

    const now = new Date().toISOString();

    if (gr.status !== 'revealing') throw new Error('공개 전에는 정산할 수 없습니다.');
    for (const item of settlements) {
      const bet = state.groupBets.find((b) => b.id === item.betId && !b.settled);
      if (
        !bet ||
        bet.groupRoundId !== roundId ||
        bet.playerId !== item.playerId ||
        bet.wager !== item.wager
      )
        throw new Error('잘못된 정산 내역입니다.');
      bet.payout = item.payout;
      bet.settled = true;

      const player = state.players.find((p) => p.id === item.playerId);
      if (!player) throw new Error('참가자 정보가 없습니다.');

      const newBalance = Math.max(0, player.balance + item.payout);
      const becameBankrupt =
        newBalance <= 0 &&
        !player.solo &&
        !state.groupBets.some((b) => b.playerId === player.id && !b.settled);

      player.balance = newBalance;
      player.totalWagered += item.wager;
      player.totalEv -= item.wager * item.houseEdge;
      player.totalWon += item.payout;
      player.roundsPlayed += 1;
      player.peakBalance = Math.max(player.peakBalance, newBalance);
      if (becameBankrupt && !player.isBankrupt) {
        player.bankruptCount += 1;
      }
      player.isBankrupt = becameBankrupt;
      player.lastSeenAt = now;

      state.rounds.push({
        id: generateId(),
        sessionId: gr.sessionId,
        playerId: player.id,
        playerNickname: player.nickname,
        gameType: gr.gameType,
        mode: 'group',
        groupRoundId: gr.id,
        wager: item.wager,
        payout: item.payout,
        netProfit: item.payout - item.wager,
        theoreticalEv: -(item.wager * item.houseEdge),
        houseEdge: item.houseEdge,
        outcomeSummary: item.outcomeSummary,
        createdAt: now,
      });
    }

    if (state.groupBets.some((b) => b.groupRoundId === roundId && !b.settled))
      throw new Error('누락된 베팅이 있습니다.');
    state.rounds = state.rounds.slice(-300);
    gr.status = 'settled';
    gr.result = result;
    gr.settledAt = now;

    this.writeState(state);
    return { ...gr };
  }

  public async hostCancelGroupRound(pin: string, roundId: string): Promise<void> {
    this.assertPin(pin);
    return this.withStateLock((state) => {
      if (!state.groupRounds.some((g) => g.id === roundId && g.status !== 'settled'))
        throw new Error('취소할 수 없는 라운드입니다.');
      const betsToRefund = state.groupBets.filter((b) => b.groupRoundId === roundId && !b.settled);
      for (const bet of betsToRefund) {
        const player = state.players.find((p) => p.id === bet.playerId);
        if (player) {
          player.balance += bet.wager;
          player.isBankrupt = false;
        }
      }
      state.groupBets = state.groupBets.filter((b) => b.groupRoundId !== roundId);
      state.groupRounds = state.groupRounds.filter((g) => g.id !== roundId);
      this.writeState(state);
    });
  }
}
