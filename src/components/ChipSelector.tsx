import React from 'react';
import { soundEngine } from '../audio/soundEngine';

interface ChipSelectorProps {
  value: number;
  onChange: (next: number) => void;
  maxAllowed: number; // min(balance, tableLimit)
  disabled?: boolean;
  label?: string;
}

const CHIP_DENOMS = [
  { amount: 100, label: '100', bg: 'bg-rose-700', ring: 'border-rose-200/80' },
  { amount: 250, label: '250', bg: 'bg-emerald-700', ring: 'border-emerald-200/80' },
  { amount: 500, label: '500', bg: 'bg-sky-700', ring: 'border-sky-200/80' },
  { amount: 1000, label: '1K', bg: 'bg-amber-600', ring: 'border-amber-100/80' },
  { amount: 2000, label: '2K', bg: 'bg-purple-800', ring: 'border-purple-200/80' },
];

export const ChipSelector: React.FC<ChipSelectorProps> = ({
  value,
  onChange,
  maxAllowed,
  disabled = false,
  label = '베팅 칩',
}) => {
  const clamp = (v: number) => {
    const safeMax = Math.max(0, Math.floor(maxAllowed));
    if (safeMax === 0) return 0;
    const minBet = Math.min(100, safeMax);
    return Math.max(minBet, Math.min(safeMax, Math.floor(v)));
  };

  const handleSelect = (next: number) => {
    soundEngine.play('chip');
    onChange(clamp(next));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs text-[#c7bfb0]">
        <span className="font-medium">{label}</span>
        <span className="font-mono text-sm font-bold text-gold-300 tabular-nums">
          {value.toLocaleString()} 칩{' '}
          <span className="text-[11px] font-normal text-[#9b9384]">
            (최대 {Math.max(0, maxAllowed).toLocaleString()})
          </span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {CHIP_DENOMS.map((chip) => {
          const active = value === chip.amount;
          const tooHigh = chip.amount > maxAllowed;
          return (
            <button
              key={chip.amount}
              type="button"
              disabled={disabled || tooHigh}
              onClick={() => handleSelect(chip.amount)}
              className={`casino-chip flex h-11 w-11 items-center justify-center font-mono text-xs font-bold text-white ${
                chip.bg
              } ${
                active
                  ? 'ring-2 ring-gold-300 ring-offset-2 ring-offset-felt-950 scale-105'
                  : 'opacity-90 hover:opacity-100'
              } disabled:cursor-not-allowed disabled:opacity-30`}
              title={`${chip.amount.toLocaleString()}칩 선택`}
            >
              {chip.label}
            </button>
          );
        })}

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled || maxAllowed <= 0}
            onClick={() => handleSelect(Math.floor(value / 2))}
            className="rounded-lg border border-gold-500/30 bg-felt-800/80 px-2.5 py-1.5 font-mono text-xs font-semibold text-gold-200 hover:bg-felt-700 disabled:opacity-35"
          >
            ½
          </button>
          <button
            type="button"
            disabled={disabled || maxAllowed <= 0}
            onClick={() => handleSelect(value * 2)}
            className="rounded-lg border border-gold-500/30 bg-felt-800/80 px-2.5 py-1.5 font-mono text-xs font-semibold text-gold-200 hover:bg-felt-700 disabled:opacity-35"
          >
            2×
          </button>
          <button
            type="button"
            disabled={disabled || maxAllowed <= 0}
            onClick={() => handleSelect(maxAllowed)}
            className="rounded-lg border border-gold-400/50 bg-gold-500/20 px-2.5 py-1.5 font-mono text-xs font-bold text-gold-200 hover:bg-gold-500/30 disabled:opacity-35"
          >
            MAX
          </button>
        </div>
      </div>
    </div>
  );
};
