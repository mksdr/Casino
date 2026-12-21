import { type BaccaratHandOutcome, baccaratCardValue } from './baccarat';
import { blackjackCardValue, evaluateBlackjackHand } from './blackjack';
import { type Card, rankOrder } from './cards';
import { getBetMultiplier, type RouletteBet } from './roulette';
import { getSicBoBetMultiplier, type SicBoBet } from './sicbo';
import { evaluateVideoPokerHand } from './videoPoker';

export type BlackjackHintAction = 'hit' | 'stand' | 'double' | 'split';

export interface BlackjackHint {
  action: BlackjackHintAction;
  label: string;
  reason: string;
}

const BJ_ACTION_LABELS: Record<BlackjackHintAction, string> = {
  hit: '카드 1장 더 (히트)',
  stand: '여기서 멈추기 (스탠드)',
  double: '베팅 2배·1장만 (더블다운)',
  split: '패 나누기 (스플릿)',
};

/**
 * 6-deck S17 standard basic strategy recommendation for beginners,
 * safely falling back when double/split are unavailable.
 */
export function getBlackjackHint(
  playerCards: Card[],
  dealerUpCard: Card | undefined,
  options: { canDouble: boolean; canSplit: boolean },
): BlackjackHint | null {
  if (playerCards.length < 2 || !dealerUpCard) return null;

  const ev = evaluateBlackjackHand(playerCards);
  if (ev.isBust || ev.total >= 21) return null;

  const up = blackjackCardValue(dealerUpCard); // 2..11 (A = 11)
  const upLabel = dealerUpCard.rank === 'A' ? 'A' : String(up);

  const pick = (action: BlackjackHintAction, reason: string): BlackjackHint => ({
    action,
    label: BJ_ACTION_LABELS[action],
    reason,
  });

  // 1. Pair splitting (only when allowed & 2 identical-value cards)
  if (options.canSplit && playerCards.length === 2) {
    const v0 = blackjackCardValue(playerCards[0]);
    const v1 = blackjackCardValue(playerCards[1]);
    if (v0 === v1) {
      if (v0 === 11) {
        return pick(
          'split',
          'A 두 장은 나누어 각 패에서 21(블랙잭급 점수)을 노리는 게 훨씬 유리해요.',
        );
      }
      if (v0 === 8) {
        return pick('split', '합계 16은 가장 불리한 점수라 8 두 장으로 나누어 승부하는 게 좋아요.');
      }
      if (v0 === 9 && up !== 7 && up !== 10 && up !== 11) {
        return pick(
          'split',
          `딜러 공개 카드(${upLabel})가 약한 편이라 9 두 장을 나누면 기대 수익이 올라가요.`,
        );
      }
      if (v0 === 7 && up >= 2 && up <= 7) {
        return pick('split', `딜러(${upLabel}) 상대로 합 14보다 7 두 패로 나누는 편이 유리해요.`);
      }
      if (v0 === 6 && up >= 2 && up <= 6) {
        return pick('split', `딜러(${upLabel})가 버스트할 가능성이 높아 6을 나누면 유리해요.`);
      }
      if (v0 === 4 && (up === 5 || up === 6)) {
        return pick('split', `딜러(${upLabel})가 매우 약한 자리라 4 두 장을 나눠 공략할 만해요.`);
      }
      if ((v0 === 2 || v0 === 3) && up >= 2 && up <= 7) {
        return pick(
          'split',
          `딜러(${upLabel}) 상대로 작은 페어는 나눠서 두 기회를 잡는 게 좋아요.`,
        );
      }
    }
  }

  // 2. Soft totals (hand contains an Ace currently counted as 11)
  if (ev.isSoft) {
    if (ev.total >= 19) {
      return pick('stand', `Soft ${ev.total}점은 이미 매우 높은 점수라 멈추는 게 안전해요.`);
    }
    if (ev.total === 18) {
      if (up >= 3 && up <= 6) {
        if (options.canDouble) {
          return pick(
            'double',
            `Soft 18에 딜러(${upLabel})가 약한 자리! 2배 베팅으로 수익을 키우기 좋아요.`,
          );
        }
        return pick('stand', `18점은 딜러(${upLabel}) 상대로 충분히 강해 멈추는 편이 좋아요.`);
      }
      if (up === 2 || up === 7 || up === 8) {
        return pick('stand', `18점으로 딜러(${upLabel})와 승부하는 것이 가장 안정적이에요.`);
      }
      return pick(
        'hit',
        `딜러(${upLabel})가 강한 패라 Soft 18에서 한 장 더 받아도 A가 1로 바뀌어 안전해요.`,
      );
    }
    if (ev.total === 17 && up >= 3 && up <= 6 && options.canDouble) {
      return pick(
        'double',
        `딜러(${upLabel})가 약하고 Soft 17은 버스트 위험이 없어 더블다운이 유리해요.`,
      );
    }
    if ((ev.total === 15 || ev.total === 16) && up >= 4 && up <= 6 && options.canDouble) {
      return pick(
        'double',
        `딜러(${upLabel})의 버스트 확률이 높아 Soft ${ev.total}에서 더블다운이 좋아요.`,
      );
    }
    if ((ev.total === 13 || ev.total === 14) && (up === 5 || up === 6) && options.canDouble) {
      return pick(
        'double',
        `딜러(${upLabel})가 가장 취약한 자리라 더블다운으로 승부를 볼 타이밍이에요.`,
      );
    }
    return pick(
      'hit',
      `Soft ${ev.total}점은 A가 1로 바뀔 수 있어 한 장 더 받아도 절대 21을 넘기지 않아요.`,
    );
  }

  // 3. Hard totals
  if (ev.total >= 17) {
    return pick('stand', `${ev.total}점에서 카드를 더 받으면 버스트 위험이 너무 커서 멈춰야 해요.`);
  }
  if (ev.total >= 13 && ev.total <= 16) {
    if (up >= 2 && up <= 6) {
      return pick(
        'stand',
        `딜러 공개 카드(${upLabel})가 약해 딜러가 21을 넘길(버스트) 가능성이 높아요. 멈춰서 지켜보세요.`,
      );
    }
    return pick(
      'hit',
      `딜러(${upLabel})가 강해서 멈추면 질 확률이 높아요. 위험하지만 한 장 더 받는 쪽이 기댓값이 높습니다.`,
    );
  }
  if (ev.total === 12) {
    if (up >= 4 && up <= 6) {
      return pick(
        'stand',
        `딜러(${upLabel})가 버스트하기 쉬운 자리라 12점에서도 멈추는 편이 유리해요.`,
      );
    }
    return pick('hit', `12점은 10점 카드만 피하면 버스트되지 않아 한 장 더 받는 게 좋아요.`);
  }
  if (ev.total === 11) {
    if (up !== 11 && options.canDouble) {
      return pick(
        'double',
        '11점은 다음 카드가 10(10·J·Q·K)이면 바로 21! 더블다운하기 가장 좋은 찬스예요.',
      );
    }
    return pick('hit', '11점은 어떤 카드를 받아도 21을 넘기지 않아요. 꼭 한 장 더 받으세요.');
  }
  if (ev.total === 10) {
    if (up >= 2 && up <= 9 && options.canDouble) {
      return pick(
        'double',
        `10점에 딜러(${upLabel})가 약한 편이라 더블다운으로 20점을 노리기 좋아요.`,
      );
    }
    return pick('hit', '10점은 버스트 위험이 0%예요. 한 장 더 받아 높은 점수를 노리세요.');
  }
  if (ev.total === 9) {
    if (up >= 3 && up <= 6 && options.canDouble) {
      return pick('double', `딜러(${upLabel})가 약한 자리라 9점에서 더블다운하는 게 유리해요.`);
    }
    return pick('hit', '9점은 버스트 위험이 0%라 부담 없이 카드를 더 받을 수 있어요.');
  }

  return pick('hit', `${ev.total}점은 한 장 더 받아도 절대 21을 넘기지 않아요.`);
}

