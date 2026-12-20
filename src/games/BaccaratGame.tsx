import React, { useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { MathInsightPanel } from '../components/MathInsightPanel';
import { PlayingCard } from '../components/PlayingCard';
import { useCasino } from '../context/CasinoContext';
import {
  BaccaratBetTarget,
  BaccaratHandOutcome,
  dealBaccaratHand,
  evaluateBaccaratBet,
} from '../engine/baccarat';
import { detectMathToast } from '../engine/mathInsights';

const TARGETS: Array<{
  id: BaccaratBetTarget;
  label: string;
  odds: string;
  edge: string;
  cls: string;
}> = [
  {
    id: 'player',
    label: '플레이어 PLAYER',
    odds: '1 : 1',
    edge: 'HE 1.24%',
    cls: 'border-sky-400/40 bg-sky-900/40 hover:bg-sky-800/50',
  },
  {
    id: 'tie',
    label: '타이 TIE',
    odds: '8 : 1',
    edge: 'HE 14.36%',
    cls: 'border-emerald-400/40 bg-emerald-900/40 hover:bg-emerald-800/50',
  },
  {
    id: 'banker',
    label: '뱅커 BANKER',
    odds: '0.95 : 1',
    edge: 'HE 1.06%',
    cls: 'border-rose-400/40 bg-rose-900/40 hover:bg-rose-800/50',
  },
];

export const BaccaratGame: React.FC = () => {
  const { snapshot, currentPlayer, recordSoloRound, pushToast } = useCasino();
  const [wager, setWager] = useState(500);
  const [target, setTarget] = useState<BaccaratBetTarget>('banker');
  const [dealing, setDealing] = useState(false);
  const [lastHand, setLastHand] = useState<BaccaratHandOutcome | null>(null);
  const [roadmap, setRoadmap] = useState<BaccaratBetTarget[]>([]);
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'loss' | 'neutral' } | null>(null);

  const prevWagerRef = useRef<number | undefined>(undefined);
  const prevLostRef = useRef<boolean>(false);

  const tableLimit = snapshot?.config.tableLimit ?? 2000;
  const balance = currentPlayer?.balance ?? 0;
  const maxAllowed = Math.min(balance, tableLimit);
  const effectiveWager = Math.min(wager, maxAllowed);

  const handleDeal = async () => {
    if (dealing || !currentPlayer || currentPlayer.isBankrupt || effectiveWager <= 0) return;

    setDealing(true);
    setBanner(null);
    soundEngine.play('card');

    const hand = dealBaccaratHand();
    setLastHand(hand);

    await new Promise((r) => setTimeout(r, 650));
    if (hand.playerCards.length > 2 || hand.bankerCards.length > 2) {
      soundEngine.play('card');
      await new Promise((r) => setTimeout(r, 420));
    }

    const res = evaluateBaccaratBet(target, effectiveWager, hand);

    try {
      await recordSoloRound({
        gameType: 'baccarat',
        wager: res.wager,
        payout: res.payout,
        houseEdge: res.houseEdge,
        outcomeSummary: {
          target,
          winner: hand.winner,
          playerScore: hand.playerScore,
          bankerScore: hand.bankerScore,
        },
      });

      const nextRoadmap = [...roadmap, hand.winner].slice(-24);
      setRoadmap(nextRoadmap);

      let streak = 0;
      if (hand.winner !== 'tie') {
        for (let i = nextRoadmap.length - 1; i >= 0; i--) {
          if (nextRoadmap[i] === hand.winner) streak += 1;
          else if (nextRoadmap[i] !== 'tie') break;
        }
      }

      const winnerLabel =
        hand.winner === 'player' ? '플레이어 승' : hand.winner === 'banker' ? '뱅커 승' : '타이(무승부)';

      if (res.isPush) {
        setBanner({
          text: `${winnerLabel} (${hand.playerScore} vs ${hand.bankerScore}) · 무승부 원금 반환`,
          tone: 'neutral',
        });
      } else if (res.netProfit > 0) {
        soundEngine.play(target === 'tie' ? 'jackpot' : 'win');
        setBanner({
          text: `${winnerLabel} (${hand.playerScore} vs ${hand.bankerScore}) · +${res.netProfit.toLocaleString()} 칩 획득!`,
          tone: 'win',
        });
      } else {
        soundEngine.play('loss');
        setBanner({
          text: `${winnerLabel} (${hand.playerScore} vs ${hand.bankerScore}) · ${res.netProfit.toLocaleString()} 칩`,
          tone: 'loss',
        });
      }

      pushToast(
        detectMathToast({
          gameType: 'baccarat',
          wager: res.wager,
          prevWager: prevWagerRef.current,
          prevLost: prevLostRef.current,
          tableLimit,
          netProfit: res.netProfit,
          payout: res.payout,
          meta: {
            betOnTie: target === 'tie',
            roadmapStreak: streak,
          },
        }),
      );

      prevWagerRef.current = res.wager;
      prevLostRef.current = res.netProfit < 0;
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : '오류가 발생했습니다.',
        tone: 'loss',
      });
    } finally {
      setDealing(false);
    }
  };

  return (
    <div className="space-y-4">
      <MathInsightPanel gameType="baccarat" />

      <div className="felt-table rounded-2xl p-5 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-gold-300">BACCARAT</h2>
            <p className="text-[11px] text-[#bdb5a5]">표준 Punto Banco 3번째 카드 규칙</p>
          </div>
          {lastHand?.natural && (
            <span className="rounded-full border border-gold-300/60 bg-gold-500/20 px-3 py-1 font-mono text-xs font-extrabold text-gold-200">
              NATURAL {Math.max(lastHand.playerScore, lastHand.bankerScore)}!
            </span>
          )}
        </div>

        {/* Player vs Banker Table */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div
            className={`rounded-2xl border p-4 text-center space-y-3 transition ${
              lastHand?.winner === 'player'
                ? 'border-sky-400 bg-sky-950/40 ring-2 ring-sky-400/50'
                : 'border-gold-500/20 bg-felt-950/55'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold tracking-wider text-sky-300">PLAYER</span>
              <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 font-mono text-sm font-extrabold text-sky-200">
                {lastHand ? lastHand.playerScore : '-'}
              </span>
            </div>
            <div className="flex min-h-[104px] items-center justify-center gap-2">
              {lastHand ? (
                lastHand.playerCards.map((c, idx) => <PlayingCard key={idx} card={c} size="md" />)
              ) : (
                <span className="text-xs text-[#7d7567]">카드 대기 중</span>
              )}
            </div>
          </div>

          <div
            className={`rounded-2xl border p-4 text-center space-y-3 transition ${
              lastHand?.winner === 'banker'
                ? 'border-rose-400 bg-rose-950/40 ring-2 ring-rose-400/50'
                : 'border-gold-500/20 bg-felt-950/55'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold tracking-wider text-rose-300">BANKER</span>
              <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 font-mono text-sm font-extrabold text-rose-200">
                {lastHand ? lastHand.bankerScore : '-'}
              </span>
            </div>
            <div className="flex min-h-[104px] items-center justify-center gap-2">
              {lastHand ? (
                lastHand.bankerCards.map((c, idx) => <PlayingCard key={idx} card={c} size="md" />)
              ) : (
                <span className="text-xs text-[#7d7567]">카드 대기 중</span>
              )}
            </div>
          </div>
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

        {/* Roadmap (Bead Plate) */}
        <div className="space-y-1.5">
          <p className="text-[11px] text-[#a79e8d]">
            로드맵 기록표 (참고용 — 과거 줄은 다음 확률에 영향을 주지 않습니다)
          </p>
          <div className="flex flex-wrap gap-1.5 min-h-[28px] rounded-xl border border-gold-500/15 bg-felt-950/60 p-2">
            {roadmap.length === 0 ? (
              <span className="text-xs text-[#7c7568]">아직 기록이 없습니다.</span>
            ) : (
              roadmap.map((w, i) => (
                <span
                  key={i}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-extrabold text-white ${
                    w === 'player'
                      ? 'bg-sky-600'
                      : w === 'banker'
                        ? 'bg-rose-600'
                        : 'bg-emerald-600'
                  }`}
                >
                  {w === 'player' ? 'P' : w === 'banker' ? 'B' : 'T'}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Betting Controls */}
      <div className="gold-card rounded-2xl p-5 space-y-4">
        <ChipSelector
          value={effectiveWager}
          onChange={setWager}
          maxAllowed={maxAllowed}
          disabled={dealing}
        />

        <div className="grid grid-cols-3 gap-2.5">
          {TARGETS.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={dealing}
              onClick={() => {
                soundEngine.play('chip');
                setTarget(t.id);
              }}
              className={`rounded-xl border p-3.5 text-center transition ${t.cls} ${
                target === t.id ? 'ring-2 ring-gold-300 scale-[1.01]' : 'opacity-80 hover:opacity-100'
              }`}
            >
              <p className="text-xs font-extrabold text-white">{t.label}</p>
              <p className="mt-1 font-mono text-sm font-bold text-gold-300">{t.odds}</p>
              <p className="mt-0.5 font-mono text-[10px] text-[#c7bfb0]">{t.edge}</p>
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={dealing || effectiveWager <= 0 || !currentPlayer || currentPlayer.isBankrupt}
          onClick={handleDeal}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 py-3.5 text-sm font-extrabold text-felt-950 shadow-lg hover:brightness-110 disabled:opacity-45"
        >
          <Sparkles className="h-4 w-4" />
          {dealing ? '카드 배부 중...' : `카드 오픈 (${effectiveWager.toLocaleString()} 칩)`}
        </button>
      </div>
    </div>
  );
};
