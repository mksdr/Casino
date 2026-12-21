import { type Card, RANKS, SUITS } from '../engine/cards';
import type { Settlement, SoloView } from '../engine/solo';
import type { Database, Json, Tables } from './database.types';
import type {
  CasinoConfig,
  CasinoSnapshot,
  GameRoundRecord,
  GameType,
  GroupBet,
  GroupGameType,
  GroupRound,
  GroupRoundStatus,
  Player,
  RouletteVariant,
} from './types';

const GROUP_GAMES = [
  'roulette',
  'baccarat',
  'crash',
  'sicbo',
] as const satisfies readonly GroupGameType[];
const GAMES = [
  ...GROUP_GAMES,
  'blackjack',
  'slots',
  'videopoker',
] as const satisfies readonly GameType[];
const STATUSES = [
  'betting',
  'locked',
  'revealing',
  'settled',
] as const satisfies readonly GroupRoundStatus[];
const VARIANTS = ['european', 'american'] as const satisfies readonly RouletteVariant[];

function invalidResponse(): never {
  throw new Error('서버 응답 형식을 확인해 주세요.');
}

export function object(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return invalidResponse();
}

// The schema supplies the column names. JSONB and Realtime values still need decoding.
function tableRow<T extends keyof Database['public']['Tables']>(
  value: unknown,
): Partial<Record<keyof Tables<T>, unknown>> {
  return object(value) as Partial<Record<keyof Tables<T>, unknown>>;
}

function isJson(value: unknown): value is Json {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJson);
  if (typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return (
    (prototype === Object.prototype || prototype === null) &&
    Object.values(value).every((field) => field === undefined || isJson(field))
  );
}

export function rpcJson(value: unknown): Json {
  if (isJson(value)) return value;
  throw new Error('서버에 전송할 데이터 형식을 확인해 주세요.');
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : invalidResponse();
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : invalidResponse();
}

function bool(value: unknown): boolean {
  return typeof value === 'boolean' ? value : invalidResponse();
}

function numeric(value: unknown): number {
  // Realtime and older RPC responses may serialize numeric values as strings.
  const parsed = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : invalidResponse();
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  const match = allowed.find((item) => item === value);
  return match ?? invalidResponse();
}

function mapCard(value: unknown): Card {
  const card = object(value);
  return {
    rank: oneOf(card.rank, RANKS),
    suit: oneOf(card.suit, SUITS),
    ...(card.faceDown == null ? {} : { faceDown: bool(card.faceDown) }),
  };
}

function mapSoloView(value: unknown): SoloView | null {
  if (value == null) return null;
  const row = object(value);
  const wager = numeric(row.wager);
  switch (row.game) {
    case 'crash':
      return {
        game: row.game,
        wager,
        started: numeric(row.started),
        auto: row.auto == null ? null : numeric(row.auto),
      };
    case 'videopoker':
      return { game: row.game, wager, hand: array(row.hand).map(mapCard) };
    case 'blackjack':
      return {
        game: row.game,
        wager,
        index: numeric(row.index),
        dealer: array(row.dealer).map(mapCard),
        hands: array(row.hands).map((value) => {
          const hand = object(value);
          return {
            cards: array(hand.cards).map(mapCard),
            wager: numeric(hand.wager),
            isSplit: bool(hand.isSplit),
            done: bool(hand.done),
            ...(hand.outcomeText == null ? {} : { outcomeText: text(hand.outcomeText) }),
          };
        }),
      };
    default:
      return invalidResponse();
  }
}

export function mapConfig(value: unknown): CasinoConfig {
  const row = tableRow<'casino_config'>(value);
  return {
    sessionId: text(row.session_id),
    initialChips: numeric(row.initial_chips),
    tableLimit: numeric(row.table_limit),
    rouletteVariant: oneOf(row.roulette_variant, VARIANTS),
    updatedAt: text(row.updated_at),
  };
}

