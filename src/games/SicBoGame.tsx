import { Dices, Trash2 } from 'lucide-react';
import type React from 'react';
import { useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { DieFace } from '../components/DieFace';
import { GameInfoHeader } from '../components/GameInfoHeader';
import { useCasino, useRoundAnimation } from '../context/CasinoContext';
import { summarizeSicBoPayout } from '../engine/beginnerHints';
import { detectMathToast } from '../engine/mathInsights';
import {
  evaluateSicBoBets,
  formatSicBoBetLabel,
  rollSicBo,
  SICBO_SUM_MULTIPLIERS,
  type SicBoBet,
  type SicBoBetKind,
  type SicBoOutcome,
} from '../engine/sicbo';

const MAIN_BETS: Array<{ kind: SicBoBetKind; label: string; desc: string; odds: string }> = [
  { kind: 'small', label: '소 · 작은 합', desc: '합 4~10 (트리플 패배)', odds: '2배 (1:1)' },
  { kind: 'big', label: '대 · 큰 합', desc: '합 11~17 (트리플 패배)', odds: '2배 (1:1)' },
  { kind: 'odd', label: '홀수 합 (ODD)', desc: '홀수 (트리플 패배)', odds: '2배 (1:1)' },
  { kind: 'even', label: '짝수 합 (EVEN)', desc: '짝수 (트리플 패배)', odds: '2배 (1:1)' },
  {
    kind: 'any_triple',
    label: '아무 트리플',
    desc: '같은 눈 3개 (111~666)',
    odds: '31배 (30:1)',
  },
];

const DICE_SLOTS = ['die-1', 'die-2', 'die-3'] as const;

export const SicBoGame: React.FC = () => {
  const { snapshot, currentPlayer, playSolo, pushToast } = useCasino();
  const [chipAmount, setChipAmount] = useState(500);
  const [bets, setBets] = useState<SicBoBet[]>([]);
  const [rolling, setRolling] = useState(false);
  const [outcome, setOutcome] = useState<SicBoOutcome>({
    dice: [3, 4, 5],
    sum: 12,
    isTriple: false,
  });
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'loss' } | null>(null);

  const prevWagerRef = useRef<number | undefined>(undefined);
  const prevLostRef = useRef<boolean>(false);

  const tableLimit = snapshot?.config.tableLimit ?? 2000;
  const balance = currentPlayer?.balance ?? 0;
  const totalBetAmount = useMemo(() => bets.reduce((s, b) => s + b.amount, 0), [bets]);
  const maxRemaining = Math.max(0, Math.min(balance, tableLimit) - totalBetAmount);
  const payoutPreview = useMemo(() => summarizeSicBoPayout(bets), [bets]);

  const addBet = (kind: SicBoBetKind, value?: number) => {
    if (rolling || !currentPlayer || currentPlayer.isBankrupt) return;
    const addAmt = Math.min(chipAmount, maxRemaining);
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

  const handleRoll = async () => {
    if (rolling || !currentPlayer || currentPlayer.isBankrupt || bets.length === 0) return;
    const activeBets = [...bets];

    setRolling(true);
    setBanner(null);
    soundEngine.play('dice');

    try {
      const finalOutcome = (await playSolo({ kind: 'sicbo', bets: activeBets }))!
        .outcomeSummary as unknown as ReturnType<typeof rollSicBo>;
      // Quick visual tumble
      for (let i = 0; i < 4; i++) {
        setOutcome(rollSicBo());
        await new Promise((r) => setTimeout(r, 140));
      }

      setOutcome(finalOutcome);
      const res = evaluateSicBoBets(activeBets, finalOutcome);

      const tripleTag = finalOutcome.isTriple ? ' [트리플!]' : '';
      if (res.netProfit >= 0) {
        soundEngine.play(res.netProfit >= res.totalWager * 5 ? 'jackpot' : 'win');
        setBanner({
          text: `주사위 [${finalOutcome.dice.join(', ')}] 합 ${finalOutcome.sum}${tripleTag} · +${res.netProfit.toLocaleString()} 칩!`,
          tone: 'win',
        });
      } else {
        soundEngine.play('loss');
        setBanner({
          text: `주사위 [${finalOutcome.dice.join(', ')}] 합 ${finalOutcome.sum}${tripleTag} · ${res.netProfit.toLocaleString()} 칩`,
          tone: 'loss',
        });
      }

      const hadTripleBet = activeBets.some(
        (b) => b.kind === 'any_triple' || b.kind === 'specific_triple',
      );
      const hadBigSmall = activeBets.some(
        (b) => b.kind === 'big' || b.kind === 'small' || b.kind === 'odd' || b.kind === 'even',
      );

      pushToast(
        detectMathToast({
          gameType: 'sicbo',
          wager: res.totalWager,
          prevWager: prevWagerRef.current,
          prevLost: prevLostRef.current,
          tableLimit,
          netProfit: res.netProfit,
          payout: res.totalPayout,
          meta: {
            isTripleBet: hadTripleBet,
            tripleKilledBigSmall: finalOutcome.isTriple && hadBigSmall,
          },
        }),
      );

      prevWagerRef.current = res.totalWager;
      prevLostRef.current = res.netProfit < 0;
      setBets([]);
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : '정산 중 오류가 발생했습니다.',
        tone: 'loss',
      });
    } finally {
      setRolling(false);
    }
  };

  useRoundAnimation(rolling);

  return (
    <div className="game sicbo">
      <GameInfoHeader gameType="sicbo" />

      {/* Dice Stage */}
      <div className="playfield rounded-sm p-5 flex flex-col items-center gap-4">
        <div className="flex w-full items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">SIC BO · 다이사이</h2>
            <p className="text-[11px] text-ink">주사위 3개 합계 또는 같은 눈(트리플) 맞히기</p>
          </div>
          <div className="rounded-sm border border-ink/35 bg-paper/75 px-3.5 py-1.5 text-right">
            <p className="text-[10px] text-ink">현재 합계</p>
            <p className="font-mono text-lg font-extrabold text-ink">
              {outcome.sum} {outcome.isTriple ? '· TRIPLE' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 sm:gap-6 py-2">
          {DICE_SLOTS.map((slot, i) => (
            <DieFace key={slot} value={outcome.dice[i]} rolling={rolling} size={74} />
          ))}
        </div>

        {banner && (
          <div
            className={`w-full rounded-sm border px-4 py-2.5 text-center text-xs font-bold ${
              banner.tone === 'win'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-jade'
                : 'border-rose-400/35 bg-rose-500/15 text-vermilion'
            }`}
          >
            {banner.text}
          </div>
        )}
      </div>

      {/* Betting Board */}
      <div className="print-panel rounded-sm p-5 space-y-4">
        <ChipSelector
          value={chipAmount}
          onChange={setChipAmount}
          maxAllowed={Math.min(balance, tableLimit)}
          disabled={rolling}
          label="칩 선택"
        />

        <div className="dice-options grid grid-cols-2 gap-2 sm:grid-cols-5">
          {MAIN_BETS.map((opt) => {
            const placed = bets.find((b) => b.kind === opt.kind);
            return (
              <button
                key={opt.kind}
                type="button"
                disabled={rolling || maxRemaining <= 0}
                onClick={() => addBet(opt.kind)}
                className={`rounded-sm border border-ink/25 bg-paper/75 p-3 text-left transition hover:bg-paper/80 ${
                  placed ? 'ring-2 ring-vermilion' : ''
                } disabled:opacity-45`}
              >
                <p className="text-xs font-extrabold text-ink">{opt.label}</p>
                <p className="mt-0.5 text-[10px] text-ink">{opt.desc}</p>
                <p className="mt-1 font-mono text-[10px] font-bold text-ink">{opt.odds}</p>
                {placed && (
                  <span className="mt-1 inline-block rounded-full bg-vermilion px-2 py-0.5 font-mono text-[10px] font-extrabold text-paper">
                    {placed.amount.toLocaleString()}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Sum Bell Curve Grid (4..17) */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-ink">
            합계 숫자 맞히기{' '}
            <span className="font-normal text-[11px] text-ink/75">
              (원금 포함 배수 · 가운데 10·11이 27/216로 가장 자주 나와요)
            </span>
          </p>
          <div className="sums grid grid-cols-4 gap-1.5 sm:grid-cols-7">
            {Object.entries(SICBO_SUM_MULTIPLIERS).map(([sumStr, info]) => {
              const sum = Number(sumStr);
              const placed = bets.find((b) => b.kind === 'sum' && b.value === sum);
              return (
                <button
                  key={sum}
                  type="button"
                  disabled={rolling || maxRemaining <= 0}
                  onClick={() => addBet('sum', sum)}
                  className={`rounded-sm border border-ink/25 bg-paper/75 p-2 text-center transition hover:border-ink/50 hover:bg-paper ${
                    placed ? 'ring-2 ring-vermilion' : ''
                  } disabled:opacity-40`}
                >
                  <p className="font-mono text-sm font-extrabold text-ink">{sum}</p>
                  <p className="font-mono text-[10px] text-ink">{info.odds + 1}배</p>
                  <p className="font-mono text-[9px] text-ink">({info.ways}/216)</p>
                  {placed && (
                    <span className="mt-0.5 inline-block rounded bg-vermilion px-1.5 font-mono text-[9px] font-extrabold text-paper">
                      {placed.amount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Specific Triples */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-ink">
            특정 트리플 맞히기 · <span className="font-mono">151배 수령 (150:1)</span>{' '}
            <span className="font-normal text-[11px] text-ink/75">
              (확률 1/216 · 카지노 유리 30.09%)
            </span>
          </p>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {[1, 2, 3, 4, 5, 6].map((face) => {
              const placed = bets.find((b) => b.kind === 'specific_triple' && b.value === face);
              return (
                <button
                  key={face}
                  type="button"
                  disabled={rolling || maxRemaining <= 0}
                  onClick={() => addBet('specific_triple', face)}
                  className={`rounded-sm border border-rose-400/30 bg-vermilion/10 py-2 font-mono text-xs font-bold text-vermilion hover:bg-vermilion/10 ${
                    placed ? 'ring-2 ring-vermilion' : ''
                  } disabled:opacity-40`}
                >
                  {face}-{face}-{face}
                  {placed && (
                    <span className="ml-1 rounded bg-vermilion px-1 text-[9px] text-paper">
                      {placed.amount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bet slip & Roll CTA */}
        <div className="rounded-sm border border-ink/20 bg-paper/75 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {bets.length === 0 ? (
                <span className="text-ink">베팅 칸을 눌러 칩을 올려놓으세요.</span>
              ) : (
                bets.map((b) => (
                  <span
                    key={`${b.kind}-${b.value ?? 'all'}`}
                    className="rounded-full border border-ink/30 bg-paper px-2.5 py-0.5 font-mono text-[11px] text-ink"
                  >
                    {formatSicBoBetLabel(b)}: {b.amount.toLocaleString()}
                  </span>
                ))
              )}
            </div>
            <span className="font-mono text-sm font-bold text-ink">
              합계 {totalBetAmount.toLocaleString()} /{' '}
              {Math.min(balance, tableLimit).toLocaleString()}
            </span>
          </div>
          {payoutPreview && (
            <p className="text-[11px] font-semibold text-jade">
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
              disabled={rolling || bets.length === 0}
              onClick={() => setBets([])}
              className="inline-flex items-center gap-1.5 rounded-sm border border-ink/25 bg-paper px-3.5 py-3 text-xs font-semibold text-ink hover:bg-paper disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
              초기화
            </button>
            <button
              type="button"
              disabled={rolling || bets.length === 0 || !currentPlayer || currentPlayer.isBankrupt}
              onClick={handleRoll}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-sm press py-3 text-sm font-extrabold text-paper hover:brightness-110 disabled:opacity-45"
            >
              <Dices className="h-4 w-4" />
              {rolling
                ? '주사위 굴리는 중...'
                : `주사위 굴리기 (${totalBetAmount.toLocaleString()} 칩)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
