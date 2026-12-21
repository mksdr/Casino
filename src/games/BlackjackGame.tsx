import {
  ArrowRight,
  Layers,
  Lightbulb,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  Square,
} from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { GameInfoHeader } from '../components/GameInfoHeader';
import { keyedCards, PlayingCard } from '../components/PlayingCard';
import { useCasino } from '../context/CasinoContext';
import { getBlackjackHint } from '../engine/beginnerHints';
import {
  canSplitHand,
  estimateBustProbabilityOnHit,
  evaluateBlackjackHand,
} from '../engine/blackjack';
import type { Card } from '../engine/cards';
import { detectMathToast } from '../engine/mathInsights';

interface PlayerHandState {
  cards: Card[];
  wager: number;
  isSplit: boolean;
  done: boolean;
  outcomeText?: string;
}

const HAND_SLOTS = ['hand-1', 'hand-2'] as const;

export const BlackjackGame: React.FC = () => {
  const {
    snapshot,
    currentPlayer,
    playSolo,
    pushToast,
    beginnerHintsEnabled,
    toggleBeginnerHints,
  } = useCasino();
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
  const [busy, setBusy] = useState(false);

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
    if (busy) return;
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  };
  const dealerEval = evaluateBlackjackHand(dealerCards);
  const hasHiddenDealerCard = dealerCards.some((c) => c.faceDown);
  const bustProb =
    phase === 'playing' && activeHand ? estimateBustProbabilityOnHit(activeHand.cards) : null;
  const hint =
    phase === 'playing' && activeHand
      ? getBlackjackHint(activeHand.cards, dealerCards[0], {
          canDouble: !!canDouble,
          canSplit: !!canSplit,
        })
      : null;

  return (
    <div className="game blackjack">
      <GameInfoHeader gameType="blackjack" />

      <div className="playfield rounded-sm p-5 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">BLACKJACK · 블랙잭</h2>
            <p className="text-[11px] text-ink">
              21에 가깝게 만들기 · 첫 2장 21은 2.5배 · 딜러는 17점 이상 멈춤
            </p>
          </div>
          {bustProb !== null &&
            (bustProb === 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-jade/40 bg-jade/12 px-3 py-1 font-mono text-[11px] font-bold text-jade">
                <ShieldCheck className="h-3.5 w-3.5" />
                안전! 1장 더 받아도 버스트 0%
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 font-mono text-[11px] font-bold text-vermilion">
                <ShieldAlert className="h-3.5 w-3.5" />
                1장 더 받으면 21 초과(버스트) {(bustProb * 100).toFixed(1)}%
              </span>
            ))}
        </div>

        {/* Dealer Hand */}
        <div className="space-y-2 text-center">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-ink/25 bg-paper/75 px-3 py-1 text-xs">
            <span className="font-bold text-ink">딜러 (DEALER)</span>
            <span className="font-mono font-extrabold text-ink">
              {dealerCards.length > 0
                ? hasHiddenDealerCard
                  ? `공개 ${dealerEval.total}점 + 숨긴 1장`
                  : `${dealerEval.total}점`
                : '-'}
              {dealerEval.isBust ? ' · 21 초과(버스트)' : ''}
            </span>
          </div>
          <div className="flex min-h-[104px] items-center justify-center gap-2">
            {dealerCards.length > 0 ? (
              keyedCards(dealerCards).map(({ card, key }) => (
                <PlayingCard key={key} card={card} size="md" />
              ))
            ) : (
              <div className="deck" role="img" aria-label="딜러 패 대기 중">
                <PlayingCard card={{ suit: 'spades', rank: 'A', faceDown: true }} />
              </div>
            )}
          </div>
        </div>

        {/* Player Hands */}
        <div className={`grid gap-4 ${hands.length > 1 ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
          {hands.length === 0 ? (
            <div className="flex min-h-[112px] items-center justify-center rounded-sm border border-dashed border-ink/20 px-3 text-center text-xs text-ink">
              칩 금액을 고르고 아래 &ldquo;카드 받기 (Deal)&rdquo; 버튼을 눌러 시작하세요.
            </div>
          ) : (
            HAND_SLOTS.slice(0, hands.length).map((slot, idx) => {
              const hand = hands[idx];
              const ev = evaluateBlackjackHand(hand.cards);
              const isActive = phase === 'playing' && idx === activeIdx;
              return (
                <div
                  key={slot}
                  className={`rounded-sm border p-4 text-center space-y-2.5 transition ${
                    isActive
                      ? 'border-ink bg-vermilion/10 ring-2 ring-vermilion/60'
                      : 'border-ink/20 bg-paper/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                    <span className="font-bold text-ink">
                      {hands.length > 1 ? `내 패 ${idx + 1}` : '내 패 (PLAYER)'}
                    </span>
                    <span className="rounded-full bg-paper px-2.5 py-0.5 font-mono font-extrabold text-ink">
                      {ev.isSoft ? `Soft ${ev.total}점 (A=11, 넘으면 1)` : `${ev.total}점`}
                    </span>
                    <span className="font-mono text-[11px] text-ink">
                      ({hand.wager.toLocaleString()}칩)
                    </span>
                    {hand.outcomeText && (
                      <span className="rounded bg-vermilion/20 px-2 py-0.5 text-[11px] font-bold text-ink">
                        {hand.outcomeText}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {keyedCards(hand.cards).map(({ card, key }) => (
                      <PlayingCard key={key} card={card} size="md" />
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {banner && (
          <div
            className={`rounded-sm border px-4 py-2.5 text-center text-xs font-bold ${
              banner.tone === 'win'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-jade'
                : banner.tone === 'loss'
                  ? 'border-rose-400/35 bg-rose-500/15 text-vermilion'
                  : 'border-ink/35 bg-vermilion/15 text-ink'
            }`}
          >
            {banner.text}
          </div>
        )}
      </div>

      {/* Action Controls */}
      <div className="print-panel rounded-sm p-5 space-y-3.5">
        {phase === 'playing' ? (
          <>
            {/* Beginner Hint Banner (Toggleable, ON by default per visitor) */}
            <div className="rounded-sm border border-jade/40 bg-jade/10 px-3 py-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-jade">
                  <Lightbulb className="h-3.5 w-3.5" />
                  초보 추천 힌트
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={beginnerHintsEnabled}
                  onClick={toggleBeginnerHints}
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold transition ${
                    beginnerHintsEnabled
                      ? 'border-jade bg-jade text-paper'
                      : 'border-ink/30 bg-paper text-ink'
                  }`}
                >
                  {beginnerHintsEnabled ? '켜짐 ON' : '꺼짐 OFF'}
                </button>
              </div>
              {beginnerHintsEnabled && hint ? (
                <p className="text-xs leading-snug text-ink">
                  <strong className="text-jade">추천: {hint.label}</strong> — {hint.reason}
                </p>
              ) : (
                <p className="text-[11px] text-ink/75">
                  힌트가 꺼져 있습니다. 켜면 수학적 기본 전략에 따른 추천 행동을 알려드려요.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => move('hit')}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-sm press py-3 px-2 text-center text-paper shadow hover:brightness-110 disabled:opacity-45 ${
                  beginnerHintsEnabled && hint?.action === 'hit'
                    ? 'ring-2 ring-jade ring-offset-2'
                    : ''
                }`}
              >
                {beginnerHintsEnabled && hint?.action === 'hit' && (
                  <span className="absolute -top-2 right-1.5 rounded-full bg-jade px-1.5 py-0.5 text-[9px] font-extrabold text-paper">
                    추천
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold">
                  <PlusCircle className="h-4 w-4 shrink-0" />
                  카드 1장 더
                </span>
                <span className="text-[10px] opacity-90">히트 (Hit)</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => move('stand')}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-sm border border-ink/50 bg-vermilion/20 py-3 px-2 text-center text-ink hover:bg-vermilion/30 disabled:opacity-45 ${
                  beginnerHintsEnabled && hint?.action === 'stand'
                    ? 'ring-2 ring-jade ring-offset-2'
                    : ''
                }`}
              >
                {beginnerHintsEnabled && hint?.action === 'stand' && (
                  <span className="absolute -top-2 right-1.5 rounded-full bg-jade px-1.5 py-0.5 text-[9px] font-extrabold text-paper">
                    추천
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold">
                  <Square className="h-3.5 w-3.5 shrink-0" />
                  여기서 멈추기
                </span>
                <span className="text-[10px] text-ink/80">스탠드 (Stand)</span>
              </button>

              <button
                type="button"
                disabled={busy || !canDouble}
                onClick={() => move('double')}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-sm border border-sky-400/40 bg-sky-500/20 py-3 px-2 text-center text-navy hover:bg-sky-500/30 disabled:opacity-35 ${
                  beginnerHintsEnabled && hint?.action === 'double'
                    ? 'ring-2 ring-jade ring-offset-2'
                    : ''
                }`}
              >
                {beginnerHintsEnabled && hint?.action === 'double' && (
                  <span className="absolute -top-2 right-1.5 rounded-full bg-jade px-1.5 py-0.5 text-[9px] font-extrabold text-paper">
                    추천
                  </span>
                )}
                <span className="text-xs sm:text-sm font-bold">베팅 2배·1장만</span>
                <span className="text-[10px] text-ink/80">더블다운 (첫 2장만)</span>
              </button>

              <button
                type="button"
                disabled={busy || !canSplit}
                onClick={() => move('split')}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-sm border border-purple-400/40 bg-purple-500/20 py-3 px-2 text-center text-navy hover:bg-purple-500/30 disabled:opacity-35 ${
                  beginnerHintsEnabled && hint?.action === 'split'
                    ? 'ring-2 ring-jade ring-offset-2'
                    : ''
                }`}
              >
                {beginnerHintsEnabled && hint?.action === 'split' && (
                  <span className="absolute -top-2 right-1.5 rounded-full bg-jade px-1.5 py-0.5 text-[9px] font-extrabold text-paper">
                    추천
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold">
                  <Layers className="h-3.5 w-3.5 shrink-0" />패 나누기
                </span>
                <span className="text-[10px] text-ink/80">스플릿 (같은 점수 2장)</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <ChipSelector value={effectiveWager} onChange={setWager} maxAllowed={maxAllowed} />
            <div className="flex items-center justify-between text-[11px] text-ink">
              <span>
                일반 승리 <strong className="font-mono">2배 (1:1)</strong> · 첫 2장 21{' '}
                <strong className="font-mono text-jade">2.5배 (3:2)</strong>
              </span>
              <button
                type="button"
                onClick={toggleBeginnerHints}
                className="inline-flex items-center gap-1 font-semibold text-jade underline-offset-2 hover:underline"
              >
                <Lightbulb className="h-3 w-3" />
                초보 힌트 {beginnerHintsEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
            <button
              type="button"
              disabled={busy || effectiveWager <= 0 || !currentPlayer || currentPlayer.isBankrupt}
              onClick={() => move('blackjack')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-sm press py-3.5 text-sm font-extrabold text-paper hover:brightness-110 disabled:opacity-45"
            >
              <ArrowRight className="h-4 w-4" />
              카드 받기 (Deal · {effectiveWager.toLocaleString()} 칩)
            </button>
          </>
        )}
      </div>
    </div>
  );
};
