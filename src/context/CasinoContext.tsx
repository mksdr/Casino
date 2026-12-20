import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  CasinoBackend,
  CasinoSnapshot,
  getCasinoBackend,
  Player,
  SoloRoundInput,
  PlaceGroupBetInput,
} from '../adapters';
import { soundEngine } from '../audio/soundEngine';
import { MathToast } from '../engine/mathInsights';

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
  recordSoloRound: (
    input: Omit<SoloRoundInput, 'playerId'>,
  ) => Promise<{ player: Player; round: import('../adapters').GameRoundRecord }>;
  placeGroupBet: (
    input: Omit<PlaceGroupBetInput, 'playerId'>,
  ) => Promise<{ player: Player; bet: import('../adapters').GroupBet }>;
  cashoutGroupCrash: (groupRoundId: string, multiplier: number) => Promise<void>;
  refreshSnapshot: () => Promise<void>;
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

  useEffect(() => {
    let active = true;
    const unsub = backend.subscribe((snap) => {
      if (!active) return;
      setSnapshot(snap);
      setLoading(false);
      setError(null);
    });

    backend
      .getSnapshot()
      .then((snap) => {
        if (!active) return;
        setSnapshot(snap);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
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

  const recordSoloRound = useCallback(
    async (input: Omit<SoloRoundInput, 'playerId'>) => {
      if (!currentPlayer) throw new Error('먼저 닉네임을 입력해 입장해 주세요.');
      const result = await backend.recordSoloRound({ ...input, playerId: currentPlayer.id });
      if (result.player.isBankrupt) {
        soundEngine.play('bankrupt');
      }
      return result;
    },
    [backend, currentPlayer],
  );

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
    async (groupRoundId: string, multiplier: number) => {
      if (!currentPlayer) return;
      await backend.cashoutGroupCrash(groupRoundId, currentPlayer.id, multiplier);
      soundEngine.play('win');
    },
    [backend, currentPlayer],
  );

  const refreshSnapshot = useCallback(async () => {
    const snap = await backend.getSnapshot();
    setSnapshot(snap);
  }, [backend]);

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
    recordSoloRound,
    placeGroupBet,
    cashoutGroupCrash,
    refreshSnapshot,
  };

  return <CasinoContext.Provider value={value}>{children}</CasinoContext.Provider>;
};

export function useCasino(): CasinoContextValue {
  const ctx = useContext(CasinoContext);
  if (!ctx) throw new Error('useCasino must be used inside CasinoProvider');
  return ctx;
}
