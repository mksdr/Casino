import { describe, expect, it } from 'vitest';
import { canJoin, describeResult, groupReceipt } from './roundAccess';

describe('group visit', () => {
  it('only accepts idle players while betting is open', () => {
    expect(canJoin(null, false)).toBe(false);
    expect(canJoin({ status: 'betting' }, true)).toBe(false);
    expect(canJoin({ status: 'betting' }, false)).toBe(true);
    for (const status of ['locked', 'revealing', 'settled'] as const) {
      expect(canJoin({ status }, false)).toBe(false);
    }
  });
  it('keeps multiple bets for the selected player and round distinct from subsequent results', () => {
    const rows = [
      { groupRoundId: 'one', playerId: 'A', netProfit: -500 },
      { groupRoundId: 'one', playerId: 'B', netProfit: 100 },
      { groupRoundId: 'one', playerId: 'A', netProfit: 500 },
      { groupRoundId: 'two', playerId: 'A', netProfit: 250 },
    ];
    expect(groupReceipt(rows, 'one', 'A')).toBe(0);
    expect(groupReceipt(rows, 'two', 'A')).toBe(250);
    expect(groupReceipt(rows, 'two', 'B')).toBeNull();
  });
  it('keeps zero results and both roulette variants readable', () => {
    expect(describeResult({ pocket: '00' })).toBe('당첨 번호 00');
    expect(describeResult({ pocket: '0' })).toBe('당첨 번호 0');
    expect(describeResult({ playerScore: 0, bankerScore: 4 })).toContain('0 : 4');
    expect(describeResult({ dice: [1, 2, 3], sum: 6 })).toBe('1 + 2 + 3 = 6');
    expect(describeResult({ crashPoint: 1.1 })).toContain('1.10');
  });
});
