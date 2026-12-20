import React, { useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { MathInsightPanel } from '../components/MathInsightPanel';
import { useCasino } from '../context/CasinoContext';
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
  const { snapshot, currentPlayer, recordSoloRound, pushToast } = useCasino();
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
    const resolution = spinSlots(betWager);

    setBanner(null);
    const localSpinning: [boolean, boolean, boolean] = [true, true, true];
    setSpinningReels([true, true, true]);
    soundEngine.play('spin');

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

    try {
      await recordSoloRound({
        gameType: 'slots',
        wager: resolution.wager,
        payout: resolution.payout,
        houseEdge: resolution.houseEdge,
        outcomeSummary: {
          reels: resolution.reels,
          multiplier: resolution.multiplier,
          label: resolution.label,
        },
      });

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
      setBanner({
        text: err instanceof Error ? err.message : '정산 중 오류가 발생했습니다.',
        tone: 'loss',
      });
    }
  };

  return (
    <div className="space-y-4">
      <MathInsightPanel gameType="slots" />

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Slot Machine Cabinet */}
        <div className="felt-table rounded-2xl p-6 lg:col-span-7 flex flex-col items-center justify-between gap-5">
          <div className="w-full flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-gold-300">ROYAL 3-REEL SLOTS</h2>
              <p className="text-[11px] text-[#bdb5a5]">
                투명 공개 가중치 · 정확 계산 RTP {(EXACT_SLOT_RTP * 100).toFixed(2)}%
              </p>
            </div>
            <span className="rounded-full border border-gold-400/40 bg-gold-500/15 px-2.5 py-1 font-mono text-[11px] text-gold-200">
              최대 180×
            </span>
          </div>

          {/* 3 Reels Display */}
          <div className="w-full max-w-md rounded-2xl border-2 border-gold-400/70 bg-gradient-to-b from-[#1a0d08] via-[#06130e] to-[#1a0d08] p-4 shadow-[inset_0_0_24px_rgba(0,0,0,0.9)]">
            <div className="grid grid-cols-3 gap-3">
              {reels.map((symId, idx) => {
                const def = getSymbolDef(symId);
                const spinning = spinningReels[idx];
                return (
                  <div
                    key={idx}
                    className={`flex h-28 sm:h-32 flex-col items-center justify-center rounded-xl border-2 bg-gradient-to-b from-[#fffef8] via-[#f4ede0] to-[#dcd2bc] shadow-inner transition ${
                      spinning
                        ? 'border-gold-400 blur-[1px] scale-95'
                        : 'border-gold-500/60 scale-100'
                    }`}
                  >
                    <span className={`text-5xl sm:text-6xl select-none ${spinning ? 'animate-bounce' : ''}`}>
                      {def.emoji}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {banner && (
            <div
              className={`w-full rounded-xl border px-4 py-2.5 text-center text-xs font-bold ${
                banner.tone === 'win'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  : banner.tone === 'ldw'
                    ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                    : 'border-rose-400/35 bg-rose-500/15 text-rose-200'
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
              disabled={isSpinning || effectiveWager <= 0 || !currentPlayer || currentPlayer.isBankrupt}
              onClick={handleSpin}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 py-3.5 text-sm font-extrabold text-felt-950 shadow-lg hover:brightness-110 disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4" />
              {isSpinning ? '릴 회전 중...' : `레버 당기기 (${effectiveWager.toLocaleString()} 칩)`}
            </button>
          </div>
        </div>

        {/* Transparent Weight & Paytable */}
        <div className="gold-card rounded-2xl p-5 lg:col-span-5 space-y-3">
          <div>
            <h3 className="text-sm font-extrabold text-gold-200">투명 공개 배당표 &amp; 릴 가중치</h3>
            <p className="text-[11px] text-[#a79e8d]">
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
                  className="flex items-center justify-between rounded-xl border border-gold-500/20 bg-felt-950/70 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{sym.emoji}</span>
                    <div>
                      <p className="font-bold text-white">{sym.label} × 3</p>
                      <p className="font-mono text-[10px] text-[#a79e8d]">
                        가중치 {sym.weight}/{SLOT_TOTAL_WEIGHT} · 3일치 {pTriple.toFixed(3)}%
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-extrabold text-gold-300">
                    {sym.tripleMultiplier}×
                  </span>
                </div>
              );
            })}

            <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-950/25 px-3 py-2">
              <span className="font-semibold text-emerald-200">🍒 체리 아무 위치 2개</span>
              <span className="font-mono font-bold text-emerald-300">1.5×</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-amber-500/25 bg-amber-950/25 px-3 py-2">
              <span className="font-semibold text-amber-200">🍒 체리 아무 위치 1개 (LDW)</span>
              <span className="font-mono font-bold text-amber-300">0.5×</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
