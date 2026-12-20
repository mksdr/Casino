import { ReelArt } from '../components/ReelArt';
import React, { useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { MathInsightPanel } from '../components/MathInsightPanel';
import { useCasino, useRoundAnimation } from '../context/CasinoContext';
import { detectMathToast } from '../engine/mathInsights';
import {
  EXACT_SLOT_RTP,
  getSymbolDef,
  SLOT_SYMBOLS,
  SLOT_TOTAL_WEIGHT,
  SlotSymbolId,
  spinSlots,
} from '../engine/slots';

export const SlotsGame: React.FC = () => {
  const { snapshot, currentPlayer, playSolo, pushToast } = useCasino();
  const [wager, setWager] = useState(500);
  const [reels, setReels] = useState<[SlotSymbolId, SlotSymbolId, SlotSymbolId]>([
    'seven',
    'diamond',
    'cherry',
  ]);
  const [spinningReels, setSpinningReels] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'ldw' | 'loss' } | null>(null);

  const prevWagerRef = useRef<number | undefined>(undefined);
  const prevLostRef = useRef<boolean>(false);

  const isSpinning = spinningReels.some(Boolean);
  const tableLimit = snapshot?.config.tableLimit ?? 2000;
  const balance = currentPlayer?.balance ?? 0;
  const maxAllowed = Math.min(balance, tableLimit);
  const effectiveWager = Math.min(wager, maxAllowed);

  const handleSpin = async () => {
    if (isSpinning || !currentPlayer || currentPlayer.isBankrupt || effectiveWager <= 0) return;

    const betWager = effectiveWager;
    try {
      setBanner(null);
      const localSpinning: [boolean, boolean, boolean] = [true, true, true];
      setSpinningReels([true, true, true]);
      soundEngine.play('spin');

      const resolution = (await playSolo({ kind: 'slots', wager: betWager }))!
        .outcomeSummary as unknown as ReturnType<typeof spinSlots>;
      const randomSym = () => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)].id;
      const cycleInterval = setInterval(() => {
        setReels((prev) => [
          localSpinning[0] ? randomSym() : prev[0],
          localSpinning[1] ? randomSym() : prev[1],
          localSpinning[2] ? randomSym() : prev[2],
        ]);
      }, 75);

      // Stop reels sequentially for authentic suspense
      await new Promise((r) => setTimeout(r, 520));
      localSpinning[0] = false;
      setSpinningReels([false, true, true]);
      setReels((prev) => [resolution.reels[0], prev[1], prev[2]]);
      soundEngine.play('tick');

      await new Promise((r) => setTimeout(r, 420));
      localSpinning[1] = false;
      setSpinningReels([false, false, true]);
      setReels((prev) => [resolution.reels[0], resolution.reels[1], prev[2]]);
      soundEngine.play('tick');

      // Extra suspense if first two reels match high symbol
      const suspenseDelay = resolution.reels[0] === resolution.reels[1] ? 620 : 420;
      await new Promise((r) => setTimeout(r, suspenseDelay));
      localSpinning[2] = false;
      clearInterval(cycleInterval);
      setSpinningReels([false, false, false]);
      setReels(resolution.reels);
      soundEngine.play('tick');

      if (resolution.netProfit > 0) {
        soundEngine.play(resolution.multiplier >= 15 ? 'jackpot' : 'win');
        setBanner({
          text: `${resolution.label} · +${resolution.netProfit.toLocaleString()} 칩 획득!`,
          tone: 'win',
        });
      } else if (resolution.isLdw) {
        soundEngine.play('win'); // Deliberate LDW sound to demonstrate psychology!
        setBanner({
          text: `${resolution.label} · ${resolution.payout.toLocaleString()}칩 환급 (실제 순손실 ${resolution.netProfit.toLocaleString()}칩)`,
          tone: 'ldw',
        });
      } else {
        soundEngine.play('loss');
        setBanner({
          text: `${resolution.label} · ${resolution.netProfit.toLocaleString()} 칩`,
          tone: 'loss',
        });
      }

      pushToast(
        detectMathToast({
          gameType: 'slots',
          wager: resolution.wager,
          prevWager: prevWagerRef.current,
          prevLost: prevLostRef.current,
          tableLimit,
          netProfit: resolution.netProfit,
          payout: resolution.payout,
          meta: { nearMiss: resolution.nearMiss },
        }),
      );

      prevWagerRef.current = resolution.wager;
      prevLostRef.current = resolution.netProfit < 0;
    } catch (err) {
      setSpinningReels([false, false, false]);
      setBanner({
        text: err instanceof Error ? err.message : '정산 중 오류가 발생했습니다.',
        tone: 'loss',
      });
    }
  };

  useRoundAnimation(isSpinning);

  return (
    <div className="game slots">
      <MathInsightPanel gameType="slots" />

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Slot Machine Cabinet */}
        <div className="playfield rounded-sm p-6 lg:col-span-7 flex flex-col items-center justify-between gap-5">
          <div className="w-full flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">ROYAL 3-REEL SLOTS</h2>
              <p className="text-[11px] text-ink">
                투명 공개 가중치 · 정확 계산 RTP {(EXACT_SLOT_RTP * 100).toFixed(2)}%
              </p>
            </div>
            <span className="rounded-full border border-ink/40 bg-vermilion/15 px-2.5 py-1 font-mono text-[11px] text-ink">
              최대 180×
            </span>
          </div>

          {/* 3 Reels Display */}
          <div className="reels w-full max-w-md p-4">
            <div className="grid grid-cols-3 gap-3">
              {reels.map((symId, idx) => {
                const def = getSymbolDef(symId);
                const spinning = spinningReels[idx];
                return (
                  <div
                    key={idx}
                    className={`flex h-28 sm:h-32 flex-col items-center justify-center rounded-sm border-2 bg-paper  transition ${
                      spinning
                        ? 'border-ink blur-[1px] scale-95'
                        : 'border-ink/60 scale-100'
                    }`}
                  >
                    <span
                      className={`text-5xl sm:text-6xl select-none ${spinning ? 'animate-bounce' : ''}`}
                    >
                      <ReelArt id={def.id} />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {banner && (
            <div
              className={`w-full rounded-sm border px-4 py-2.5 text-center text-xs font-bold ${
                banner.tone === 'win'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-jade'
                  : banner.tone === 'ldw'
                    ? 'border-amber-400/45 bg-amber-500/15 text-vermilion'
                    : 'border-rose-400/35 bg-rose-500/15 text-vermilion'
              }`}
            >
              {banner.text}
            </div>
          )}

          <div className="w-full space-y-3">
            <ChipSelector
              value={effectiveWager}
              onChange={setWager}
              maxAllowed={maxAllowed}
              disabled={isSpinning}
            />
            <button
              type="button"
              disabled={
                isSpinning || effectiveWager <= 0 || !currentPlayer || currentPlayer.isBankrupt
              }
              onClick={handleSpin}
              className="w-full inline-flex items-center justify-center gap-2 rounded-sm press py-3.5 text-sm font-extrabold text-paper hover:brightness-110 disabled:opacity-45"
            >
              <ArrowRight className="h-4 w-4" />
              {isSpinning ? '릴 회전 중...' : `레버 당기기 (${effectiveWager.toLocaleString()} 칩)`}
            </button>
          </div>
        </div>

        {/* Transparent Weight & Paytable */}
        <div className="print-panel rounded-sm p-5 lg:col-span-5 space-y-3">
          <div>
            <h3 className="text-sm font-extrabold text-ink">
              투명 공개 배당표 &amp; 릴 가중치
            </h3>
            <p className="text-[11px] text-ink">
              각 릴은 40칸으로 구성되며, 3릴 독립 확률의 곱으로 당첨률이 결정됩니다.
            </p>
          </div>

          <div className="space-y-1.5 text-xs">
            {SLOT_SYMBOLS.map((sym) => {
              const pSingle = sym.weight / SLOT_TOTAL_WEIGHT;
              const pTriple = pSingle * pSingle * pSingle * 100;
              return (
                <div
                  key={sym.id}
                  className="flex items-center justify-between rounded-sm border border-ink/20 bg-paper/70 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg"><ReelArt id={sym.id} /></span>
                    <div>
                      <p className="font-bold text-ink">{sym.label} × 3</p>
                      <p className="font-mono text-[10px] text-ink">
                        가중치 {sym.weight}/{SLOT_TOTAL_WEIGHT} · 3일치 {pTriple.toFixed(3)}%
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-extrabold text-ink">
                    {sym.tripleMultiplier}×
                  </span>
                </div>
              );
            })}

            <div className="flex items-center justify-between rounded-sm border border-emerald-500/25 bg-jade/10 px-3 py-2">
              <span className="font-semibold text-jade">체리 아무 위치 2개</span>
              <span className="font-mono font-bold text-jade">1.5×</span>
            </div>
            <div className="flex items-center justify-between rounded-sm border border-amber-500/25 bg-amber-950/25 px-3 py-2">
              <span className="font-semibold text-vermilion">체리 아무 위치 1개 (LDW)</span>
              <span className="font-mono font-bold text-vermilion">0.5×</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
