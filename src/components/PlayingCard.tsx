import type React from 'react';
import { type Card, isRedSuit, suitSymbol } from '../engine/cards';

export function keyedCards(cards: readonly Card[]): Array<{ card: Card; key: string }> {
  const seen = new Map<string, number>();
  return cards.map((card) => {
    const base = card.faceDown ? 'facedown' : `${card.suit}-${card.rank}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return { card, key: `${base}-${count}` };
  });
}

interface PlayingCardProps {
  card: Card;
  size?: 'sm' | 'md' | 'lg';
  held?: boolean;
  recommended?: boolean;
  onClick?: () => void;
  highlight?: boolean;
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  size = 'md',
  held = false,
  recommended = false,
  onClick,
  highlight = false,
}) => {
  const dims =
    size === 'sm'
      ? 'h-16 w-11 text-xs rounded-sm'
      : size === 'lg'
        ? 'h-28 w-20 text-base rounded-sm'
        : 'h-24 w-16 text-sm rounded-sm';

  if (card.faceDown) {
    return (
      <div className={`card-back animate-card-deal ${dims}`}>
        <div>
          <span>GF</span>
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
      className={`card-face animate-card-deal relative flex flex-col justify-between border p-1 select-none transition ${dims} ${
        held
          ? 'border-ink ring-2 ring-vermilion -translate-y-1.5'
          : recommended
            ? 'border-jade ring-2 ring-jade/70'
            : highlight
              ? 'border-emerald-400 ring-2 ring-emerald-300'
              : 'border-amber-200/80'
      } ${interactive ? 'cursor-pointer hover:-translate-y-1' : 'cursor-default'}`}
      aria-pressed={interactive ? held : undefined}
    >
      {held && (
        <span
          title="유지됨 (HOLD)"
          className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-vermilion px-2 py-0.5 font-sans text-[9px] font-extrabold text-paper shadow"
        >
          유지
        </span>
      )}
      {!held && recommended && (
        <span
          title="초보 추천 카드"
          className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-jade px-2 py-0.5 font-sans text-[9px] font-extrabold text-paper shadow"
        >
          추천
        </span>
      )}
      <div
        className={`flex flex-col items-start leading-none font-bold ${red ? 'text-vermilion' : 'text-zinc-900'}`}
      >
        <span className="font-mono">{card.rank}</span>
        <span className="text-[0.85em]">{sym}</span>
      </div>
      <div
        className={`absolute inset-0 grid place-items-center text-2xl leading-none ${red ? 'text-vermilion' : 'text-zinc-900'}`}
      >
        {sym}
      </div>
      <div
        className={`flex flex-col items-end leading-none font-bold rotate-180 ${red ? 'text-vermilion' : 'text-zinc-900'}`}
      >
        <span className="font-mono">{card.rank}</span>
      </div>
    </button>
  );
};
