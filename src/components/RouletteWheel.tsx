import React, { useEffect, useRef, useState } from 'react';
import { RouletteVariant } from '../adapters/types';
import { getPocketColor, getWheelOrder, RoulettePocket } from '../engine/roulette';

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
    if (!targetPocket) return;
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
      className="relative mx-auto flex items-center justify-center select-none"
      style={{ width: size, height: size }}
    >
      {/* Top pointer */}
      <div className="absolute -top-2 left-1/2 z-20 -translate-x-1/2">
        <div className="h-0 w-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-gold-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
      </div>

      {/* Outer mahogany rim */}
      <svg viewBox="0 0 256 256" className="h-full w-full drop-shadow-[0_14px_28px_rgba(0,0,0,0.85)]">
        <defs>
          <radialGradient id="mahoganyRim" cx="50%" cy="50%" r="50%">
            <stop offset="82%" stopColor="#3a1b12" />
            <stop offset="94%" stopColor="#5e2d1d" />
            <stop offset="100%" stopColor="#1e0d08" />
          </radialGradient>
          <radialGradient id="goldHub" cx="35%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#fff4cf" />
            <stop offset="55%" stopColor="#d4af37" />
            <stop offset="100%" stopColor="#7a5b12" />
          </radialGradient>
        </defs>

        <circle cx={cx} cy={cy} r="126" fill="url(#mahoganyRim)" stroke="#d4af37" strokeWidth="2.5" />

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
            const fill =
              color === 'green' ? '#0f8a4b' : color === 'red' ? '#b91c1c' : '#14181a';
            const midAngle = idx * sliceAngle + sliceAngle / 2 - 90;
            const textR = 99;
            const tx = cx + textR * Math.cos((midAngle * Math.PI) / 180);
            const ty = cy + textR * Math.sin((midAngle * Math.PI) / 180);

            return (
              <g key={`${pocket}-${idx}`}>
                <path d={describeArc(idx)} fill={fill} stroke="#d4af37" strokeWidth="0.7" />
                <text
                  x={tx}
                  y={ty}
                  fill="#fdf8ee"
                  fontSize={wheel.length > 37 ? '6.6' : '7'}
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${idx * sliceAngle + sliceAngle / 2}, ${tx}, ${ty})`}
                >
                  {pocket}
                </text>
              </g>
            );
          })}

          {/* Inner decorative spokes */}
          <circle cx={cx} cy={cy} r={rInner} fill="#0c291d" stroke="#d4af37" strokeWidth="2" />
          {[0, 45, 90, 135].map((deg) => (
            <line
              key={deg}
              x1={cx - 48}
              y1={cy}
              x2={cx + 48}
              y2={cy}
              stroke="rgba(212,175,55,0.45)"
              strokeWidth="1.5"
              transform={`rotate(${deg}, ${cx}, ${cy})`}
            />
          ))}
        </g>

        {/* Center hub showing outcome */}
        <circle cx={cx} cy={cy} r="36" fill="#071912" stroke="url(#goldHub)" strokeWidth="4" />
        {targetPocket && !spinning ? (
          <>
            <circle
              cx={cx}
              cy={cy}
              r="28"
              fill={
                resultColor === 'green'
                  ? '#0f8a4b'
                  : resultColor === 'red'
                    ? '#b91c1c'
                    : '#181c20'
              }
            />
            <text
              x={cx}
              y={cy + 1}
              fill="#ffffff"
              fontSize="22"
              fontWeight="800"
              fontFamily="JetBrains Mono, monospace"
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
            fill="#f2d583"
            fontSize="10"
            fontWeight="700"
            fontFamily="Cinzel, serif"
            textAnchor="middle"
            dominantBaseline="central"
          >
            {spinning ? 'SPIN' : variant === 'american' ? '0 / 00' : '0'}
          </text>
        )}
      </svg>
    </div>
  );
};
