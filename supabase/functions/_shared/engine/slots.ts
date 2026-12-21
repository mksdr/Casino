import { randomInt } from './rng.ts';

export type SlotSymbolId = 'seven' | 'diamond' | 'bell' | 'clover' | 'lemon' | 'cherry';

export interface SlotSymbolDef {
  id: SlotSymbolId;
  emoji: string;
  label: string;
  weight: number; // Out of 40 per reel
  tripleMultiplier: number; // Total return multiplier for 3-of-a-kind
}

export const SLOT_SYMBOLS: SlotSymbolDef[] = [
  { id: 'seven', emoji: '7️⃣', label: '럭키 세븐', weight: 2, tripleMultiplier: 180 },
  { id: 'diamond', emoji: '💎', label: '다이아몬드', weight: 3, tripleMultiplier: 80 },
  { id: 'bell', emoji: '🔔', label: '골든 벨', weight: 5, tripleMultiplier: 30 },
  { id: 'clover', emoji: '🍀', label: '네잎클로버', weight: 7, tripleMultiplier: 15 },
  { id: 'lemon', emoji: '🍋', label: '레몬', weight: 11, tripleMultiplier: 7 },
  { id: 'cherry', emoji: '🍒', label: '체리', weight: 12, tripleMultiplier: 4 },
];

export const SLOT_TOTAL_WEIGHT = SLOT_SYMBOLS.reduce((s, d) => s + d.weight, 0); // 40

export interface SlotSpinResolution {
  reels: [SlotSymbolId, SlotSymbolId, SlotSymbolId];
  multiplier: number;
  wager: number;
  payout: number;
  netProfit: number;
  label: string;
  nearMiss: boolean;
  isLdw: boolean; // Loss Disguised as Win (0 < payout < wager)
  houseEdge: number;
}

export function getSymbolDef(id: SlotSymbolId): SlotSymbolDef {
  return SLOT_SYMBOLS.find((s) => s.id === id) ?? SLOT_SYMBOLS[SLOT_SYMBOLS.length - 1];
}

function spinSingleReel(): SlotSymbolId {
  let r = randomInt(1, SLOT_TOTAL_WEIGHT);
  for (const sym of SLOT_SYMBOLS) {
    r -= sym.weight;
    if (r <= 0) return sym.id;
  }
  return 'cherry';
}

export function evaluateSlotReels(reels: [SlotSymbolId, SlotSymbolId, SlotSymbolId]): {
  multiplier: number;
  label: string;
  nearMiss: boolean;
} {
  const [a, b, c] = reels;

  if (a === b && b === c) {
    const def = getSymbolDef(a);
    return {
      multiplier: def.tripleMultiplier,
      label: `${def.emoji} ${def.label} 트리플! (${def.tripleMultiplier}x)`,
      nearMiss: false,
    };
  }

  const cherryCount = reels.filter((s) => s === 'cherry').length;
  if (cherryCount === 2) {
    return { multiplier: 1.5, label: '🍒 체리 2개 (1.5x)', nearMiss: false };
  }
  if (cherryCount === 1) {
    return { multiplier: 0.5, label: '🍒 체리 1개 부분 환급 (0.5x)', nearMiss: false };
  }

  // Near-miss: first two reels match high-value symbol (seven, diamond, bell), third misses
  const highValue = a === 'seven' || a === 'diamond' || a === 'bell';
  const nearMiss = highValue && a === b && b !== c;

  return { multiplier: 0, label: nearMiss ? '아깝게 한 칸 빗나감!' : '미당첨', nearMiss };
}

/** Computes the exact theoretical RTP over all 6^3 = 216 symbol combinations */
export function computeExactSlotRtp(): number {
  let expectedReturn = 0;
  for (const s1 of SLOT_SYMBOLS) {
    const p1 = s1.weight / SLOT_TOTAL_WEIGHT;
    for (const s2 of SLOT_SYMBOLS) {
      const p2 = s2.weight / SLOT_TOTAL_WEIGHT;
      for (const s3 of SLOT_SYMBOLS) {
        const p3 = s3.weight / SLOT_TOTAL_WEIGHT;
        const { multiplier } = evaluateSlotReels([s1.id, s2.id, s3.id]);
        expectedReturn += p1 * p2 * p3 * multiplier;
      }
    }
  }
  return expectedReturn;
}

export const EXACT_SLOT_RTP = computeExactSlotRtp();
export const EXACT_SLOT_HOUSE_EDGE = 1 - EXACT_SLOT_RTP;

export function spinSlots(wager: number): SlotSpinResolution {
  const reels: [SlotSymbolId, SlotSymbolId, SlotSymbolId] = [
    spinSingleReel(),
    spinSingleReel(),
    spinSingleReel(),
  ];
  const { multiplier, label, nearMiss } = evaluateSlotReels(reels);
  const payout = Math.floor(wager * multiplier);

  return {
    reels,
    multiplier,
    wager,
    payout,
    netProfit: payout - wager,
    label,
    nearMiss,
    isLdw: payout > 0 && payout < wager,
    houseEdge: EXACT_SLOT_HOUSE_EDGE,
  };
}
