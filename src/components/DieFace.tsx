import React from 'react';

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

export const DieFace: React.FC<{ value: number; rolling?: boolean; size?: number }> = ({
  value,
  rolling = false,
  size = 64,
}) => {
  const safeVal = Math.max(1, Math.min(6, Math.round(value)));
  const pips = PIP_POSITIONS[safeVal] ?? PIP_POSITIONS[1];
  const isRed = safeVal === 1 || safeVal === 4;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`drop-shadow-[0_8px_16px_rgba(0,0,0,0.65)] ${rolling ? 'animate-dice-shake' : ''}`}
    >
      <defs>
        <linearGradient id="dieIvory" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fffdf7" />
          <stop offset="100%" stopColor="#e7dec8" />
        </linearGradient>
      </defs>
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="18"
        fill="url(#dieIvory)"
        stroke="#d4af37"
        strokeWidth="3"
      />
      {pips.map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r={safeVal === 1 ? 13 : 9}
          fill={isRed ? '#b91c1c' : '#18181b'}
        />
      ))}
    </svg>
  );
};
