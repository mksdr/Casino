import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  type CasinoBackend,
  type CasinoSnapshot,
  type GameType,
  getCasinoBackend,
  type PlaceGroupBetInput,
  type Player,
  type RouletteVariant,
} from '../adapters';
import { soundEngine } from '../audio/soundEngine';
import type { MathToast } from '../engine/mathInsights';
import type { Action, Settlement } from '../engine/solo';

const SESSION_PLAYER_KEY = 'grand_felt_tab_player_id';
const LOCAL_PLAYER_KEY = 'grand_felt_last_player_id';

interface CasinoContextValue {
  backend: CasinoBackend;
  snapshot: CasinoSnapshot | null;
  loading: boolean;
  error: string | null;
  currentPlayer: Player | null;
  muted: boolean;
  toasts: MathToast[];
  toggleMute: () => void;
  pushToast: (toast: MathToast | null) => void;
  dismissToast: (id: string) => void;
  enterAsPlayer: (nickname: string) => Promise<Player>;
  switchNewVisitor: () => void;
  soloBusy: boolean;
  setAnimating: (busy: boolean) => void;
  playSolo: (action: Action) => Promise<Settlement | null>;
  placeGroupBet: (
    input: Omit<PlaceGroupBetInput, 'playerId'>,
  ) => Promise<{ player: Player; bet: import('../adapters').GroupBet }>;
  cashoutGroupCrash: (
    groupRoundId: string,
    multiplier: number,
    claimedAtMs?: number,
  ) => Promise<import('../adapters').GroupBet | null>;
  getServerNow: () => number;
  refreshSnapshot: () => Promise<void>;
  isGuideExpanded: (game: GameType) => boolean;
  toggleGuideExpanded: (game: GameType) => void;
  beginnerHintsEnabled: boolean;
  toggleBeginnerHints: () => void;
  guideModalTarget: GameType | 'all' | null;
  guideModalRouletteVariant: RouletteVariant | null;
  openGuideModal: (target: GameType | 'all', rouletteVariant?: RouletteVariant) => void;
  closeGuideModal: () => void;
}

const CasinoContext = createContext<CasinoContextValue | null>(null);

function getStoredPlayerId(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    window.sessionStorage.getItem(SESSION_PLAYER_KEY) ??
    window.localStorage.getItem(LOCAL_PLAYER_KEY)
  );
}

function setStoredPlayerId(id: string | null): void {
  if (typeof window === 'undefined') return;
  if (id) {
    window.sessionStorage.setItem(SESSION_PLAYER_KEY, id);
    window.localStorage.setItem(LOCAL_PLAYER_KEY, id);
  } else {
    window.sessionStorage.removeItem(SESSION_PLAYER_KEY);
    window.localStorage.removeItem(LOCAL_PLAYER_KEY);
  }
}

