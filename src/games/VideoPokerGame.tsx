import React, { useRef, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { MathInsightPanel } from '../components/MathInsightPanel';
import { PlayingCard } from '../components/PlayingCard';
import { useCasino } from '../context/CasinoContext';
import { Card } from '../engine/cards';
import { detectMathToast } from '../engine/mathInsights';
import {
  dealVideoPoker,
  drawVideoPoker,
  evaluateVideoPokerHand,
  isFourCardFlushDraw,
  VIDEO_POKER_HOUSE_EDGE,
  VIDEO_POKER_PAYTABLE,
  VideoPokerRankId,
} from '../engine/videoPoker';

type VpPhase = 'idle' | 'holding' | 'settled';

export const VideoPokerGame: React.FC = () => {
  const { snapshot, currentPlayer, recordSoloRound, pushToast } = useCasino();
  const [wager, setWager] = useState(500);
  const [committedWager, setCommittedWager] = useState(500);
  const [phase, setPhase] = useState<VpPhase>('idle');
  const [hand, setHand] = useState<Card[]>([]);
  const [deck, setDeck] = useState<Card[]>([]);
  const [held, setHeld] = useState<boolean[]>([false, false, false, false, false]);
  const [currentRank, setCurrentRank] = useState<VideoPokerRankId>('nothing');
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'loss' | 'neutral' } | null>(null);

  const prevWagerRef = useRef<number | undefined>(undefined);
  const prevLostRef = useRef<boolean>(false);

  const tableLimit = snapshot?.config.tableLimit ?? 2000;
  const balance = currentPlayer?.balance ?? 0;
  const maxAllowed = Math.min(balance, tableLimit);
  const effectiveWager = Math.min(wager, maxAllowed);

  const handleDeal = () => {
    if (phase === 'holding' || !currentPlayer || currentPlayer.isBankrupt || effectiveWager <= 0) {
      return;
    }
    soundEngine.play('card');
    const dealt = dealVideoPoker();
    const evalInit = evaluateVideoPokerHand(dealt.hand);

    setCommittedWager(effectiveWager);
    setHand(dealt.hand);
    setDeck(dealt.deck);
    setHeld([false, false, false, false, false]);
    setCurrentRank(evalInit.rankId);
    setBanner(null);
    setPhase('holding');
  };

  const toggleHold = (idx: number) => {
    if (phase !== 'holding') return;
    soundEngine.play('chip');
    setHeld((prev) => prev.map((v, i) => (i === idx ? !v : v)));
  };

  const handleDraw = async () => {
    if (phase !== 'holding') return;
    soundEngine.play('card');

    const fourCardFlush = isFourCardFlushDraw(hand, held);
    const finalHand = drawVideoPoker(hand, held, deck);
    const evalFinal = evaluateVideoPokerHand(finalHand);
    const payout = committedWager * evalFinal.multiplier;
    const netProfit = payout - committedWager;

    setHand(finalHand);
    setCurrentRank(evalFinal.rankId);
    setPhase('settled');

    if (netProfit > 0) {
      soundEngine.play(evalFinal.multiplier >= 9 ? 'jackpot' : 'win');
      setBanner({
        text: `${evalFinal.name} (${evalFinal.multiplier}×)! +${netProfit.toLocaleString()} 칩 획득`,
        tone: 'win',
      });
    } else if (netProfit === 0) {
      soundEngine.play('chip');
      setBanner({
        text: `${evalFinal.name} (1×) · 원금 회수 (0 칩)`,
        tone: 'neutral',
      });
    } else {
      soundEngine.play('loss');
      setBanner({
        text: `${evalFinal.name} · ${netProfit.toLocaleString()} 칩`,
        tone: 'loss',
      });
    }

    try {
      await recordSoloRound({
        gameType: 'videopoker',
        wager: committedWager,
        payout,
        houseEdge: VIDEO_POKER_HOUSE_EDGE,
        outcomeSummary: {
          rank: evalFinal.rankId,
          rankName: evalFinal.name,
          multiplier: evalFinal.multiplier,
        },
      });

      pushToast(
        detectMathToast({
          gameType: 'videopoker',
          wager: committedWager,
          prevWager: prevWagerRef.current,
          prevLost: prevLostRef.current,
          tableLimit,
          netProfit,
          payout,
          meta: { fourCardFlushDraw: fourCardFlush },
        }),
      );

      prevWagerRef.current = committedWager;
      prevLostRef.current = netProfit < 0;
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : '정산 중 오류가 발생했습니다.',
        tone: 'loss',
      });
    }
  };

  return (
    <div className="space-y-4">
      <MathInsightPanel gameType="videopoker" />

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Card Table */}
        <div className="felt-table rounded-2xl p-5 lg:col-span-7 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-gold-300">
                VIDEO POKER · JACKS OR BETTER
              </h2>
              <p className="text-[11px] text-[#bdb5a5]">
                {phase === 'holding'
                  ? '남길 카드(HOLD)를 탭해 선택한 뒤 교체(Draw)를 누르세요!'
                  : '9/6 풀페이 배당표 · 5장 배부 후 1회 교체'}
              </p>
            </div>
            {currentRank !== 'nothing' && (
              <span className="rounded-full border border-gold-300/60 bg-gold-500/20 px-3 py-1 text-xs font-extrabold text-gold-200">
                {VIDEO_POKER_PAYTABLE.find((r) => r.id === currentRank)?.name}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 py-4">
            {hand.length === 5 ? (
              hand.map((card, idx) => (
                <PlayingCard
                  key={idx}
                  card={card}
                  size="lg"
                  held={phase === 'holding' && held[idx]}
                  onClick={phase === 'holding' ? () => toggleHold(idx) : undefined}
                />
              ))
            ) : (
              Array.from({ length: 5 }).map((_, i) => (
                <PlayingCard key={i} card={{ suit: 'spades', rank: 'A', faceDown: true }} size="lg" />
              ))
            )}
          </div>

          {banner && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-center text-xs font-bold ${
                banner.tone === 'win'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  : banner.tone === 'loss'
                    ? 'border-rose-400/35 bg-rose-500/15 text-rose-200'
                    : 'border-gold-400/35 bg-gold-500/15 text-gold-200'
              }`}
            >
              {banner.text}
            </div>
          )}

          {phase === 'holding' ? (
            <button
              type="button"
              onClick={handleDraw}
              className="w-full animate-pulse-gold inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 via-emerald-400 to-emerald-500 py-3.5 text-sm font-extrabold text-felt-950 shadow-lg hover:brightness-110"
            >
              <RefreshCw className="h-4 w-4" />
              선택 카드 유지하고 나머지 교체 (Draw)
            </button>
          ) : (
            <div className="space-y-3">
              <ChipSelector
                value={effectiveWager}
                onChange={setWager}
                maxAllowed={maxAllowed}
              />
              <button
                type="button"
                disabled={effectiveWager <= 0 || !currentPlayer || currentPlayer.isBankrupt}
                onClick={handleDeal}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 py-3.5 text-sm font-extrabold text-felt-950 shadow-lg hover:brightness-110 disabled:opacity-45"
              >
                <Sparkles className="h-4 w-4" />
                5장 받기 (Deal · {effectiveWager.toLocaleString()} 칩)
              </button>
            </div>
          )}
        </div>

        {/* 9/6 Paytable */}
        <div className="gold-card rounded-2xl p-5 lg:col-span-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-gold-200">9/6 족보 배당표 &amp; 확률</h3>
            <span className="font-mono text-[10px] text-[#a79e8d]">최적 RTP 99.54%</span>
          </div>
          <div className="space-y-1 text-xs">
            {VIDEO_POKER_PAYTABLE.map((row) => {
              const hit = currentRank === row.id;
              return (
                <div
                  key={row.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 transition ${
                    hit
                      ? 'border-gold-300 bg-gold-500/25 font-bold text-gold-100'
                      : 'border-gold-500/15 bg-felt-950/65 text-[#d7cfc0]'
                  }`}
                >
                  <div>
                    <span>{row.name}</span>
                    <span className="ml-2 font-mono text-[10px] text-[#9b9384]">
                      ({row.probabilityLabel})
                    </span>
                  </div>
                  <span className="font-mono font-extrabold text-gold-300">{row.multiplier}×</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
