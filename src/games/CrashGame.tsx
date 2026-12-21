import { Flame, Rocket, TrendingUp } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { GameInfoHeader } from '../components/GameInfoHeader';
import { useCasino } from '../context/CasinoContext';
import { evaluateCrashBet, multiplierAtSeconds, secondsForMultiplier } from '../engine/crash';
import { detectMathToast } from '../engine/mathInsights';
import type { Settlement } from '../engine/solo';

type CrashPhase = 'idle' | 'flying' | 'cashing_out' | 'cashed_out' | 'crashed';

interface OptimisticLaunch {
  wager: number;
  auto: number | null;
  startedMs: number;
}

interface PendingCashout {
  mult: number;
  elapsedSec: number;
  claimedAtMs: number;
}

export const CrashGame: React.FC = () => {
  const { snapshot, currentPlayer, playSolo, getServerNow, pushToast } = useCasino();
  const [wager, setWager] = useState(500);
  const [autoCashout, setAutoCashout] = useState<string>('2.00');
  const [useAuto, setUseAuto] = useState(false);

  const flight = currentPlayer?.solo?.game === 'crash' ? currentPlayer.solo : null;
  const [launching, setLaunching] = useState<OptimisticLaunch | null>(null);
  const [cashingOut, setCashingOut] = useState<PendingCashout | null>(null);
  const [lastPhase, setPhase] = useState<CrashPhase>('idle');
  const phase: CrashPhase = cashingOut ? 'cashing_out' : flight || launching ? 'flying' : lastPhase;
  const [currentMult, setCurrentMult] = useState(1.0);
  const [crashPoint, setCrashPoint] = useState<number | null>(null);
  const [cashedAt, setCashedAt] = useState<number | null>(null);
  const [history, setHistory] = useState<Array<{ id: number; value: number }>>([]);
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'loss' } | null>(null);

  const historySeqRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const cashingOutRef = useRef(false);
  const settledFlightRef = useRef<number | null>(null);
  const currentPlayerIdRef = useRef<string | null>(currentPlayer?.id ?? null);
  currentPlayerIdRef.current = currentPlayer?.id ?? null;
  const activeFlightStartRef = useRef<number | null>(
    flight?.started ?? launching?.startedMs ?? null,
  );
  activeFlightStartRef.current = flight?.started ?? launching?.startedMs ?? null;
  const playSoloRef = useRef(playSolo);
  playSoloRef.current = playSolo;
  const getServerNowRef = useRef(getServerNow);
  getServerNowRef.current = getServerNow;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const prevWagerRef = useRef<number | undefined>(undefined);
  const prevLostRef = useRef<boolean>(false);

  const tableLimit = snapshot?.config.tableLimit ?? 2000;
  const balance = currentPlayer?.balance ?? 0;
  const maxAllowed = Math.min(balance, tableLimit);
  const effectiveWager = Math.min(wager, maxAllowed);

  const lastFrame = useRef<[number, number, CrashPhase]>([0, 1, 'idle']);
  const colors = useRef({ ink: '', red: '', jade: '' });

  const drawCurve = useCallback((elapsedSec: number, mult: number, status: CrashPhase) => {
    lastFrame.current = [elapsedSec, mult, status];
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Grid background
    ctx.strokeStyle = colors.current.ink;
    ctx.globalAlpha = 0.15;
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      const y = (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const maxSec = Math.max(8, elapsedSec * 1.15);
    const maxMult = Math.max(2.2, mult * 1.2);
    const padL = 24;
    const padB = 22;
    const padT = 20;
    const plotW = w - padL - 16;
    const plotH = h - padB - padT;

    const toX = (t: number) => padL + (t / maxSec) * plotW;
    const toY = (m: number) => h - padB - ((m - 1) / (maxMult - 1)) * plotH;

    const steps = 60;
    ctx.beginPath();
    ctx.moveTo(toX(0), h - padB);
    for (let i = 0; i <= steps; i++) {
      const t = (elapsedSec * i) / steps;
      const m = multiplierAtSeconds(t);
      ctx.lineTo(toX(t), toY(m));
    }
    ctx.lineTo(toX(elapsedSec), h - padB);
    ctx.closePath();
    ctx.fillStyle =
      status === 'cashed_out' || status === 'cashing_out'
        ? colors.current.jade
        : colors.current.red;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Stroke curve
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = (elapsedSec * i) / steps;
      const m = multiplierAtSeconds(t);
      if (i === 0) ctx.moveTo(toX(t), toY(m));
      else ctx.lineTo(toX(t), toY(m));
    }
    ctx.strokeStyle =
      status === 'crashed'
        ? colors.current.red
        : status === 'cashed_out' || status === 'cashing_out'
          ? colors.current.jade
          : colors.current.ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Tip dot
    ctx.beginPath();
    ctx.arc(toX(elapsedSec), toY(mult), 5.5, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
  }, []);

  React.useLayoutEffect(() => {
    const root = document.documentElement;
    const repaint = () => {
      const style = getComputedStyle(root);
      colors.current = {
        ink: style.getPropertyValue('--ink').trim(),
        red: style.getPropertyValue('--red').trim(),
        jade: style.getPropertyValue('--color-jade').trim(),
      };
      drawCurve(...lastFrame.current);
    };
    repaint();
    const observer = new MutationObserver(repaint);
    observer.observe(root, { attributeFilter: ['data-theme'] });
    return () => {
      observer.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [drawCurve]);

  const finalizeRound = useCallback(
    (
      betWager: number,
      cp: number,
      cashoutMult: number | null,
      finalPhase: 'cashed_out' | 'crashed',
    ) => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setPhase(finalPhase);
      setCrashPoint(cp);
      setCashedAt(cashoutMult);
      setHistory((prev) => [{ id: ++historySeqRef.current, value: cp }, ...prev].slice(0, 14));

      const res = evaluateCrashBet(betWager, cp, cashoutMult);
      if (res.won) {
        soundEngine.play(cashoutMult && cashoutMult >= 4 ? 'jackpot' : 'win');
        setBanner({
          text: `${cashoutMult?.toFixed(2)}x 캐시아웃 성공! +${res.netProfit.toLocaleString()} 칩 (실제 크래시 지점: ${cp.toFixed(2)}x)`,
          tone: 'win',
        });
      } else {
        soundEngine.play('crash');
        setBanner({
          text: `${cp.toFixed(2)}x에서 크래시! -${betWager.toLocaleString()} 칩`,
          tone: 'loss',
        });
      }

      pushToast(
        detectMathToast({
          gameType: 'crash',
          wager: betWager,
          prevWager: prevWagerRef.current,
          prevLost: prevLostRef.current,
          tableLimit,
          netProfit: res.netProfit,
          payout: res.payout,
          meta: { crashPoint: cp, cashedOutAt: cashoutMult ?? 0 },
        }),
      );

      prevWagerRef.current = betWager;
      prevLostRef.current = res.netProfit < 0;
    },
    [pushToast, tableLimit],
  );

  const settleFromResult = useCallback(
    (result: Settlement) => {
      const cp = Number(result.outcomeSummary.crashPoint);
      const rawCashout = result.outcomeSummary.cashedOutAt;
      const cashout = rawCashout != null ? Number(rawCashout) : null;
      const end: 'cashed_out' | 'crashed' = cashout ? 'cashed_out' : 'crashed';
      const displayMult = cashout ?? cp;
      setCurrentMult(displayMult);
      drawCurve(secondsForMultiplier(displayMult), displayMult, end);
      finalizeRound(result.wager, cp, cashout, end);
    },
    [drawCurve, finalizeRound],
  );

  const settleRef = useRef(settleFromResult);
  settleRef.current = settleFromResult;

  const flightStarted = flight?.started ?? null;
  const flightAuto = flight?.auto ?? null;
  const launchStartedMs = launching?.startedMs ?? null;

  // Live animation (optimistic on launch -> seamlessly synced to server flight.started) + smart tick polling
  useEffect(() => {
    if (cashingOut) {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const activeStartMs = flightStarted ?? launchStartedMs;
    if (activeStartMs === null) return;

    const maxSeconds = secondsForMultiplier(500);
    const animate = () => {
      const elapsed = Math.min(
        maxSeconds,
        Math.max(0, (getServerNowRef.current() - activeStartMs) / 1000),
      );
      const m = multiplierAtSeconds(elapsed);
      setCurrentMult(m);
      drawCurve(elapsed, m, 'flying');
      rafRef.current = requestAnimationFrame(animate);
    };
    animate();

    // Only poll server ticks once the flight is confirmed on the server
    if (flightStarted === null) {
      return () => {
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }

    const flightPlayerId = currentPlayerIdRef.current;
    let cancelled = false;
    let tickInFlight = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let autoTimer: ReturnType<typeof setTimeout> | null = null;

    const runTick = async () => {
      if (cancelled || cashingOutRef.current || tickInFlight) return;
      tickInFlight = true;
      try {
        const result = await playSoloRef.current({ kind: 'tick' });
        if (result) {
          // Realtime이나 어댑터 패치로 flight가 먼저 비워져 cleanup(cancelled=true)이
          // 실행됐더라도, 같은 참가자·동일 비행의 정산 결과는 유실하지 않고 1회 반영합니다.
          if (
            mountedRef.current &&
            !cashingOutRef.current &&
            currentPlayerIdRef.current === flightPlayerId &&
            (activeFlightStartRef.current === null ||
              activeFlightStartRef.current === flightStarted) &&
            settledFlightRef.current !== flightStarted
          ) {
            settledFlightRef.current = flightStarted;
            settleRef.current(result);
          }
          return;
        }
        if (cancelled || cashingOutRef.current) return;
      } catch {
        // Ignore transient background tick errors while flying
      } finally {
        tickInFlight = false;
      }
      if (!cancelled && !cashingOutRef.current) {
        pollTimer = setTimeout(runTick, 350);
      }
    };

    pollTimer = setTimeout(runTick, 350);

    // Trigger exact one-shot check right when synced clock hits auto-cashout target
    if (flightAuto !== null) {
      const targetMs = flightStarted + Math.round(secondsForMultiplier(flightAuto) * 1000);
      const delayMs = Math.max(20, targetMs - getServerNowRef.current() + 20);
      autoTimer = setTimeout(runTick, delayMs);
    }

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
      if (autoTimer) clearTimeout(autoTimer);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [flightStarted, flightAuto, launchStartedMs, cashingOut, drawCurve]);

  const handleLaunch = async () => {
    if (
      launching ||
      flight ||
      cashingOut ||
      effectiveWager <= 0 ||
      !currentPlayer ||
      currentPlayer.isBankrupt
    ) {
      return;
    }

    const betWager = effectiveWager;
    const autoTarget = useAuto ? Math.max(1.05, Number(autoCashout) || 2) : null;
    const optimisticStart = getServerNow();

    setBanner(null);
    setPhase('idle');
    setCurrentMult(1);
    setCrashPoint(null);
    setCashedAt(null);
    setLaunching({ wager: betWager, auto: autoTarget, startedMs: optimisticStart });
    soundEngine.play('spin');

    try {
      const result = await playSolo({
        kind: 'crash',
        wager: betWager,
        auto: autoTarget,
      });
      setLaunching(null);
      if (result) {
        settleFromResult(result);
      }
    } catch (err) {
      setLaunching(null);
      setCurrentMult(1);
      drawCurve(0, 1, 'idle');
      setBanner({
        text: err instanceof Error ? err.message : String(err),
        tone: 'loss',
      });
    }
  };

  const handleCashout = async () => {
    if (!flight || cashingOutRef.current) return;

    cashingOutRef.current = true;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const claimedAtMs = getServerNow();
    const elapsedSec = Math.max(0, (claimedAtMs - flight.started) / 1000);
    const frozenMult = Math.max(1.01, multiplierAtSeconds(elapsedSec));

    setCashingOut({ mult: frozenMult, elapsedSec, claimedAtMs });
    setCurrentMult(frozenMult);
    drawCurve(elapsedSec, frozenMult, 'cashing_out');
    soundEngine.play('chip');

    const flightStarted = flight.started;
    try {
      const result = await playSolo({ kind: 'cashout', claimedAt: claimedAtMs });
      cashingOutRef.current = false;
      setCashingOut(null);
      if (result && settledFlightRef.current !== flightStarted) {
        settledFlightRef.current = flightStarted;
        settleFromResult(result);
      }
    } catch (err) {
      cashingOutRef.current = false;
      setCashingOut(null);
      setBanner({
        text: err instanceof Error ? err.message : String(err),
        tone: 'loss',
      });
    }
  };

  const activeWager = flight?.wager ?? launching?.wager ?? effectiveWager;
  const activeAuto = flight
    ? flight.auto
    : launching
      ? launching.auto
      : useAuto
        ? Number(autoCashout) || 2
        : null;
  const parsedAuto = Math.max(1.05, Number(activeAuto ?? autoCashout) || 2);
  const autoPreviewReturn = Math.floor(activeWager * parsedAuto);
  const isFlightActive = phase === 'flying' || phase === 'cashing_out';

  return (
    <div className="game crash">
      <GameInfoHeader gameType="crash" />

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Live Crash Graph */}
        <div className="playfield rounded-sm p-5 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">CRASH · 크래시</h2>
              <p className="text-[11px] text-ink">
                그래프가 터지기 전에 멈추기(캐시아웃)를 누르면 현재 배율만큼 획득!
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {history.length > 0 && (
                <span className="text-[10px] font-semibold text-ink/75">최근 폭발:</span>
              )}
              {history.slice(0, 6).map(({ id, value: h }) => (
                <span
                  key={id}
                  className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                    h < 1.5
                      ? 'bg-rose-500/20 text-vermilion'
                      : h < 3
                        ? 'bg-vermilion/20 text-ink'
                        : 'bg-emerald-500/20 text-jade'
                  }`}
                >
                  {h.toFixed(2)}x
                </span>
              ))}
            </div>
          </div>

          <div className="relative overflow-hidden rounded-sm border border-ink/25 bg-paper/90">
            <canvas
              ref={canvasRef}
              width={560}
              height={240}
              className="w-full h-56 sm:h-64 block"
            />

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <p
                className={`font-mono text-5xl sm:text-6xl font-extrabold tabular-nums ${
                  phase === 'crashed'
                    ? 'text-vermilion'
                    : phase === 'cashed_out' || phase === 'cashing_out'
                      ? 'text-jade'
                      : 'text-ink'
                }`}
              >
                {currentMult.toFixed(2)}x
              </p>
              {phase === 'cashing_out' && cashingOut && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-extrabold text-jade">
                  {cashingOut.mult.toFixed(2)}x 캐시아웃 확정 중...
                </span>
              )}
              {phase === 'crashed' && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-500/25 px-3 py-0.5 text-xs font-extrabold text-vermilion">
                  <Flame className="h-3.5 w-3.5" />
                  CRASHED!
                </span>
              )}
              {phase === 'cashed_out' && cashedAt && (
                <span className="mt-1 rounded-full bg-emerald-500/25 px-3 py-0.5 text-xs font-extrabold text-jade">
                  {cashedAt.toFixed(2)}x 탈출 성공 (크래시 {crashPoint?.toFixed(2)}x)
                </span>
              )}
            </div>
          </div>

          {banner && (
            <div
              className={`rounded-sm border px-4 py-2.5 text-center text-xs font-bold ${
                banner.tone === 'win'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-jade'
                  : 'border-rose-400/35 bg-rose-500/15 text-vermilion'
              }`}
            >
              {banner.text}
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="print-panel rounded-sm p-5 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <ChipSelector
              value={activeWager}
              onChange={setWager}
              maxAllowed={maxAllowed}
              disabled={isFlightActive}
            />

            <div className="rounded-sm border border-ink/20 bg-paper/70 p-3.5 space-y-2.5">
              <label className="flex items-center justify-between text-xs font-semibold text-ink">
                <span>자동 멈추기 (자동 캐시아웃)</span>
                <input
                  type="checkbox"
                  checked={
                    flight ? flight.auto !== null : launching ? launching.auto !== null : useAuto
                  }
                  disabled={isFlightActive}
                  onChange={(e) => setUseAuto(e.target.checked)}
                  className="h-4 w-4 accent-vermilion"
                />
              </label>
              <p className="text-[11px] text-ink/80">
                켜 두면 목표 배율에 닿는 순간 자동으로 멈춰 수익을 챙깁니다.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  min="1.05"
                  max="100"
                  disabled={!useAuto || isFlightActive}
                  value={flight?.auto ?? launching?.auto ?? autoCashout}
                  onChange={(e) => setAutoCashout(e.target.value)}
                  className="w-full rounded-sm border border-ink/30 bg-paper px-3 py-2 font-mono text-sm text-ink outline-none disabled:opacity-40"
                />
                <span className="font-mono text-xs text-ink">배</span>
              </div>
              <div className="flex gap-1.5">
                {['1.50', '2.00', '3.00', '5.00'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isFlightActive}
                    onClick={() => {
                      setUseAuto(true);
                      setAutoCashout(preset);
                    }}
                    className="flex-1 rounded-md border border-ink/25 bg-paper py-1 font-mono text-[11px] text-ink hover:bg-paper"
                  >
                    {preset}배
                  </button>
                ))}
              </div>
              {(flight ? flight.auto !== null : launching ? launching.auto !== null : useAuto) && (
                <p className="text-[11px] font-semibold text-jade">
                  목표 도달 시 예상 수령:{' '}
                  <span className="font-mono">{autoPreviewReturn.toLocaleString()} 칩</span>
                </p>
              )}
            </div>
          </div>

          {isFlightActive ? (
            <button
              type="button"
              disabled={!flight || !!cashingOut}
              onClick={handleCashout}
              className="w-full inline-flex items-center justify-center gap-2 rounded-sm press py-4 text-base font-extrabold text-paper hover:brightness-110 disabled:opacity-65"
            >
              <TrendingUp className="h-5 w-5" />
              {cashingOut
                ? `${cashingOut.mult.toFixed(2)}x 캐시아웃 확정 중...`
                : !flight
                  ? '발사 연결 중...'
                  : `지금 멈추기 · 캐시아웃! (${Math.floor(activeWager * currentMult).toLocaleString()} 칩 수령)`}
            </button>
          ) : (
            <button
              type="button"
              disabled={effectiveWager <= 0 || !currentPlayer || currentPlayer.isBankrupt}
              onClick={handleLaunch}
              className="w-full inline-flex items-center justify-center gap-2 rounded-sm press py-4 text-sm font-extrabold text-paper hover:brightness-110 disabled:opacity-45"
            >
              <Rocket className="h-4 w-4" />
              발사 시작 ({effectiveWager.toLocaleString()} 칩)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