export const CasinoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const backend = useMemo(() => getCasinoBackend(), []);
  const [snapshot, setSnapshot] = useState<CasinoSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(() => getStoredPlayerId());
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [toasts, setToasts] = useState<MathToast[]>([]);
  const [collapsedGuides, setCollapsedGuides] = useState<Partial<Record<GameType, boolean>>>({});
  const [beginnerHintsEnabled, setBeginnerHintsEnabled] = useState(true);
  const [guideModalTarget, setGuideModalTarget] = useState<GameType | 'all' | null>(null);
  const [guideModalRouletteVariant, setGuideModalRouletteVariant] =
    useState<RouletteVariant | null>(null);

  useEffect(() => {
    let active = true;
    let received = false;
    const unsub = backend.subscribe((snap) => {
      if (!active) return;
      received = true;
      setSnapshot(snap);
      setLoading(false);
      setError(null);
    });

    backend
      .getSnapshot()
      .then((snap) => {
        if (!active || received) return;
        setSnapshot(snap);
        setLoading(false);
      })
      .catch((err) => {
        if (!active || received) return;
        setError(err instanceof Error ? err.message : '데이터 연결에 실패했습니다.');
        setLoading(false);
      });

    return () => {
      active = false;
      unsub();
    };
  }, [backend]);

  const currentPlayer = useMemo(() => {
    if (!snapshot || !playerId) return null;
    return snapshot.players.find((p) => p.id === playerId) ?? null;
  }, [snapshot, playerId]);

  // Reset per-visitor rule summaries (auto-open) and beginner hints (ON) when switching visitors.
  const [prevPlayerId, setPrevPlayerId] = useState(playerId);
  if (prevPlayerId !== playerId) {
    setPrevPlayerId(playerId);
    setCollapsedGuides({});
    setBeginnerHintsEnabled(true);
    setGuideModalTarget(null);
    setGuideModalRouletteVariant(null);
  }

  const wasBankrupt = React.useRef(false);
  useEffect(() => {
    if (currentPlayer?.isBankrupt && !wasBankrupt.current) soundEngine.play('bankrupt');
    wasBankrupt.current = !!currentPlayer?.isBankrupt;
  }, [currentPlayer?.isBankrupt]);

  const toggleMute = useCallback(() => {
    const next = soundEngine.toggleMute();
    setMuted(next);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: MathToast | null) => {
    if (!toast) return;
    setToasts((prev) => [...prev.slice(-2), toast]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, 6800);
  }, []);

  const enterAsPlayer = useCallback(
    async (nickname: string) => {
      const player = await backend.createOrResumePlayer(nickname);
      setStoredPlayerId(player.id);
      setPlayerId(player.id);
      soundEngine.play('bell');
      return player;
    },
    [backend],
  );

  const switchNewVisitor = useCallback(() => {
    // Only clear current tab's active player so other local test tabs stay intact
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(SESSION_PLAYER_KEY);
      window.localStorage.removeItem(LOCAL_PLAYER_KEY);
    }
    setPlayerId(null);
  }, []);

  const [animating, setAnimating] = useState(false);
  const [requests, setRequests] = useState(0);
  const playSolo = useCallback(
    async (action: Action) => {
      if (!currentPlayer) throw new Error('먼저 입장해 주세요.');
      setRequests((n) => n + 1);
      try {
        return await backend.playSolo(currentPlayer, action);
      } finally {
        setRequests((n) => n - 1);
      }
    },
    [backend, currentPlayer],
  );

  const group = snapshot?.activeGroupRound;
  const flyingId = group?.gameType === 'crash' && group.status === 'revealing' ? group.id : null;
  const flyingStartMs =
    group?.gameType === 'crash' && group.status === 'revealing'
      ? Number(group.config?.startedAtMs ?? 0)
      : 0;
  useEffect(() => {
    if (!flyingId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        await backend.settleDueCrash(flyingId);
      } catch {
        /* Retry while this round is still live. */
      }
      if (!stopped) {
        const jitterMs = 600 + Math.floor(Math.random() * 300);
        timer = setTimeout(poll, jitterMs);
      }
    };
    const waitForLaunchMs = Math.max(0, flyingStartMs - backend.getServerNow());
    timer = setTimeout(poll, waitForLaunchMs > 0 ? waitForLaunchMs + 250 : 250);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [backend, flyingId, flyingStartMs]);

  const placeGroupBet = useCallback(
    async (input: Omit<PlaceGroupBetInput, 'playerId'>) => {
      if (!currentPlayer) throw new Error('먼저 닉네임을 입력해 입장해 주세요.');
      const res = await backend.placeGroupBet({ ...input, playerId: currentPlayer.id });
      soundEngine.play('chip');
      return res;
    },
    [backend, currentPlayer],
  );

  const cashoutGroupCrash = useCallback(
    async (groupRoundId: string, multiplier: number, claimedAtMs?: number) => {
      if (!currentPlayer) return null;
      const bet = await backend.cashoutGroupCrash(
        groupRoundId,
        currentPlayer.id,
        multiplier,
        claimedAtMs,
      );
      if (!bet) return null;
      soundEngine.play('win');
      return bet;
    },
    [backend, currentPlayer],
  );

  const getServerNow = useCallback(() => backend.getServerNow(), [backend]);

  const refreshSnapshot = useCallback(async () => {
    const snap = await backend.getSnapshot();
    setSnapshot(snap);
  }, [backend]);

  const isGuideExpanded = useCallback(
    (game: GameType) => !collapsedGuides[game],
    [collapsedGuides],
  );

  const toggleGuideExpanded = useCallback((game: GameType) => {
    setCollapsedGuides((prev) => ({ ...prev, [game]: !prev[game] }));
  }, []);

  const toggleBeginnerHints = useCallback(() => {
    setBeginnerHintsEnabled((v) => !v);
  }, []);

  const openGuideModal = useCallback(
    (target: GameType | 'all', rouletteVariant?: RouletteVariant) => {
      setGuideModalTarget(target);
      setGuideModalRouletteVariant(rouletteVariant ?? null);
    },
    [],
  );

  const closeGuideModal = useCallback(() => {
    setGuideModalTarget(null);
    setGuideModalRouletteVariant(null);
  }, []);

  const value: CasinoContextValue = {
    backend,
    snapshot,
    loading,
    error,
    currentPlayer,
    muted,
    toasts,
    toggleMute,
    pushToast,
    dismissToast,
    enterAsPlayer,
    switchNewVisitor,
    soloBusy: animating || requests > 0 || !!currentPlayer?.solo,
    setAnimating,
    playSolo,
    placeGroupBet,
    cashoutGroupCrash,
    getServerNow,
    refreshSnapshot,
    isGuideExpanded,
    toggleGuideExpanded,
    beginnerHintsEnabled,
    toggleBeginnerHints,
    guideModalTarget,
    guideModalRouletteVariant,
    openGuideModal,
    closeGuideModal,
  };

  return <CasinoContext.Provider value={value}>{children}</CasinoContext.Provider>;
};

export function useCasino(): CasinoContextValue {
  const ctx = useContext(CasinoContext);
  if (!ctx) throw new Error('useCasino must be used inside CasinoProvider');
  return ctx;
}

/** Some one-step games settle before the local reveal animation finishes. */
export function useRoundAnimation(active: boolean) {
  const { setAnimating } = useCasino();
  React.useLayoutEffect(() => {
    setAnimating(active);
    return () => setAnimating(false);
  }, [active, setAnimating]);
}
