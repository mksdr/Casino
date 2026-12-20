import React from 'react';
import { type Card, isRedSuit, suitSymbol } from '../engine/cards';

interface MiniCardStripProps {
  cards: Card[];
  compact?: boolean;
}

/** Compact inline playing card badges for paytables and visual rule examples. */
export const MiniCardStrip: React.FC<MiniCardStripProps> = ({ cards, compact = false }) => {
  return (
    <span className="inline-flex flex-wrap items-center gap-1" aria-hidden="true">
      {cards.map((card, idx) => {
        const red = isRedSuit(card.suit);
        const sym = suitSymbol(card.suit);
        return (
          <span
            key={`${card.suit}-${card.rank}-${idx}`}
            className={`mini-card inline-flex items-center justify-center rounded-[3px] border border-ink/50 font-mono font-bold leading-none ${
              compact ? 'px-1 py-0.5 text-[10px]' : 'px-1.5 py-1 text-[11px]'
            } ${red ? 'text-vermilion' : 'text-ink'}`}
          >
            {sym}
            {card.rank}
          </span>
        );
      })}
    </span>
  );
};
