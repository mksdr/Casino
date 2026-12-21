import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import type { RouletteVariant } from '../adapters/types';
import { getPocketColor, getWheelOrder, type RoulettePocket } from '../engine/roulette';

const SPOKE_ANGLES = Array.from({ length: 36 }, (_, i) => i * 10);

interface RouletteWheelProps {
  variant: RouletteVariant;
  targetPocket: RoulettePocket | null;
  spinning: boolean;
  size?: number;
}

export const RouletteWheel: React.FC<RouletteWheelProps> = ({
  variant,
  targetPocket,
  spinning,
  size = 260,
}) => {
  const wheel = getWheelOrder(variant);
  const sliceAngle = 360 / wheel.length;
  const [rotation, setRotation] = useState(0);
  const spinCounterRef = useRef(0);

  useEffect(() => {
    if (!spinning || !targetPocket) return;
    const idx = wheel.indexOf(targetPocket);
    if (idx < 0) return;

    // Position the center of slice `idx` right under top pointer (0 deg / -90 deg SVG)
    const sliceCenter = idx * sliceAngle + sliceAngle / 2;
    spinCounterRef.current += 1;
    const extraTurns = spinCounterRef.current * 360 * 5;
    // Rotate wheel counter-clockwise by sliceCenter so sliceCenter aligns at top (0 deg)
    const targetAngle = extraTurns + (360 - sliceCenter);
    setRotation(targetAngle);
  }, [targetPocket, spinning, wheel, sliceAngle]);

  const rOuter = 118;
  const rInner = 76;
  const cx = 128;
  const cy = 128;

  const describeArc = (index: number) => {
    const startDeg = index * sliceAngle - 90;
    const endDeg = (index + 1) * sliceAngle - 90;
    const startRad = (startDeg * Math.PI) / 180;
    const endRad = (endDeg * Math.PI) / 180;

    const x1 = cx + rOuter * Math.cos(startRad);
    const y1 = cy + rOuter * Math.sin(startRad);
    const x2 = cx + rOuter * Math.cos(endRad);
    const y2 = cy + rOuter * Math.sin(endRad);
    const x3 = cx + rInner * Math.cos(endRad);
    const y3 = cy + rInner * Math.sin(endRad);
    const x4 = cx + rInner * Math.cos(startRad);
    const y4 = cy + rInner * Math.sin(startRad);

    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOuter} ${rOuter} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rInner} ${rInner} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
  };

  const resultColor = targetPocket ? getPocketColor(targetPocket) : null;

  return (
    <div
      className="wheel relative mx-auto flex items-center justify-center select-none"
      style={{ width: size, height: size }}
    >
      {/* Top pointer */}
      <div className="absolute -top-2 left-1/2 z-20 -translate-x-1/2">
        <div className="h-0 w-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-ink " />
      </div>

      <svg
        viewBox="0 0 256 256"
        className="h-full w-full"
        role="img"
        aria-label={targetPocket ? `룰렛 휠 (결과 ${targetPocket})` : '룰렛 휠'}
      >
        <circle cx={cx} cy={cy} r="126" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2" />
        <circle
          cx={cx}
          cy={cy}
          r="122"
          fill="none"
          stroke="var(--ink)"
          strokeDasharray="1 3"
          strokeWidth="3"
        />
        {/* Rotating pocket wheel */}
        <g
          style={{
            transform: `rotate(${rotation}deg)`,
            transformOrigin: '128px 128px',
            transition: spinning
              ? 'transform 3.2s cubic-bezier(0.14, 0.85, 0.22, 1)'
              : 'transform 0.5s ease-out',
          }}
        >
          {wheel.map((pocket, idx) => {
            const color = getPocketColor(pocket);
            const fill = color === 'green' ? '#276653' : color === 'red' ? '#c23824' : 'var(--ink)';
            const midAngle = idx * sliceAngle + sliceAngle / 2 - 90;
            const textR = 99;
            const tx = cx + textR * Math.cos((midAngle * Math.PI) / 180);
            const ty = cy + textR * Math.sin((midAngle * Math.PI) / 180);

            return (
              <g key={pocket}>
                <path d={describeArc(idx)} fill={fill} stroke="var(--paper)" strokeWidth="0.7" />
                <text
                  x={tx}
                  y={ty}
                  fill="#fdf8ee"
                  fontSize={9}
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${idx * sliceAngle + sliceAngle / 2}, ${tx}, ${ty})`}
                >
                  {pocket}
                </text>
              </g>
            );
          })}

          <circle cx={cx} cy={cy} r={rInner} fill="var(--paper)" stroke="var(--ink)" />
          {SPOKE_ANGLES.map((angle) => (
            <path
              key={angle}
              d="M128 55 L140 86 L128 96 L116 86 Z"
              fill="none"
              stroke="var(--red)"
              strokeWidth=".65"
              transform={`rotate(${angle} 128 128)`}
            />
          ))}
        </g>
        <circle cx={cx} cy={cy} r="36" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2" />
        {targetPocket && !spinning ? (
          <>
            <circle
              cx={cx}
              cy={cy}
              r="28"
              fill={
                resultColor === 'green' ? '#276653' : resultColor === 'red' ? '#c23824' : '#181c20'
              }
            />
            <text
              x={cx}
              y={cy + 1}
              fill="#ffffff"
              fontSize="22"
              fontWeight="800"
              fontFamily="var(--font-mono)"
              textAnchor="middle"
              dominantBaseline="central"
            >
              {targetPocket}
            </text>
          </>
        ) : (
          <text
            x={cx}
            y={cy + 1}
            fill="var(--ink)"
            fontSize="16"
            fontWeight="700"
            fontFamily="var(--font-display)"
            textAnchor="middle"
            dominantBaseline="central"
          >
            {spinning ? 'SPIN' : 'GF'}
          </text>
        )}
      </svg>
    </div>
  );
};
