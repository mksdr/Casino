import { ArrowRight, Lightbulb, RefreshCw, Wand2 } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { GameInfoHeader } from '../components/GameInfoHeader';
import { MiniCardStrip } from '../components/MiniCardStrip';
import { PlayingCard } from '../components/PlayingCard';
import { useCasino } from '../context/CasinoContext';
import { getVideoPokerHint } from '../engine/beginnerHints';
import type { Card } from '../engine/cards';
import { VIDEO_POKER_HAND_EXAMPLES } from '../engine/gameGuides';
import { detectMathToast } from '../engine/mathInsights';
import {
  evaluateVideoPokerHand,
  isFourCardFlushDraw,
  VIDEO_POKER_PAYTABLE,
} from '../engine/videoPoker';

const HAND_SLOTS = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5'] as const;

export const VideoPokerGame: React.FC = () => {
  const {
    snapshot,
    currentPlayer,
    playSolo,
    pushToast,
    beginnerHintsEnabled,
    toggleBeginnerHints,
  } = useCasino();
  const [wager, setWager] = useState(500);
  const pending = currentPlayer?.solo?.game === 'videopoker' ? currentPlayer.solo : null;
  const [lastHand, setHand] = useState<Card[]>([]);
  const hand = pending?.hand ?? lastHand;
  const phase = pending ? 'holding' : 'idle';
  const committedWager = pending?.wager ?? 0;
  const [held, setHeld] = useState<boolean[]>([false, false, false, false, false]);
  const currentRank = hand.length ? evaluateVideoPokerHand(hand).rankId : 'nothing';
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

  const handleDeal = async () => {
    if (busy) return;
    setBusy(true);
    try {
      setBanner(null);
      setHeld(Array(5).fill(false));
      await playSolo({ kind: 'videopoker', wager: effectiveWager });
      soundEngine.play('card');
    } catch (err) {
      setBanner({ text: String(err), tone: 'loss' });
    } finally {
      setBusy(false);
    }
  };

  const toggleHold = (idx: number) => {
    if (phase !== 'holding' || busy) return;
    soundEngine.play('chip');
    setHeld((prev) => prev.map((v, i) => (i === idx ? !v : v)));
  };

  const handleDraw = async () => {
    if (phase !== 'holding' || busy) return;
    setBusy(true);
    soundEngine.play('card');

    const fourCardFlush = isFourCardFlushDraw(hand, held);
    try {
      const finalHand = (await playSolo({ kind: 'draw', held }))!.outcomeSummary.hand as Card[];
      const evalFinal = evaluateVideoPokerHand(finalHand);
      const payout = committedWager * evalFinal.multiplier;
      const netProfit = payout - committedWager;

      setHand(finalHand);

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
    } finally {
      setBusy(false);
    }
  };

  const currentEval = hand.length === 5 ? evaluateVideoPokerHand(hand) : null;
  const hint = phase === 'holding' && hand.length === 5 ? getVideoPokerHint(hand) : null;

  const applyRecommendedHolds = () => {
    if (!hint || phase !== 'holding') return;
    soundEngine.play('chip');
    setHeld([...hint.held]);
  };

  return (
    <div className="game videopoker">
      <GameInfoHeader gameType="videopoker" />

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Card Table */}
        <div className="playfield rounded-sm p-5 lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">VIDEO POKER · 비디오 포커</h2>
              <p className="text-[11px] text-ink">
                {phase === 'holding'
                  ? '남길 카드(유지)를 눌러 고른 뒤 아래 교체 버튼을 누르세요!'
                  : '5장 받아 1번 교체 · J·Q·K·A 페어 이상부터 당첨 (2~10 페어는 꽝)'}
              </p>
            </div>
            {currentEval && currentEval.rankId !== 'nothing' ? (
              <span className="rounded-full border border-ink/60 bg-vermilion/20 px-3 py-1 text-xs font-extrabold text-ink">
                현재: {currentEval.name} (
                {currentEval.multiplier === 1 ? '1배 · 본전' : `${currentEval.multiplier}배`})
              </span>
            ) : phase === 'holding' ? (
              <span className="rounded-full border border-ink/25 bg-paper px-3 py-1 text-[11px] font-semibold text-ink">
                현재 완성 족보 없음
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 py-4">
            {hand.length === 5
              ? HAND_SLOTS.map((slot, idx) => (
                  <PlayingCard
                    key={slot}
                    card={hand[idx]}
                    size="lg"
                    held={phase === 'holding' && held[idx]}
                    recommended={phase === 'holding' && beginnerHintsEnabled && !!hint?.held[idx]}
                    onClick={phase === 'holding' ? () => toggleHold(idx) : undefined}
                  />
                ))
              : HAND_SLOTS.map((slot) => (
                  <PlayingCard
                    key={slot}
                    card={{ suit: 'spades', rank: 'A', faceDown: true }}
                    size="lg"
                  />
                ))}
          </div>

          {/* Beginner Hold Hint Banner (Toggleable, ON by default per visitor) */}
          {phase === 'holding' && (
            <div className="rounded-sm border border-jade/40 bg-jade/10 px-3 py-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-jade">
                  <Lightbulb className="h-3.5 w-3.5" />
                  초보 추천 힌트
                </span>
                <div className="flex items-center gap-1.5">
                  {beginnerHintsEnabled && hint && (
                    <button
                      type="button"
                      onClick={applyRecommendedHolds}
                      className="inline-flex items-center gap-1 rounded-sm border border-jade bg-paper px-2 py-0.5 text-[11px] font-bold text-jade hover:bg-jade/15"
                    >
                      <Wand2 className="h-3 w-3" />
                      추천 카드 자동 선택
                    </button>
                  )}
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
              </div>
              {beginnerHintsEnabled && hint ? (
                <p className="text-xs leading-snug text-ink">
                  <strong className="text-jade">{hint.title}</strong> — {hint.reason}
                </p>
              ) : (
                <p className="text-[11px] text-ink/75">
                  힌트가 꺼져 있습니다. 켜면 어떤 카드를 남기면 유리한지 카드 위에 표시해 드려요.
                </p>
              )}
            </div>
          )}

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

          {phase === 'holding' ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleDraw}
              className="w-full inline-flex items-center justify-center gap-2 rounded-sm press py-3.5 text-sm font-extrabold text-paper hover:brightness-110 disabled:opacity-45"
            >
              <RefreshCw className="h-4 w-4" />
              유지 {held.filter(Boolean).length}장 남기고 나머지 {5 - held.filter(Boolean).length}장
              교체 (Draw)
            </button>
          ) : (
            <div className="space-y-3">
              <ChipSelector value={effectiveWager} onChange={setWager} maxAllowed={maxAllowed} />
              <div className="flex items-center justify-between text-[11px] text-ink">
                <span>J·Q·K·A 페어부터 1배(본전) 회수 · 최대 800배</span>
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
                onClick={handleDeal}
                className="w-full inline-flex items-center justify-center gap-2 rounded-sm press py-3.5 text-sm font-extrabold text-paper hover:brightness-110 disabled:opacity-45"
              >
                <ArrowRight className="h-4 w-4" />
                5장 받기 (Deal · {effectiveWager.toLocaleString()} 칩)
              </button>
            </div>
          )}
        </div>

        {/* 9/6 Paytable with Mini Card Visuals */}
        <div className="print-panel rounded-sm p-5 lg:col-span-5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className="text-sm font-extrabold text-ink">포커 족보 &amp; 배당표</h3>
            <span className="font-mono text-[10px] text-ink">원금 포함 수령 · 2~10 페어는 꽝</span>
          </div>
          <div className="space-y-1 text-xs">
            {VIDEO_POKER_PAYTABLE.map((row) => {
              const hit = currentRank === row.id;
              const example =
                VIDEO_POKER_HAND_EXAMPLES[row.id as keyof typeof VIDEO_POKER_HAND_EXAMPLES];
              return (
                <div
                  key={row.id}
                  className={`rounded-sm border px-2.5 py-1.5 space-y-0.5 transition ${
                    hit
                      ? 'border-ink bg-vermilion/25 font-bold text-ink'
                      : 'border-ink/15 bg-paper/65 text-ink'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold">{row.name}</span>
                      <span className="ml-1.5 font-mono text-[10px] text-ink/75">
                        ({row.probabilityLabel})
                      </span>
                    </div>
                    <span className="shrink-0 font-mono font-extrabold text-vermilion">
                      {row.multiplier === 1 ? '1배 (본전)' : `${row.multiplier}배`}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] text-ink/80">{example.shortDesc}</span>
                    <MiniCardStrip cards={example.cards} compact />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
