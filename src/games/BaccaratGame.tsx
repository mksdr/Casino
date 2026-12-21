import { ArrowRight } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { ChipSelector } from '../components/ChipSelector';
import { GameInfoHeader } from '../components/GameInfoHeader';
import { keyedCards, PlayingCard } from '../components/PlayingCard';
import { useCasino, useRoundAnimation } from '../context/CasinoContext';
import {
  type BaccaratBetTarget,
  type BaccaratHandOutcome,
  type dealBaccaratHand,
  evaluateBaccaratBet,
} from '../engine/baccarat';
import { describeBaccaratHand, describeBaccaratThirdCard } from '../engine/beginnerHints';
import { detectMathToast } from '../engine/mathInsights';

const TARGETS: Array<{
  id: BaccaratBetTarget;
  label: string;
  odds: string;
  sub: string;
  mult: number;
  cls: string;
}> = [
  {
    id: 'player',
    label: '플레이어 승 (PLAYER)',
    odds: '2배 (1:1)',
    sub: '무승부 시 본전 반환',
    mult: 2,
    cls: 'border-sky-400/40 bg-navy/10 hover:bg-sky-800/50',
  },
  {
    id: 'tie',
    label: '무승부 (TIE)',
    odds: '9배 (8:1)',
    sub: '확률 약 9.5% · 주의',
    mult: 9,
    cls: 'border-emerald-400/40 bg-jade/10 hover:bg-emerald-800/50',
  },
  {
    id: 'banker',
    label: '뱅커 승 (BANKER)',
    odds: '1.95배 (0.95:1)',
    sub: '수수료 5% · 가장 유리',
    mult: 1.95,
    cls: 'border-rose-400/40 bg-vermilion/10 hover:bg-rose-800/50',
  },
];

