import type React from 'react';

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
      role="img"
      aria-label={`주사위 ${safeVal}`}
      className={` ${rolling ? 'animate-dice-shake' : ''}`}
    >
      <rect x="1" y="1" width="98" height="98" rx="14" fill="none" stroke="currentColor" />
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="11"
        fill="#fcf6e5"
        stroke="#24221f"
        strokeWidth="3"
      />
      {pips.map(([cx, cy]) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r={safeVal === 1 ? 13 : 9}
          fill={isRed ? '#c63822' : '#18181b'}
        />
      ))}
    </svg>
  );
};
