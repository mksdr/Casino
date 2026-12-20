import React, { useMemo, useRef, useState } from 'react';
import { Dices, Trash2 } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { DieFace } from '../components/DieFace';
import { MathInsightPanel } from '../components/MathInsightPanel';
import { useCasino } from '../context/CasinoContext';
import { detectMathToast } from '../engine/mathInsights';
import {
  evaluateSicBoBets,
  formatSicBoBetLabel,
  rollSicBo,
  SICBO_SUM_MULTIPLIERS,
  SicBoBet,
  SicBoBetKind,
  SicBoOutcome,
} from '../engine/sicbo';

const MAIN_BETS: Array<{ kind: SicBoBetKind; label: string; desc: string; odds: string }> = [
  { kind: 'small', label: '소 SMALL', desc: '합 4~10 (트리플 제외)', odds: '1:1 · HE 2.78%' },
  { kind: 'big', label: '대 BIG', desc: '합 11~17 (트리플 제외)', odds: '1:1 · HE 2.78%' },
  { kind: 'odd', label: '홀 ODD', desc: '홀수 합 (트리플 제외)', odds: '1:1 · HE 2.78%' },
  { kind: 'even', label: '짝 EVEN', desc: '짝수 합 (트리플 제외)', odds: '1:1 · HE 2.78%' },
  { kind: 'any_triple', label: '임의 트리플', desc: '111 ~ 666 모두 적중', odds: '30:1 · HE 13.89%' },
];

