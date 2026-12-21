import {
  ArrowRight,
  BarChart3,
  Coins,
  HelpCircle,
  Radio,
  Shield,
  Spade,
  Tv,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { GameType, GroupRound } from '../adapters/types';
import { BankruptcyModal } from '../components/BankruptcyModal';
import { GameGuideModal } from '../components/GameGuideModal';
import { GroupVisit } from '../components/GroupVisit';
import { LawOfLargeNumbersChart } from '../components/LawOfLargeNumbersChart';
import { LegalBanner } from '../components/LegalBanner';
import { MathToastStack } from '../components/MathToastStack';
import { canJoin } from '../components/roundAccess';
import { ThemeSelect } from '../components/ThemeSelect';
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
    soloBusy,
    guideModalTarget,
    guideModalRouletteVariant,
    openGuideModal,
    closeGuideModal,
  } = useCasino();

  const [nicknameInput, setNicknameInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [selectedGame, setSelectedGame] = useState<GameType>('roulette');
  const [showStatsModal, setShowStatsModal] = useState(false);

  const [visit, setVisit] = useState<GroupRound | null>(null);
  const currentPlayerId = currentPlayer?.id ?? null;
  const [prevPlayerId, setPrevPlayerId] = useState<string | null>(currentPlayerId);
  if (prevPlayerId !== currentPlayerId) {
    setPrevPlayerId(currentPlayerId);
    setVisit(null);
    setShowStatsModal(false);
  }
  const pendingGame = currentPlayer?.solo?.game;
  useEffect(() => {
    if (pendingGame) setSelectedGame(pendingGame);
  }, [pendingGame]);

  // Keep cash-out accessible after reloading during a live group round.
  const group = snapshot?.activeGroupRound;
  useEffect(() => {
    if (
      !visit &&
      !soloBusy &&
      group &&
      group.status !== 'settled' &&
      snapshot?.activeGroupBets.some(
        (b) => b.playerId === currentPlayer?.id && b.groupRoundId === group.id && !b.settled,
      )
    ) {
      setVisit(group);
    }
  }, [visit, soloBusy, group, snapshot?.activeGroupBets, currentPlayer?.id]);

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
      <div className="flex min-h-screen items-center justify-center text-ink">
        GRAND FELT 카지노 시뮬레이터를 불러오는 중...
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="print-panel max-w-md rounded-sm p-6 text-center space-y-3">
          <p className="text-sm font-bold text-vermilion">데이터 연결 오류</p>
          <p className="text-xs text-ink">{error ?? '초기 상태 로드 실패'}</p>
        </div>
      </div>
    );
  }

  // Entry gate (Nickname only — no login/signup)
  if (!currentPlayer) {
    return (
      <>
        <div className="gate">
          <main>
            <form className="ticket" onSubmit={handleJoin}>
              <div className="ticket-face">
                <div className="ticket-line">
                  ADMIT ONE <span>♠ ♥ ♦ ♣</span> 1인 입장권
                </div>
                <h1>GRAND FELT</h1>
                <p>확률과 기댓값을 만나는 일곱 가지 게임</p>
                <label htmlFor="visitor">
                  닉네임 <small>1–20자</small>
                </label>
                <input
                  id="visitor"
                  maxLength={20}
                  value={nicknameInput}
                  // biome-ignore lint/a11y/noAutofocus: 부스 참가자 전용 입장 게이트 입력창
                  autoFocus
                  onChange={(e) => setNicknameInput(e.target.value)}
                  placeholder="닉네임을 입력하세요"
                />
                {joinError && <p role="alert">{joinError}</p>}
                <button type="submit" className="press" disabled={joining}>
                  {joining ? '입장 중…' : '입장하기'} <ArrowRight />
                </button>
              </div>
              <aside>
                <span>GRAND FELT</span>
                <div className="seal" aria-hidden="true">
                  ♠
                </div>
                <span>시작 칩</span>
                <strong>{snapshot.config.initialChips.toLocaleString()}</strong>
                <span>VIRTUAL CHIPS</span>
              </aside>
            </form>
            <nav>
              <button
                type="button"
                onClick={() => openGuideModal('all')}
                className="inline-flex items-center gap-1 font-bold"
              >
                <HelpCircle size={14} /> 7종 게임 규칙 미리보기
              </button>
              <Link to="/display">대형 전광판 ↗</Link>
              <ThemeSelect />
              <Link to="/host">
                <Shield size={14} /> 호스트 패널
              </Link>
            </nav>
          </main>
          <LegalBanner />
        </div>
        <GameGuideModal
          target={guideModalTarget}
          rouletteVariant={guideModalRouletteVariant ?? snapshot.config.rouletteVariant}
          onClose={closeGuideModal}
        />
      </>
    );
  }

  const netProfit = currentPlayer.totalWon - currentPlayer.totalWagered;
  const activeGroup = group ?? null;
  const available = canJoin(activeGroup, soloBusy);

  return (
    <div className="player flex min-h-screen flex-col">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-ink/20 bg-paper/92 px-3 py-2.5 backdrop-blur-md sm:px-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Spade className="h-5 w-5 text-ink" />
            <span className="font-display text-base font-extrabold tracking-wider masthead">
              GRAND FELT
            </span>
            <span className="hidden sm:inline rounded-full border border-ink/25 bg-paper px-2 py-0.5 text-[10px] font-mono text-ink">
              {snapshot.mode === 'supabase' ? 'ONLINE' : 'LOCAL'}
            </span>
          </div>

          {!visit && activeGroup && activeGroup.status === 'betting' && (
            <div className="invitation">
              <strong>단체전 · {GAME_META[activeGroup.gameType].name}</strong>
              <button
                type="button"
                disabled={!available}
                onClick={() => {
                  if (!available) return;
                  setShowStatsModal(false);
                  setVisit(activeGroup);
                }}
              >
                {available ? '참가하기 →' : '현재 판을 마치면 참가 가능'}
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <ThemeSelect />
            {/* Balance Pill */}
            <div
              className="flex items-center gap-2 rounded-sm border border-ink/40 bg-paper px-3 py-1.5"
              title={currentPlayer.nickname}
            >
              <Coins className="h-4 w-4 text-ink" />
              <div className="leading-tight">
                <p className="font-mono text-sm font-extrabold text-ink tabular-nums">
                  {currentPlayer.balance.toLocaleString()}
                </p>
                <p
                  className={`font-mono text-[10px] tabular-nums ${
                    netProfit >= 0 ? 'text-jade' : 'text-vermilion'
                  }`}
                >
                  {currentPlayer.nickname} (
                  {netProfit >= 0 ? `+${netProfit.toLocaleString()}` : netProfit.toLocaleString()})
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openGuideModal('all')}
              className="inline-flex items-center gap-1 rounded-sm border border-vermilion/50 bg-vermilion/10 px-2.5 py-2 text-xs font-bold text-vermilion hover:bg-vermilion/20"
              title="7종 게임 규칙 & 용어 사전"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">전체 가이드</span>
            </button>

            <button
              type="button"
              disabled={!!visit}
              onClick={() => setShowStatsModal((v) => !v)}
              className="rounded-sm border border-ink/25 bg-paper p-2 text-ink hover:bg-paper"
              title="내 통계 & 대수의 법칙"
            >
              <BarChart3 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="rounded-sm border border-ink/25 bg-paper p-2 text-ink hover:bg-paper"
              title={muted ? '효과음 켜기' : '음소거'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              disabled={soloBusy || !!visit}
              onClick={switchNewVisitor}
              className="inline-flex items-center gap-1 rounded-sm border border-ink/25 bg-paper px-2.5 py-2 text-xs font-semibold text-ink hover:bg-paper"
              title="부스 다음 참가자용 새 세션 전환"
            >
              <UserPlus className="h-3.5 w-3.5 text-ink" />
              <span className="hidden md:inline">새 참가자</span>
            </button>

            <Link
              to="/display"
              className="hidden sm:inline-flex items-center gap-1 rounded-sm border border-ink/25 bg-paper px-2.5 py-2 text-xs font-semibold text-ink hover:bg-paper"
            >
              <Tv className="h-3.5 w-3.5 text-ink" />
              전광판
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 p-3 sm:p-5 space-y-4">
        {visit ? (
          <GroupVisit round={visit} leave={() => setVisit(null)} />
        ) : (
          <>
            {/* Quick Stats Drawer */}
            {showStatsModal && (
              <section className="stats print-panel rounded-sm p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-ink">
                    전체 대수의 법칙 현황 &amp; 내 요약 ({currentPlayer.roundsPlayed}판)
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowStatsModal(false)}
                    className="text-xs text-ink hover:text-vermilion"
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

            {/* 7-Game Horizontal Navigation Tabs */}
            <nav className="flex items-center gap-2 overflow-x-auto pb-1">
              {GAME_ORDER.map((g, index) => {
                const meta = GAME_META[g];
                const active = selectedGame === g;
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={active}
                    disabled={soloBusy && g !== selectedGame}
                    onClick={() => setSelectedGame(g)}
                    className={`shrink-0 flex items-center gap-1.5 rounded-sm border px-3.5 py-2 text-xs font-bold transition ${
                      active
                        ? 'border-ink bg-vermilion/20 text-ink'
                        : 'border-ink/20 bg-paper/80 text-ink hover:border-ink/40 hover:text-vermilion'
                    }`}
                  >
                    <small>0{index + 1}</small>
                    <span>{meta.name}</span>
                    {meta.supportsGroup && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] text-jade">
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
          </>
        )}
      </main>

      <MathToastStack />
      <LegalBanner compact />
      <GameGuideModal
        target={guideModalTarget}
        rouletteVariant={guideModalRouletteVariant ?? snapshot.config.rouletteVariant}
        onClose={closeGuideModal}
        onSelectGame={
          !visit && !soloBusy
            ? (g) => {
                setSelectedGame(g);
              }
            : undefined
        }
      />
      {!visit && !soloBusy && (
        <BankruptcyModal player={currentPlayer} onSwitchVisitor={switchNewVisitor} />
      )}
    </div>
  );
};
