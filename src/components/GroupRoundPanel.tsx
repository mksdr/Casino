import { ArrowRight, Flame, HelpCircle, Radio, TrendingUp, Users } from 'lucide-react';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import type { GroupBet, GroupRound, Player, RouletteVariant } from '../adapters/types';
import { useCasino } from '../context/CasinoContext';
import {
  type BaccaratBetTarget,
  type BaccaratHandOutcome,
  formatBaccaratTarget,
} from '../engine/baccarat';
import { multiplierAtSeconds } from '../engine/crash';
import { getGameGuide } from '../engine/gameGuides';
import { GAME_META } from '../engine/mathInsights';
import {
  formatRouletteBetLabel,
  type RouletteBetKind,
  type RoulettePocket,
} from '../engine/roulette';
import { formatSicBoBetLabel, type SicBoBetKind, type SicBoOutcome } from '../engine/sicbo';
import { ChipSelector } from './ChipSelector';
import { DieFace } from './DieFace';
import { keyedCards, PlayingCard } from './PlayingCard';
import { RouletteWheel } from './RouletteWheel';

const DICE_SLOTS = ['die-1', 'die-2', 'die-3'] as const;

interface GroupRoundPanelProps {
  round: GroupRound;
  bets: GroupBet[];
  player: Player;
  tableLimit: number;
  onPlaceBet: (wager: number, betPayload: Record<string, unknown>) => Promise<void>;
  onCashoutCrash?: (multiplier: number, claimedAtMs: number) => Promise<GroupBet | null>;
}

const ROULETTE_QUICK_CHOICES: Array<{
  kind: RouletteBetKind;
  label: string;
  odds: string;
  cls: string;
}> = [
  { kind: 'red', label: '빨강 (RED)', odds: '2배 (1:1)', cls: 'solid-bet bg-vermilion' },
  { kind: 'black', label: '검정 (BLACK)', odds: '2배 (1:1)', cls: 'solid-bet bg-ink' },
  { kind: 'even', label: '짝수', odds: '2배 (1:1)', cls: 'bg-paper border-ink/30' },
  { kind: 'odd', label: '홀수', odds: '2배 (1:1)', cls: 'bg-paper border-ink/30' },
  { kind: 'dozen1', label: '1~12', odds: '3배 (2:1)', cls: 'bg-paper border-ink/30' },
  { kind: 'dozen2', label: '13~24', odds: '3배 (2:1)', cls: 'bg-paper border-ink/30' },
  { kind: 'dozen3', label: '25~36', odds: '3배 (2:1)', cls: 'bg-paper border-ink/30' },
  { kind: 'straight', label: '초록 0', odds: '36배 (35:1)', cls: 'solid-bet bg-jade' },
];

const SICBO_QUICK_CHOICES: Array<{ kind: SicBoBetKind; label: string; odds: string }> = [
  { kind: 'small', label: '소 · 합 4~10 (트리플 패배)', odds: '2배 (1:1)' },
  { kind: 'big', label: '대 · 합 11~17 (트리플 패배)', odds: '2배 (1:1)' },
  { kind: 'odd', label: '홀수 합 (트리플 패배)', odds: '2배 (1:1)' },
  { kind: 'even', label: '짝수 합 (트리플 패배)', odds: '2배 (1:1)' },
  { kind: 'any_triple', label: '아무 트리플 (같은 눈 3개)', odds: '31배 (30:1)' },
];

const BACCARAT_GROUP_CHOICES: Array<{ id: BaccaratBetTarget; label: string; odds: string }> = [
  { id: 'player', label: '플레이어 승 (PLAYER)', odds: '2배 (1:1)' },
  { id: 'tie', label: '무승부 (TIE)', odds: '9배 (8:1)' },
  { id: 'banker', label: '뱅커 승 (BANKER)', odds: '1.95배 (0.95:1)' },
];

