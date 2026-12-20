import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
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
  RouletteVariant,
  SoloRoundInput,
} from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapConfig(row: any): CasinoConfig {
  return {
    sessionId: row.session_id,
    initialChips: Number(row.initial_chips),
    tableLimit: Number(row.table_limit),
    rouletteVariant: row.roulette_variant as RouletteVariant,
    updatedAt: row.updated_at,
  };
}

function mapPlayer(row: any): Player {
  return {
    id: row.id,
    sessionId: row.session_id,
    nickname: row.nickname,
    balance: Number(row.balance),
    totalGranted: Number(row.total_granted),
    totalWagered: Number(row.total_wagered),
    totalWon: Number(row.total_won),
    roundsPlayed: Number(row.rounds_played),
    peakBalance: Number(row.peak_balance),
    isBankrupt: Boolean(row.is_bankrupt),
    bankruptCount: Number(row.bankrupt_count),
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
  };
}

function mapRound(row: any): GameRoundRecord {
  return {
    id: row.id,
    sessionId: row.session_id,
    playerId: row.player_id,
    playerNickname: row.player_nickname,
    gameType: row.game_type,
    mode: row.mode,
    groupRoundId: row.group_round_id ?? null,
    wager: Number(row.wager),
    payout: Number(row.payout),
    netProfit: Number(row.net_profit),
    theoreticalEv: Number(row.theoretical_ev),
    houseEdge: Number(row.house_edge),
    outcomeSummary: row.outcome_summary ?? {},
    createdAt: row.created_at,
  };
}

function mapGroupRound(row: any): GroupRound {
  return {
    id: row.id,
    sessionId: row.session_id,
    gameType: row.game_type,
    status: row.status,
    config: row.config ?? {},
    result: row.result ?? null,
    startedAt: row.started_at,
    settledAt: row.settled_at ?? null,
  };
}

function mapGroupBet(row: any): GroupBet {
  return {
    id: row.id,
    groupRoundId: row.group_round_id,
    playerId: row.player_id,
    playerNickname: row.player_nickname,
    betPayload: row.bet_payload ?? {},
    wager: Number(row.wager),
    cashoutMultiplier: row.cashout_multiplier != null ? Number(row.cashout_multiplier) : null,
    payout: Number(row.payout ?? 0),
    settled: Boolean(row.settled),
    createdAt: row.created_at,
  };
}

function formatSupabaseError(error: { message?: string } | null): Error {
  const msg = error?.message ?? '알 수 없는 서버 오류가 발생했습니다.';
  if (msg.includes('INVALID_HOST_PIN')) {
    return new Error('호스트 PIN이 올바르지 않습니다.');
  }
  if (msg.includes('INSUFFICIENT_CHIPS')) {
    return new Error('보유 칩이 부족하거나 파산 상태입니다.');
  }
  if (msg.includes('BETTING_CLOSED')) {
    return new Error('단체전 베팅 시간이 이미 마감되었습니다.');
  }
  return new Error(msg);
}

