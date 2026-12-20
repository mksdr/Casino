import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Award, Crown, Radio, Shield, Users, Volume2, VolumeX } from 'lucide-react';
import { RouletteVariant } from '../adapters/types';
import { DieFace } from '../components/DieFace';
import { LawOfLargeNumbersChart } from '../components/LawOfLargeNumbersChart';
import { LegalBanner } from '../components/LegalBanner';
import { PlayingCard } from '../components/PlayingCard';
import { RouletteWheel } from '../components/RouletteWheel';
import { useCasino } from '../context/CasinoContext';
import { BaccaratHandOutcome } from '../engine/baccarat';
import { multiplierAtSeconds } from '../engine/crash';
import { GAME_META } from '../engine/mathInsights';
import { RoulettePocket } from '../engine/roulette';
import { SicBoOutcome } from '../engine/sicbo';

export const DisplayPage: React.FC = () => {
  const { snapshot, loading, muted, toggleMute } = useCasino();
  const [liveCrashMult, setLiveCrashMult] = useState(1.0);

  const activeGroup = snapshot?.activeGroupRound ?? null;
  const activeBets = snapshot?.activeGroupBets ?? [];
  const showLiveStage = activeGroup && activeGroup.status !== 'settled';

  useEffect(() => {
    if (!activeGroup || activeGroup.gameType !== 'crash') return;
    if (activeGroup.status !== 'revealing' || !activeGroup.config?.startedAtMs) {
      setLiveCrashMult(1.0);
      return;
    }
    const startMs = Number(activeGroup.config.startedAtMs);
    let raf = 0;
    const tick = () => {
      const elapsed = Math.max(0, (Date.now() - startMs) / 1000);
      setLiveCrashMult(multiplierAtSeconds(elapsed));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [activeGroup]);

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
      <div className="flex min-h-screen items-center justify-center text-gold-300">
        전광판 데이터를 불러오는 중...
      </div>
    );
  }

  const baccaratResult = activeGroup?.result as unknown as BaccaratHandOutcome | null;
  const sicBoResult = activeGroup?.result as unknown as SicBoOutcome | null;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Display Header */}
      <header className="border-b border-gold-500/20 bg-felt-950/90 px-5 py-3.5 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Crown className="h-7 w-7 text-gold-400" />
            <div>
              <h1 className="font-display text-xl font-extrabold tracking-wider gold-text">
                GRAND FELT · LIVE BOARD
              </h1>
              <p className="text-xs text-[#b5ad9c]">
                실시간 리더보드 &amp; 대수의 법칙(Law of Large Numbers) 대시보드
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`rounded-full border px-3 py-1 font-mono font-semibold ${
                snapshot.mode === 'supabase'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-gold-400/40 bg-gold-500/15 text-gold-300'
              }`}
            >
              {snapshot.mode === 'supabase' ? '● Supabase 실시간' : '● 로컬 멀티탭 모드'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-500/25 bg-felt-900 px-3 py-1 font-mono text-[#e8e1d3]">
              <Users className="h-3.5 w-3.5 text-gold-300" />
              참가자 {snapshot.players.length}명
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-500/25 bg-felt-900 px-3 py-1 font-mono text-[#e8e1d3]">
              <Activity className="h-3.5 w-3.5 text-emerald-300" />
              누적 {snapshot.players.reduce((n, p) => n + p.roundsPlayed, 0)}판
            </span>
            <button
              type="button"
              onClick={toggleMute}
              className="rounded-lg border border-gold-500/25 bg-felt-900 p-2 text-gold-200 hover:bg-felt-800"
              title={muted ? '소리 켜기' : '음소거'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <Link
              to="/"
              className="rounded-lg border border-gold-500/25 bg-felt-900 px-3 py-1.5 font-semibold text-[#e6dfd1] hover:bg-felt-800"
            >
              플레이어 화면
            </Link>
            <Link
              to="/host"
              className="inline-flex items-center gap-1 rounded-lg border border-gold-400/40 bg-gold-500/15 px-3 py-1.5 font-semibold text-gold-200 hover:bg-gold-500/25"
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
          <section className="felt-table gold-glow rounded-2xl border border-gold-400/50 p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Radio className="h-5 w-5 text-gold-300 animate-pulse" />
                <h2 className="text-lg font-extrabold text-gold-200">
                  LIVE 단체 동시 베팅 · {GAME_META[activeGroup.gameType].name}
                </h2>
              </div>
              <span className="rounded-full border border-gold-400/40 bg-gold-500/20 px-3 py-1 font-mono text-xs font-bold text-gold-200">
                {activeGroup.status === 'betting'
                  ? '베팅 접수 중 — 지금 기기에서 베팅하세요!'
                  : activeGroup.status === 'locked'
                    ? '베팅 마감! 곧 결과를 공개합니다'
                    : 'LIVE 진행 및 결과 공개 중!'}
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
                    <div className="rounded-2xl border border-sky-400/35 bg-felt-950/80 p-4 text-center space-y-2">
                      <p className="font-mono text-sm font-extrabold text-sky-300">
                        PLAYER {baccaratResult?.playerScore ?? '-'}
                      </p>
                      <div className="flex justify-center gap-1.5 min-h-[80px] items-center">
                        {baccaratResult?.playerCards?.map((c, i) => (
                          <PlayingCard key={i} card={c} size="sm" />
                        )) ?? <span className="text-xs text-[#8f8777]">대기 중</span>}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-rose-400/35 bg-felt-950/80 p-4 text-center space-y-2">
                      <p className="font-mono text-sm font-extrabold text-rose-300">
                        BANKER {baccaratResult?.bankerScore ?? '-'}
                      </p>
                      <div className="flex justify-center gap-1.5 min-h-[80px] items-center">
                        {baccaratResult?.bankerCards?.map((c, i) => (
                          <PlayingCard key={i} card={c} size="sm" />
                        )) ?? <span className="text-xs text-[#8f8777]">대기 중</span>}
                      </div>
                    </div>
                  </div>
                )}

                {activeGroup.gameType === 'crash' && (
                  <div className="w-full rounded-2xl border border-gold-400/40 bg-felt-950/90 p-8 text-center space-y-2">
                    <p className="text-xs uppercase tracking-widest text-gold-300">
                      LIVE MULTIPLIER
                    </p>
                    <p className="font-mono text-7xl font-extrabold text-gold-200 tabular-nums">
                      {liveCrashMult.toFixed(2)}x
                    </p>
                    <p className="text-xs text-[#bdb5a5]">
                      {activeGroup.status === 'revealing'
                        ? '터지기 전에 기기에서 캐시아웃을 누르세요!'
                        : '참가자 탑승 대기 중'}
                    </p>
                  </div>
                )}

                {activeGroup.gameType === 'sicbo' && (
                  <div className="flex flex-col items-center gap-3 rounded-2xl border border-gold-400/35 bg-felt-950/80 p-6 w-full">
                    <div className="flex gap-4">
                      {(sicBoResult?.dice ?? [3, 4, 5]).map((d, i) => (
                        <DieFace
                          key={i}
                          value={d}
                          rolling={activeGroup.status === 'revealing'}
                          size={76}
                        />
                      ))}
                    </div>
                    {sicBoResult && (
                      <p className="font-mono text-lg font-extrabold text-gold-300">
                        합계 {sicBoResult.sum} {sicBoResult.isTriple ? '· TRIPLE!' : ''}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="md:col-span-7 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-gold-300">
                  참가자 베팅 현황 ({activeBets.length}건)
                </p>
                <div className="grid gap-2 sm:grid-cols-2 max-h-64 overflow-y-auto pr-1">
                  {activeBets.length === 0 ? (
                    <p className="text-sm text-[#a79e8d] col-span-2">
                      아직 베팅한 참가자가 없습니다. 플레이어 화면에서 참여해 주세요!
                    </p>
                  ) : (
                    activeBets.map((bet) => (
                      <div
                        key={bet.id}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                          bet.cashoutMultiplier
                            ? 'border-emerald-400/50 bg-emerald-950/40'
                            : 'border-gold-500/25 bg-felt-950/75'
                        }`}
                      >
                        <div>
                          <p className="font-bold text-white">{bet.playerNickname}</p>
                          <p className="text-[11px] text-gold-300">
                            {bet.cashoutMultiplier
                              ? `✓ ${bet.cashoutMultiplier.toFixed(2)}x 캐시아웃!`
                              : String(bet.betPayload.label ?? bet.betPayload.kind ?? '참가')}
                          </p>
                        </div>
                        <span className="font-mono font-bold text-[#f3ece0] tabular-nums">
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
            <section className="gold-card rounded-2xl p-5 space-y-3">
              <div>
                <h2 className="text-base font-extrabold text-gold-200">
                  대수의 법칙 (Law of Large Numbers) 실시간 검증
                </h2>
                <p className="text-xs text-[#b5ad9c]">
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

            <section className="gold-card rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-gold-200">실시간 플레이 피드</h2>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {recentFeed.length === 0 ? (
                  <p className="text-xs text-[#8f8777]">아직 기록된 플레이가 없습니다.</p>
                ) : (
                  recentFeed.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl border border-gold-500/15 bg-felt-950/65 px-3.5 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-felt-800 px-2 py-0.5 font-semibold text-gold-300">
                          {GAME_META[r.gameType]?.shortName ?? r.gameType}
                        </span>
                        {r.mode === 'group' && (
                          <span className="rounded bg-gold-500/20 px-1.5 py-0.5 text-[10px] font-bold text-gold-200">
                            단체
                          </span>
                        )}
                        <span className="font-bold text-white">{r.playerNickname}</span>
                        <span className="text-[#9e9686] font-mono">
                          베팅 {r.wager.toLocaleString()}
                        </span>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          r.netProfit > 0
                            ? 'text-emerald-300'
                            : r.netProfit < 0
                              ? 'text-rose-300'
                              : 'text-[#cfc6b6]'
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

          <section className="gold-card rounded-2xl p-5 lg:col-span-5 flex flex-col">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-gold-300" />
                <h2 className="text-base font-extrabold text-gold-200">실시간 순수익 랭킹</h2>
              </div>
              <span className="text-[11px] text-[#a79e8d]">순수익 = 보유 칩 − 총 지급 칩</span>
            </div>

            <div className="space-y-2 flex-1 overflow-y-auto">
              {rankedPlayers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gold-500/25 p-8 text-center text-xs text-[#9c9484]">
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
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-3 ${
                        p.isBankrupt
                          ? 'border-rose-500/35 bg-rose-950/25'
                          : idx === 0
                            ? 'border-gold-400/50 bg-gold-500/10'
                            : 'border-gold-500/20 bg-felt-950/70'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-extrabold ${
                            idx === 0
                              ? 'bg-gold-400 text-felt-950'
                              : idx === 1
                                ? 'bg-zinc-300 text-zinc-900'
                                : idx === 2
                                  ? 'bg-amber-700 text-amber-100'
                                  : 'bg-felt-800 text-[#b7af9e]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-white">{p.nickname}</span>
                            {p.isBankrupt && (
                              <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                                파산
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[11px] text-[#a79e8d]">
                            보유 {p.balance.toLocaleString()} · {p.roundsPlayed}판
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p
                          className={`font-mono text-sm font-extrabold tabular-nums ${
                            net > 0
                              ? 'text-emerald-300'
                              : net < 0
                                ? 'text-rose-300'
                                : 'text-[#d5cdbe]'
                          }`}
                        >
                          {net > 0 ? `+${net.toLocaleString()}` : net.toLocaleString()}
                        </p>
                        <p className="text-[10px] text-[#9b9383]">순수익</p>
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
