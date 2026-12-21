import { useEffect, useState } from 'react';
import type { GroupRound } from '../adapters/types';
import { useCasino } from '../context/CasinoContext';
import { GAME_META } from '../engine/mathInsights';
import { GroupRoundPanel } from './GroupRoundPanel';
import { describeResult, groupReceipt } from './roundAccess';

export function GroupVisit({ round, leave }: { round: GroupRound; leave: () => void }) {
  const { snapshot, currentPlayer, placeGroupBet, cashoutGroupCrash } = useCasino();
  const active = snapshot?.activeGroupRound;
  const live = active?.id === round.id ? active : null;
  const [receipt, setReceipt] = useState<{ net: number | null; detail: string } | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const bets =
    snapshot?.activeGroupBets.filter(
      (b) => b.groupRoundId === round.id && b.playerId === currentPlayer?.id,
    ) ?? [];
  // Live bets are complete even when the recent history window is truncated.
  const net =
    bets.length && bets.every((b) => b.settled)
      ? bets.reduce((total, b) => total + b.payout - b.wager, 0)
      : groupReceipt(snapshot?.rounds ?? [], round.id, currentPlayer?.id ?? '');
  useEffect(() => {
    if (!receipt && (live?.status === 'settled' || (!live && net !== null)))
      setReceipt({ net, detail: describeResult(live?.result ?? null) });
  }, [live, net, receipt]);
  if (!snapshot || !currentPlayer) return null;
  const committed = submitted || bets.length > 0;
  const done = receipt || !live || live.status === 'settled';
  const profit = receipt ? receipt.net : net;
  return (
    <section className="visit">
      <h2>단체전 · {GAME_META[round.gameType].name}</h2>
      {done ? (
        <div className="result" role="status">
          <h3>
            {profit === null
              ? receipt || live
                ? '참여 내역 없음'
                : '라운드 종료 또는 취소'
              : profit > 0
                ? '승리'
                : profit < 0
                  ? '패배'
                  : '무승부'}
          </h3>
          {receipt?.detail && <p>{receipt.detail}</p>}
          {profit !== null && (
            <p>
              이번 판 손익{' '}
              <b>
                {profit > 0 ? '+' : ''}
                {profit.toLocaleString()} 칩
              </b>
            </p>
          )}
          <p>
            현재 잔액 <b>{currentPlayer.balance.toLocaleString()} 칩</b>
          </p>
        </div>
      ) : (
        <GroupRoundPanel
          round={live}
          bets={snapshot.activeGroupBets}
          player={currentPlayer}
          tableLimit={snapshot.config.tableLimit}
          onPlaceBet={async (wager, betPayload) => {
            setSending(true);
            try {
              await placeGroupBet({ groupRoundId: round.id, wager, betPayload });
              setSubmitted(true);
            } finally {
              setSending(false);
            }
          }}
          onCashoutCrash={async (mult, claimedAtMs) => {
            return await cashoutGroupCrash(round.id, mult, claimedAtMs);
          }}
        />
      )}
      {(done || (!committed && !sending)) && (
        <button type="button" className="press" onClick={leave}>
          개인 게임으로 돌아가기
        </button>
      )}
    </section>
  );
}