export class SupabaseAdapter implements CasinoBackend {
  public readonly mode = 'supabase' as const;
  private client: SupabaseClient;
  private listeners = new Set<(snapshot: CasinoSnapshot) => void>();
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private realtimeSetup = false;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }

  private ensureRealtime(): void {
    if (this.realtimeSetup) return;
    this.realtimeSetup = true;

    const triggerRefresh = () => {
      if (this.debounceTimer) clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => {
        this.getSnapshot()
          .then((snap) => this.listeners.forEach((fn) => fn(snap)))
          .catch(() => {});
      }, 90);
    };

    this.client
      .channel('grand_felt_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'casino_config' }, triggerRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, triggerRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_rounds' }, triggerRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_bets' }, triggerRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_rounds' }, triggerRefresh)
      .subscribe();
  }

  private async notifyListeners(): Promise<void> {
    const snap = await this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public async getSnapshot(): Promise<CasinoSnapshot> {
    const { data: cfgRow, error: cfgErr } = await this.client
      .from('casino_config')
      .select('*')
      .eq('id', 1)
      .single();
    if (cfgErr || !cfgRow) throw formatSupabaseError(cfgErr);
    const config = mapConfig(cfgRow);

    const [playersRes, roundsRes, groupRes] = await Promise.all([
      this.client
        .from('players')
        .select('*')
        .eq('session_id', config.sessionId)
        .order('created_at', { ascending: true }),
      this.client
        .from('game_rounds')
        .select('*')
        .eq('session_id', config.sessionId)
        .order('created_at', { ascending: false })
        .limit(300),
      this.client
        .from('group_rounds')
        .select('*')
        .eq('session_id', config.sessionId)
        .order('started_at', { ascending: false })
        .limit(5),
    ]);

    if (playersRes.error) throw formatSupabaseError(playersRes.error);
    if (roundsRes.error) throw formatSupabaseError(roundsRes.error);
    if (groupRes.error) throw formatSupabaseError(groupRes.error);

    const groupRounds = (groupRes.data ?? []).map(mapGroupRound);
    const activeGroupRound =
      groupRounds.find((g) => g.status !== 'settled') ?? groupRounds[0] ?? null;

    let activeGroupBets: GroupBet[] = [];
    if (activeGroupRound) {
      const betsRes = await this.client
        .from('group_bets')
        .select('*')
        .eq('group_round_id', activeGroupRound.id)
        .order('created_at', { ascending: true });
      if (!betsRes.error && betsRes.data) {
        activeGroupBets = betsRes.data.map(mapGroupBet);
      }
    }

    return {
      mode: 'supabase',
      config,
      players: (playersRes.data ?? []).map(mapPlayer),
      rounds: (roundsRes.data ?? []).map(mapRound).reverse(),
      activeGroupRound,
      activeGroupBets,
    };
  }

  public subscribe(listener: (snapshot: CasinoSnapshot) => void): () => void {
    this.ensureRealtime();
    this.listeners.add(listener);
    this.getSnapshot()
      .then((snap) => listener(snap))
      .catch(() => {});
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async createOrResumePlayer(nickname: string, existingPlayerId?: string): Promise<Player> {
    const snap = await this.getSnapshot();
    const trimmed = nickname.trim().slice(0, 20);
    if (!trimmed) throw new Error('닉네임을 입력해 주세요.');

    if (existingPlayerId) {
      const existing = snap.players.find((p) => p.id === existingPlayerId);
      if (existing) return existing;
    }

    const { data, error } = await this.client
      .from('players')
      .insert({
        session_id: snap.config.sessionId,
        nickname: trimmed,
        balance: snap.config.initialChips,
        total_granted: snap.config.initialChips,
        peak_balance: snap.config.initialChips,
      })
      .select('*')
      .single();

    if (error || !data) throw formatSupabaseError(error);
    await this.notifyListeners();
    return mapPlayer(data);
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

  public async recordSoloRound(
    input: SoloRoundInput,
  ): Promise<{ player: Player; round: GameRoundRecord }> {
    const { data, error } = await this.client.rpc('record_solo_round', {
      p_player_id: input.playerId,
      p_game_type: input.gameType,
      p_wager: input.wager,
      p_payout: input.payout,
      p_house_edge: input.houseEdge,
      p_outcome_summary: input.outcomeSummary,
    });
    if (error || !data) throw formatSupabaseError(error);
    await this.notifyListeners();
    return {
      player: mapPlayer(data.player),
      round: mapRound(data.round),
    };
  }

  public async placeGroupBet(input: PlaceGroupBetInput): Promise<{ player: Player; bet: GroupBet }> {
    const { data, error } = await this.client.rpc('place_group_bet', {
      p_group_round_id: input.groupRoundId,
      p_player_id: input.playerId,
      p_wager: input.wager,
      p_bet_payload: input.betPayload,
    });
    if (error || !data) throw formatSupabaseError(error);
    await this.notifyListeners();
    return {
      player: mapPlayer(data.player),
      bet: mapGroupBet(data.bet),
    };
  }

  public async cashoutGroupCrash(
    groupRoundId: string,
    playerId: string,
    multiplier: number,
  ): Promise<GroupBet | null> {
    const { data, error } = await this.client.rpc('cashout_group_crash', {
      p_group_round_id: groupRoundId,
      p_player_id: playerId,
      p_multiplier: Math.round(multiplier * 100) / 100,
    });
    if (error) throw formatSupabaseError(error);
    if (!data) return null;
    await this.notifyListeners();
    return mapGroupBet(data);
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
    await this.notifyListeners();
    return mapPlayer(data);
  }

  public async hostUpdateConfig(
    pin: string,
    patch: Partial<Pick<CasinoConfig, 'rouletteVariant' | 'tableLimit' | 'initialChips'>>,
  ): Promise<CasinoConfig> {
    const { data, error } = await this.client.rpc('host_update_config', {
      p_pin: pin,
      p_roulette_variant: patch.rouletteVariant ?? null,
      p_table_limit: patch.tableLimit ?? null,
      p_initial_chips: patch.initialChips ?? null,
    });
    if (error || !data) throw formatSupabaseError(error);
    await this.notifyListeners();
    return mapConfig(data);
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
      p_config: config,
    });
    if (error || !data) throw formatSupabaseError(error);
    await this.notifyListeners();
    return mapGroupRound(data);
  }

  public async hostLockGroupRound(pin: string, roundId: string): Promise<GroupRound> {
    const { data, error } = await this.client.rpc('host_transition_group_round', {
      p_pin: pin,
      p_round_id: roundId,
      p_next_status: 'locked',
    });
    if (error || !data) throw formatSupabaseError(error);
    await this.notifyListeners();
    return mapGroupRound(data);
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
      p_config_patch: revealConfig ?? null,
      p_result: result ?? null,
    });
    if (error || !data) throw formatSupabaseError(error);
    await this.notifyListeners();
    return mapGroupRound(data);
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
      p_result: result,
      p_settlements: settlements,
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
