import React, { useRef, useState } from 'react';
import { Layers, PlusCircle, ShieldAlert, Sparkles, Square } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { MathInsightPanel } from '../components/MathInsightPanel';
import { PlayingCard } from '../components/PlayingCard';
import { useCasino } from '../context/CasinoContext';
import {
  canSplitHand,
  estimateBustProbabilityOnHit,
  evaluateBlackjackHand,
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

export const BlackjackGame: React.FC = () => {
  const { snapshot, currentPlayer, playSolo, pushToast } = useCasino();
  const [wager, setWager] = useState(500);
  const pending = currentPlayer?.solo?.game === 'blackjack' ? currentPlayer.solo : null;
  const phase = pending ? 'playing' : 'idle';
  const [last, setLast] = useState<{ hands: PlayerHandState[]; dealer: Card[] }>({
    hands: [],
    dealer: [],
  });
  const hands = pending?.hands ?? last.hands;
  const dealerCards = pending?.dealer ?? last.dealer;
  const activeIdx = pending?.index ?? 0;
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'loss' | 'neutral' } | null>(
    null,
  );

  const prevWagerRef = useRef<number | undefined>(undefined);
  const prevLostRef = useRef<boolean>(false);

  const tableLimit = snapshot?.config.tableLimit ?? 2000;
  const balance = currentPlayer?.balance ?? 0;
  const maxAllowed = Math.min(balance, tableLimit);
  const effectiveWager = Math.min(wager, maxAllowed);

  const activeHand = hands[activeIdx];
  const canDouble = pending && activeHand?.cards.length === 2 && activeHand.wager <= balance;
  const canSplit = canDouble && hands.length === 1 && canSplitHand(activeHand.cards);
  const move = async (kind: 'blackjack' | 'hit' | 'stand' | 'double' | 'split') => {
    try {
      setBanner(null);
      soundEngine.play('card');
      const result = await playSolo(
        kind === 'blackjack' ? { kind, wager: effectiveWager } : { kind },
      );
      if (!result) return;
      const final = result.outcomeSummary as unknown as typeof last;
      setLast(final);
      const { wager, payout } = result;
      const netProfit = payout - wager;
      const blackjackNatural = final.hands.some(
        (h) => !h.isSplit && evaluateBlackjackHand(h.cards).isBlackjack,
      );
      if (netProfit)
        soundEngine.play(netProfit < 0 ? 'loss' : blackjackNatural ? 'jackpot' : 'win');
      setBanner(
        netProfit === 0
          ? { text: '푸시 (무승부) · 원금 반환', tone: 'neutral' }
          : {
              text: (netProfit > 0 ? '승리! +' : '패배 · ') + netProfit.toLocaleString() + ' 칩',
              tone: netProfit > 0 ? 'win' : 'loss',
            },
      );
      pushToast(
        detectMathToast({
          gameType: 'blackjack',
          wager,
          payout,
          netProfit,
          tableLimit,
          prevWager: prevWagerRef.current,
          prevLost: prevLostRef.current,
          meta: {
            blackjackNatural,
            playerBusted: final.hands.every((h) => evaluateBlackjackHand(h.cards).isBust),
            dealerWouldBust: evaluateBlackjackHand(final.dealer).isBust,
          },
        }),
      );
      prevWagerRef.current = wager;
      prevLostRef.current = netProfit < 0;
    } catch (err) {
      setBanner({ text: String(err), tone: 'loss' });
    }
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
              onClick={() => move('hit')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 py-3.5 text-sm font-extrabold text-white shadow hover:brightness-110"
            >
              <PlusCircle className="h-4 w-4" />
              히트 (Hit)
            </button>
            <button
              type="button"
              onClick={() => move('stand')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-gold-400/50 bg-gold-500/20 py-3.5 text-sm font-extrabold text-gold-200 hover:bg-gold-500/30"
            >
              <Square className="h-4 w-4" />
              스탠드 (Stand)
            </button>
            <button
              type="button"
              disabled={!canDouble}
              onClick={() => move('double')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 py-3.5 text-sm font-bold text-sky-200 hover:bg-sky-500/30 disabled:opacity-35"
            >
              더블다운 (2×)
            </button>
            <button
              type="button"
              disabled={!canSplit}
              onClick={() => move('split')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/40 bg-purple-500/20 py-3.5 text-sm font-bold text-purple-200 hover:bg-purple-500/30 disabled:opacity-35"
            >
              <Layers className="h-4 w-4" />
              스플릿
            </button>
          </div>
        ) : (
          <>
            <ChipSelector value={effectiveWager} onChange={setWager} maxAllowed={maxAllowed} />
            <button
              type="button"
              disabled={effectiveWager <= 0 || !currentPlayer || currentPlayer.isBankrupt}
              onClick={() => move('blackjack')}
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
