import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Coins,
  Crown,
  Dices,
  Radio,
  Shield,
  Sparkles,
  Tv,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameType } from '../adapters/types';
import { BankruptcyModal } from '../components/BankruptcyModal';
import { GroupRoundPanel } from '../components/GroupRoundPanel';
import { LawOfLargeNumbersChart } from '../components/LawOfLargeNumbersChart';
import { LegalBanner } from '../components/LegalBanner';
import { MathToastStack } from '../components/MathToastStack';
import { useCasino } from '../context/CasinoContext';
import { GAME_META } from '../engine/mathInsights';
import { BaccaratGame } from '../games/BaccaratGame';
import { BlackjackGame } from '../games/BlackjackGame';
import { CrashGame } from '../games/CrashGame';
import { RouletteGame } from '../games/RouletteGame';
import { SicBoGame } from '../games/SicBoGame';
import { SlotsGame } from '../games/SlotsGame';
import { VideoPokerGame } from '../games/VideoPokerGame';

const GAME_ORDER: GameType[] = [
  'roulette',
  'baccarat',
  'crash',
  'sicbo',
  'blackjack',
  'slots',
  'videopoker',
];

export const PlayerPage: React.FC = () => {
  const {
    snapshot,
    loading,
    error,
    currentPlayer,
    muted,
    toggleMute,
    enterAsPlayer,
    switchNewVisitor,
    placeGroupBet,
    cashoutGroupCrash,
  } = useCasino();

  const [nicknameInput, setNicknameInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [selectedGame, setSelectedGame] = useState<GameType>('roulette');
  const [showStatsModal, setShowStatsModal] = useState(false);

  const pendingGame = currentPlayer?.solo?.game;
  useEffect(() => {
    if (pendingGame) setSelectedGame(pendingGame);
  }, [pendingGame]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nicknameInput.trim()) {
      setJoinError('닉네임을 입력해 주세요.');
      return;
    }
    setJoining(true);
    setJoinError(null);
    try {
      await enterAsPlayer(nicknameInput.trim());
      setNicknameInput('');
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : '입장에 실패했습니다.');
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-gold-300">
        GRAND FELT 카지노 시뮬레이터를 불러오는 중...
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="gold-card max-w-md rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm font-bold text-rose-300">데이터 연결 오류</p>
          <p className="text-xs text-[#c7bfb0]">{error ?? '초기 상태 로드 실패'}</p>
        </div>
      </div>
    );
  }

  // Entry gate (Nickname only — no login/signup)
  if (!currentPlayer) {
    return (
      <div className="flex min-h-screen flex-col">
        <main className="flex flex-1 items-center justify-center p-4">
          <div className="felt-table gold-glow w-full max-w-md rounded-3xl border border-gold-400/40 p-7 space-y-6">
            <div className="text-center space-y-2">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-gold-400/50 bg-gold-500/15 text-gold-300">
                <Crown className="h-7 w-7" />
              </div>
              <h1 className="font-display text-2xl font-extrabold tracking-wider gold-text">
                GRAND FELT
              </h1>
              <p className="text-xs leading-relaxed text-[#cfc6b6]">
                확률·기댓값·대수의 법칙을 직접 체험하는 카지노 수학 시뮬레이터
              </p>
              <span className="inline-block rounded-full border border-gold-500/30 bg-felt-950/70 px-3 py-1 font-mono text-[11px] text-gold-300">
                초기 지급 {snapshot.config.initialChips.toLocaleString()} 가상 칩 · 회원가입 없음
              </span>
            </div>

            <form onSubmit={handleJoin} className="space-y-3">
              <label className="block text-xs font-semibold text-gold-200">
                사용할 닉네임 (1~20자)
              </label>
              <input
                type="text"
                maxLength={20}
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                placeholder="예: 확률마스터, 3반김철수"
                className="w-full rounded-xl border border-gold-500/35 bg-felt-950/90 px-4 py-3 text-sm text-white placeholder:text-[#746d60] outline-none focus:border-gold-400"
                autoFocus
              />
              {joinError && <p className="text-xs text-rose-300">{joinError}</p>}

              <button
                type="submit"
                disabled={joining}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 py-3.5 text-sm font-extrabold text-felt-950 shadow-lg transition hover:brightness-110 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {joining ? '입장 중...' : '시뮬레이션 입장하기'}
              </button>
            </form>

            <div className="flex items-center justify-between border-t border-gold-500/15 pt-4 text-xs text-[#a79e8d]">
              <Link to="/display" className="inline-flex items-center gap-1 hover:text-gold-300">
                <Tv className="h-3.5 w-3.5" />
                대형 전광판
              </Link>
              <Link to="/host" className="inline-flex items-center gap-1 hover:text-gold-300">
                <Shield className="h-3.5 w-3.5" />
                호스트 패널
              </Link>
            </div>
          </div>
        </main>
        <LegalBanner />
      </div>
    );
  }

  const netProfit = currentPlayer.totalWon - currentPlayer.totalWagered;
  const activeGroup = snapshot.activeGroupRound;
  const showGroupPanel = activeGroup && activeGroup.status !== 'settled';

  return (
    <div className="flex min-h-screen flex-col">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-gold-500/20 bg-felt-950/92 px-3 py-2.5 backdrop-blur-md sm:px-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Crown className="h-5 w-5 text-gold-400" />
            <span className="font-display text-base font-extrabold tracking-wider gold-text">
              GRAND FELT
            </span>
            <span className="hidden sm:inline rounded-full border border-gold-500/25 bg-felt-900 px-2 py-0.5 text-[10px] font-mono text-[#c5bdad]">
              {snapshot.mode === 'supabase' ? 'ONLINE' : 'LOCAL'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Balance Pill */}
            <div className="flex items-center gap-2 rounded-xl border border-gold-400/40 bg-felt-900 px-3 py-1.5">
              <Coins className="h-4 w-4 text-gold-300" />
              <div className="leading-tight">
                <p className="font-mono text-sm font-extrabold text-gold-200 tabular-nums">
                  {currentPlayer.balance.toLocaleString()}
                </p>
                <p
                  className={`font-mono text-[10px] tabular-nums ${
                    netProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {currentPlayer.nickname} (
                  {netProfit >= 0 ? `+${netProfit.toLocaleString()}` : netProfit.toLocaleString()})
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowStatsModal((v) => !v)}
              className="rounded-lg border border-gold-500/25 bg-felt-900 p-2 text-gold-200 hover:bg-felt-800"
              title="내 통계 & 대수의 법칙"
            >
              <BarChart3 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="rounded-lg border border-gold-500/25 bg-felt-900 p-2 text-gold-200 hover:bg-felt-800"
              title={muted ? '효과음 켜기' : '음소거'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              disabled={!!pendingGame}
              onClick={switchNewVisitor}
              className="inline-flex items-center gap-1 rounded-lg border border-gold-500/25 bg-felt-900 px-2.5 py-2 text-xs font-semibold text-[#dfd7c8] hover:bg-felt-800"
              title="부스 다음 참가자용 새 세션 전환"
            >
              <UserPlus className="h-3.5 w-3.5 text-gold-300" />
              <span className="hidden md:inline">새 참가자</span>
            </button>

            <Link
              to="/display"
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-gold-500/25 bg-felt-900 px-2.5 py-2 text-xs font-semibold text-[#dfd7c8] hover:bg-felt-800"
            >
              <Tv className="h-3.5 w-3.5 text-gold-300" />
              전광판
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 p-3 sm:p-5 space-y-4">
        {/* Live Group Round Banner / Panel */}
        {showGroupPanel && activeGroup && (
          <GroupRoundPanel
            round={activeGroup}
            bets={snapshot.activeGroupBets}
            player={currentPlayer}
            tableLimit={snapshot.config.tableLimit}
            onPlaceBet={async (wager, betPayload) => {
              await placeGroupBet({ groupRoundId: activeGroup.id, wager, betPayload });
            }}
            onCashoutCrash={async (mult) => {
              await cashoutGroupCrash(activeGroup.id, mult);
            }}
          />
        )}

        {/* Quick Stats Drawer */}
        {showStatsModal && (
          <section className="gold-card rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-gold-200">
                전체 대수의 법칙 현황 &amp; 내 요약 ({currentPlayer.roundsPlayed}판)
              </h2>
              <button
                type="button"
                onClick={() => setShowStatsModal(false)}
                className="text-xs text-[#a79e8d] hover:text-white"
              >
                닫기
              </button>
            </div>
            <LawOfLargeNumbersChart
              rounds={snapshot.rounds}
              players={snapshot.players}
              height={210}
            />
          </section>
        )}

        {pendingGame && (
          <p className="text-center text-sm text-gold-300">
            진행 중인 게임을 마치면 다른 게임으로 이동할 수 있습니다.
          </p>
        )}
        {/* 7-Game Horizontal Navigation Tabs */}
        <nav className="flex items-center gap-2 overflow-x-auto pb-1">
          {GAME_ORDER.map((g) => {
            const meta = GAME_META[g];
            const active = selectedGame === g;
            return (
              <button
                key={g}
                type="button"
                disabled={!!pendingGame && g !== pendingGame}
                onClick={() => setSelectedGame(g)}
                className={`shrink-0 flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'border-gold-400 bg-gold-500/20 text-gold-200 gold-glow'
                    : 'border-gold-500/20 bg-felt-900/80 text-[#c4bcac] hover:border-gold-400/40 hover:text-white'
                }`}
              >
                <Dices className="h-3.5 w-3.5 text-gold-400" />
                <span>{meta.name}</span>
                {meta.supportsGroup && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] text-emerald-300">
                    <Radio className="h-2.5 w-2.5" />
                    단체
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Game Stage */}
        {selectedGame === 'roulette' && <RouletteGame />}
        {selectedGame === 'baccarat' && <BaccaratGame />}
        {selectedGame === 'crash' && <CrashGame />}
        {selectedGame === 'sicbo' && <SicBoGame />}
        {selectedGame === 'blackjack' && <BlackjackGame />}
        {selectedGame === 'slots' && <SlotsGame />}
        {selectedGame === 'videopoker' && <VideoPokerGame />}
      </main>

      <LegalBanner compact />
      <MathToastStack />
      <BankruptcyModal
        player={currentPlayer}

        onSwitchVisitor={switchNewVisitor}
      />
    </div>
  );
};
