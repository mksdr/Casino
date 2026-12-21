import { BookOpen, ChevronDown, ChevronUp, Percent } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import type { GameType, RouletteVariant } from '../adapters/types';
import { getGameMathCard } from '../engine/mathInsights';

interface MathInsightPanelProps {
  gameType: GameType;
  rouletteVariant?: RouletteVariant;
}

export const MathInsightPanel: React.FC<MathInsightPanelProps> = ({
  gameType,
  rouletteVariant = 'european',
}) => {
  const [open, setOpen] = useState(false);
  const card = getGameMathCard(gameType, rouletteVariant);

  return (
    <div className="print-panel rounded-sm overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-label="수학 원리"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-paper/50"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-ink/40 bg-vermilion/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-ink">
            <Percent className="h-3 w-3" />
            하우스 엣지 {card.houseEdgeLabel}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] text-jade">
            이론 RTP {card.rtpLabel}
          </span>
          <span className="hidden sm:inline text-xs text-ink">{card.subtitle}</span>
        </div>

        <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-ink">
          <BookOpen className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">수학 원리</span>
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-ink/20 bg-paper/60 px-4 py-3.5 space-y-2.5 text-xs leading-relaxed">
          <div className="rounded-sm border border-ink/20 bg-paper/90 px-3 py-2 font-mono text-[11px] text-ink">
            {card.formula}
          </div>
          <ul className="space-y-1.5 text-ink">
            {card.keyPoints.map((pt) => (
              <li key={pt} className="flex gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-vermilion" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
