import React, { useRef, useState } from 'react';
import { Layers, PlusCircle, ShieldAlert, Sparkles, Square } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { MathInsightPanel } from '../components/MathInsightPanel';
import { PlayingCard } from '../components/PlayingCard';
import { useCasino } from '../context/CasinoContext';
import {
  BLACKJACK_HOUSE_EDGE,
  canSplitHand,
  createBlackjackShoe,
  estimateBustProbabilityOnHit,
  evaluateBlackjackHand,
  playDealerHand,
  settleBlackjackHand,
} from '../engine/blackjack';
import { Card } from '../engine/cards';
import { detectMathToast } from '../engine/mathInsights';

interface PlayerHandState {
  cards: Card[];
  wager: number;
  isSplit: boolean;
  done: boolean;
  outcomeText?: string;
}

type BjPhase = 'idle' | 'playing' | 'settled';

export const BlackjackGame: React.FC = () => {
  const { snapshot, currentPlayer, recordSoloRound, pushToast } = useCasino();
  const [wager, setWager] = useState(500);
  const [phase, setPhase] = useState<BjPhase>('idle');
  const [dealerCards, setDealerCards] = useState<Card[]>([]);
  const [hands, setHands] = useState<PlayerHandState[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'loss' | 'neutral' } | null>(null);

  const shoeRef = useRef<Card[]>(createBlackjackShoe());
  const prevWagerRef = useRef<number | undefined>(undefined);
  const prevLostRef = useRef<boolean>(false);

  const tableLimit = snapshot?.config.tableLimit ?? 2000;
  const balance = currentPlayer?.balance ?? 0;
  const maxAllowed = Math.min(balance, tableLimit);
  const effectiveWager = Math.min(wager, maxAllowed);

  const drawCard = (): Card => {
    if (shoeRef.current.length < 30) {
      shoeRef.current = createBlackjackShoe();
    }
    return shoeRef.current.pop()!;
  };

  const finishRound = async (finalHands: PlayerHandState[], rawDealer: Card[]) => {
    const anyLive = finalHands.some((h) => !evaluateBlackjackHand(h.cards).isBust);
    const allBusted = !anyLive;

    // Even if all busted, simulate what dealer would have drawn to check player-first bust asymmetry
    const revealedDealer = rawDealer.map((c) => ({ ...c, faceDown: false }));
    const { dealerCards: playedDealer, shoe: remainingShoe } = playDealerHand(
      revealedDealer,
      shoeRef.current,
    );
    shoeRef.current = remainingShoe;

    const shownDealer = allBusted ? revealedDealer : playedDealer;
    setDealerCards(shownDealer);

    let totalWager = 0;
    let totalPayout = 0;
    let hadNatural = false;
    const annotatedHands = finalHands.map((h) => {
      const res = settleBlackjackHand(h.cards, playedDealer, h.wager, h.isSplit);
      totalWager += h.wager;
      totalPayout += res.payout;
      if (res.outcome === 'blackjack') hadNatural = true;
      const labelMap = {
        blackjack: '블랙잭 3:2!',
        win: '승리',
        push: '무승부',
        lose: '패배',
        bust: '버스트',
      };
      return { ...h, done: true, outcomeText: labelMap[res.outcome] };
    });

    setHands(annotatedHands);
    setPhase('settled');

    const netProfit = totalPayout - totalWager;
    if (netProfit > 0) {
      soundEngine.play(hadNatural ? 'jackpot' : 'win');
      setBanner({ text: `승리! +${netProfit.toLocaleString()} 칩 획득`, tone: 'win' });
    } else if (netProfit === 0) {
      setBanner({ text: '푸시 (무승부) · 원금 반환', tone: 'neutral' });
    } else {
      soundEngine.play('loss');
      setBanner({ text: `패배 · ${netProfit.toLocaleString()} 칩`, tone: 'loss' });
    }

    try {
      await recordSoloRound({
        gameType: 'blackjack',
        wager: totalWager,
        payout: totalPayout,
        houseEdge: BLACKJACK_HOUSE_EDGE,
        outcomeSummary: {
          hands: annotatedHands.map((h) => ({
            total: evaluateBlackjackHand(h.cards).total,
            outcome: h.outcomeText,
          })),
          dealerTotal: evaluateBlackjackHand(playedDealer).total,
        },
      });

      pushToast(
        detectMathToast({
          gameType: 'blackjack',
          wager: totalWager,
          prevWager: prevWagerRef.current,
          prevLost: prevLostRef.current,
          tableLimit,
          netProfit,
          payout: totalPayout,
          meta: {
            playerBusted: allBusted,
            dealerWouldBust: evaluateBlackjackHand(playedDealer).isBust,
            blackjackNatural: hadNatural,
          },
        }),
      );

      prevWagerRef.current = totalWager;
      prevLostRef.current = netProfit < 0;
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : '정산 중 오류가 발생했습니다.',
        tone: 'loss',
      });
    }
  };

  const advanceOrFinish = (updatedHands: PlayerHandState[], currentIndex: number, rawDealer: Card[]) => {
    const nextIdx = updatedHands.findIndex((h, idx) => idx > currentIndex && !h.done);
    if (nextIdx >= 0) {
      setHands(updatedHands);
      setActiveIdx(nextIdx);
    } else {
      finishRound(updatedHands, rawDealer);
    }
  };

  const handleDeal = () => {
    if (phase === 'playing' || !currentPlayer || currentPlayer.isBankrupt || effectiveWager <= 0) {
      return;
    }

    soundEngine.play('card');
    const p1 = drawCard();
    const d1 = drawCard();
    const p2 = drawCard();
    const d2 = { ...drawCard(), faceDown: true };

    const initialHand: PlayerHandState = {
      cards: [p1, p2],
      wager: effectiveWager,
      isSplit: false,
      done: false,
    };
    const initialDealer = [d1, d2];

    setBanner(null);
    setDealerCards(initialDealer);
    setHands([initialHand]);
    setActiveIdx(0);

    const pEval = evaluateBlackjackHand(initialHand.cards);
    const dEval = evaluateBlackjackHand([d1, { ...d2, faceDown: false }]);

    if (pEval.isBlackjack || dEval.isBlackjack) {
      finishRound([initialHand], initialDealer);
    } else {
      setPhase('playing');
    }
  };

  const handleHit = () => {
    if (phase !== 'playing') return;
    soundEngine.play('card');
    const nextHands = hands.map((h, i) =>
      i === activeIdx ? { ...h, cards: [...h.cards, drawCard()] } : h,
    );
    const ev = evaluateBlackjackHand(nextHands[activeIdx].cards);
    if (ev.isBust || ev.total === 21) {
      nextHands[activeIdx] = { ...nextHands[activeIdx], done: true };
      advanceOrFinish(nextHands, activeIdx, dealerCards);
    } else {
      setHands(nextHands);
    }
  };

  const handleStand = () => {
    if (phase !== 'playing') return;
    const nextHands = hands.map((h, i) => (i === activeIdx ? { ...h, done: true } : h));
    advanceOrFinish(nextHands, activeIdx, dealerCards);
  };

  const totalCommittedWager = hands.reduce((s, h) => s + h.wager, 0);
  const activeHand = hands[activeIdx];
  const canDouble =
    phase === 'playing' &&
    activeHand &&
    activeHand.cards.length === 2 &&
    totalCommittedWager + activeHand.wager <= balance;
  const canSplit =
    phase === 'playing' &&
    hands.length === 1 &&
    activeHand &&
    canSplitHand(activeHand.cards) &&
    totalCommittedWager + activeHand.wager <= balance;

  const handleDouble = () => {
    if (!canDouble || !activeHand) return;
    soundEngine.play('chip');
    soundEngine.play('card');
    const nextHands = hands.map((h, i) =>
      i === activeIdx
        ? { ...h, wager: h.wager * 2, cards: [...h.cards, drawCard()], done: true }
        : h,
    );
    advanceOrFinish(nextHands, activeIdx, dealerCards);
  };

  const handleSplit = () => {
    if (!canSplit || !activeHand) return;
    soundEngine.play('chip');
    soundEngine.play('card');
    const [c1, c2] = activeHand.cards;
    const hand1: PlayerHandState = {
      cards: [c1, drawCard()],
      wager: activeHand.wager,
      isSplit: true,
      done: false,
    };
    const hand2: PlayerHandState = {
      cards: [c2, drawCard()],
      wager: activeHand.wager,
      isSplit: true,
      done: false,
    };
    setHands([hand1, hand2]);
    setActiveIdx(0);
  };

  const dealerEval = evaluateBlackjackHand(dealerCards);
  const bustProb =
    phase === 'playing' && activeHand ? estimateBustProbabilityOnHit(activeHand.cards) : null;

  return (
    <div className="space-y-4">
      <MathInsightPanel gameType="blackjack" />

      <div className="felt-table rounded-2xl p-5 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-gold-300">BLACKJACK</h2>
            <p className="text-[11px] text-[#bdb5a5]">6덱 슈 · 블랙잭 3:2 · 딜러 17 스탠드</p>
          </div>
          {bustProb !== null && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 font-mono text-[11px] font-bold text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5" />
              히트 시 버스트 확률 {(bustProb * 100).toFixed(1)}%
            </span>
          )}
        </div>

        {/* Dealer Hand */}
        <div className="space-y-2 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-gold-500/25 bg-felt-950/75 px-3 py-1 text-xs">
            <span className="font-bold text-[#cfc6b6]">DEALER</span>
            <span className="font-mono font-extrabold text-gold-300">
              {dealerCards.length > 0 ? dealerEval.total : '-'}
              {dealerEval.isBust ? ' BUST' : ''}
            </span>
          </div>
          <div className="flex min-h-[104px] items-center justify-center gap-2">
            {dealerCards.length > 0 ? (
              dealerCards.map((c, idx) => <PlayingCard key={idx} card={c} size="md" />)
            ) : (
              <span className="text-xs text-[#7c7568]">딜러 패 대기 중</span>
            )}
          </div>
        </div>

        {/* Player Hands */}
        <div className={`grid gap-4 ${hands.length > 1 ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
          {hands.length === 0 ? (
            <div className="flex min-h-[112px] items-center justify-center rounded-xl border border-dashed border-gold-500/20 text-xs text-[#7c7568]">
              베팅을 선택하고 딜(Deal) 버튼을 눌러 시작하세요.
            </div>
          ) : (
            hands.map((hand, idx) => {
              const ev = evaluateBlackjackHand(hand.cards);
              const isActive = phase === 'playing' && idx === activeIdx;
              return (
                <div
                  key={idx}
                  className={`rounded-2xl border p-4 text-center space-y-2.5 transition ${
                    isActive
                      ? 'border-gold-400 bg-gold-500/10 ring-2 ring-gold-300/60'
                      : 'border-gold-500/20 bg-felt-950/60'
                  }`}
                >
                  <div className="flex items-center justify-center gap-2 text-xs">
                    <span className="font-bold text-white">
                      {hands.length > 1 ? `핸드 ${idx + 1}` : 'PLAYER'}
                    </span>
                    <span className="rounded-full bg-felt-800 px-2.5 py-0.5 font-mono font-extrabold text-gold-300">
                      {ev.isSoft ? `Soft ${ev.total}` : ev.total}
                    </span>
                    <span className="font-mono text-[11px] text-[#bdb5a5]">
                      ({hand.wager.toLocaleString()}칩)
                    </span>
                    {hand.outcomeText && (
                      <span className="rounded bg-gold-500/20 px-2 py-0.5 text-[11px] font-bold text-gold-200">
                        {hand.outcomeText}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {hand.cards.map((c, ci) => (
                      <PlayingCard key={ci} card={c} size="md" />
                    ))}
                  </div>
                </div>
              );
            })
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
      </div>

      {/* Action Controls */}
      <div className="gold-card rounded-2xl p-5 space-y-4">
        {phase === 'playing' ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              type="button"
              onClick={handleHit}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 py-3.5 text-sm font-extrabold text-white shadow hover:brightness-110"
            >
              <PlusCircle className="h-4 w-4" />
              히트 (Hit)
            </button>
            <button
              type="button"
              onClick={handleStand}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-gold-400/50 bg-gold-500/20 py-3.5 text-sm font-extrabold text-gold-200 hover:bg-gold-500/30"
            >
              <Square className="h-4 w-4" />
              스탠드 (Stand)
            </button>
            <button
              type="button"
              disabled={!canDouble}
              onClick={handleDouble}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 py-3.5 text-sm font-bold text-sky-200 hover:bg-sky-500/30 disabled:opacity-35"
            >
              더블다운 (2×)
            </button>
            <button
              type="button"
              disabled={!canSplit}
              onClick={handleSplit}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/40 bg-purple-500/20 py-3.5 text-sm font-bold text-purple-200 hover:bg-purple-500/30 disabled:opacity-35"
            >
              <Layers className="h-4 w-4" />
              스플릿
            </button>
          </div>
        ) : (
          <>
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
              카드 배부 (Deal · {effectiveWager.toLocaleString()} 칩)
            </button>
          </>
        )}
      </div>
    </div>
  );
};
