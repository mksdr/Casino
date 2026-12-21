import type React from 'react';
import { useMemo } from 'react';
import type { GameRoundRecord, Player } from '../adapters/types';

interface LawOfLargeNumbersChartProps {
  players: Player[];
  rounds: GameRoundRecord[];
  height?: number;
}

export const LawOfLargeNumbersChart: React.FC<LawOfLargeNumbersChartProps> = ({
  rounds,
  players,
  height = 240,
}) => {
  const { count, points, totalWager, actualHouseProfit, expectedHouseProfit, minY, maxY } =
    useMemo(() => {
      const count = players.reduce((s, p) => s + p.roundsPlayed, 0);
      // Recover the cumulative baseline immediately before the recent history window.
      let wagerSum =
        players.reduce((s, p) => s + p.totalWagered, 0) - rounds.reduce((s, r) => s + r.wager, 0);
      let cumActualHouse =
        players.reduce((s, p) => s + p.totalWagered - p.totalWon, 0) +
        rounds.reduce((s, r) => s + r.netProfit, 0);
      let cumExpectedHouse =
        players.reduce((s, p) => s - p.totalEv, 0) +
        rounds.reduce((s, r) => s + r.theoreticalEv, 0);
      const pts: Array<{ idx: number; actual: number; expected: number }> = [
        { idx: 0, actual: cumActualHouse, expected: cumExpectedHouse },
      ];

      for (let i = 0; i < rounds.length; i++) {
        const r = rounds[i];
        wagerSum += r.wager;
        cumActualHouse += -r.netProfit;
        cumExpectedHouse += -r.theoreticalEv;
        pts.push({
          idx: i + 1,
          actual: cumActualHouse,
          expected: cumExpectedHouse,
        });
      }

      let minVal = 0;
      let maxVal = 1000;
      for (const p of pts) {
        minVal = Math.min(minVal, p.actual, p.expected);
        maxVal = Math.max(maxVal, p.actual, p.expected);
      }
      const pad = Math.max(500, (maxVal - minVal) * 0.16);
      return {
        count,
        points: pts,
        totalWager: wagerSum,
        actualHouseProfit: cumActualHouse,
        expectedHouseProfit: cumExpectedHouse,
        minY: minVal - pad,
        maxY: maxVal + pad,
      };
    }, [rounds, players]);

  const width = 640;
  const padL = 58;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const toX = (i: number) => {
    const denom = Math.max(1, points.length - 1);
    return padL + (i / denom) * plotW;
  };
  const toY = (val: number) => {
    const span = Math.max(1, maxY - minY);
    return padT + ((maxY - val) / span) * plotH;
  };

  const actualPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.idx).toFixed(1)} ${toY(p.actual).toFixed(1)}`)
    .join(' ');
  const expectedPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.idx).toFixed(1)} ${toY(p.expected).toFixed(1)}`)
    .join(' ');

  const zeroY = toY(0);
  const actualEdgePct = totalWager > 0 ? (actualHouseProfit / totalWager) * 100 : 0;
  const expectedEdgePct = totalWager > 0 ? (expectedHouseProfit / totalWager) * 100 : 0;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-sm border border-ink/20 bg-paper/70 px-3 py-2">
          <p className="text-[11px] text-ink">전체 누적 베팅</p>
          <p className="font-mono text-sm font-bold text-ink tabular-nums">
            {totalWager.toLocaleString()}
          </p>
        </div>
        <div className="rounded-sm border border-emerald-500/25 bg-jade/10 px-3 py-2">
          <p className="text-[11px] text-jade/80">실제 카지노 수익</p>
          <p
            className={`font-mono text-sm font-bold tabular-nums ${
              actualHouseProfit >= 0 ? 'text-jade' : 'text-vermilion'
            }`}
          >
            {actualHouseProfit >= 0 ? '+' : ''}
            {Math.round(actualHouseProfit).toLocaleString()} ({actualEdgePct.toFixed(1)}%)
          </p>
        </div>
        <div className="rounded-sm border border-ink/30 bg-vermilion/10 px-3 py-2">
          <p className="text-[11px] text-ink/80">이론 기대 수익</p>
          <p className="font-mono text-sm font-bold text-ink tabular-nums">
            +{Math.round(expectedHouseProfit).toLocaleString()} ({expectedEdgePct.toFixed(1)}%)
          </p>
        </div>
      </div>

      <div className="rounded-sm border border-ink/20 bg-paper/80 p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="대수의 법칙: 실제 카지노 누적 수익과 이론 기대 수익 비교"
        >
          {/* Horizontal grid & Y labels */}
          {[
            { id: 'max', val: maxY },
            { id: 'mid', val: (maxY + minY) / 2 },
            { id: 'min', val: minY },
          ].map(({ id, val }) => {
            const y = toY(val);
            return (
              <g key={id}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--ink)"
                  strokeOpacity=".12"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--ink)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {Math.round(val).toLocaleString()}
                </text>
              </g>
            );
          })}

          {/* Zero baseline */}
          <line
            x1={padL}
            y1={zeroY}
            x2={width - padR}
            y2={zeroY}
            stroke="var(--ink)"
            strokeOpacity=".28"
            strokeWidth="1.2"
          />

          {/* Theoretical House Edge line */}
          <path
            d={expectedPath}
            fill="none"
            stroke="var(--red)"
            strokeWidth="2.2"
            strokeDasharray="6 4"
          />

          {/* Actual cumulative house profit */}
          <path
            d={actualPath}
            fill="none"
            stroke="var(--color-jade)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Last point dot */}
          {points.length > 1 && (
            <circle
              cx={toX(points[points.length - 1].idx)}
              cy={toY(points[points.length - 1].actual)}
              r="4.5"
              fill="var(--color-jade)"
              stroke="var(--paper)"
              strokeWidth="2"
            />
          )}

          {/* X-axis label */}
          <text
            x={padL + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="11"
          >
            전체 누적 {count}판 · 최근 {rounds.length}판의 누적 수익 추이
          </text>
        </svg>

        <div className="mt-1 flex items-center justify-center gap-5 text-[11px] text-ink">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-5 bg-jade" />
            실제 카지노 누적 수익
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-vermilion" />
            이론 기대 수익 (하우스 엣지)
          </span>
        </div>
      </div>
    </div>
  );
};
