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
  { amount: 100, label: '100' },
  { amount: 250, label: '250' },
  { amount: 500, label: '500' },
  { amount: 1000, label: '1K' },
  { amount: 2000, label: '2K' },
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
      <div className="flex items-center justify-between text-xs text-ink">
        <span className="font-medium">{label}</span>
        <span className="font-mono text-sm font-bold text-ink tabular-nums">
          {value.toLocaleString()} 칩{' '}
          <span className="text-[11px] font-normal text-ink">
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
              aria-pressed={active}
              type="button"
              disabled={disabled || tooHigh}
              onClick={() => handleSelect(chip.amount)}
              className={`casino-chip flex h-11 w-11 items-center justify-center font-mono text-xs font-bold text-paper ${
                active
                  ? 'scale-105'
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
            className="rounded-sm border border-ink/30 bg-paper/80 px-2.5 py-1.5 font-mono text-xs font-semibold text-ink hover:bg-paper disabled:opacity-35"
          >
            ½
          </button>
          <button
            type="button"
            disabled={disabled || maxAllowed <= 0}
            onClick={() => handleSelect(value * 2)}
            className="rounded-sm border border-ink/30 bg-paper/80 px-2.5 py-1.5 font-mono text-xs font-semibold text-ink hover:bg-paper disabled:opacity-35"
          >
            2×
          </button>
          <button
            type="button"
            disabled={disabled || maxAllowed <= 0}
            onClick={() => handleSelect(maxAllowed)}
            className="rounded-sm border border-ink/50 bg-vermilion/20 px-2.5 py-1.5 font-mono text-xs font-bold text-ink hover:bg-vermilion/30 disabled:opacity-35"
          >
            MAX
          </button>
        </div>
      </div>
    </div>
  );
};
