import {
  createClient,
  type RealtimePostgresChangesPayload,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { generateId } from '../engine/rng';
import type { Action, Settlement } from '../engine/solo';
import { ClockSync } from './clockSync';
import type { Database } from './database.types';
import {
  mapConfig,
  mapGroupBet,
  mapGroupRound,
  mapPlayer,
  mapRound,
  mapSettlement,
  mapSnapshot,
  object,
  rpcJson,
} from './supabaseMapping';
import type {
  CasinoBackend,
  CasinoConfig,
  CasinoSnapshot,
  GameRoundRecord,
  GroupBet,
  GroupGameType,
  GroupRound,
  GroupSettlementItem,
  PlaceGroupBetInput,
  Player,
} from './types';

function formatSupabaseError(error: { message?: string } | null): Error {
  const msg = error?.message ?? '알 수 없는 서버 오류가 발생했습니다.';
  if (msg === 'DUPLICATE_NICKNAME') {
    return new Error('이미 사용 중인 닉네임입니다. 다른 닉네임을 입력해 주세요.');
  }
  if (msg.includes('INVALID_HOST_PIN')) {
    return new Error('호스트 PIN이 올바르지 않습니다.');
  }
  if (msg.includes('INSUFFICIENT_CHIPS')) {
    return new Error('보유 칩이 부족하거나 파산 상태입니다.');
  }
  if (msg.includes('BETTING_CLOSED')) {
    return new Error('단체전 베팅 시간이 이미 마감되었습니다.');
  }
  if (msg.includes('ROUND_IN_PROGRESS')) {
    return new Error('진행 중인 게임이 있습니다.');
  }
  if (msg.includes('STALE_ROUND')) {
    return new Error('게임 상태가 갱신되었습니다. 다시 시도해 주세요.');
  }
  return new Error(msg);
}

type RealtimeTable = 'casino_config' | 'players' | 'group_rounds' | 'group_bets' | 'game_rounds';
interface RealtimePayload {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  new?: unknown;
  old?: { id?: unknown };
}

export class SupabaseAdapter implements CasinoBackend {
  public readonly mode = 'supabase' as const;
  private client: SupabaseClient<Database>;
  private clock = new ClockSync();
  private listeners = new Set<(snapshot: CasinoSnapshot) => void>();
  private cachedSnapshot: CasinoSnapshot | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private refreshId = 0;
  private realtimeSetup = false;
  private hasSubscribedOnce = false;

  constructor(url: string, anonKey: string) {
    this.client = createClient<Database>(url, anonKey, {
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }

  public getServerNow(): number {
    return this.clock.now();
  }

  private recordClock(t0: number, serverNowMs: unknown): void {
    if (typeof serverNowMs !== 'number' && typeof serverNowMs !== 'string') return;
    const parsed = Number(serverNowMs);
    if (Number.isFinite(parsed) && parsed > 0) {
      this.clock.recordSample(t0, Date.now(), parsed);
    }
  }

  private emitCachedSnapshot(): void {
    if (!this.cachedSnapshot) return;
    const snap: CasinoSnapshot = { ...this.cachedSnapshot };
    this.cachedSnapshot = snap;
    for (const fn of this.listeners) fn(snap);
  }

  private scheduleFullRefresh(delayMs = 90): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.notifyListeners().catch(() => {});
    }, delayMs);
  }

  private upsertPlayerInCache(incoming: Player, fromRealtime: boolean): boolean {
    if (!this.cachedSnapshot) return false;
    if (incoming.sessionId !== this.cachedSnapshot.config.sessionId) return false;

    const players = this.cachedSnapshot.players;
    const idx = players.findIndex((p) => p.id === incoming.id);
    if (idx >= 0) {
      // 지연 도착한 이전 Realtime 이벤트가 방금 반영한 최신 솔로 상태를 덮어쓰지 않도록 보호
      if (fromRealtime && incoming.version < players[idx].version) {
        return false;
      }
      const next = [...players];
      next[idx] = incoming;
      this.cachedSnapshot = { ...this.cachedSnapshot, players: next };
      return true;
    }

    this.cachedSnapshot = { ...this.cachedSnapshot, players: [...players, incoming] };
    return true;
  }

  private appendRoundInCache(incoming: GameRoundRecord): boolean {
    if (!this.cachedSnapshot) return false;
    if (incoming.sessionId !== this.cachedSnapshot.config.sessionId) return false;
    if (this.cachedSnapshot.rounds.some((r) => r.id === incoming.id)) return false;

    const rounds = [...this.cachedSnapshot.rounds, incoming].slice(-300);
    this.cachedSnapshot = { ...this.cachedSnapshot, rounds };
    return true;
  }

  private upsertGroupRoundInCache(incoming: GroupRound): boolean {
    if (!this.cachedSnapshot) return false;
    if (incoming.sessionId !== this.cachedSnapshot.config.sessionId) return false;

    const cur = this.cachedSnapshot.activeGroupRound;
    if (!cur || cur.id === incoming.id) {
      this.cachedSnapshot = { ...this.cachedSnapshot, activeGroupRound: incoming };
      return true;
    }
    if (incoming.status !== 'settled' || cur.status === 'settled') {
      this.cachedSnapshot = {
        ...this.cachedSnapshot,
        activeGroupRound: incoming,
        activeGroupBets: [],
      };
      return true;
    }
    return false;
  }

  private upsertGroupBetInCache(incoming: GroupBet): boolean {
    if (!this.cachedSnapshot) return false;
    if (incoming.groupRoundId !== this.cachedSnapshot.activeGroupRound?.id) return false;

    const bets = this.cachedSnapshot.activeGroupBets;
    const idx = bets.findIndex((b) => b.id === incoming.id);
    if (idx >= 0) {
      const next = [...bets];
      next[idx] = incoming;
      this.cachedSnapshot = { ...this.cachedSnapshot, activeGroupBets: next };
      return true;
    }
    this.cachedSnapshot = { ...this.cachedSnapshot, activeGroupBets: [...bets, incoming] };
    return true;
  }

  private removeGroupBetFromCache(id: string): boolean {
    if (!this.cachedSnapshot) return false;
    const next = this.cachedSnapshot.activeGroupBets.filter((b) => b.id !== id);
    if (next.length === this.cachedSnapshot.activeGroupBets.length) return false;
    this.cachedSnapshot = { ...this.cachedSnapshot, activeGroupBets: next };
    return true;
  }

  /** @internal Exposed for deterministic unit testing of incremental Realtime patching. */
  public applyRealtimePayload(table: RealtimeTable, payload: RealtimePayload): void {
    if (!this.cachedSnapshot) {
      this.scheduleFullRefresh();
      return;
    }

    const { eventType, new: newRow, old: oldRow } = payload;
    let changed = false;

    try {
      switch (table) {
        case 'casino_config': {
          if (!newRow) return;
          const nextCfg = mapConfig(newRow);
          if (nextCfg.sessionId !== this.cachedSnapshot.config.sessionId) {
            this.scheduleFullRefresh(10);
            return;
          }
          this.cachedSnapshot = { ...this.cachedSnapshot, config: nextCfg };
          changed = true;
          break;
        }
        case 'players': {
          if (eventType === 'DELETE') {
            this.scheduleFullRefresh(50);
            return;
          }
          changed = this.upsertPlayerInCache(mapPlayer(newRow), true);
          break;
        }
        case 'game_rounds': {
          if (eventType === 'INSERT') {
            changed = this.appendRoundInCache(mapRound(newRow));
          }
          break;
        }
        case 'group_rounds': {
          if (eventType === 'DELETE') {
            this.scheduleFullRefresh(20);
            return;
          }
          changed = this.upsertGroupRoundInCache(mapGroupRound(newRow));
          break;
        }
        case 'group_bets': {
          if (eventType === 'DELETE') {
            const id = oldRow?.id;
            if (typeof id !== 'string' || id.trim() === '') {
              this.scheduleFullRefresh();
              return;
            }
            changed = this.removeGroupBetFromCache(id);
          } else {
            changed = this.upsertGroupBetInCache(mapGroupBet(newRow));
          }
          break;
        }
      }
    } catch {
      // An incomplete Realtime row should not enter the cache.
      this.scheduleFullRefresh();
      return;
    }

    if (changed) {
      this.emitCachedSnapshot();
    }
  }

  private ensureRealtime(): void {
    if (this.realtimeSetup) return;
    this.realtimeSetup = true;

    const onChange =
      (table: RealtimeTable) =>
      (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
        this.applyRealtimePayload(table, {
          eventType: payload.eventType,
          new: payload.new,
          old: payload.old,
        });
      };

    this.client
      .channel('grand_felt_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'casino_config' },
        onChange('casino_config'),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'players' },
        onChange('players'),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_rounds' },
        onChange('group_rounds'),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_bets' },
        onChange('group_bets'),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_rounds' },
        onChange('game_rounds'),
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          if (this.hasSubscribedOnce) {
            this.scheduleFullRefresh(20);
          }
          this.hasSubscribedOnce = true;
        }
      });
  }

  private async notifyListeners(): Promise<void> {
    const id = ++this.refreshId;
    const snap = await this.getSnapshot();
    if (id !== this.refreshId) return;
    for (const fn of this.listeners) fn(snap);
  }

  public async getSnapshot(): Promise<CasinoSnapshot> {
    const t0 = Date.now();
    const { data, error } = await this.client.rpc('get_casino_snapshot');
    if (error || !data) throw formatSupabaseError(error);
    const response = object(data);
    this.recordClock(t0, response.serverNowMs);
    const snap = mapSnapshot(response);
    this.cachedSnapshot = snap;
    return snap;
  }

  public subscribe(listener: (snapshot: CasinoSnapshot) => void): () => void {
    this.ensureRealtime();
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  public async createOrResumePlayer(nickname: string, existingPlayerId?: string): Promise<Player> {
    const trimmed = nickname.trim().slice(0, 20);
    if (!trimmed) throw new Error('닉네임을 입력해 주세요.');

    if (existingPlayerId) {
      const snap = this.cachedSnapshot ?? (await this.getSnapshot());
      const existing = snap.players.find((p) => p.id === existingPlayerId);
      if (existing) return existing;
    }

    const key = generateId();
    const { data, error } = await this.client
      .rpc('join_player', { p_name: trimmed, p_key: key })
      .single<Database['public']['Functions']['join_player']['Returns']>();
    if (error || !data) throw formatSupabaseError(error);
    const player = mapPlayer(data);
    localStorage.setItem(`grand_felt_key_${player.id}`, key);
    if (this.cachedSnapshot) {
      if (this.upsertPlayerInCache(player, false)) {
        this.emitCachedSnapshot();
      }
    } else {
      await this.notifyListeners();
    }
    return player;
  }

  public async getPlayer(playerId: string): Promise<Player | null> {
    const { data, error } = await this.client
      .from('players')
      .select('*')
      .eq('id', playerId)
      .maybeSingle();
    if (error || !data) return null;
    return mapPlayer(data);
  }

  private key(id: string) {
    const key = localStorage.getItem(`grand_felt_key_${id}`);
    if (!key) throw new Error('참가자 키가 없습니다. 새 참가자로 입장해 주세요.');
    return key;
  }

  private applySoloResponse(data: Record<string, unknown>): void {
    if (!this.cachedSnapshot) {
      this.scheduleFullRefresh(10);
      return;
    }
    const player = data.player == null ? null : mapPlayer(data.player);
    const round = data.round == null ? null : mapRound(data.round);
    const playerChanged = player && this.upsertPlayerInCache(player, false);
    const roundChanged = round && this.appendRoundInCache(round);
    if (playerChanged || roundChanged) {
      this.emitCachedSnapshot();
    }
  }

  public async playSolo(player: Player, action: Action): Promise<Settlement | null> {
    const playerKey = this.key(player.id);
    const t0 = Date.now();

    // 크래시는 Edge Function을 거치지 않고 Postgres 단일 RPC로 직결 (1왕복)
    if (action.kind === 'crash' || action.kind === 'cashout' || action.kind === 'tick') {
      const rpcCall =
        action.kind === 'crash'
          ? this.client.rpc('solo_crash_start', {
              p_id: player.id,
              p_key: playerKey,
              p_version: player.version,
              p_wager: action.wager,
              p_auto: action.auto ?? undefined,
            })
          : action.kind === 'cashout'
            ? this.client.rpc('solo_crash_cashout', {
                p_id: player.id,
                p_key: playerKey,
                p_version: player.version,
                p_claimed_at_ms:
                  action.claimedAt != null ? Math.round(action.claimedAt) : undefined,
              })
            : this.client.rpc('solo_crash_tick', {
                p_id: player.id,
                p_key: playerKey,
                p_version: player.version,
              });

      const { data, error } = await rpcCall;
      if (error || !data) {
        if (action.kind !== 'tick') {
          this.scheduleFullRefresh(10);
        }
        throw formatSupabaseError(error);
      }

      const response = object(data);
      const result = mapSettlement(response.result);
      this.recordClock(t0, response.serverNowMs);
      if (response.player || response.round) {
        this.applySoloResponse(response);
      }
      return result;
    }

    const { data, error } = await this.client.functions.invoke<unknown>('solo', {
      body: {
        playerId: player.id,
        key: playerKey,
        version: player.version,
        action,
      },
    });
    if (error || !data) {
      this.scheduleFullRefresh(10);
      throw new Error('게임 진행에 실패했습니다. 연결과 잔액을 확인해 주세요.');
    }

    const response = object(data);
    const result = mapSettlement(response.result);
    this.recordClock(t0, response.serverNowMs);
    if (response.player || response.round) {
      this.applySoloResponse(response);
    } else if (result) {
      await this.notifyListeners().catch(() => {});
    }
    return result;
  }

  public async settleDueCrash(id: string) {
    const t0 = Date.now();
    const { data, error } = await this.client.rpc('settle_due_crash', { p_id: id });
    if (error) throw formatSupabaseError(error);
    const response = data == null ? null : object(data);
    this.recordClock(t0, response?.serverNowMs);
    if (response?.settled === true) {
      await this.notifyListeners();
    }
  }

  public async placeGroupBet(
    input: PlaceGroupBetInput,
  ): Promise<{ player: Player; bet: GroupBet }> {
    const t0 = Date.now();
    const { data, error } = await this.client.rpc('place_group_bet', {
      p_group_round_id: input.groupRoundId,
      p_player_id: input.playerId,
      p_key: this.key(input.playerId),
      p_wager: input.wager,
      p_bet_payload: rpcJson(input.betPayload),
    });
    if (error || !data) throw formatSupabaseError(error);
    const response = object(data);
    const player = mapPlayer(response.player);
    const bet = mapGroupBet(response.bet);
    this.recordClock(t0, response.serverNowMs);

    if (this.cachedSnapshot) {
      const playerChanged = this.upsertPlayerInCache(player, false);
      const betChanged = this.upsertGroupBetInCache(bet);
      if (playerChanged || betChanged) this.emitCachedSnapshot();
    } else {
      await this.notifyListeners();
    }

    return { player, bet };
  }

  public async cashoutGroupCrash(
    groupRoundId: string,
    playerId: string,
    _multiplier: number,
    claimedAtMs?: number,
  ): Promise<GroupBet | null> {
    const t0 = Date.now();
    const { data, error } = await this.client.rpc('cashout_group_crash', {
      p_group_round_id: groupRoundId,
      p_player_id: playerId,
      p_key: this.key(playerId),
      p_claimed_at_ms: claimedAtMs != null ? Math.round(claimedAtMs) : undefined,
    });
    if (error) throw formatSupabaseError(error);
    if (data == null) return null;
    const response = object(data);
    this.recordClock(t0, response.serverNowMs);

    const betRow = 'bet' in response ? response.bet : response;
    if (betRow == null) return null;

    const bet = mapGroupBet(betRow);
    if (this.cachedSnapshot) {
      if (this.upsertGroupBetInCache(bet)) {
        this.emitCachedSnapshot();
      }
    } else {
      await this.notifyListeners();
    }
    return bet;
  }

  public async verifyHostPin(pin: string): Promise<boolean> {
    const { data, error } = await this.client.rpc('host_verify_pin', { p_pin: pin });
    if (error) throw formatSupabaseError(error);
    return Boolean(data);
  }

  public async hostGrantChips(pin: string, playerId: string, amount: number): Promise<Player> {
    const { data, error } = await this.client.rpc('host_grant_chips', {
      p_pin: pin,
      p_player_id: playerId,
      p_amount: amount,
    });
    if (error || !data) throw formatSupabaseError(error);
    const player = mapPlayer(data);
    if (this.cachedSnapshot) {
      if (this.upsertPlayerInCache(player, false)) this.emitCachedSnapshot();
    } else {
      await this.notifyListeners();
    }
    return player;
  }

  public async hostUpdateConfig(
    pin: string,
    patch: Partial<Pick<CasinoConfig, 'rouletteVariant' | 'tableLimit' | 'initialChips'>>,
  ): Promise<CasinoConfig> {
    const { data, error } = await this.client.rpc('host_update_config', {
      p_pin: pin,
      p_roulette_variant: patch.rouletteVariant,
      p_table_limit: patch.tableLimit,
      p_initial_chips: patch.initialChips,
    });
    if (error || !data) throw formatSupabaseError(error);
    const mapped = mapConfig(data);
    if (this.cachedSnapshot) {
      this.cachedSnapshot = { ...this.cachedSnapshot, config: mapped };
      this.emitCachedSnapshot();
    } else {
      await this.notifyListeners();
    }
    return mapped;
  }

  public async hostResetSession(pin: string): Promise<CasinoConfig> {
    const { data, error } = await this.client.rpc('host_reset_session', { p_pin: pin });
    if (error || !data) throw formatSupabaseError(error);
    await this.notifyListeners();
    return mapConfig(data);
  }

  public async hostOpenGroupRound(
    pin: string,
    gameType: GroupGameType,
    config: Record<string, unknown> = {},
  ): Promise<GroupRound> {
    const { data, error } = await this.client.rpc('host_open_group_round', {
      p_pin: pin,
      p_game_type: gameType,
      p_config: rpcJson(config),
    });
    if (error || !data) throw formatSupabaseError(error);
    const round = mapGroupRound(data);
    if (this.cachedSnapshot) {
      if (this.upsertGroupRoundInCache(round)) this.emitCachedSnapshot();
    } else {
      await this.notifyListeners();
    }
    return round;
  }

  public async hostLockGroupRound(pin: string, roundId: string): Promise<GroupRound> {
    const { data, error } = await this.client.rpc('host_transition_group_round', {
      p_pin: pin,
      p_round_id: roundId,
      p_next_status: 'locked',
    });
    if (error || !data) throw formatSupabaseError(error);
    const round = mapGroupRound(data);
    if (this.cachedSnapshot) {
      if (this.upsertGroupRoundInCache(round)) this.emitCachedSnapshot();
    } else {
      await this.notifyListeners();
    }
    return round;
  }

  public async hostRevealGroupRound(
    pin: string,
    roundId: string,
    revealConfig?: Record<string, unknown>,
    result?: Record<string, unknown> | null,
  ): Promise<GroupRound> {
    const { data, error } = await this.client.rpc('host_transition_group_round', {
      p_pin: pin,
      p_round_id: roundId,
      p_next_status: 'revealing',
      p_config_patch: rpcJson(revealConfig ?? null),
      p_result: rpcJson(result ?? null),
    });
    if (error || !data) throw formatSupabaseError(error);
    const round = mapGroupRound(data);
    if (this.cachedSnapshot) {
      if (this.upsertGroupRoundInCache(round)) this.emitCachedSnapshot();
    } else {
      await this.notifyListeners();
    }
    return round;
  }

  public async hostSettleGroupRound(
    pin: string,
    roundId: string,
    result: Record<string, unknown>,
    settlements: GroupSettlementItem[],
  ): Promise<GroupRound> {
    const { data, error } = await this.client.rpc('host_settle_group_round', {
      p_pin: pin,
      p_round_id: roundId,
      p_result: rpcJson(result),
      p_settlements: rpcJson(settlements),
    });
    if (error || !data) throw formatSupabaseError(error);
    await this.notifyListeners();
    return mapGroupRound(data);
  }

  public async hostCancelGroupRound(pin: string, roundId: string): Promise<void> {
    const { error } = await this.client.rpc('host_cancel_group_round', {
      p_pin: pin,
      p_round_id: roundId,
    });
    if (error) throw formatSupabaseError(error);
    await this.notifyListeners();
  }
}