export interface VideoPokerHint {
  held: [boolean, boolean, boolean, boolean, boolean];
  title: string;
  reason: string;
}

function maskFromIndices(indices: number[]): [boolean, boolean, boolean, boolean, boolean] {
  const mask: [boolean, boolean, boolean, boolean, boolean] = [false, false, false, false, false];
  for (const i of indices) {
    if (i >= 0 && i < 5) mask[i] = true;
  }
  return mask;
}

function isRoyalRank(order: number): boolean {
  return order >= 10 && order <= 14;
}

function findSuitDraw(
  hand: Card[],
  minCount: number,
  predicate?: (c: Card) => boolean,
): number[] | null {
  const bySuit = new Map<Card['suit'], number[]>();
  hand.forEach((c, idx) => {
    if (predicate && !predicate(c)) return;
    const arr = bySuit.get(c.suit) ?? [];
    arr.push(idx);
    bySuit.set(c.suit, arr);
  });
  let best: number[] | null = null;
  for (const idxs of bySuit.values()) {
    if (idxs.length >= minCount && (!best || idxs.length > best.length)) {
      best = idxs;
    }
  }
  return best;
}

function isStraightWindow(
  sortedUniqueOrders: number[],
  targetLen: number,
  maxSpan: number,
): boolean {
  if (sortedUniqueOrders.length !== targetLen) return false;
  if (sortedUniqueOrders[targetLen - 1] - sortedUniqueOrders[0] <= maxSpan) return true;
  // Wheel check (A counts as 1)
  if (sortedUniqueOrders.includes(14)) {
    const low = sortedUniqueOrders.map((v) => (v === 14 ? 1 : v)).sort((a, b) => a - b);
    return low[targetLen - 1] - low[0] <= maxSpan;
  }
  return false;
}