export const SicBoGame: React.FC = () => {
  const { snapshot, currentPlayer, recordSoloRound, pushToast } = useCasino();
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

    // Quick visual tumble
    for (let i = 0; i < 4; i++) {
      setOutcome(rollSicBo());
      await new Promise((r) => setTimeout(r, 140));
    }

    const finalOutcome = rollSicBo();
    setOutcome(finalOutcome);
    const res = evaluateSicBoBets(activeBets, finalOutcome);

    try {
      await recordSoloRound({
        gameType: 'sicbo',
        wager: res.totalWager,
        payout: res.totalPayout,
        houseEdge: res.houseEdge,
        outcomeSummary: {
          dice: finalOutcome.dice,
          sum: finalOutcome.sum,
          isTriple: finalOutcome.isTriple,
        },
      });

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

  return (
    <div className="space-y-4">
      <MathInsightPanel gameType="sicbo" />

      {/* Dice Stage */}
      <div className="felt-table rounded-2xl p-5 flex flex-col items-center gap-4">
        <div className="flex w-full items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-gold-300">SIC BO · 다이사이</h2>
            <p className="text-[11px] text-[#bdb5a5]">주사위 3개(216가지 경우의 수) 확률분포</p>
          </div>
          <div className="rounded-xl border border-gold-400/35 bg-felt-950/75 px-3.5 py-1.5 text-right">
            <p className="text-[10px] text-[#a79e8d]">현재 합계</p>
            <p className="font-mono text-lg font-extrabold text-gold-300">
              {outcome.sum} {outcome.isTriple ? '· TRIPLE' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 sm:gap-6 py-2">
          {outcome.dice.map((d, i) => (
            <DieFace key={i} value={d} rolling={rolling} size={74} />
          ))}
        </div>

        {banner && (
          <div
            className={`w-full rounded-xl border px-4 py-2.5 text-center text-xs font-bold ${
              banner.tone === 'win'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-400/35 bg-rose-500/15 text-rose-200'
            }`}
          >
            {banner.text}
          </div>
        )}
      </div>

      {/* Betting Board */}
      <div className="gold-card rounded-2xl p-5 space-y-4">
        <ChipSelector
          value={chipAmount}
          onChange={setChipAmount}
          maxAllowed={Math.min(balance, tableLimit)}
          disabled={rolling}
          label="클릭당 추가할 칩 단위"
        />

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {MAIN_BETS.map((opt) => {
            const placed = bets.find((b) => b.kind === opt.kind);
            return (
              <button
                key={opt.kind}
                type="button"
                disabled={rolling || maxRemaining <= 0}
                onClick={() => addBet(opt.kind)}
                className={`rounded-xl border border-gold-500/25 bg-felt-800/75 p-3 text-left transition hover:bg-felt-700/80 ${
                  placed ? 'ring-2 ring-gold-300' : ''
                } disabled:opacity-45`}
              >
                <p className="text-xs font-extrabold text-white">{opt.label}</p>
                <p className="mt-0.5 text-[10px] text-[#bdb5a5]">{opt.desc}</p>
                <p className="mt-1 font-mono text-[10px] font-bold text-gold-300">{opt.odds}</p>
                {placed && (
                  <span className="mt-1 inline-block rounded-full bg-gold-400 px-2 py-0.5 font-mono text-[10px] font-extrabold text-felt-950">
                    {placed.amount.toLocaleString()}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Sum Bell Curve Grid (4..17) */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-gold-200">
            합계 베팅 (괄호: 216가지 중 경우의 수 — 중앙 10·11이 가장 흔합니다)
          </p>
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
            {Object.entries(SICBO_SUM_MULTIPLIERS).map(([sumStr, info]) => {
              const sum = Number(sumStr);
              const placed = bets.find((b) => b.kind === 'sum' && b.value === sum);
              return (
                <button
                  key={sum}
                  type="button"
                  disabled={rolling || maxRemaining <= 0}
                  onClick={() => addBet('sum', sum)}
                  className={`rounded-lg border border-gold-500/25 bg-felt-950/75 p-2 text-center transition hover:border-gold-400/50 hover:bg-felt-800 ${
                    placed ? 'ring-2 ring-gold-300' : ''
                  } disabled:opacity-40`}
                >
                  <p className="font-mono text-sm font-extrabold text-white">{sum}</p>
                  <p className="font-mono text-[10px] text-gold-300">{info.odds}:1</p>
                  <p className="font-mono text-[9px] text-[#9b9384]">({info.ways}/216)</p>
                  {placed && (
                    <span className="mt-0.5 inline-block rounded bg-gold-400 px-1.5 font-mono text-[9px] font-extrabold text-felt-950">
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
          <p className="text-xs font-semibold text-gold-200">특정 트리플 (150:1 · 확률 1/216 · HE 30.09%)</p>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {[1, 2, 3, 4, 5, 6].map((face) => {
              const placed = bets.find((b) => b.kind === 'specific_triple' && b.value === face);
              return (
                <button
                  key={face}
                  type="button"
                  disabled={rolling || maxRemaining <= 0}
                  onClick={() => addBet('specific_triple', face)}
                  className={`rounded-lg border border-rose-400/30 bg-rose-950/30 py-2 font-mono text-xs font-bold text-rose-100 hover:bg-rose-900/40 ${
                    placed ? 'ring-2 ring-gold-300' : ''
                  } disabled:opacity-40`}
                >
                  {face}-{face}-{face}
                  {placed && (
                    <span className="ml-1 rounded bg-gold-400 px-1 text-[9px] text-felt-950">
                      {placed.amount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bet slip & Roll CTA */}
        <div className="rounded-xl border border-gold-500/20 bg-felt-950/75 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {bets.length === 0 ? (
                <span className="text-[#8e8677]">베팅 칸을 눌러 칩을 올려놓으세요.</span>
              ) : (
                bets.map((b, i) => (
                  <span
                    key={i}
                    className="rounded-full border border-gold-500/30 bg-felt-800 px-2.5 py-0.5 font-mono text-[11px] text-gold-200"
                  >
                    {formatSicBoBetLabel(b)}: {b.amount.toLocaleString()}
                  </span>
                ))
              )}
            </div>
            <span className="font-mono text-sm font-bold text-gold-300">
              합계 {totalBetAmount.toLocaleString()} / {Math.min(balance, tableLimit).toLocaleString()}
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={rolling || bets.length === 0}
              onClick={() => setBets([])}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gold-500/25 bg-felt-800 px-3.5 py-3 text-xs font-semibold text-[#d9d1c2] hover:bg-felt-700 disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
              초기화
            </button>
            <button
              type="button"
              disabled={rolling || bets.length === 0 || !currentPlayer || currentPlayer.isBankrupt}
              onClick={handleRoll}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 py-3 text-sm font-extrabold text-felt-950 shadow-lg hover:brightness-110 disabled:opacity-45"
            >
              <Dices className="h-4 w-4" />
              {rolling ? '주사위 굴리는 중...' : `주사위 굴리기 (${totalBetAmount.toLocaleString()} 칩)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
