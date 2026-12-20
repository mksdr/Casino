import { describe, expect, it } from 'vitest';
import {
  AMERICAN_WHEEL_ORDER,
  EUROPEAN_WHEEL_ORDER,
  evaluateRouletteBets,
  getPocketColor,
  getRouletteHouseEdge,
  spinRoulette,
} from './roulette';

describe('Roulette Engine', () => {
  it('has exact pocket counts and unique values for European & American wheels', () => {
    expect(EUROPEAN_WHEEL_ORDER).toHaveLength(37);
    expect(new Set(EUROPEAN_WHEEL_ORDER).size).toBe(37);
    expect(AMERICAN_WHEEL_ORDER).toHaveLength(38);
    expect(new Set(AMERICAN_WHEEL_ORDER).size).toBe(38);
  });

  it('computes exact theoretical house edge', () => {
    expect(getRouletteHouseEdge('european')).toBeCloseTo(1 / 37, 6);
    expect(getRouletteHouseEdge('american')).toBeCloseTo(2 / 38, 6);
  });

  it('correctly resolves outside and straight bets including green 0 loss on even-money bets', () => {
    const zeroOutcome = {
      variant: 'european' as const,
      pocket: '0',
      color: getPocketColor('0'),
      pocketIndex: 0,
      totalPockets: 37,
    };

    const resZero = evaluateRouletteBets(
      [
        { kind: 'red', amount: 500 },
        { kind: 'even', amount: 500 },
        { kind: 'straight', value: '0', amount: 100 },
      ],
      zeroOutcome,
    );

    expect(resZero.totalWager).toBe(1100);
    expect(resZero.totalPayout).toBe(3600);
    expect(resZero.netProfit).toBe(2500);

    const redSevenOutcome = {
      variant: 'european' as const,
      pocket: '7',
      color: getPocketColor('7'),
      pocketIndex: 29,
      totalPockets: 37,
    };
    expect(redSevenOutcome.color).toBe('red');

    const resRed = evaluateRouletteBets(
      [
        { kind: 'red', amount: 500 },
        { kind: 'dozen1', amount: 300 },
        { kind: 'black', amount: 200 },
      ],
      redSevenOutcome,
    );
    expect(resRed.totalWager).toBe(1000);
    expect(resRed.totalPayout).toBe(500 * 2 + 300 * 3);
    expect(resRed.netProfit).toBe(900);
  });

  it('converges near theoretical EV in Monte Carlo simulation (European Roulette)', () => {
    const trials = 30000;
    const bet = 100;
    let totalReturn = 0;
    for (let i = 0; i < trials; i++) {
      const outcome = spinRoulette('european');
      const res = evaluateRouletteBets([{ kind: 'red', amount: bet }], outcome);
      totalReturn += res.totalPayout;
    }
    const observedHouseEdge = 1 - totalReturn / (trials * bet);
    // Theoretical 2.70%, allow statistical margin (~±1.5% at 30k trials)
    expect(observedHouseEdge).toBeGreaterThan(0.005);
    expect(observedHouseEdge).toBeLessThan(0.05);
  });
});