function findFourToStraightFlush(hand: Card[]): number[] | null {
  const suitIdxs = findSuitDraw(hand, 4);
  if (!suitIdxs) return null;
  // Check any 4-card subset of that suit
  const combos: number[][] =
    suitIdxs.length === 4
      ? [suitIdxs]
      : [0, 1, 2, 3, 4].map((skip) => suitIdxs.filter((_, i) => i !== skip));
  for (const combo of combos) {
    const vals = [...new Set(combo.map((i) => rankOrder(hand[i].rank)))].sort((a, b) => a - b);
    if (isStraightWindow(vals, 4, 4)) return combo;
  }
  return null;
}

function findThreeToStraightFlush(hand: Card[]): number[] | null {
  const bySuit = new Map<Card['suit'], number[]>();
  hand.forEach((c, i) => {
    const arr = bySuit.get(c.suit) ?? [];
    arr.push(i);
    bySuit.set(c.suit, arr);
  });
  for (const idxs of bySuit.values()) {
    if (idxs.length < 3) continue;
    for (let a = 0; a < idxs.length; a++) {
      for (let b = a + 1; b < idxs.length; b++) {
        for (let c = b + 1; c < idxs.length; c++) {
          const trio = [idxs[a], idxs[b], idxs[c]];
          const vals = [...new Set(trio.map((i) => rankOrder(hand[i].rank)))].sort((x, y) => x - y);
          if (isStraightWindow(vals, 3, 4)) return trio;
        }
      }
    }
  }
  return null;
}

function findFourToOutsideStraight(hand: Card[]): number[] | null {
  // Choose 4 distinct ranks forming 4 consecutive values not touching A on either end (2-3-4-5..10-J-Q-K)
  const rankToIdx = new Map<number, number>();
  hand.forEach((c, idx) => {
    const v = rankOrder(c.rank);
    if (!rankToIdx.has(v)) rankToIdx.set(v, idx);
  });
  const vals = [...rankToIdx.keys()].sort((a, b) => a - b);
  for (let i = 0; i <= vals.length - 4; i++) {
    const slice = vals.slice(i, i + 4);
    if (slice[3] - slice[0] === 3 && slice[0] >= 2 && slice[3] <= 13) {
      return slice.map((v) => rankToIdx.get(v)!);
    }
  }
  return null;
}

/**
 * Practical 9/6 Jacks or Better beginner Hold recommendation.
 */