export const GroupRoundPanel: React.FC<GroupRoundPanelProps> = ({
  round,
  bets,
  player,
  tableLimit,
  onPlaceBet,
  onCashoutCrash,
}) => {
  const { openGuideModal, getServerNow } = useCasino();
  const [wager, setWager] = useState(Math.min(500, player.balance, tableLimit));
  const [selectedRoulette, setSelectedRoulette] = useState<{
    kind: RouletteBetKind;
    value?: string;
  }>({
    kind: 'red',
  });
  const [selectedBaccarat, setSelectedBaccarat] = useState<BaccaratBetTarget>('banker');
  const [selectedSicBo, setSelectedSicBo] = useState<SicBoBetKind>('big');
  const [liveCrashMult, setLiveCrashMult] = useState(1.0);
  const [countdownMs, setCountdownMs] = useState(0);
  const [pendingCashoutMult, setPendingCashoutMult] = useState<number | null>(null);
  const [cashoutNotice, setCashoutNotice] = useState<string | null>(null);
  const [cashingOut, setCashingOut] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const myBets = useMemo(() => bets.filter((b) => b.playerId === player.id), [bets, player.id]);
  const myTotalWager = useMemo(() => myBets.reduce((s, b) => s + b.wager, 0), [myBets]);
  const remainingLimit = Math.max(0, Math.min(player.balance, tableLimit - myTotalWager));

  // Reset cashout feedback when a new group round starts
  const [prevRoundId, setPrevRoundId] = useState(round.id);
  if (prevRoundId !== round.id) {
    setPrevRoundId(round.id);
    setCashoutNotice(null);
    setPendingCashoutMult(null);
  }

  useEffect(() => {
    if (round.gameType !== 'crash') return;
    if (round.status === 'settled' && round.result?.crashPoint) {
      setCountdownMs(0);
      setLiveCrashMult(Number(round.result.crashPoint));
      return;
    }
    if (round.status !== 'revealing' || !round.config?.startedAtMs) {
      setCountdownMs(0);
      setLiveCrashMult(1.0);
      return;
    }

    const startMs = Number(round.config.startedAtMs);
    let rafId = 0;
    const loop = () => {
      const nowMs = getServerNow();
      if (nowMs < startMs) {
        setCountdownMs(startMs - nowMs);
        setLiveCrashMult(1.0);
      } else {
        setCountdownMs(0);
        const elapsed = Math.max(0, (nowMs - startMs) / 1000);
        setLiveCrashMult(multiplierAtSeconds(elapsed));
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [round.gameType, round.status, round.config, round.result, getServerNow]);

  const statusBadge =
    round.status === 'betting'
      ? { label: '베팅 접수 중', cls: 'bg-emerald-500/20 text-jade border-emerald-400/40' }
      : round.status === 'locked'
        ? {
            label: '베팅 마감 · 추첨 대기',
            cls: 'bg-amber-500/20 text-vermilion border-amber-400/40',
          }
        : round.status === 'revealing'
          ? { label: 'LIVE 진행 중!', cls: 'bg-vermilion/25 text-ink border-ink/50' }
          : { label: '정산 완료', cls: 'bg-zinc-700/40 text-zinc-200 border-zinc-500/40' };

  const handleSubmit = async () => {
    if (submitting || round.status !== 'betting') return;
    const betAmt = Math.min(wager, remainingLimit);
    if (betAmt <= 0) return;

    setSubmitting(true);
    setError(null);
    try {
      if (round.gameType === 'roulette') {
        const value =
          selectedRoulette.kind === 'straight' ? (selectedRoulette.value ?? '0') : undefined;
        await onPlaceBet(betAmt, {
          kind: selectedRoulette.kind,
          value,
          label: formatRouletteBetLabel({ kind: selectedRoulette.kind, value }),
        });
      } else if (round.gameType === 'baccarat') {
        await onPlaceBet(betAmt, {
          target: selectedBaccarat,
          label: formatBaccaratTarget(selectedBaccarat),
        });
      } else if (round.gameType === 'crash') {
        if (myBets.length > 0) {
          throw new Error('크래시 단체전은 라운드당 1회만 베팅할 수 있습니다.');
        }
        await onPlaceBet(betAmt, {
          label: '크래시 참가',
        });
      } else if (round.gameType === 'sicbo') {
        await onPlaceBet(betAmt, {
          kind: selectedSicBo,
          label: formatSicBoBetLabel({ kind: selectedSicBo }),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '베팅 접수 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGroupCashout = async () => {
    if (!onCashoutCrash || cashingOut || round.status !== 'revealing' || countdownMs > 0) return;
    const claimedAtMs = getServerNow();
    const startMs = Number(round.config?.startedAtMs ?? 0);
    const frozenMult = Math.max(
      1.01,
      multiplierAtSeconds(Math.max(0, (claimedAtMs - startMs) / 1000)),
    );
    setCashingOut(true);
    setPendingCashoutMult(frozenMult);
    setCashoutNotice(null);
    try {
      const bet = await onCashoutCrash(frozenMult, claimedAtMs);
      if (!bet) {
        setCashoutNotice('아쉽게도 이미 크래시된 시점이었습니다.');
      }
    } catch (err) {
      setCashoutNotice(
        err instanceof Error ? err.message : '캐시아웃 처리 중 오류가 발생했습니다.',
      );
    } finally {
      setCashingOut(false);
      setPendingCashoutMult(null);
    }
  };

  const rouletteVariant = (round.config?.rouletteVariant as RouletteVariant) ?? 'european';
  const guide = getGameGuide(round.gameType, rouletteVariant);
  const resultPocket = (round.result?.pocket as RoulettePocket | undefined) ?? null;
  const baccaratResult = round.result as unknown as BaccaratHandOutcome | null;
  const sicBoResult = round.result as unknown as SicBoOutcome | null;
  const myCrashBet = round.gameType === 'crash' ? (myBets[0] ?? null) : null;

  return (
    <div className="print-panel rounded-sm border-ink/50 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-vermilion/20 text-ink ">
            <Radio className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold text-ink">
                단체 동시 베팅 라운드 · {GAME_META[round.gameType].name}
              </h3>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}
              >
                {statusBadge.label}
              </span>
            </div>
            <p className="text-[11px] text-ink">
              호스트 진행 공용 라운드 · 전광판(`/display`)과 동시에 진행됩니다.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-full border border-ink/25 bg-paper/70 px-3 py-1 text-xs text-ink">
          <Users className="h-3.5 w-3.5" />
          <span className="font-mono font-bold">{bets.length}건 베팅</span>
        </div>
      </div>

      {/* Quick Beginner Rule Strip for Group Round */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-ink/20 bg-paper/80 px-3 py-2 text-left text-xs text-ink">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="font-bold text-ink">{guide.oneLineGoal}</p>
          <p className="text-[11px] text-ink/80">
            <strong className="text-vermilion">주의:</strong> {guide.watchOut}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            openGuideModal(
              round.gameType,
              round.gameType === 'roulette' ? rouletteVariant : undefined,
            )
          }
          className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-vermilion/50 bg-vermilion/10 px-2.5 py-1 text-[11px] font-bold text-vermilion hover:bg-vermilion/20"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          규칙·예시 보기
        </button>
      </div>

      {/* ROULETTE GROUP */}
      {round.gameType === 'roulette' && (
        <div className="grid gap-4 md:grid-cols-12 items-center">
          <div className="md:col-span-5 flex flex-col items-center gap-2">
            <RouletteWheel
              variant={rouletteVariant}
              targetPocket={resultPocket}
              spinning={round.status === 'revealing'}
              size={200}
            />
          </div>
          <div className="md:col-span-7 space-y-3">
            {round.status === 'betting' && !player.isBankrupt ? (
              <>
                <ChipSelector
                  value={Math.min(wager, remainingLimit)}
                  onChange={setWager}
                  maxAllowed={remainingLimit}
                  disabled={submitting || remainingLimit <= 0}
                  label="단체전 베팅 금액"
                />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {ROULETTE_QUICK_CHOICES.map((opt) => {
                    const isSelected =
                      selectedRoulette.kind === opt.kind &&
                      (opt.kind !== 'straight' || selectedRoulette.value === '0');
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() =>
                          setSelectedRoulette({
                            kind: opt.kind,
                            value: opt.kind === 'straight' ? '0' : undefined,
                          })
                        }
                        className={`rounded-sm border px-2.5 py-2.5 text-center transition ${opt.cls} ${
                          isSelected
                            ? 'ring-2 ring-ink ring-offset-2'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                      >
                        <div className="text-xs font-bold text-ink">{opt.label}</div>
                        <div className="font-mono text-[10px] text-ink">{opt.odds}</div>
                      </button>
                    );
                  })}
                </div>
                {error && <p className="text-xs text-vermilion">{error}</p>}
                <button
                  type="button"
                  disabled={submitting || remainingLimit <= 0}
                  onClick={handleSubmit}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-sm press py-3 text-sm font-extrabold text-paper"
                >
                  <ArrowRight className="h-4 w-4" />
                  {Math.min(wager, remainingLimit).toLocaleString()}칩 단체 베팅 접수
                </button>
              </>
            ) : (
              <div className="rounded-sm border border-ink/20 bg-paper/70 p-4 text-center text-xs text-ink">
                {round.status === 'locked' && '베팅이 마감되었습니다. 곧 휠이 회전합니다!'}
                {round.status === 'revealing' && '휠 회전 중! 대형 전광판을 주목하세요!'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BACCARAT GROUP */}
      {round.gameType === 'baccarat' && (
        <div className="space-y-4">
          {baccaratResult && baccaratResult.playerCards && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-sm border border-sky-400/30 bg-paper/70 p-3 text-center space-y-2">
                <p className="font-mono text-xs font-bold text-navy">
                  PLAYER · {baccaratResult.playerScore}
                </p>
                <div className="flex justify-center gap-1.5">
                  {keyedCards(baccaratResult.playerCards).map(({ card, key }) => (
                    <PlayingCard key={key} card={card} size="sm" />
                  ))}
                </div>
              </div>
              <div className="rounded-sm border border-rose-400/30 bg-paper/70 p-3 text-center space-y-2">
                <p className="font-mono text-xs font-bold text-vermilion">
                  BANKER · {baccaratResult.bankerScore}
                </p>
                <div className="flex justify-center gap-1.5">
                  {keyedCards(baccaratResult.bankerCards).map(({ card, key }) => (
                    <PlayingCard key={key} card={card} size="sm" />
                  ))}
                </div>
              </div>
            </div>
          )}

          {round.status === 'betting' && !player.isBankrupt ? (
            <div className="space-y-3">
              <ChipSelector
                value={Math.min(wager, remainingLimit)}
                onChange={setWager}
                maxAllowed={remainingLimit}
                disabled={submitting || remainingLimit <= 0}
                label="단체전 바카라 베팅"
              />
              <div className="grid grid-cols-3 gap-2">
                {BACCARAT_GROUP_CHOICES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedBaccarat(opt.id)}
                    className={`rounded-sm border px-2 py-2.5 text-center transition ${
                      selectedBaccarat === opt.id
                        ? 'border-ink bg-vermilion/20 text-ink ring-2 ring-vermilion'
                        : 'border-ink/25 bg-paper text-ink'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{opt.label}</div>
                    <div className="mt-0.5 font-mono text-[10px] font-bold">{opt.odds}</div>
                  </button>
                ))}
              </div>
              {error && <p className="text-xs text-vermilion">{error}</p>}
              <button
                type="button"
                disabled={submitting || remainingLimit <= 0}
                onClick={handleSubmit}
                className="w-full rounded-sm press py-3 text-sm font-extrabold text-paper"
              >
                {Math.min(wager, remainingLimit).toLocaleString()}칩 베팅 접수
              </button>
            </div>
          ) : (
            <div className="rounded-sm border border-ink/20 bg-paper/70 p-3 text-center text-xs text-ink">
              {round.status === 'locked' && '베팅 마감! 호스트가 곧 카드를 오픈합니다.'}
              {round.status === 'revealing' && '카드가 공개되었습니다! 곧 정산됩니다.'}
            </div>
          )}
        </div>
      )}

      {/* CRASH GROUP */}
      {round.gameType === 'crash' && (
        <div className="space-y-4">
          <div className="rounded-sm border border-ink/30 bg-paper/90 p-5 text-center space-y-2">
            <p className="text-xs text-ink">단체전 실시간 배율</p>
            {round.status === 'revealing' && countdownMs > 0 && (
              <p className="inline-flex items-center gap-1 rounded-full bg-vermilion/20 px-3 py-1 font-mono text-xs font-extrabold text-vermilion">
                발사 카운트다운 {(countdownMs / 1000).toFixed(1)}초 · 곧 1.00x 동시 출발!
              </p>
            )}
            <p
              className={`font-mono text-5xl font-extrabold tabular-nums ${
                pendingCashoutMult !== null
                  ? 'text-jade'
                  : round.status === 'revealing'
                    ? 'text-ink'
                    : round.status === 'settled'
                      ? 'text-vermilion'
                      : 'text-ink'
              }`}
            >
              {(pendingCashoutMult ?? liveCrashMult).toFixed(2)}x
            </p>
            {round.status === 'revealing' && myCrashBet && !myCrashBet.cashoutMultiplier && (
              <button
                type="button"
                disabled={cashingOut || countdownMs > 0}
                onClick={handleGroupCashout}
                className="mt-2 w-full max-w-sm inline-flex items-center justify-center gap-2 rounded-sm press py-4 text-base font-extrabold text-paper disabled:opacity-60"
              >
                <TrendingUp className="h-5 w-5" />
                {countdownMs > 0
                  ? `발사 대기 중... (${(countdownMs / 1000).toFixed(1)}초)`
                  : pendingCashoutMult !== null
                    ? `${pendingCashoutMult.toFixed(2)}x 캐시아웃 확정 중...`
                    : `지금 멈추기 · 캐시아웃! (${Math.floor(myCrashBet.wager * liveCrashMult).toLocaleString()} 칩 수령)`}
              </button>
            )}
            {cashoutNotice && <p className="text-xs font-bold text-vermilion">{cashoutNotice}</p>}
            {myCrashBet && myCrashBet.cashoutMultiplier && (
              <p className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 font-mono text-xs font-bold text-jade">
                ✓ {myCrashBet.cashoutMultiplier.toFixed(2)}x 캐시아웃 완료!
              </p>
            )}
            {round.status === 'settled' && (
              <p className="inline-flex items-center gap-1 text-xs font-bold text-vermilion">
                <Flame className="h-4 w-4" />
                {Number(round.result?.crashPoint ?? 1).toFixed(2)}x에서 크래시!
              </p>
            )}
          </div>

          {round.status === 'betting' && !player.isBankrupt && myBets.length === 0 && (
            <div className="space-y-3">
              <ChipSelector
                value={Math.min(wager, remainingLimit)}
                onChange={setWager}
                maxAllowed={remainingLimit}
                disabled={submitting || remainingLimit <= 0}
                label="단체전 크래시 참가 베팅"
              />
              {error && <p className="text-xs text-vermilion">{error}</p>}
              <button
                type="button"
                disabled={submitting || remainingLimit <= 0}
                onClick={handleSubmit}
                className="w-full rounded-sm press py-3 text-sm font-extrabold text-paper"
              >
                {Math.min(wager, remainingLimit).toLocaleString()}칩 크래시 탑승
              </button>
            </div>
          )}
        </div>
      )}

      {/* SIC BO GROUP */}
      {round.gameType === 'sicbo' && (
        <div className="space-y-4">
          {sicBoResult && sicBoResult.dice && (
            <div className="flex flex-col items-center gap-2 rounded-sm border border-ink/25 bg-paper/75 p-4">
              <div className="flex gap-3">
                {DICE_SLOTS.map((slot, i) => (
                  <DieFace
                    key={slot}
                    value={sicBoResult.dice[i]}
                    rolling={round.status === 'revealing'}
                    size={56}
                  />
                ))}
              </div>
              <p className="font-mono text-sm font-bold text-ink">
                합계 {sicBoResult.sum} {sicBoResult.isTriple ? '(TRIPLE!)' : ''}
              </p>
            </div>
          )}

          {round.status === 'betting' && !player.isBankrupt ? (
            <div className="space-y-3">
              <ChipSelector
                value={Math.min(wager, remainingLimit)}
                onChange={setWager}
                maxAllowed={remainingLimit}
                disabled={submitting || remainingLimit <= 0}
                label="단체전 다이사이 베팅"
              />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {SICBO_QUICK_CHOICES.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => setSelectedSicBo(opt.kind)}
                    className={`rounded-sm border px-2.5 py-2.5 text-center text-xs font-bold transition ${
                      selectedSicBo === opt.kind
                        ? 'border-ink bg-vermilion/20 text-ink ring-2 ring-vermilion'
                        : 'border-ink/25 bg-paper text-ink'
                    }`}
                  >
                    <div>{opt.label}</div>
                    <div className="font-mono text-[10px] text-ink">{opt.odds}</div>
                  </button>
                ))}
              </div>
              {error && <p className="text-xs text-vermilion">{error}</p>}
              <button
                type="button"
                disabled={submitting || remainingLimit <= 0}
                onClick={handleSubmit}
                className="w-full rounded-sm press py-3 text-sm font-extrabold text-paper"
              >
                {Math.min(wager, remainingLimit).toLocaleString()}칩 베팅 접수
              </button>
            </div>
          ) : (
            <div className="rounded-sm border border-ink/20 bg-paper/70 p-3 text-center text-xs text-ink">
              {round.status === 'locked' && '베팅 마감! 곧 주사위를 굴립니다.'}
              {round.status === 'revealing' && '주사위 굴리는 중! 전광판을 주목하세요!'}
            </div>
          )}
        </div>
      )}

      {/* Player's placed bets summary */}
      {myBets.length > 0 && (
        <div className="rounded-sm border border-emerald-400/25 bg-jade/10 p-3 space-y-1">
          <p className="text-[11px] font-bold text-jade">내 단체전 베팅 내역</p>
          <div className="flex flex-wrap gap-1.5">
            {myBets.map((b) => (
              <span
                key={b.id}
                className="rounded-full border border-emerald-400/30 bg-paper px-2.5 py-0.5 font-mono text-[11px] text-jade"
              >
                {String(b.betPayload.label ?? b.betPayload.kind ?? '참가')} ·{' '}
                {b.wager.toLocaleString()}칩
                {b.cashoutMultiplier ? ` (${b.cashoutMultiplier.toFixed(2)}x 탈출)` : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
