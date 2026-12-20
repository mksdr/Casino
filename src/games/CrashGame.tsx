import React, { useEffect, useRef, useState } from 'react';
import { Flame, Rocket, TrendingUp } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { MathInsightPanel } from '../components/MathInsightPanel';
import { useCasino } from '../context/CasinoContext';
import {
  CRASH_HOUSE_EDGE,
  evaluateCrashBet,
  generateCrashPoint,
  multiplierAtSeconds,
} from '../engine/crash';
import { detectMathToast } from '../engine/mathInsights';

type CrashPhase = 'idle' | 'flying' | 'cashed_out' | 'crashed';

export const CrashGame: React.FC = () => {
  const { snapshot, currentPlayer, recordSoloRound, pushToast } = useCasino();
  const [wager, setWager] = useState(500);
  const [autoCashout, setAutoCashout] = useState<string>('2.00');
  const [useAuto, setUseAuto] = useState(false);

  const [phase, setPhase] = useState<CrashPhase>('idle');
  const [currentMult, setCurrentMult] = useState(1.0);
  const [crashPoint, setCrashPoint] = useState<number | null>(null);
  const [cashedAt, setCashedAt] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'loss' } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const flightRef = useRef<{
    startTime: number;
    crashPoint: number;
    wager: number;
    autoTarget: number | null;
    settled: boolean;
  } | null>(null);

  const prevWagerRef = useRef<number | undefined>(undefined);
  const prevLostRef = useRef<boolean>(false);

  const tableLimit = snapshot?.config.tableLimit ?? 2000;
  const balance = currentPlayer?.balance ?? 0;
  const maxAllowed = Math.min(balance, tableLimit);
  const effectiveWager = Math.min(wager, maxAllowed);

  const drawCurve = (elapsedSec: number, mult: number, status: CrashPhase) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Grid background
    ctx.strokeStyle = 'rgba(212,175,55,0.12)';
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

    // Gradient fill under curve
    const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
    if (status === 'crashed') {
      grad.addColorStop(0, 'rgba(244,63,94,0.38)');
      grad.addColorStop(1, 'rgba(244,63,94,0.02)');
    } else if (status === 'cashed_out') {
      grad.addColorStop(0, 'rgba(52,211,153,0.42)');
      grad.addColorStop(1, 'rgba(52,211,153,0.02)');
    } else {
      grad.addColorStop(0, 'rgba(242,213,131,0.4)');
      grad.addColorStop(1, 'rgba(242,213,131,0.02)');
    }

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
    ctx.fillStyle = grad;
    ctx.fill();

    // Stroke curve
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = (elapsedSec * i) / steps;
      const m = multiplierAtSeconds(t);
      if (i === 0) ctx.moveTo(toX(t), toY(m));
      else ctx.lineTo(toX(t), toY(m));
    }
    ctx.strokeStyle =
      status === 'crashed' ? '#fb7185' : status === 'cashed_out' ? '#34d399' : '#f2d583';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Tip dot
    ctx.beginPath();
    ctx.arc(toX(elapsedSec), toY(mult), 5.5, 0, Math.PI * 2);
    ctx.fillStyle = status === 'crashed' ? '#f43f5e' : '#fff5d6';
    ctx.fill();
  };

  useEffect(() => {
    drawCurve(0, 1.0, 'idle');
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const finalizeRound = async (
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
    setHistory((prev) => [cp, ...prev].slice(0, 14));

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

    try {
      await recordSoloRound({
        gameType: 'crash',
        wager: betWager,
        payout: res.payout,
        houseEdge: CRASH_HOUSE_EDGE,
        outcomeSummary: { crashPoint: cp, cashedOutAt: cashoutMult },
      });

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
    } catch {
      // handled silently
    }
  };

  const handleLaunch = () => {
    if (phase === 'flying' || !currentPlayer || currentPlayer.isBankrupt || effectiveWager <= 0) {
      return;
    }

    const cp = generateCrashPoint();
    const parsedAuto = useAuto ? Math.max(1.05, parseFloat(autoCashout) || 2.0) : null;
    const betWager = effectiveWager;

    setBanner(null);
    setCrashPoint(null);
    setCashedAt(null);
    setCurrentMult(1.0);
    setPhase('flying');
    soundEngine.play('spin');

    if (cp <= 1.0) {
      // Instant 1.00x crash (3% house edge demonstration!)
      drawCurve(0.05, 1.0, 'crashed');
      finalizeRound(betWager, 1.0, null, 'crashed');
      return;
    }

    const startTime = performance.now();
    flightRef.current = {
      startTime,
      crashPoint: cp,
      wager: betWager,
      autoTarget: parsedAuto,
      settled: false,
    };

    const tick = (now: number) => {
      const f = flightRef.current;
      if (!f || f.settled) return;

      const elapsed = (now - f.startTime) / 1000;
      const mult = multiplierAtSeconds(elapsed);

      if (f.autoTarget && mult >= f.autoTarget && f.autoTarget <= f.crashPoint) {
        f.settled = true;
        setCurrentMult(f.autoTarget);
        drawCurve(elapsed, f.autoTarget, 'cashed_out');
        finalizeRound(f.wager, f.crashPoint, f.autoTarget, 'cashed_out');
        return;
      }

      if (mult >= f.crashPoint) {
        f.settled = true;
        setCurrentMult(f.crashPoint);
        drawCurve(elapsed, f.crashPoint, 'crashed');
        finalizeRound(f.wager, f.crashPoint, null, 'crashed');
        return;
      }

      setCurrentMult(mult);
      drawCurve(elapsed, mult, 'flying');
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const handleCashout = () => {
    const f = flightRef.current;
    if (!f || f.settled || phase !== 'flying') return;
    const elapsed = (performance.now() - f.startTime) / 1000;
    const mult = Math.max(1.01, Math.min(f.crashPoint, multiplierAtSeconds(elapsed)));
    f.settled = true;
    setCurrentMult(mult);
    drawCurve(elapsed, mult, 'cashed_out');
    finalizeRound(f.wager, f.crashPoint, mult, 'cashed_out');
  };

  return (
    <div className="space-y-4">
      <MathInsightPanel gameType="crash" />

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Live Crash Graph */}
        <div className="felt-table rounded-2xl p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-gold-300">CRASH MULTIPLIER</h2>
              <p className="text-[11px] text-[#bdb5a5]">터지기 전에 캐시아웃 버튼을 누르세요!</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {history.slice(0, 6).map((h, i) => (
                <span
                  key={i}
                  className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                    h < 1.5
                      ? 'bg-rose-500/20 text-rose-300'
                      : h < 3
                        ? 'bg-gold-500/20 text-gold-200'
                        : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {h.toFixed(2)}x
                </span>
              ))}
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-gold-500/25 bg-felt-950/90">
            <canvas ref={canvasRef} width={560} height={240} className="w-full h-56 sm:h-64 block" />

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <p
                className={`font-mono text-5xl sm:text-6xl font-extrabold tabular-nums drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] ${
                  phase === 'crashed'
                    ? 'text-rose-400'
                    : phase === 'cashed_out'
                      ? 'text-emerald-300'
                      : 'text-gold-200'
                }`}
              >
                {currentMult.toFixed(2)}x
              </p>
              {phase === 'crashed' && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-500/25 px-3 py-0.5 text-xs font-extrabold text-rose-200">
                  <Flame className="h-3.5 w-3.5" />
                  CRASHED!
                </span>
              )}
              {phase === 'cashed_out' && cashedAt && (
                <span className="mt-1 rounded-full bg-emerald-500/25 px-3 py-0.5 text-xs font-extrabold text-emerald-200">
                  {cashedAt.toFixed(2)}x 탈출 성공 (크래시 {crashPoint?.toFixed(2)}x)
                </span>
              )}
            </div>
          </div>

          {banner && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-center text-xs font-bold ${
                banner.tone === 'win'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-400/35 bg-rose-500/15 text-rose-200'
              }`}
            >
              {banner.text}
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="gold-card rounded-2xl p-5 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <ChipSelector
              value={effectiveWager}
              onChange={setWager}
              maxAllowed={maxAllowed}
              disabled={phase === 'flying'}
            />

            <div className="rounded-xl border border-gold-500/20 bg-felt-950/70 p-3.5 space-y-2.5">
              <label className="flex items-center justify-between text-xs font-semibold text-gold-200">
                <span>자동 캐시아웃 목표 배율</span>
                <input
                  type="checkbox"
                  checked={useAuto}
                  disabled={phase === 'flying'}
                  onChange={(e) => setUseAuto(e.target.checked)}
                  className="h-4 w-4 accent-gold-400"
                />
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  min="1.05"
                  max="100"
                  disabled={!useAuto || phase === 'flying'}
                  value={autoCashout}
                  onChange={(e) => setAutoCashout(e.target.value)}
                  className="w-full rounded-lg border border-gold-500/30 bg-felt-900 px-3 py-2 font-mono text-sm text-white outline-none disabled:opacity-40"
                />
                <span className="font-mono text-xs text-gold-300">배</span>
              </div>
              <div className="flex gap-1.5">
                {['1.50', '2.00', '3.00', '5.00'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={phase === 'flying'}
                    onClick={() => {
                      setUseAuto(true);
                      setAutoCashout(preset);
                    }}
                    className="flex-1 rounded-md border border-gold-500/25 bg-felt-900 py-1 font-mono text-[11px] text-gold-200 hover:bg-felt-800"
                  >
                    {preset}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {phase === 'flying' ? (
            <button
              type="button"
              onClick={handleCashout}
              className="w-full animate-pulse-gold inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 via-emerald-400 to-emerald-500 py-4 text-base font-extrabold text-felt-950 shadow-xl hover:brightness-110"
            >
              <TrendingUp className="h-5 w-5" />
              지금 캐시아웃! ({Math.floor((flightRef.current?.wager ?? effectiveWager) * currentMult).toLocaleString()} 칩)
            </button>
          ) : (
            <button
              type="button"
              disabled={effectiveWager <= 0 || !currentPlayer || currentPlayer.isBankrupt}
              onClick={handleLaunch}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 py-4 text-sm font-extrabold text-felt-950 shadow-lg hover:brightness-110 disabled:opacity-45"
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
