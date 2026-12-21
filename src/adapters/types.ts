import type { Action, SoloView, Settlement } from '../engine/solo.ts';
export type GameType =
  'roulette' | 'baccarat' | 'crash' | 'sicbo' | 'blackjack' | 'slots' | 'videopoker';

export type GroupGameType = 'roulette' | 'baccarat' | 'crash' | 'sicbo';

export type RouletteVariant = 'european' | 'american';

export type GroupRoundStatus = 'betting' | 'locked' | 'revealing' | 'settled';

export interface CasinoConfig {
  sessionId: string;
  initialChips: number;
  tableLimit: number;
  rouletteVariant: RouletteVariant;
  updatedAt: string;
}

export interface Player {
  id: string;
  sessionId: string;
  nickname: string;
  balance: number;
  totalGranted: number;
  totalWagered: number;
  totalWon: number;
  solo: SoloView | null;
  version: number;
  totalEv: number;
  roundsPlayed: number;
  peakBalance: number;
  isBankrupt: boolean;
  bankruptCount: number;
  createdAt: string;
  lastSeenAt: string;
}

export interface GameRoundRecord {
  id: string;
  sessionId: string;
  playerId: string;
  playerNickname: string;
  gameType: GameType;
  mode: 'solo' | 'group';
  groupRoundId?: string | null;
  wager: number;
  payout: number;
  netProfit: number;
  theoreticalEv: number;
  houseEdge: number;
  outcomeSummary: Record<string, unknown>;
  createdAt: string;
}

export interface GroupRound {
  id: string;
  sessionId: string;
  gameType: GroupGameType;
  status: GroupRoundStatus;
  config: Record<string, unknown>;
  result: Record<string, unknown> | null;
  startedAt: string;
  settledAt?: string | null;
}

export interface GroupBet {
  id: string;
  groupRoundId: string;
  playerId: string;
  playerNickname: string;
  betPayload: Record<string, unknown>;
  wager: number;
  cashoutMultiplier?: number | null;
  payout: number;
  settled: boolean;
  createdAt: string;
}

export interface CasinoSnapshot {
  mode: 'local' | 'supabase';
  config: CasinoConfig;
  players: Player[];
  rounds: GameRoundRecord[];
  activeGroupRound: GroupRound | null;
  activeGroupBets: GroupBet[];
}

export interface PlaceGroupBetInput {
  groupRoundId: string;
  playerId: string;
  wager: number;
  betPayload: Record<string, unknown>;
}

export interface GroupSettlementItem {
  betId: string;
  playerId: string;
  wager: number;
  payout: number;
  houseEdge: number;
  outcomeSummary: Record<string, unknown>;
}

export interface CasinoBackend {
  readonly mode: 'local' | 'supabase';
  getServerNow(): number;
  getSnapshot(): Promise<CasinoSnapshot>;
  subscribe(listener: (snapshot: CasinoSnapshot) => void): () => void;

  createOrResumePlayer(nickname: string, existingPlayerId?: string): Promise<Player>;
  getPlayer(playerId: string): Promise<Player | null>;

  playSolo(player: Player, action: Action): Promise<Settlement | null>;
  settleDueCrash(id: string): Promise<void>;
  placeGroupBet(input: PlaceGroupBetInput): Promise<{ player: Player; bet: GroupBet }>;
  cashoutGroupCrash(
    groupRoundId: string,
    playerId: string,
    multiplier: number,
    claimedAtMs?: number,
  ): Promise<GroupBet | null>;

  verifyHostPin(pin: string): Promise<boolean>;
  hostGrantChips(pin: string, playerId: string, amount: number): Promise<Player>;
  hostUpdateConfig(
    pin: string,
    patch: Partial<Pick<CasinoConfig, 'rouletteVariant' | 'tableLimit' | 'initialChips'>>,
  ): Promise<CasinoConfig>;
  hostResetSession(pin: string): Promise<CasinoConfig>;
  hostOpenGroupRound(
    pin: string,
    gameType: GroupGameType,
    config?: Record<string, unknown>,
  ): Promise<GroupRound>;
  hostLockGroupRound(pin: string, roundId: string): Promise<GroupRound>;
  hostRevealGroupRound(
    pin: string,
    roundId: string,
    revealConfig?: Record<string, unknown>,
    result?: Record<string, unknown> | null,
  ): Promise<GroupRound>;
  hostSettleGroupRound(
    pin: string,
    roundId: string,
    result: Record<string, unknown>,
    settlements: GroupSettlementItem[],
  ): Promise<GroupRound>;
  hostCancelGroupRound(pin: string, roundId: string): Promise<void>;
}

export const DEFAULT_INITIAL_CHIPS = 10000;
export const DEFAULT_TABLE_LIMIT = 2000;
export const DEFAULT_LOCAL_HOST_PIN = '2026';
