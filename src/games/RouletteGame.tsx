import { ArrowRight, RotateCcw, Trash2 } from 'lucide-react';
import type React from 'react';
import { useMemo, useRef, useState } from 'react';
import type { RouletteVariant } from '../adapters/types';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { GameInfoHeader } from '../components/GameInfoHeader';
import { RouletteWheel } from '../components/RouletteWheel';
import { useCasino, useRoundAnimation } from '../context/CasinoContext';
import { summarizeRoulettePayout } from '../engine/beginnerHints';
import { detectMathToast } from '../engine/mathInsights';
import {
  evaluateRouletteBets,
  formatRouletteBetLabel,
  getPocketColor,
  type RouletteBet,
  type RouletteBetKind,
  type RouletteColor,
  type RoulettePocket,
  type spinRoulette,
} from '../engine/roulette';

const OUTSIDE_BETS: Array<{ kind: RouletteBetKind; label: string; odds: string; tone?: string }> = [
  {
    kind: 'red',
    label: '빨강 (RED)',
    odds: '2배 (1:1)',
    tone: 'bg-rose-800/80 border-rose-400/40 hover:bg-rose-700/85',
  },
  {
    kind: 'black',
    label: '검정 (BLACK)',
    odds: '2배 (1:1)',
    tone: 'bg-zinc-900/90 border-zinc-500/40 hover:bg-zinc-800',
  },
  { kind: 'even', label: '짝수 (EVEN)', odds: '2배 (1:1)' },
  { kind: 'odd', label: '홀수 (ODD)', odds: '2배 (1:1)' },
  { kind: 'low', label: '1 ~ 18 (작은 수)', odds: '2배 (1:1)' },
  { kind: 'high', label: '19 ~ 36 (큰 수)', odds: '2배 (1:1)' },
  { kind: 'dozen1', label: '1~12 (첫 묶음)', odds: '3배 (2:1)' },
  { kind: 'dozen2', label: '13~24 (둘째 묶음)', odds: '3배 (2:1)' },
  { kind: 'dozen3', label: '25~36 (셋째 묶음)', odds: '3배 (2:1)' },
];

