import React from 'react';
import { Card, isRedSuit, suitSymbol } from '../engine/cards';

interface PlayingCardProps {
  card: Card;
  size?: 'sm' | 'md' | 'lg';
  held?: boolean;
  onClick?: () => void;
  highlight?: boolean;
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  size = 'md',
  held = false,
  onClick,
  highlight = false,
}) => {
  const dims =
    size === 'sm'
      ? 'h-16 w-11 text-xs rounded-lg'
      : size === 'lg'
        ? 'h-28 w-20 text-base rounded-xl'
        : 'h-24 w-16 text-sm rounded-xl';

  if (card.faceDown) {
    return (
      <div
        className={`animate-card-deal relative flex items-center justify-center border-2 border-gold-400/70 bg-gradient-to-br from-[#123d2b] via-[#0a2419] to-[#061710] shadow-lg select-none ${dims}`}
      >
        <div className="h-[84%] w-[82%] rounded border border-gold-400/40 bg-[radial-gradient(circle_at_center,rgba(212,175,55,0.22)_1px,transparent_1px)] [background-size:6px_6px] flex items-center justify-center">
          <span className="font-display text-gold-300/80 text-xs font-bold">GF</span>
        </div>
      </div>
    );
  }

  const red = isRedSuit(card.suit);
  const sym = suitSymbol(card.suit);
  const interactive = typeof onClick === 'function';

  return (
    <button
      type="button"
      disabled={!interactive}
      onClick={onClick}
      className={`animate-card-deal relative flex flex-col justify-between border bg-gradient-to-br from-[#fffdf8] to-[#f1eadc] p-1.5 shadow-[0_10px_20px_rgba(0,0,0,0.55)] select-none transition ${dims} ${
        held
          ? 'border-gold-400 ring-2 ring-gold-300 -translate-y-1.5'
          : highlight
            ? 'border-emerald-400 ring-2 ring-emerald-300'
            : 'border-amber-200/80'
      } ${interactive ? 'cursor-pointer hover:-translate-y-1' : 'cursor-default'}`}
    >
      {held && (
        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-gold-400 px-2 py-0.5 font-mono text-[9px] font-extrabold text-felt-950 shadow">
          HOLD
        </span>
      )}
      <div className={`flex flex-col items-start leading-none font-bold ${red ? 'text-rose-700' : 'text-zinc-900'}`}>
        <span className="font-mono">{card.rank}</span>
        <span className="text-[0.85em]">{sym}</span>
      </div>
      <div className={`self-center text-2xl leading-none ${red ? 'text-rose-700' : 'text-zinc-900'}`}>
        {sym}
      </div>
      <div className={`flex flex-col items-end leading-none font-bold rotate-180 ${red ? 'text-rose-700' : 'text-zinc-900'}`}>
        <span className="font-mono">{card.rank}</span>
      </div>
    </button>
  );
};