export const BaccaratGame: React.FC = () => {
  const { snapshot, currentPlayer, playSolo, pushToast } = useCasino();
  const [wager, setWager] = useState(500);
  const [target, setTarget] = useState<BaccaratBetTarget>('banker');
  const [dealing, setDealing] = useState(false);
  const [lastHand, setLastHand] = useState<BaccaratHandOutcome | null>(null);
  const [roadmap, setRoadmap] = useState<Array<{ id: number; winner: BaccaratBetTarget }>>([]);
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'loss' | 'neutral' } | null>(
    null,
  );

  const roadmapSeqRef = useRef(0);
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

    try {
      const hand = (await playSolo({ kind: 'baccarat', target, wager: effectiveWager }))!
        .outcomeSummary as unknown as ReturnType<typeof dealBaccaratHand>;
      setLastHand(hand);

      await new Promise((r) => setTimeout(r, 650));
      if (hand.playerCards.length > 2 || hand.bankerCards.length > 2) {
        soundEngine.play('card');
        await new Promise((r) => setTimeout(r, 420));
      }

      const res = evaluateBaccaratBet(target, effectiveWager, hand);

      const nextRoadmap = [...roadmap, { id: ++roadmapSeqRef.current, winner: hand.winner }].slice(
        -24,
      );
      setRoadmap(nextRoadmap);

      let streak = 0;
      if (hand.winner !== 'tie') {
        for (let i = nextRoadmap.length - 1; i >= 0; i--) {
          if (nextRoadmap[i].winner === hand.winner) streak += 1;
          else if (nextRoadmap[i].winner !== 'tie') break;
        }
      }

      const winnerLabel =
        hand.winner === 'player'
          ? '플레이어 승'
          : hand.winner === 'banker'
            ? '뱅커 승'
            : '타이(무승부)';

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

  useRoundAnimation(dealing);

  const selectedTargetDef = TARGETS.find((t) => t.id === target) ?? TARGETS[2];
  const expectedReturn = Math.round(effectiveWager * selectedTargetDef.mult);

  return (
    <div className="game baccarat">
      <GameInfoHeader gameType="baccarat" />

      <div className="playfield rounded-sm p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">BACCARAT · 바카라</h2>
            <p className="text-[11px] text-ink">
              9에 가까운 쪽 맞히기 · 10/J/Q/K=0점 · 3번째 카드는 자동 배부
            </p>
          </div>
          {lastHand?.natural && (
            <span className="rounded-full border border-ink/60 bg-vermilion/20 px-3 py-1 font-mono text-xs font-extrabold text-ink">
              내추럴 {Math.max(lastHand.playerScore, lastHand.bankerScore)}! (즉시 승부)
            </span>
          )}
        </div>

        {/* Player vs Banker Table */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div
            className={`rounded-sm border p-4 text-center space-y-3 transition ${
              lastHand?.winner === 'player'
                ? 'border-sky-400 bg-navy/10 ring-2 ring-sky-400/50'
                : 'border-ink/20 bg-paper/55'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold tracking-wider text-navy">
                플레이어 패 (PLAYER)
              </span>
              <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 font-mono text-sm font-extrabold text-navy">
                {lastHand ? `${lastHand.playerScore}점` : '-'}
              </span>
            </div>
            <div className="flex min-h-[104px] items-center justify-center gap-2">
              {lastHand ? (
                keyedCards(lastHand.playerCards).map(({ card, key }) => (
                  <PlayingCard key={key} card={card} size="md" />
                ))
              ) : (
                <div className="deck" role="img" aria-label="카드 대기 중">
                  <PlayingCard card={{ suit: 'spades', rank: 'A', faceDown: true }} />
                </div>
              )}
            </div>
            <p className="min-h-[18px] font-mono text-[11px] text-ink/85">
              {lastHand
                ? describeBaccaratHand(lastHand.playerCards)
                : '파랑 팀 패 (내 패가 아닌 팀 이름)'}
            </p>
          </div>

          <div
            className={`rounded-sm border p-4 text-center space-y-3 transition ${
              lastHand?.winner === 'banker'
                ? 'border-rose-400 bg-vermilion/10 ring-2 ring-rose-400/50'
                : 'border-ink/20 bg-paper/55'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold tracking-wider text-vermilion">
                뱅커 패 (BANKER)
              </span>
              <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 font-mono text-sm font-extrabold text-vermilion">
                {lastHand ? `${lastHand.bankerScore}점` : '-'}
              </span>
            </div>
            <div className="flex min-h-[104px] items-center justify-center gap-2">
              {lastHand ? (
                keyedCards(lastHand.bankerCards).map(({ card, key }) => (
                  <PlayingCard key={key} card={card} size="md" />
                ))
              ) : (
                <div className="deck" role="img" aria-label="카드 대기 중">
                  <PlayingCard card={{ suit: 'spades', rank: 'A', faceDown: true }} />
                </div>
              )}
            </div>
            <p className="min-h-[18px] font-mono text-[11px] text-ink/85">
              {lastHand
                ? describeBaccaratHand(lastHand.bankerCards)
                : '빨강 팀 패 (뱅커에 걸어 이겨도 내 승리!)'}
            </p>
          </div>
        </div>

        {lastHand && (
          <p className="rounded-sm border border-ink/15 bg-paper/70 px-3 py-1.5 text-center text-[11px] text-ink">
            {describeBaccaratThirdCard(lastHand)}
          </p>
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

        {/* Roadmap (Bead Plate) */}
        <div className="space-y-1.5">
          <p className="text-[11px] text-ink">
            로드맵 기록표 (참고용 — 과거 줄은 다음 확률에 영향을 주지 않습니다)
          </p>
          <div className="flex flex-wrap gap-1.5 min-h-[28px] rounded-sm border border-ink/15 bg-paper/60 p-2">
            {roadmap.length === 0 ? (
              <span className="text-xs text-ink">아직 기록이 없습니다.</span>
            ) : (
              roadmap.map(({ id, winner: w }) => (
                <span
                  key={id}
                  className={`roadmap inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-extrabold text-paper ${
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
      <div className="print-panel rounded-sm p-5 space-y-4">
        <ChipSelector
          value={effectiveWager}
          onChange={setWager}
          maxAllowed={maxAllowed}
          disabled={dealing}
        />

        <div className="grid grid-cols-3 gap-2">
          {TARGETS.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={dealing}
              onClick={() => {
                soundEngine.play('chip');
                setTarget(t.id);
              }}
              className={`rounded-sm border p-3 text-center transition ${t.cls} ${
                target === t.id
                  ? 'ring-2 ring-vermilion scale-[1.01]'
                  : 'opacity-80 hover:opacity-100'
              }`}
            >
              <p className="text-[11px] font-extrabold text-ink leading-tight">{t.label}</p>
              <p className="mt-1 font-mono text-xs font-bold text-ink">{t.odds}</p>
              <p className="mt-0.5 text-[10px] text-ink/80">{t.sub}</p>
            </button>
          ))}
        </div>

        <p className="text-center text-[11px] text-ink">
          <strong>{selectedTargetDef.label}</strong>에{' '}
          <span className="font-mono font-bold">{effectiveWager.toLocaleString()}칩</span> 베팅 →
          적중 시{' '}
          <span className="font-mono font-extrabold text-jade">
            {expectedReturn.toLocaleString()}칩
          </span>{' '}
          수령 (원금 포함)
        </p>

        <button
          type="button"
          disabled={dealing || effectiveWager <= 0 || !currentPlayer || currentPlayer.isBankrupt}
          onClick={handleDeal}
          className="w-full inline-flex items-center justify-center gap-2 rounded-sm press py-3.5 text-sm font-extrabold text-paper hover:brightness-110 disabled:opacity-45"
        >
          <ArrowRight className="h-4 w-4" />
          {dealing ? '카드 배부 중...' : `카드 오픈 (${effectiveWager.toLocaleString()} 칩)`}
        </button>
      </div>
    </div>
  );
};
