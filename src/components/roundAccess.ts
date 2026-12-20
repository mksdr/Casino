import type { GameRoundRecord, GroupRound } from '../adapters/types';

export function canJoin(round: Pick<GroupRound, 'status'> | null, busy: boolean) {
  return round?.status === 'betting' && !busy;
}

export function groupReceipt(
  rows: Pick<GameRoundRecord, 'groupRoundId' | 'playerId' | 'netProfit'>[],
  roundId: string,
  playerId: string,
) {
  const mine = rows.filter((row) => row.groupRoundId === roundId && row.playerId === playerId);
  return mine.length ? mine.reduce((sum, row) => sum + row.netProfit, 0) : null;
}

export function describeResult(result: GroupRound['result']) {
  if (!result) return '';
  if (result.pocket != null) return '당첨 번호 ' + result.pocket;
  if (result.crashPoint != null) return Number(result.crashPoint).toFixed(2) + '× 에서 종료';
  if (Array.isArray(result.dice)) return result.dice.join(' + ') + ' = ' + result.sum;
  if (result.playerScore != null)
    return '플레이어 ' + result.playerScore + ' : ' + result.bankerScore + ' 뱅커';
  return '';
}
