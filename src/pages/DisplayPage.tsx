import {
  Activity,
  Award,
  BookOpen,
  Radio,
  Shield,
  Spade,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { RouletteVariant } from '../adapters/types';
import { DieFace } from '../components/DieFace';
import { LawOfLargeNumbersChart } from '../components/LawOfLargeNumbersChart';
import { LegalBanner } from '../components/LegalBanner';
import { keyedCards, PlayingCard } from '../components/PlayingCard';
import { RouletteWheel } from '../components/RouletteWheel';
import { ThemeSelect } from '../components/ThemeSelect';
import { useCasino } from '../context/CasinoContext';
import type { BaccaratHandOutcome } from '../engine/baccarat';
import { multiplierAtSeconds } from '../engine/crash';
import { getGameGuide } from '../engine/gameGuides';
import { GAME_META } from '../engine/mathInsights';
import type { RoulettePocket } from '../engine/roulette';
import type { SicBoOutcome } from '../engine/sicbo';

const DICE_SLOTS = ['die-1', 'die-2', 'die-3'] as const;

export const DisplayPage: React.FC = () => {
  const { snapshot, loading, muted, toggleMute, getServerNow } = useCasino();
  const [liveCrashMult, setLiveCrashMult] = useState(1.0);
  const [crashCountdownMs, setCrashCountdownMs] = useState(0);

  const activeGroup = snapshot?.activeGroupRound ?? null;
  const activeBets = snapshot?.activeGroupBets ?? [];
  const showLiveStage = activeGroup && activeGroup.status !== 'settled';

  useEffect(() => {
    if (!activeGroup || activeGroup.gameType !== 'crash') return;
    if (activeGroup.status !== 'revealing' || !activeGroup.config?.startedAtMs) {
      setCrashCountdownMs(0);
      setLiveCrashMult(1.0);
      return;
    }
    const startMs = Number(activeGroup.config.startedAtMs);
    let raf = 0;
    const tick = () => {
      const nowMs = getServerNow();
      if (nowMs < startMs) {
        setCrashCountdownMs(startMs - nowMs);
        setLiveCrashMult(1.0);
      } else {
        setCrashCountdownMs(0);
        const elapsed = Math.max(0, (nowMs - startMs) / 1000);
        setLiveCrashMult(multiplierAtSeconds(elapsed));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [activeGroup, getServerNow]);

  const rankedPlayers = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.players].sort((a, b) => {
      const netA = a.totalWon - a.totalWagered;
      const netB = b.totalWon - b.totalWagered;
      if (netB !== netA) return netB - netA;
      return b.balance - a.balance;
    });
  }, [snapshot]);

  const recentFeed = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.rounds].reverse().slice(0, 10);
  }, [snapshot]);

  if (loading || !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center text-ink">
        전광판 데이터를 불러오는 중...
      </div>
    );
  }

  const baccaratResult = activeGroup?.result as unknown as BaccaratHandOutcome | null;
  const sicBoResult = activeGroup?.result as unknown as SicBoOutcome | null;

  return (
    <div className="display flex min-h-screen flex-col">
      {/* Top Display Header */}
      <header className="border-b border-ink/20 bg-paper/90 px-5 py-3.5 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Spade className="h-7 w-7 text-ink" />
            <div>
              <h1 className="font-display text-xl font-extrabold tracking-wider masthead">
                GRAND FELT · LIVE BOARD
              </h1>
              <p className="text-xs text-ink">실시간 순위와 대수의 법칙</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <ThemeSelect />
            <span
              className={`rounded-full border px-3 py-1 font-mono font-semibold ${
                snapshot.mode === 'supabase'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-jade'
                  : 'border-ink/40 bg-vermilion/15 text-ink'
              }`}
            >
              {snapshot.mode === 'supabase' ? '● Supabase 실시간' : '● 로컬 멀티탭 모드'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/25 bg-paper px-3 py-1 font-mono text-ink">
              <Users className="h-3.5 w-3.5 text-ink" />
              참가자 {snapshot.players.length}명
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/25 bg-paper px-3 py-1 font-mono text-ink">
              <Activity className="h-3.5 w-3.5 text-jade" />
              누적 {snapshot.players.reduce((n, p) => n + p.roundsPlayed, 0)}판
            </span>
            <button
              type="button"
              onClick={toggleMute}
              className="rounded-sm border border-ink/25 bg-paper p-2 text-ink hover:bg-paper"
              title={muted ? '소리 켜기' : '음소거'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <Link
              to="/"
              className="rounded-sm border border-ink/25 bg-paper px-3 py-1.5 font-semibold text-ink hover:bg-paper"
            >
              플레이어 화면
            </Link>
            <Link
              to="/host"
              className="inline-flex items-center gap-1 rounded-sm border border-ink/40 bg-vermilion/15 px-3 py-1.5 font-semibold text-ink hover:bg-vermilion/25"
            >
              <Shield className="h-3.5 w-3.5" />
              호스트
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 space-y-6">
        {/* Live Group Event Spotlight */}
        {showLiveStage && activeGroup && (
          <section className="playfield rounded-sm border border-ink/50 p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Radio className="h-5 w-5 text-ink animate-pulse" />
                <h2 className="text-lg font-extrabold text-ink">
                  LIVE 단체 동시 베팅 · {GAME_META[activeGroup.gameType].name}
                </h2>
              </div>
              <span className="rounded-full border border-ink/40 bg-vermilion/20 px-3 py-1 font-mono text-xs font-bold text-ink">
                {activeGroup.status === 'betting'
                  ? '베팅 접수 중 — 지금 기기에서 베팅하세요!'
                  : activeGroup.status === 'locked'
                    ? '베팅 마감! 곧 결과를 공개합니다'
                    : 'LIVE 진행 및 결과 공개 중!'}
              </span>
            </div>

            {/* 1-Line Beginner Rule Caption for Audience / Projector */}
            <div className="mb-4 flex items-center gap-2 rounded-sm border border-ink/25 bg-paper/85 px-3.5 py-2 text-xs sm:text-sm font-semibold text-ink">
              <BookOpen className="h-4 w-4 shrink-0 text-vermilion" />
              <span>
                {
                  getGameGuide(
                    activeGroup.gameType,
                    (activeGroup.config?.rouletteVariant as RouletteVariant) ?? 'european',
                  ).displayCaption
                }
              </span>
            </div>

            <div className="grid gap-6 md:grid-cols-12 items-center">
              <div className="md:col-span-5 flex justify-center">
                {activeGroup.gameType === 'roulette' && (
                  <RouletteWheel
                    variant={(activeGroup.config?.rouletteVariant as RouletteVariant) ?? 'european'}
                    targetPocket={
                      (activeGroup.result?.pocket as RoulettePocket | undefined) ?? null
                    }
                    spinning={activeGroup.status === 'revealing'}
                    size={280}
                  />
                )}

                {activeGroup.gameType === 'baccarat' && (
                  <div className="w-full grid grid-cols-2 gap-3">
                    <div className="rounded-sm border border-sky-400/35 bg-paper/80 p-4 text-center space-y-2">
                      <p className="font-mono text-sm font-extrabold text-navy">
                        PLAYER {baccaratResult?.playerScore ?? '-'}
                      </p>
                      <div className="flex justify-center gap-1.5 min-h-[80px] items-center">
                        {baccaratResult?.playerCards ? (
                          keyedCards(baccaratResult.playerCards).map(({ card, key }) => (
                            <PlayingCard key={key} card={card} size="sm" />
                          ))
                        ) : (
                          <span className="text-xs text-ink">대기 중</span>
                        )}
                      </div>
                    </div>
                    <div className="rounded-sm border border-rose-400/35 bg-paper/80 p-4 text-center space-y-2">
                      <p className="font-mono text-sm font-extrabold text-vermilion">
                        BANKER {baccaratResult?.bankerScore ?? '-'}
                      </p>
                      <div className="flex justify-center gap-1.5 min-h-[80px] items-center">
                        {baccaratResult?.bankerCards ? (
                          keyedCards(baccaratResult.bankerCards).map(({ card, key }) => (
                            <PlayingCard key={key} card={card} size="sm" />
                          ))
                        ) : (
                          <span className="text-xs text-ink">대기 중</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {activeGroup.gameType === 'crash' && (
                  <div className="w-full rounded-sm border border-ink/40 bg-paper/90 p-8 text-center space-y-2">
                    <p className="text-xs uppercase tracking-widest text-ink">
                      {activeGroup.status === 'revealing' && crashCountdownMs > 0
                        ? 'LAUNCH COUNTDOWN'
                        : 'LIVE MULTIPLIER'}
                    </p>
                    <p className="font-mono text-7xl font-extrabold text-ink tabular-nums">
                      {activeGroup.status === 'revealing' && crashCountdownMs > 0
                        ? `${(crashCountdownMs / 1000).toFixed(1)}s`
                        : `${liveCrashMult.toFixed(2)}x`}
                    </p>
                    <p className="text-xs text-ink">
                      {activeGroup.status === 'revealing' && crashCountdownMs > 0
                        ? '곧 전 기기가 1.00x에서 동시에 발사됩니다!'
                        : activeGroup.status === 'revealing'
                          ? '터지기 전에 기기에서 캐시아웃을 누르세요!'
                          : '참가자 탑승 대기 중'}
                    </p>
                  </div>
                )}

                {activeGroup.gameType === 'sicbo' && (
                  <div className="flex flex-col items-center gap-3 rounded-sm border border-ink/35 bg-paper/80 p-6 w-full">
                    <div className="flex gap-4">
                      {DICE_SLOTS.map((slot, i) => (
                        <DieFace
                          key={slot}
                          value={(sicBoResult?.dice ?? [3, 4, 5])[i]}
                          rolling={activeGroup.status === 'revealing'}
                          size={76}
                        />
                      ))}
                    </div>
                    {sicBoResult && (
                      <p className="font-mono text-lg font-extrabold text-ink">
                        합계 {sicBoResult.sum} {sicBoResult.isTriple ? '· TRIPLE!' : ''}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="md:col-span-7 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-ink">
                  참가자 베팅 현황 ({activeBets.length}건)
                </p>
                <div className="grid gap-2 sm:grid-cols-2 max-h-64 overflow-y-auto pr-1">
                  {activeBets.length === 0 ? (
                    <p className="text-sm text-ink col-span-2">
                      아직 베팅한 참가자가 없습니다. 플레이어 화면에서 참여해 주세요!
                    </p>
                  ) : (
                    activeBets.map((bet) => (
                      <div
                        key={bet.id}
                        className={`flex items-center justify-between rounded-sm border px-3.5 py-2.5 text-xs ${
                          bet.cashoutMultiplier
                            ? 'border-emerald-400/50 bg-jade/10'
                            : 'border-ink/25 bg-paper/75'
                        }`}
                      >
                        <div>
                          <p className="font-bold text-ink">{bet.playerNickname}</p>
                          <p className="text-[11px] text-ink">
                            {bet.cashoutMultiplier
                              ? `✓ ${bet.cashoutMultiplier.toFixed(2)}x 캐시아웃!`
                              : String(bet.betPayload.label ?? bet.betPayload.kind ?? '참가')}
                          </p>
                        </div>
                        <span className="font-mono font-bold text-ink tabular-nums">
                          {bet.wager.toLocaleString()} 칩
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Main 2-column Dashboard */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <section className="print-panel rounded-sm p-5 space-y-3">
              <div>
                <h2 className="text-base font-extrabold text-ink">
                  대수의 법칙 (Law of Large Numbers) 실시간 검증
                </h2>
                <p className="text-xs text-ink">
                  모든 참가자의 플레이가 쌓일수록 실제 카지노 수익이 이론 하우스 엣지 선에
                  수렴합니다.
                </p>
              </div>
              <LawOfLargeNumbersChart
                rounds={snapshot.rounds}
                players={snapshot.players}
                height={260}
              />
            </section>

            <section className="print-panel rounded-sm p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-ink">실시간 플레이 피드</h2>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {recentFeed.length === 0 ? (
                  <p className="text-xs text-ink">아직 기록된 플레이가 없습니다.</p>
                ) : (
                  recentFeed.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-sm border border-ink/15 bg-paper/65 px-3.5 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-paper px-2 py-0.5 font-semibold text-ink">
                          {GAME_META[r.gameType]?.shortName ?? r.gameType}
                        </span>
                        {r.mode === 'group' && (
                          <span className="rounded bg-vermilion/20 px-1.5 py-0.5 text-[10px] font-bold text-ink">
                            단체
                          </span>
                        )}
                        <span className="font-bold text-ink">{r.playerNickname}</span>
                        <span className="text-ink font-mono">베팅 {r.wager.toLocaleString()}</span>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          r.netProfit > 0
                            ? 'text-jade'
                            : r.netProfit < 0
                              ? 'text-vermilion'
                              : 'text-ink'
                        }`}
                      >
                        {r.netProfit > 0
                          ? `+${r.netProfit.toLocaleString()}`
                          : r.netProfit.toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          <section className="ranking print-panel rounded-sm p-5 lg:col-span-5 flex flex-col">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-ink" />
                <h2 className="text-base font-extrabold text-ink">실시간 순위</h2>
              </div>
              <span className="text-[11px] text-ink">순수익 = 보유 칩 − 총 지급 칩</span>
            </div>

            <div className="space-y-2 flex-1 overflow-y-auto">
              {rankedPlayers.length === 0 ? (
                <div className="rounded-sm border border-dashed border-ink/25 p-8 text-center text-xs text-ink">
                  아직 입장한 참가자가 없습니다.
                  <br />
                  참가자 기기에서 닉네임을 입력해 입장해 주세요!
                </div>
              ) : (
                rankedPlayers.map((p, idx) => {
                  const net = p.totalWon - p.totalWagered;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between rounded-sm border px-3.5 py-3 ${
                        p.isBankrupt
                          ? 'border-rose-500/35 bg-vermilion/10'
                          : idx === 0
                            ? 'border-ink/50 bg-vermilion/10'
                            : 'border-ink/20 bg-paper/70'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-extrabold ${
                            idx === 0
                              ? 'bg-vermilion text-paper'
                              : idx === 1
                                ? 'bg-zinc-300 text-zinc-900'
                                : idx === 2
                                  ? 'bg-ink text-paper'
                                  : 'bg-paper text-ink'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-ink">{p.nickname}</span>
                            {p.isBankrupt && (
                              <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-bold text-vermilion">
                                파산
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[11px] text-ink">
                            보유 {p.balance.toLocaleString()} · {p.roundsPlayed}판
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p
                          className={`font-mono text-sm font-extrabold tabular-nums ${
                            net > 0 ? 'text-jade' : net < 0 ? 'text-vermilion' : 'text-ink'
                          }`}
                        >
                          {net > 0 ? `+${net.toLocaleString()}` : net.toLocaleString()}
                        </p>
                        <p className="text-[10px] text-ink">순수익</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </main>

      <LegalBanner compact />
    </div>
  );
};