export function getVideoPokerHint(hand: Card[]): VideoPokerHint | null {
  if (hand.length !== 5) return null;

  const evalRes = evaluateVideoPokerHand(hand);

  // 1. Made pat high hands (Royal Flush, Straight Flush, Four of a Kind, Full House, Flush, Straight)
  if (
    evalRes.rankId === 'royal_flush' ||
    evalRes.rankId === 'straight_flush' ||
    evalRes.rankId === 'four_of_a_kind' ||
    evalRes.rankId === 'full_house' ||
    evalRes.rankId === 'flush' ||
    evalRes.rankId === 'straight'
  ) {
    // Special famous case: 4 to a Royal Flush beats a regular Flush or Straight!
    const fourRoyal = findSuitDraw(hand, 4, (c) => isRoyalRank(rankOrder(c.rank)));
    if (fourRoyal && (evalRes.rankId === 'flush' || evalRes.rankId === 'straight')) {
      return {
        held: maskFromIndices(fourRoyal),
        title: '로열 플러시 4장 유지 (1장만 교체)',
        reason:
          '800배 대박인 로열 플러시까지 딱 1장 남았어요! 4장을 유지해 도전할 가치가 충분합니다.',
      };
    }
    return {
      held: [true, true, true, true, true],
      title: `5장 모두 유지 (${evalRes.name} 완성!)`,
      reason: `이미 ${evalRes.multiplier}배 당첨 족보가 완성됐습니다. 바꾸지 말고 그대로 확정하세요!`,
    };
  }

  // 2. 4 to a Royal Flush
  const fourRoyal = findSuitDraw(hand, 4, (c) => isRoyalRank(rankOrder(c.rank)));
  if (fourRoyal) {
    return {
      held: maskFromIndices(fourRoyal),
      title: '로열 플러시 4장 유지',
      reason:
        '같은 무늬 10·J·Q·K·A 중 4장이 모였습니다. 남은 1장만 바꾸면 로열·플러시·하이페어를 모두 노려요.',
    };
  }

  // Group indices by rank
  const byRank = new Map<number, number[]>();
  hand.forEach((c, idx) => {
    const v = rankOrder(c.rank);
    const arr = byRank.get(v) ?? [];
    arr.push(idx);
    byRank.set(v, arr);
  });
  const rankGroups = [...byRank.entries()].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);

  // 3. Three of a Kind
  if (rankGroups[0][1].length === 3) {
    return {
      held: maskFromIndices(rankGroups[0][1]),
      title: '같은 숫자 3장(트리플) 유지',
      reason:
        '이미 3배 당첨이 확정됐어요! 나머지 2장을 바꿔 포카드(25배)나 풀하우스(9배)를 노려보세요.',
    };
  }

  // 4. 4 to a Straight Flush
  const fourSF = findFourToStraightFlush(hand);
  if (fourSF) {
    return {
      held: maskFromIndices(fourSF),
      title: '스트레이트 플러시 4장 유지',
      reason:
        '같은 무늬 연속 카드 4장! 1장만 바꿔 스트레이트 플러시(50배)·플러시·스트레이트를 동시에 노립니다.',
    };
  }

  // 5. Two Pair
  if (rankGroups[0][1].length === 2 && rankGroups[1]?.[1].length === 2) {
    const idxs = [...rankGroups[0][1], ...rankGroups[1][1]];
    return {
      held: maskFromIndices(idxs),
      title: '투 페어 4장 유지',
      reason: '2배 당첨이 이미 확정됐어요! 남은 1장만 교체해 풀하우스(9배)를 노려보세요.',
    };
  }

  // 6. High Pair (J, Q, K, A)
  if (rankGroups[0][1].length === 2 && rankGroups[0][0] >= 11) {
    return {
      held: maskFromIndices(rankGroups[0][1]),
      title: 'J·Q·K·A 하이 페어 2장 유지',
      reason:
        '최소 원금(1배)이 확보된 상태예요. 나머지 3장을 바꿔 투페어·트리플·포카드를 노립니다.',
    };
  }

  // 7. 3 to a Royal Flush
  const threeRoyal = findSuitDraw(hand, 3, (c) => isRoyalRank(rankOrder(c.rank)));
  if (threeRoyal) {
    return {
      held: maskFromIndices(threeRoyal),
      title: '로열 플러시 3장 유지',
      reason:
        '같은 무늬의 높은 카드(10·J·Q·K·A) 3장을 남기면 로열·플러시·하이페어 가능성이 모두 열려요.',
    };
  }

  // 8. 4 to a Flush
  const fourFlush = findSuitDraw(hand, 4);
  if (fourFlush) {
    return {
      held: maskFromIndices(fourFlush),
      title: '같은 무늬 4장(플러시 드로우) 유지',
      reason: '남은 47장 중 같은 무늬 9장(약 19.2%)이 나오면 6배 플러시가 완성됩니다!',
    };
  }

  // 9. Low Pair (2~10)
  if (rankGroups[0][1].length === 2) {
    return {
      held: maskFromIndices(rankGroups[0][1]),
      title: '낮은 숫자 페어 2장 유지',
      reason:
        '2~10 원페어 자체는 꽝이지만, 2장을 남기면 투페어(2배)·트리플(3배)로 발전할 확률이 높아요.',
    };
  }

  // 10. 4 to an Outside Straight
  const fourOutside = findFourToOutsideStraight(hand);
  if (fourOutside) {
    return {
      held: maskFromIndices(fourOutside),
      title: '연속 숫자 4장(양면 스트레이트) 유지',
      reason: '앞뒤 어느 쪽 숫자가 나와도 스트레이트(4배)가 완성돼요 (47장 중 8장, 약 17%).',
    };
  }

  // 11. 2 Suited High Cards (J, Q, K, A)
  const suitedHigh = findSuitDraw(hand, 2, (c) => rankOrder(c.rank) >= 11);
  if (suitedHigh) {
    return {
      held: maskFromIndices(suitedHigh.slice(0, 2)),
      title: '같은 무늬 높은 카드(J~A) 2장 유지',
      reason: 'J·Q·K·A 페어(원금 확보)와 플러시·로열 플러시 가능성을 동시에 챙기는 선택이에요.',
    };
  }

  // 12. 3 to a Straight Flush
  const threeSF = findThreeToStraightFlush(hand);
  if (threeSF) {
    return {
      held: maskFromIndices(threeSF),
      title: '같은 무늬 연속 3장 유지',
      reason: '아직 페어가 없어 같은 무늬·연속 조합 3장을 남겨 플러시나 스트레이트를 노려봅니다.',
    };
  }

  // 13. Unsuited High Cards (J, Q, K, A) — keep up to 2 lowest high cards (e.g. J+Q over A)
  const highIndices = hand
    .map((c, idx) => ({ idx, order: rankOrder(c.rank) }))
    .filter((x) => x.order >= 11)
    .sort((a, b) => a.order - b.order);

  if (highIndices.length > 0) {
    const keep = highIndices.slice(0, 2).map((x) => x.idx);
    return {
      held: maskFromIndices(keep),
      title: `높은 카드(J~A) ${keep.length}장 유지`,
      reason: 'J·Q·K·A는 1장만 짝이 맞아도 본전(1배)을 돌려받을 수 있어 남기는 편이 유리해요.',
    };
  }

  // 14. Nothing useful — draw 5 fresh cards
  return {
    held: [false, false, false, false, false],
    title: '5장 모두 교체 추천 (아무것도 유지 안 함)',
    reason:
      '페어·높은 카드·무늬 조합이 모두 없어 5장을 전부 새로 받는 편이 가장 기대 수익이 높아요.',
  };
}

