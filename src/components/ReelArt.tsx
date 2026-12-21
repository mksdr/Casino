import type { SlotSymbolId } from '../engine/slots';

const prints = {
  seven: <path d="M12 15h76v14Q55 59 55 89H27Q34 60 62 36H29v10H12Z" />,
  diamond: (
    <path d="M6 36 24 14H76L94 36 50 90Z M6 36H94 M24 14 32 36 50 90 68 36 76 14 M32 36 50 14 68 36" />
  ),
  bell: (
    <path d="M42 17a8 8 0 1 1 16 0Q76 22 76 50Q77 65 88 70V76H12V70Q23 65 24 50Q24 22 42 17ZM23 63H77M38 77a12 12 0 0 0 24 0ZM37 44Q37 32 46 30" />
  ),
  clover: (
    <g fill="#276653">
      {[0, 90, 180, 270].map((a) => (
        <path
          key={a}
          transform={`rotate(${a} 50 50)`}
          d="M50 48C6 16 39 1 50 17 61 1 94 16 50 48Z"
        />
      ))}
    </g>
  ),
  lemon: (
    <g>
      <path
        fill="#dfa93d"
        d="M8 78Q14 18 73 24Q94 11 89 37Q82 86 30 83Q9 96 8 78ZM22 65Q25 48 44 40"
      />
      <path fill="#276653" d="M74 24Q52 1 35 10Q50 26 74 24Z" />
    </g>
  ),
  cherry: (
    <g>
      <path fill="none" d="M25 68Q43 57 59 10Q61 40 74 65" />
      <path d="M59 12Q34 4 20 26Q50 32 59 12Z" fill="#276653" />
      <circle cx="27" cy="70" r="19" />
      <circle cx="73" cy="67" r="19" />
      <path stroke="var(--paper)" d="M16 69q1-8 9-9M62 66q1-8 9-9" />
    </g>
  ),
};

const SYMBOL_LABELS: Record<SlotSymbolId, string> = {
  seven: '7',
  diamond: '다이아몬드',
  bell: '종',
  clover: '클로버',
  lemon: '레몬',
  cherry: '체리',
};

export function ReelArt({ id }: { id: SlotSymbolId }) {
  return (
    <svg
      viewBox="0 0 100 100"
      width="1.25em"
      height="1.25em"
      role="img"
      aria-label={SYMBOL_LABELS[id]}
      fill="var(--red)"
      stroke="var(--ink)"
      strokeWidth="3"
      strokeLinejoin="round"
    >
      {prints[id]}
    </svg>
  );
}
