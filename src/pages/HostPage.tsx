import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Coins,
  Crown,
  Lock,
  Play,
  Radio,
  RefreshCw,
  Settings,
  Shield,
  Sliders,
  Tv,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_LOCAL_HOST_PIN,
  GroupGameType,
  GroupSettlementItem,
  RouletteVariant,
} from '../adapters/types';
import { LegalBanner } from '../components/LegalBanner';
import { useCasino } from '../context/CasinoContext';
import {
  BaccaratBetTarget,
  dealBaccaratHand,
  evaluateBaccaratBet,
} from '../engine/baccarat';
import {
  CRASH_HOUSE_EDGE,
  evaluateCrashBet,
  generateCrashPoint,
  secondsForMultiplier,
} from '../engine/crash';
import { GAME_META } from '../engine/mathInsights';
import {
  evaluateRouletteBets,
  RouletteBet,
  RouletteBetKind,
  spinRoulette,
} from '../engine/roulette';
import {
  evaluateSicBoBets,
  rollSicBo,
  SicBoBet,
  SicBoBetKind,
} from '../engine/sicbo';

const GROUP_GAMES: GroupGameType[] = ['roulette', 'baccarat', 'crash', 'sicbo'];

export const HostPage: React.FC = () => {
  const { backend, snapshot } = useCasino();
  const [pinInput, setPinInput] = useState('');
  const [verifiedPin, setVerifiedPin] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const crashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (crashTimerRef.current) clearTimeout(crashTimerRef.current);
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const ok = await backend.verifyHostPin(pinInput.trim());
      if (ok) {
        setVerifiedPin(pinInput.trim());
      } else {
        setAuthError('PIN 번호가 일치하지 않습니다.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '인증 중 오류가 발생했습니다.');
    }
  };

  const runHostAction = async (label: string, fn: () => Promise<void>) => {
    setBusy(true);
    setActionMsg(null);
    try {
      await fn();
      setActionMsg(`✓ ${label}`);
    } catch (err) {
      setActionMsg(`오류: ${err instanceof Error ? err.message : '작업 실패'}`);
    } finally {
      setBusy(false);
    }
  };

  if (!verifiedPin) {
    return (
      <div className="flex min-h-screen flex-col">
        <div className="flex flex-1 items-center justify-center p-4">
          <form
            onSubmit={handleLogin}
            className="gold-card gold-glow w-full max-w-sm rounded-2xl p-6 space-y-5"
          >
            <div className="text-center space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-gold-400/40 bg-gold-500/15 text-gold-300">
                <Lock className="h-6 w-6" />
              </div>
              <h1 className="font-display text-xl font-bold text-gold-200">HOST CONTROL</h1>
              <p className="text-xs text-[#b5ad9c]">
                단체전 진행, 파산 참가자 칩 지급, 테이블 규칙 변경은 호스트 PIN이 필요합니다.
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-gold-200">호스트 PIN</label>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder={`기본 PIN: ${DEFAULT_LOCAL_HOST_PIN}`}
                className="w-full rounded-xl border border-gold-500/30 bg-felt-950 px-4 py-3 text-center font-mono text-lg tracking-[0.4em] text-white outline-none focus:border-gold-400"
                autoFocus
              />
              {authError && <p className="text-xs text-rose-300 text-center">{authError}</p>}
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 py-3 text-sm font-extrabold text-felt-950 hover:brightness-110"
            >
              호스트 패널 잠금 해제
            </button>

            <div className="flex justify-center gap-4 text-xs text-[#a79e8d]">
              <Link to="/" className="hover:text-gold-300">
                ← 플레이어 화면
              </Link>
              <Link to="/display" className="hover:text-gold-300">
                전광판 보기 →
              </Link>
            </div>
          </form>
        </div>
        <LegalBanner compact />
      </div>
    );
  }

  const activeGroup = snapshot?.activeGroupRound ?? null;
  const activeBets = snapshot?.activeGroupBets ?? [];
  const hasOpenGroup = activeGroup && activeGroup.status !== 'settled';

  const handleRevealAndSettle = async () => {
    if (!activeGroup || !snapshot) return;

    if (activeGroup.gameType === 'roulette') {
      const variant =
        (activeGroup.config?.rouletteVariant as RouletteVariant) ?? snapshot.config.rouletteVariant;
      const outcome = spinRoulette(variant);

      await backend.hostRevealGroupRound(
        verifiedPin,
        activeGroup.id,
        { rouletteVariant: variant },
        { pocket: outcome.pocket, color: outcome.color, variant },
      );

      setTimeout(async () => {
        try {
          const latest = await backend.getSnapshot();
          const roundBets = latest.activeGroupBets.filter(
            (b) => b.groupRoundId === activeGroup.id && !b.settled,
          );
          const settlements: GroupSettlementItem[] = roundBets.map((bet) => {
            const rBet: RouletteBet = {
              kind: (bet.betPayload.kind as RouletteBetKind) ?? 'red',
              value: bet.betPayload.value as string | undefined,
              amount: bet.wager,
            };
            const evalRes = evaluateRouletteBets([rBet], outcome);
            return {
              betId: bet.id,
              playerId: bet.playerId,
              wager: bet.wager,
              payout: evalRes.totalPayout,
              houseEdge: evalRes.houseEdge,
              outcomeSummary: { pocket: outcome.pocket, color: outcome.color, variant },
            };
          });
          await backend.hostSettleGroupRound(
            verifiedPin,
            activeGroup.id,
            { pocket: outcome.pocket, color: outcome.color, variant },
            settlements,
          );
          setActionMsg(`✓ 룰렛 단체전 정산 완료! 당첨 번호: ${outcome.pocket}`);
        } catch (err) {
          setActionMsg(`정산 오류: ${err instanceof Error ? err.message : '실패'}`);
        }
      }, 3400);
      return;
    }

    if (activeGroup.gameType === 'baccarat') {
      const hand = dealBaccaratHand();
      const handObj = hand as unknown as Record<string, unknown>;
      await backend.hostRevealGroupRound(verifiedPin, activeGroup.id, {}, handObj);

      setTimeout(async () => {
        try {
          const latest = await backend.getSnapshot();
          const roundBets = latest.activeGroupBets.filter(
            (b) => b.groupRoundId === activeGroup.id && !b.settled,
          );
          const settlements: GroupSettlementItem[] = roundBets.map((bet) => {
            const target = (bet.betPayload.target as BaccaratBetTarget) ?? 'banker';
            const res = evaluateBaccaratBet(target, bet.wager, hand);
            return {
              betId: bet.id,
              playerId: bet.playerId,
              wager: bet.wager,
              payout: res.payout,
              houseEdge: res.houseEdge,
              outcomeSummary: {
                winner: hand.winner,
                playerScore: hand.playerScore,
                bankerScore: hand.bankerScore,
              },
            };
          });
          await backend.hostSettleGroupRound(verifiedPin, activeGroup.id, handObj, settlements);
          setActionMsg(
            `✓ 바카라 단체전 정산 완료! (${hand.winner.toUpperCase()} · ${hand.playerScore} vs ${hand.bankerScore})`,
          );
        } catch (err) {
          setActionMsg(`정산 오류: ${err instanceof Error ? err.message : '실패'}`);
        }
      }, 2400);
      return;
    }

    if (activeGroup.gameType === 'sicbo') {
      const outcome = rollSicBo();
      const outcomeObj = outcome as unknown as Record<string, unknown>;
      await backend.hostRevealGroupRound(verifiedPin, activeGroup.id, {}, outcomeObj);

      setTimeout(async () => {
        try {
          const latest = await backend.getSnapshot();
          const roundBets = latest.activeGroupBets.filter(
            (b) => b.groupRoundId === activeGroup.id && !b.settled,
          );
          const settlements: GroupSettlementItem[] = roundBets.map((bet) => {
            const sBet: SicBoBet = {
              kind: (bet.betPayload.kind as SicBoBetKind) ?? 'big',
              value: bet.betPayload.value as number | undefined,
              amount: bet.wager,
            };
            const res = evaluateSicBoBets([sBet], outcome);
            return {
              betId: bet.id,
              playerId: bet.playerId,
              wager: bet.wager,
              payout: res.totalPayout,
              houseEdge: res.houseEdge,
              outcomeSummary: { dice: outcome.dice, sum: outcome.sum, isTriple: outcome.isTriple },
            };
          });
          await backend.hostSettleGroupRound(verifiedPin, activeGroup.id, outcomeObj, settlements);
          setActionMsg(`✓ 다이사이 단체전 정산 완료! [${outcome.dice.join(', ')}] 합 ${outcome.sum}`);
        } catch (err) {
          setActionMsg(`정산 오류: ${err instanceof Error ? err.message : '실패'}`);
        }
      }, 2200);
      return;
    }

    if (activeGroup.gameType === 'crash') {
      // Keep crashPoint private in Host memory during revealing so participants can't peek it!
      const crashPoint = generateCrashPoint();
      const durationMs = Math.max(450, Math.round(secondsForMultiplier(crashPoint) * 1000));
      const startedAtMs = Date.now();

      await backend.hostRevealGroupRound(verifiedPin, activeGroup.id, { startedAtMs }, null);

      if (crashTimerRef.current) clearTimeout(crashTimerRef.current);
      crashTimerRef.current = setTimeout(async () => {
        try {
          const latest = await backend.getSnapshot();
          const roundBets = latest.activeGroupBets.filter(
            (b) => b.groupRoundId === activeGroup.id && !b.settled,
          );
          const settlements: GroupSettlementItem[] = roundBets.map((bet) => {
            const res = evaluateCrashBet(bet.wager, crashPoint, bet.cashoutMultiplier ?? null);
            return {
              betId: bet.id,
              playerId: bet.playerId,
              wager: bet.wager,
              payout: res.payout,
              houseEdge: CRASH_HOUSE_EDGE,
              outcomeSummary: { crashPoint, cashoutMultiplier: bet.cashoutMultiplier ?? null },
            };
          });
          await backend.hostSettleGroupRound(
            verifiedPin,
            activeGroup.id,
            { crashPoint },
            settlements,
          );
          setActionMsg(`✓ 크래시 단체전 종료! 최종 크래시 지점: ${crashPoint.toFixed(2)}x`);
        } catch (err) {
          setActionMsg(`정산 오류: ${err instanceof Error ? err.message : '실패'}`);
        }
      }, durationMs);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-gold-500/20 bg-felt-950/90 px-5 py-3.5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="h-6 w-6 text-gold-400" />
            <div>
              <h1 className="font-display text-lg font-extrabold text-gold-200">
                GRAND FELT · HOST CONSOLE
              </h1>
              <p className="text-[11px] text-[#a79e8d]">
                모드: {snapshot?.mode === 'supabase' ? 'Supabase 온라인' : '로컬 멀티탭'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <Link
              to="/display"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gold-400/40 bg-gold-500/15 px-3 py-1.5 font-semibold text-gold-200 hover:bg-gold-500/25"
            >
              <Tv className="h-3.5 w-3.5" />
              전광판 열기
            </Link>
            <Link
              to="/"
              className="rounded-lg border border-gold-500/25 bg-felt-900 px-3 py-1.5 font-semibold text-[#e6dfd1] hover:bg-felt-800"
            >
              플레이어 화면
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 space-y-6">
        {actionMsg && (
          <div className="rounded-xl border border-gold-400/35 bg-gold-500/15 px-4 py-2.5 text-xs font-semibold text-gold-200">
            {actionMsg}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Group Round Controller */}
          <section className="gold-card rounded-2xl p-5 lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="h-5 w-5 text-gold-300" />
                <h2 className="text-base font-extrabold text-gold-200">단체 동시 베팅 라운드 제어 (4종)</h2>
              </div>
              {hasOpenGroup && activeGroup && (
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                  진행 중: {GAME_META[activeGroup.gameType].name} ({activeGroup.status})
                </span>
              )}
            </div>

            {!hasOpenGroup ? (
              <div className="space-y-3">
                <p className="text-xs text-[#bdb5a5]">
                  단체전을 열면 모든 참가자 기기(`/`)에 베팅 창이 나타나고, 대형 전광판(`/display`)에 라이브 무대가 열립니다.
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {GROUP_GAMES.map((gId) => (
                    <button
                      key={gId}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runHostAction(`${GAME_META[gId].name} 단체전 베팅 오픈`, async () => {
                          await backend.hostOpenGroupRound(verifiedPin, gId, {
                            rouletteVariant: snapshot?.config.rouletteVariant ?? 'european',
                          });
                        })
                      }
                      className="rounded-xl border border-gold-500/30 bg-felt-900/90 p-3.5 text-left transition hover:border-gold-400/60 hover:bg-felt-800 disabled:opacity-40"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{GAME_META[gId].name}</span>
                        <Play className="h-4 w-4 text-gold-300" />
                      </div>
                      <p className="mt-1 text-[11px] text-[#a79e8d]">{GAME_META[gId].tagline}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeGroup && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-gold-500/25 bg-felt-950/75 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-gold-300">
                        접수된 단체 베팅: {activeBets.length}건
                      </span>
                      <span className="font-mono text-[#cfc6b6]">
                        총 베팅 {activeBets.reduce((s, b) => s + b.wager, 0).toLocaleString()} 칩
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeBets.map((b) => (
                        <span
                          key={b.id}
                          className="rounded-full border border-gold-500/20 bg-felt-900 px-2.5 py-0.5 text-[11px] text-[#e5ded0]"
                        >
                          {b.playerNickname}: {String(b.betPayload.label ?? '')} ({b.wager.toLocaleString()})
                          {b.cashoutMultiplier ? ` [${b.cashoutMultiplier.toFixed(2)}x 탈출]` : ''}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {activeGroup.status === 'betting' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runHostAction('단체전 베팅 마감 완료', async () => {
                            await backend.hostLockGroupRound(verifiedPin, activeGroup.id);
                          })
                        }
                        className="flex-1 rounded-xl border border-amber-400/40 bg-amber-500/20 px-4 py-3 text-xs font-bold text-amber-200 hover:bg-amber-500/30"
                      >
                        1. 베팅 마감 (Lock)
                      </button>
                    )}

                    {(activeGroup.status === 'betting' || activeGroup.status === 'locked') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runHostAction(
                            `${GAME_META[activeGroup.gameType].name} 결과 공개 시작 (자동 정산)`,
                            handleRevealAndSettle,
                          )
                        }
                        className="flex-1 rounded-xl bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 px-4 py-3 text-xs font-extrabold text-felt-950 hover:brightness-110"
                      >
                        {activeGroup.gameType === 'crash'
                          ? '2. 크래시 로켓 발사!'
                          : '2. 추첨 & 결과 공개'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (crashTimerRef.current) clearTimeout(crashTimerRef.current);
                        runHostAction('단체전 취소 및 원금 환불 완료', async () => {
                          await backend.hostCancelGroupRound(verifiedPin, activeGroup.id);
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-950/40 px-3.5 py-3 text-xs font-semibold text-rose-200 hover:bg-rose-900/50"
                    >
                      <XCircle className="h-4 w-4" />
                      취소(환불)
                    </button>
                  </div>
                </div>
              )
            )}
          </section>

          {/* Config & Math Experiment Toggles */}
          <section className="gold-card rounded-2xl p-5 lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-gold-300" />
              <h2 className="text-base font-extrabold text-gold-200">수학 실험 규칙 &amp; 세션 설정</h2>
            </div>

            {snapshot && (
              <div className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <p className="font-semibold text-[#dcd4c4]">기본 룰렛 규칙 (하우스 엣지 비교)</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['european', 'american'] as RouletteVariant[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runHostAction(
                            `룰렛 기본 규칙을 ${v === 'european' ? '유럽식(0)' : '미국식(00)'}으로 변경`,
                            async () => {
                              await backend.hostUpdateConfig(verifiedPin, { rouletteVariant: v });
                            },
                          )
                        }
                        className={`rounded-xl border px-3 py-2.5 font-semibold transition ${
                          snapshot.config.rouletteVariant === v
                            ? 'border-gold-400 bg-gold-500/20 text-gold-200'
                            : 'border-gold-500/20 bg-felt-950/60 text-[#a79e8d] hover:text-white'
                        }`}
                      >
                        {v === 'european' ? '유럽식 (0 · 2.70%)' : '미국식 (00 · 5.26%)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="font-semibold text-[#dcd4c4]">
                    테이블 최대 베팅 한도 (마틴게일 실험용) · 현재{' '}
                    <span className="font-mono text-gold-300">
                      {snapshot.config.tableLimit.toLocaleString()}칩
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[500, 1000, 2000, 5000, 10000].map((limit) => (
                      <button
                        key={limit}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runHostAction(`테이블 한도 ${limit.toLocaleString()}칩 설정`, async () => {
                            await backend.hostUpdateConfig(verifiedPin, { tableLimit: limit });
                          })
                        }
                        className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs ${
                          snapshot.config.tableLimit === limit
                            ? 'border-gold-400 bg-gold-500/20 font-bold text-gold-200'
                            : 'border-gold-500/20 bg-felt-950/60 text-[#b7af9e]'
                        }`}
                      >
                        {limit.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-gold-500/15">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !window.confirm(
                          '새 부스/수업 세션을 시작할까요? 현재 리더보드와 그래프가 새로 시작됩니다.',
                        )
                      ) {
                        return;
                      }
                      runHostAction('새 세션 시작 완료', async () => {
                        await backend.hostResetSession(verifiedPin);
                      });
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-950/35 px-4 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-900/45"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    새 회차 세션 시작 (랭킹·통계 리셋)
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Player Management & Bankruptcy Revival */}
        <section className="gold-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-gold-300" />
              <h2 className="text-base font-extrabold text-gold-200">
                참가자 관리 &amp; 파산 부활(칩 지급)
              </h2>
            </div>
            <span className="text-xs text-[#a79e8d]">
              총 {snapshot?.players.length ?? 0}명 (지급분은 순수익 기준 원금에 합산됨)
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {(snapshot?.players ?? []).length === 0 ? (
              <p className="text-xs text-[#9c9484]">현재 세션에 입장한 참가자가 없습니다.</p>
            ) : (
              snapshot!.players.map((p) => {
                const net = p.balance - p.totalGranted;
                return (
                  <div
                    key={p.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                      p.isBankrupt
                        ? 'border-rose-400/50 bg-rose-950/30'
                        : 'border-gold-500/20 bg-felt-950/70'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Crown className="h-4 w-4 text-gold-400" />
                        <span className="text-sm font-bold text-white">{p.nickname}</span>
                        {p.isBankrupt && (
                          <span className="rounded bg-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                            파산 (부활 대기)
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-mono text-xs text-[#b5ad9c]">
                        보유 <strong className="text-gold-300">{p.balance.toLocaleString()}</strong> · 순수익{' '}
                        <span className={net >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                          {net >= 0 ? `+${net.toLocaleString()}` : net.toLocaleString()}
                        </span>{' '}
                        · {p.roundsPlayed}판
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runHostAction(`${p.nickname}님께 5,000칩 지급`, async () => {
                            await backend.hostGrantChips(verifiedPin, p.id, 5000);
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-gold-400/40 bg-gold-500/15 px-2.5 py-1.5 font-mono text-xs font-bold text-gold-200 hover:bg-gold-500/25"
                      >
                        <Coins className="h-3.5 w-3.5" />
                        +5K
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runHostAction(`${p.nickname}님께 10,000칩 지급`, async () => {
                            await backend.hostGrantChips(verifiedPin, p.id, 10000);
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1.5 font-mono text-xs font-bold text-emerald-200 hover:bg-emerald-500/30"
                      >
                        <Coins className="h-3.5 w-3.5" />
                        +10K {p.isBankrupt ? '부활' : ''}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>

      <LegalBanner compact />
    </div>
  );
};
