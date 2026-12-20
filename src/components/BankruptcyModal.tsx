import React from 'react';
import { AlertTriangle, Award, RefreshCw, TrendingDown } from 'lucide-react';
import { GameRoundRecord, Player } from '../adapters/types';

interface BankruptcyModalProps {
  player: Player;
  playerRounds: GameRoundRecord[];
  onSwitchVisitor: () => void;
}

export const BankruptcyModal: React.FC<BankruptcyModalProps> = ({
  player,
  playerRounds,
  onSwitchVisitor,
}) => {
  if (!player.isBankrupt) return null;

  const netProfit = player.balance - player.totalGranted;
  const totalExpectedLoss = playerRounds.reduce((sum, r) => sum + r.theoreticalEv, 0);
  const avgHouseEdge =
    player.totalWagered > 0
      ? (Math.abs(totalExpectedLoss) / player.totalWagered) * 100
      : 2.7;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="gold-card gold-glow relative w-full max-w-lg rounded-2xl border-rose-500/40 p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/15 text-rose-300">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-rose-300">
              Gambler&apos;s Ruin · 게임 오버
            </p>
            <h2 className="text-xl font-bold text-[#faf4e8]">
              {player.nickname}님, 보유 칩이 모두 소진되었습니다
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-gold-500/20 bg-felt-950/70 p-3">
            <p className="text-[11px] text-[#a79e8d]">총 플레이 판수</p>
            <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
              {player.roundsPlayed}판
            </p>
          </div>
          <div className="rounded-xl border border-gold-500/20 bg-felt-950/70 p-3">
            <p className="text-[11px] text-[#a79e8d]">최고 보유 칩</p>
            <p className="mt-1 font-mono text-lg font-bold text-gold-300 tabular-nums">
              {player.peakBalance.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-gold-500/20 bg-felt-950/70 p-3">
            <p className="text-[11px] text-[#a79e8d]">누적 총 베팅</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#f3ece0] tabular-nums">
              {player.totalWagered.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3">
            <p className="text-[11px] text-rose-200/80">최종 순수익</p>
            <p className="mt-1 font-mono text-lg font-bold text-rose-300 tabular-nums">
              {netProfit.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-gold-400/25 bg-felt-900/90 p-4 space-y-2 text-xs leading-relaxed text-[#ddd5c5]">
          <div className="flex items-center gap-2 font-bold text-gold-300">
            <TrendingDown className="h-4 w-4" />
            <span>도박사의 파산 (Gambler&apos;s Ruin) 리포트</span>
          </div>
          <p>
            지금까지 평균 하우스 엣지{' '}
            <strong className="font-mono text-gold-200">{avgHouseEdge.toFixed(2)}%</strong>의 게임에 총{' '}
            <strong className="font-mono text-white">{player.totalWagered.toLocaleString()}칩</strong>을
            베팅했고, 이론적 기대 손실은{' '}
            <strong className="font-mono text-amber-300">
              {Math.round(totalExpectedLoss).toLocaleString()}칩
            </strong>
            이었습니다.
          </p>
          <p className="text-[#bfb6a4]">
            유한한 자본을 가진 참가자가 음의 기댓값(또는 심지어 공정한 0 기댓값) 게임을 무한히
            반복하면, 결국 자본이 0에 도달할 확률은 수학적으로 <strong>100%에 수렴</strong>합니다.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-emerald-300/90">
            <Award className="h-4 w-4 shrink-0" />
            <span>추가 칩 지급(부활)은 호스트 패널(/host)에서만 가능합니다.</span>
          </div>
          <button
            type="button"
            onClick={onSwitchVisitor}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gold-400/40 bg-gold-500/20 px-4 py-2.5 text-xs font-bold text-gold-200 transition hover:bg-gold-500/30"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            다음 참가자 입장
          </button>
        </div>
      </div>
    </div>
  );
};