export const RouletteGame: React.FC = () => {
  const { snapshot, currentPlayer, playSolo, pushToast } = useCasino();
  const [localVariant, setLocalVariant] = useState<RouletteVariant | null>(null);
  const [chipAmount, setChipAmount] = useState(500);
  const [bets, setBets] = useState<RouletteBet[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [lastPocket, setLastPocket] = useState<RoulettePocket | null>(null);
  const [history, setHistory] = useState<
    Array<{ id: number; pocket: RoulettePocket; color: RouletteColor }>
  >([]);
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'loss' | 'neutral' } | null>(
    null,
  );
  const [showNumbers, setShowNumbers] = useState(true);

  const historySeqRef = useRef(0);
  const prevWagerRef = useRef<number | undefined>(undefined);
  const prevLostRef = useRef<boolean>(false);

  const variant: RouletteVariant = localVariant ?? snapshot?.config.rouletteVariant ?? 'european';
  const tableLimit = snapshot?.config.tableLimit ?? 2000;
  const balance = currentPlayer?.balance ?? 0;

  const totalBetAmount = useMemo(() => bets.reduce((s, b) => s + b.amount, 0), [bets]);
  const maxRemainingBet = Math.max(0, Math.min(balance, tableLimit) - totalBetAmount);
  const payoutPreview = useMemo(() => summarizeRoulettePayout(bets), [bets]);

  const addBet = (kind: RouletteBetKind, value?: RoulettePocket) => {
    if (spinning || !currentPlayer || currentPlayer.isBankrupt) return;
    const addAmt = Math.min(chipAmount, maxRemainingBet);
    if (addAmt <= 0) return;

    soundEngine.play('chip');
    setBets((prev) => {
      const idx = prev.findIndex((b) => b.kind === kind && b.value === value);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], amount: next[idx].amount + addAmt };
        return next;
      }
      return [...prev, { kind, value, amount: addAmt }];
    });
  };

  const clearBets = () => {
    if (spinning) return;
    setBets([]);
  };

  const handleSpin = async () => {
    if (spinning || !currentPlayer || currentPlayer.isBankrupt || bets.length === 0) return;
    if (totalBetAmount > balance || totalBetAmount > tableLimit) return;

    const activeBets = [...bets];
    try {
      setLastPocket(null);
      setSpinning(true);
      const outcome = (await playSolo({ kind: 'roulette', bets: activeBets, variant }))!
        .outcomeSummary as unknown as ReturnType<typeof spinRoulette>;
      const resolution = evaluateRouletteBets(activeBets, outcome);

      setBanner(null);
      setLastPocket(outcome.pocket);
      soundEngine.play('spin');

      await new Promise((resolve) => setTimeout(resolve, 3250));

      const nextHistory = [
        { id: ++historySeqRef.current, pocket: outcome.pocket, color: outcome.color },
        ...history,
      ].slice(0, 14);
      setHistory(nextHistory);

      // Count consecutive red/black streak
      let streak = 0;
      if (outcome.color !== 'green') {
        for (const h of nextHistory) {
          if (h.color === outcome.color) streak += 1;
          else break;
        }
      }

      if (resolution.netProfit > 0) {
        soundEngine.play(resolution.netProfit >= resolution.totalWager * 5 ? 'jackpot' : 'win');
        setBanner({
          text: `결과 ${outcome.pocket} (${outcome.color === 'red' ? '빨강' : outcome.color === 'black' ? '검정' : '초록'}) · +${resolution.netProfit.toLocaleString()} 칩 획득!`,
          tone: 'win',
        });
      } else if (resolution.netProfit === 0) {
        setBanner({
          text: `결과 ${outcome.pocket} · 본전 회수 (0 칩)`,
          tone: 'neutral',
        });
      } else {
        soundEngine.play('loss');
        setBanner({
          text: `결과 ${outcome.pocket} (${outcome.color === 'red' ? '빨강' : outcome.color === 'black' ? '검정' : '초록'}) · ${resolution.netProfit.toLocaleString()} 칩`,
          tone: 'loss',
        });
      }

      const toast = detectMathToast({
        gameType: 'roulette',
        wager: resolution.totalWager,
        prevWager: prevWagerRef.current,
        prevLost: prevLostRef.current,
        tableLimit,
        netProfit: resolution.netProfit,
        payout: resolution.totalPayout,
        meta: {
          colorStreak: streak,
          streakColor: outcome.color,
          hitZero: outcome.color === 'green',
        },
      });
      pushToast(toast);

      prevWagerRef.current = resolution.totalWager;
      prevLostRef.current = resolution.netProfit < 0;
      setBets([]);
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : '정산 중 오류가 발생했습니다.',
        tone: 'loss',
      });
    } finally {
      setSpinning(false);
    }
  };

  const numberList = useMemo(() => {
    const nums: RoulettePocket[] = variant === 'american' ? ['0', '00'] : ['0'];
    for (let i = 1; i <= 36; i++) nums.push(String(i));
    return nums;
  }, [variant]);

  useRoundAnimation(spinning);

  return (
    <div className="game roulette">
      <GameInfoHeader gameType="roulette" rouletteVariant={variant} />

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Wheel & History */}
        <div className="playfield rounded-sm p-5 lg:col-span-5 flex flex-col items-center justify-between gap-4">
          <div className="flex w-full items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">ROULETTE · 룰렛</h2>
              <p className="text-[11px] text-ink">
                {variant === 'european'
                  ? '유럽식 37칸 (초록 0 한 칸 · 카지노 유리 2.70%)'
                  : '미국식 38칸 (초록 0·00 두 칸 · 카지노 유리 5.26%)'}
              </p>
            </div>
            <div className="inline-flex rounded-sm border border-ink/30 bg-paper/80 p-0.5 text-[11px]">
              <button
                type="button"
                disabled={spinning}
                onClick={() => {
                  setLocalVariant('european');
                  setBets(bets.filter((b) => b.value !== '00'));
                }}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  variant === 'european'
                    ? 'bg-vermilion/25 text-ink'
                    : 'text-ink hover:text-vermilion'
                }`}
              >
                유럽식 (0)
              </button>
              <button
                type="button"
                disabled={spinning}
                onClick={() => setLocalVariant('american')}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  variant === 'american'
                    ? 'bg-vermilion/25 text-ink'
                    : 'text-ink hover:text-vermilion'
                }`}
              >
                미국식 (00)
              </button>
            </div>
          </div>

          <RouletteWheel
            variant={variant}
            targetPocket={lastPocket}
            spinning={spinning}
            size={250}
          />

          {banner && (
            <div
              className={`w-full rounded-sm border px-3.5 py-2.5 text-center text-xs font-bold ${
                banner.tone === 'win'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-jade'
                  : banner.tone === 'loss'
                    ? 'border-rose-400/35 bg-rose-500/15 text-vermilion'
                    : 'border-ink/30 bg-vermilion/15 text-ink'
              }`}
            >
              {banner.text}
            </div>
          )}

          {/* Recent pockets */}
          <div className="w-full space-y-1.5">
            <p className="text-[11px] text-ink">최근 결과</p>
            <div className="pocket-history flex flex-wrap gap-1.5 min-h-[28px]">
              {history.length === 0 ? (
                <span className="text-xs text-ink">아직 스핀 기록이 없습니다.</span>
              ) : (
                history.map((h, idx) => (
                  <span
                    key={h.id}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-mono text-[11px] font-bold text-paper shadow ${
                      h.color === 'green'
                        ? 'bg-emerald-600 ring-1 ring-emerald-300/60'
                        : h.color === 'red'
                          ? 'bg-rose-700'
                          : 'bg-zinc-900 ring-1 ring-white/20'
                    } ${idx === 0 ? 'ring-2 ring-vermilion scale-105' : 'opacity-80'}`}
                  >
                    {h.pocket}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Betting board */}
        <div className="print-panel rounded-sm p-5 lg:col-span-7 space-y-4">
          <ChipSelector
            value={chipAmount}
            onChange={setChipAmount}
            maxAllowed={Math.min(balance, tableLimit)}
            disabled={spinning}
            label="칩 선택"
          />

          {/* Outside Bets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-ink">
                기본 베팅 · 색/홀짝/구간{' '}
                <span className="font-normal text-[11px] text-ink/75">
                  (초록 {variant === 'american' ? '0·00' : '0'} 나오면 패배)
                </span>
              </p>
              <button
                type="button"
                onClick={() => setShowNumbers((v) => !v)}
                className="shrink-0 text-xs text-ink underline-offset-2 hover:underline"
              >
                {showNumbers ? '단일 숫자판 접기' : '단일 숫자 (36배) 펼치기'}
              </button>
            </div>
            <div className="outside grid grid-cols-2 gap-2 sm:grid-cols-3">
              {OUTSIDE_BETS.map((opt) => {
                const placed = bets.find((b) => b.kind === opt.kind);
                return (
                  <button
                    key={opt.kind}
                    type="button"
                    disabled={spinning || maxRemainingBet <= 0}
                    onClick={() => addBet(opt.kind)}
                    className={`relative rounded-sm border px-3 py-3 text-left transition ${
                      opt.tone ?? 'border-ink/25 bg-paper/70 hover:bg-paper/80'
                    } ${placed ? 'ring-2 ring-vermilion' : ''} disabled:opacity-45`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-ink">{opt.label}</span>
                      <span className="font-mono text-[11px] text-ink">{opt.odds}</span>
                    </div>
                    {placed && (
                      <div className="bet-mark mt-1 inline-flex rounded-full bg-vermilion px-2 py-0.5 font-mono text-[10px] font-extrabold text-paper">
                        {placed.amount.toLocaleString()}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Straight number grid (collapsible for mobile friendliness) */}
          {showNumbers && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-ink">
                단일 숫자 맞히기 · <span className="font-mono">36배 수령 (35:1)</span>
              </p>
              <div
                data-variant={variant}
                className="numbers grid grid-cols-6 gap-1.5 sm:grid-cols-9"
              >
                {numberList.map((num) => {
                  const color = getPocketColor(num);
                  const placed = bets.find((b) => b.kind === 'straight' && b.value === num);
                  return (
                    <button
                      key={num}
                      type="button"
                      disabled={spinning || maxRemainingBet <= 0}
                      onClick={() => addBet('straight', num)}
                      className={`relative flex flex-col items-center justify-center rounded-sm border py-2 font-mono text-xs font-bold text-paper transition ${
                        color === 'green'
                          ? 'border-emerald-400/50 bg-emerald-700/85 hover:bg-emerald-600'
                          : color === 'red'
                            ? 'border-rose-400/40 bg-rose-800/80 hover:bg-rose-700'
                            : 'border-zinc-500/40 bg-zinc-900/90 hover:bg-zinc-800'
                      } ${placed ? 'ring-2 ring-vermilion' : ''} disabled:opacity-40`}
                    >
                      <span>{num}</span>
                      {placed && (
                        <span className="mt-0.5 text-[9px] font-extrabold text-ink">
                          {placed.amount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bet slip & Spin CTA */}
          <div className="rounded-sm border border-ink/20 bg-paper/75 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {bets.length === 0 ? (
                  <span className="text-ink">
                    위에서 원하는 칸을 눌러 칩을 올려놓으세요 (여러 칸 선택 가능).
                  </span>
                ) : (
                  bets.map((b, i) => (
                    <span
                      key={`${b.kind}-${b.value ?? i}`}
                      className="rounded-full border border-ink/30 bg-paper px-2.5 py-0.5 font-mono text-[11px] text-ink"
                    >
                      {formatRouletteBetLabel(b)}: {b.amount.toLocaleString()}
                    </span>
                  ))
                )}
              </div>
              <span className="font-mono text-sm font-bold text-ink tabular-nums">
                합계 {totalBetAmount.toLocaleString()} /{' '}
                {Math.min(balance, tableLimit).toLocaleString()}
              </span>
            </div>
            {payoutPreview && (
              <p className="text-[11px] text-jade font-semibold">
                적중 시 칸당 예상 수령액:{' '}
                <span className="font-mono">
                  {payoutPreview.minReturn === payoutPreview.maxReturn
                    ? `${payoutPreview.maxReturn.toLocaleString()} 칩`
                    : `${payoutPreview.minReturn.toLocaleString()} ~ ${payoutPreview.maxReturn.toLocaleString()} 칩`}
                </span>{' '}
                (원금 포함)
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={spinning || bets.length === 0}
                onClick={clearBets}
                className="inline-flex items-center gap-1.5 rounded-sm border border-ink/25 bg-paper/80 px-3.5 py-3 text-xs font-semibold text-ink hover:bg-paper disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" />
                초기화
              </button>
              <button
                type="button"
                disabled={
                  spinning || bets.length === 0 || !currentPlayer || currentPlayer.isBankrupt
                }
                onClick={handleSpin}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-sm press px-5 py-3 text-sm font-extrabold text-paper  transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {spinning ? (
                  <>
                    <RotateCcw className="h-4 w-4 animate-spin" />휠 회전 중...
                  </>
                ) : (
                  <>
                    <ArrowRight className="h-4 w-4" />
                    스핀 시작 ({totalBetAmount.toLocaleString()} 칩)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
