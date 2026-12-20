import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Percent } from 'lucide-react';
import { GameType, RouletteVariant } from '../adapters/types';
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
    <div className="gold-card rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-felt-800/50"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-gold-400/40 bg-gold-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-gold-300">
            <Percent className="h-3 w-3" />
            하우스 엣지 {card.houseEdgeLabel}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300">
            이론 RTP {card.rtpLabel}
          </span>
          <span className="hidden sm:inline text-xs text-[#cfc6b6]">{card.subtitle}</span>
        </div>

        <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-gold-300">
          <BookOpen className="h-3.5 w-3.5" />
          <span className="hidden xs:inline">수학 원리</span>
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-gold-500/20 bg-felt-950/60 px-4 py-3.5 space-y-2.5 text-xs leading-relaxed">
          <div className="rounded-lg border border-gold-500/20 bg-felt-900/90 px-3 py-2 font-mono text-[11px] text-gold-200">
            {card.formula}
          </div>
          <ul className="space-y-1.5 text-[#dcd4c4]">
            {card.keyPoints.map((pt, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-400" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