export function mapPlayer(value: unknown): Player {
  const row = tableRow<'players'>(value);
  return {
    id: text(row.id),
    sessionId: text(row.session_id),
    nickname: text(row.nickname),
    balance: numeric(row.balance),
    totalGranted: numeric(row.total_granted),
    totalWagered: numeric(row.total_wagered),
    totalWon: numeric(row.total_won),
    solo: mapSoloView(row.solo_view),
    version: numeric(row.solo_version),
    totalEv: numeric(row.total_ev),
    roundsPlayed: numeric(row.rounds_played),
    peakBalance: numeric(row.peak_balance),
    isBankrupt: bool(row.is_bankrupt),
    bankruptCount: numeric(row.bankrupt_count),
    createdAt: text(row.created_at),
    lastSeenAt: text(row.last_seen_at),
  };
}

export function mapRound(value: unknown): GameRoundRecord {
  const row = tableRow<'game_rounds'>(value);
  return {
    id: text(row.id),
    sessionId: text(row.session_id),
    playerId: text(row.player_id),
    playerNickname: text(row.player_nickname),
    gameType: oneOf(row.game_type, GAMES),
    mode: oneOf(row.mode, ['solo', 'group']),
    groupRoundId: row.group_round_id == null ? null : text(row.group_round_id),
    wager: numeric(row.wager),
    payout: numeric(row.payout),
    netProfit: numeric(row.net_profit),
    theoreticalEv: numeric(row.theoretical_ev),
    houseEdge: numeric(row.house_edge),
    outcomeSummary: object(row.outcome_summary ?? {}),
    createdAt: text(row.created_at),
  };
}

export function mapGroupRound(value: unknown): GroupRound {
  const row = tableRow<'group_rounds'>(value);
  return {
    id: text(row.id),
    sessionId: text(row.session_id),
    gameType: oneOf(row.game_type, GROUP_GAMES),
    status: oneOf(row.status, STATUSES),
    config: object(row.config ?? {}),
    result: row.result == null ? null : object(row.result),
    startedAt: text(row.started_at),
    settledAt: row.settled_at == null ? null : text(row.settled_at),
  };
}

export function mapGroupBet(value: unknown): GroupBet {
  const row = tableRow<'group_bets'>(value);
  return {
    id: text(row.id),
    groupRoundId: text(row.group_round_id),
    playerId: text(row.player_id),
    playerNickname: text(row.player_nickname),
    betPayload: object(row.bet_payload ?? {}),
    wager: numeric(row.wager),
    cashoutMultiplier: row.cashout_multiplier == null ? null : numeric(row.cashout_multiplier),
    payout: numeric(row.payout ?? 0),
    settled: bool(row.settled),
    createdAt: text(row.created_at),
  };
}

export function mapSettlement(value: unknown): Settlement | null {
  if (value == null) return null;
  const row = object(value);
  const gameType = oneOf(row.gameType, GAMES);
  const summary = { ...object(row.outcomeSummary ?? {}) };
  if (gameType === 'crash') {
    if (summary.crashPoint != null) summary.crashPoint = numeric(summary.crashPoint);
    summary.cashedOutAt = summary.cashedOutAt == null ? null : numeric(summary.cashedOutAt);
  }
  return {
    gameType,
    wager: numeric(row.wager),
    payout: numeric(row.payout),
    houseEdge: numeric(row.houseEdge),
    outcomeSummary: summary,
  };
}

export function mapSnapshot(data: Record<string, unknown>): CasinoSnapshot {
  return {
    mode: 'supabase',
    config: mapConfig(data.config),
    players: array(data.players ?? []).map(mapPlayer),
    rounds: array(data.rounds ?? []).map(mapRound),
    activeGroupRound: data.activeGroupRound == null ? null : mapGroupRound(data.activeGroupRound),
    activeGroupBets: array(data.activeGroupBets ?? []).map(mapGroupBet),
  };
}