/** Plain-Korean step-by-step score breakdown for Baccarat cards */
export function describeBaccaratHand(cards: Card[]): string {
  if (cards.length === 0) return '';
  const terms = cards.map((c) => {
    const v = baccaratCardValue(c);
    if (c.rank === 'A') return 'A(1)';
    if (c.rank === '10' || c.rank === 'J' || c.rank === 'Q' || c.rank === 'K') {
      return `${c.rank}(0)`;
    }
    return String(v);
  });
  const rawSum = cards.reduce((s, c) => s + baccaratCardValue(c), 0);
  const score = rawSum % 10;
  if (rawSum >= 10) {
    return `${terms.join(' + ')} = ${rawSum} → 일의 자리 ${score}점`;
  }
  return `${terms.join(' + ')} = ${score}점`;
}

/** 1-line explanation of why a 3rd card was (or wasn't) drawn in Baccarat */
export function describeBaccaratThirdCard(hand: BaccaratHandOutcome): string {
  if (hand.natural) {
    return '첫 2장이 8 또는 9점(내추럴)이라 3번째 카드 없이 바로 승부가 났습니다.';
  }
  const p3 = hand.playerCards.length === 3;
  const b3 = hand.bankerCards.length === 3;
  if (p3 && b3) {
    return '양쪽 모두 3번째 카드 조건에 해당해 자동으로 1장씩 추가 배부되었습니다.';
  }
  if (p3) {
    return '플레이어 2장 합이 5점 이하라 3번째 카드를 자동으로 받았고, 뱅커는 규칙상 멈췄습니다.';
  }
  if (b3) {
    return '플레이어는 6~7점으로 멈췄고, 뱅커가 5점 이하라 3번째 카드를 자동으로 받았습니다.';
  }
  return '양쪽 모두 첫 2장이 6~7점이라 추가 카드 없이 바로 승부했습니다.';
}

export function summarizeRoulettePayout(bets: RouletteBet[]): {
  minReturn: number;
  maxReturn: number;
} | null {
  if (bets.length === 0) return null;
  const payouts = bets.map((b) => b.amount * getBetMultiplier(b.kind));
  return {
    minReturn: Math.min(...payouts),
    maxReturn: Math.max(...payouts),
  };
}

export function summarizeSicBoPayout(bets: SicBoBet[]): {
  minReturn: number;
  maxReturn: number;
} | null {
  if (bets.length === 0) return null;
  const payouts = bets.map((b) => b.amount * getSicBoBetMultiplier(b));
  return {
    minReturn: Math.min(...payouts),
    maxReturn: Math.max(...payouts),
  };
}
