import type { GameType, RouletteVariant } from '../adapters/types';
import { EXACT_SLOT_HOUSE_EDGE, EXACT_SLOT_RTP } from './slots';

const slotRtpLabel = `${(EXACT_SLOT_RTP * 100).toFixed(2)}%`;
const slotHouseEdgeLabel = `${(EXACT_SLOT_HOUSE_EDGE * 100).toFixed(2)}%`;

export interface MathCardContent {
  gameType: GameType;
  title: string;
  subtitle: string;
  houseEdgeLabel: string;
  rtpLabel: string;
  formula: string;
  keyPoints: string[];
  supportsGroup: boolean;
}

export interface MathToast {
  id: string;
  title: string;
  message: string;
  tag: string;
}

export function getGameMathCard(
  gameType: GameType,
  rouletteVariant: RouletteVariant = 'european',
): MathCardContent {
  switch (gameType) {
    case 'roulette':
      return rouletteVariant === 'european'
        ? {
            gameType: 'roulette',
            title: '유럽식 룰렛 (0 하나)',
            subtitle: '37칸 중 초록색 0 한 칸이 만드는 하우스 엣지',
            houseEdgeLabel: '2.70%',
            rtpLabel: '97.30%',
            formula: 'E(X) = (18/37)×(+1) + (19/37)×(-1) = -1/37 ≈ -2.70%',
            keyPoints: [
              '빨강·검정에 걸면 1:1 배당을 받지만, 초록색 0 때문에 실제 승률은 50%가 아닌 48.65%(18/37)입니다.',
              '단일 숫자(35:1)든 색상(1:1)이든 유럽식 룰렛의 모든 기본 베팅 기댓값은 정확히 -2.70%로 동일합니다.',
              '이전 판에 빨강이 5번 연속 나와도 다음 스핀은 독립시행이므로 확률은 변하지 않습니다 (도박사의 오류).',
            ],
            supportsGroup: true,
          }
        : {
            gameType: 'roulette',
            title: '미국식 룰렛 (0과 00)',
            subtitle: '초록색 00 한 칸이 추가되면 하우스 엣지가 거의 2배로 증가',
            houseEdgeLabel: '5.26%',
            rtpLabel: '94.74%',
            formula: 'E(X) = (18/38)×(+1) + (20/38)×(-1) = -2/38 ≈ -5.26%',
            keyPoints: [
              '유럽식(37칸)에 비해 00 한 칸만 늘었을 뿐인데, 카지노의 기대 이익률은 2.70% → 5.26%로 약 2배 뛰어오릅니다.',
              '패배 후 베팅을 2배로 늘리는 마틴게일 전략은 연패 시 테이블 베팅 한도와 자본 고갈에 부딪혀 장기 기댓값을 바꾸지 못합니다.',
            ],
            supportsGroup: true,
          };

    case 'baccarat':
      return {
        gameType: 'baccarat',
        title: '바카라 (Punto Banco)',
        subtitle: '뱅커 5% 커미션과 타이(무승부) 배당의 함정',
        houseEdgeLabel: '1.06% ~ 14.36%',
        rtpLabel: '85.64% ~ 98.94%',
        formula: '뱅커 EV ≈ -1.06% | 플레이어 EV ≈ -1.24% | 타이(8:1) EV ≈ -14.36%',
        keyPoints: [
          '뱅커는 3번째 카드 규칙상 플레이어보다 승률이 미세하게 높기 때문에 승리 시 5% 커미션(0.95:1)을 적용해 균형을 맞춥니다.',
          '타이(무승부)는 8:1로 배당이 화려하지만 출현 확률이 약 9.52%에 불과해 하우스 엣지가 14.36%로 매우 불리합니다.',
          '전광판의 로드맵(줄)은 과거 기록일 뿐, 다음 핸드의 확률을 예측해 주지 못합니다.',
        ],
        supportsGroup: true,
      };

    case 'crash':
      return {
        gameType: 'crash',
        title: '크래시 / 그래프 (Multiplier)',
        subtitle: '목표 배율을 어떻게 정해도 기댓값은 동일한 파레토 분포',
        houseEdgeLabel: '3.00%',
        rtpLabel: '97.00%',
        formula: 'P(M ≥ m) = 0.97 / m  ⇒  E(수익) = m × (0.97 / m) - 1 = -3.00%',
        keyPoints: [
          '1.2x에서 안전하게 자주 따든, 10x 한 방을 노리든 수학적 기댓값은 항상 -3.00%로 똑같습니다.',
          '차이는 오직 분산(변동성)입니다. 낮은 배율은 잦은 소액 승리 후 한 번의 급락을, 높은 배율은 긴 연패 속 드문 대승을 만듭니다.',
          '약 3% 확률로 1.00x 시작과 동시에 즉시 크래시되는 구간이 하우스 엣지의 원천입니다.',
        ],
        supportsGroup: true,
      };

    case 'sicbo':
      return {
        gameType: 'sicbo',
        title: '다이사이 / 주사위 (Sic Bo)',
        subtitle: '주사위 3개(216가지) 합계의 종형 확률분포와 배당 격차',
        houseEdgeLabel: '2.78% ~ 30.56%',
        rtpLabel: '69.44% ~ 97.22%',
        formula: '대/소 승률 = 105 / 216 (48.61%) ⇒ E(X) = -6/216 = -2.78%',
        keyPoints: [
          '주사위 3개의 합(3~18)은 가운데(10, 11: 각 27/216)에 몰리고 양 끝(3, 18: 각 1/216)으로 갈수록 급격히 희귀해집니다.',
          '대(11~17)·소(4~10) 베팅은 트리플(1-1-1 ~ 6-6-6, 총 6가지)이 나오면 하우스가 가져가므로 하우스 엣지가 2.78%가 됩니다.',
          '특정 트리플(150:1) 같은 고배당 베팅은 실제 확률(1/216) 대비 배당이 크게 낮아 하우스 엣지가 30%에 달합니다.',
        ],
        supportsGroup: true,
      };

    case 'blackjack':
      return {
        gameType: 'blackjack',
        title: '블랙잭 (Blackjack)',
        subtitle: '조건부 확률과 플레이어 선공(버스트)의 비대칭성',
        houseEdgeLabel: '0.50% ~ 2.00%',
        rtpLabel: '98.00% ~ 99.50%',
        formula: '플레이어 먼저 버스트 시 딜러 버스트 여부와 무관하게 패배',
        keyPoints: [
          '딜러는 17 이상에서 무조건 멈춰야 하는 고정 규칙이 있지만, 플레이어가 먼저 21을 넘기면 딜러가 뒤이어 버스트해도 패배합니다.',
          '이 "선공 버스트" 비대칭성이 카지노의 핵심 우위이며, 블랙잭 3:2 배당과 더블다운·스플릿이 이를 일부 상쇄합니다.',
          '기본 전략(Basic Strategy)을 따르면 하우스 엣지를 약 0.5%까지 낮출 수 있지만, 장기 기댓값은 여전히 음수입니다.',
        ],
        supportsGroup: false,
      };

    case 'slots':
      return {
        gameType: 'slots',
        title: '클래식 3릴 슬롯머신',
        subtitle: '가중치 확률, RTP(환수율), 그리고 니어미스 심리 효과',
        houseEdgeLabel: slotHouseEdgeLabel,
        rtpLabel: slotRtpLabel,
        formula: `RTP = Σ (각 심볼 조합 확률 × 배당률) ≈ ${slotRtpLabel}`,
        keyPoints: [
          '각 릴의 심볼은 동일한 빈도가 아니라 가중치(Weight)를 가지며, 3릴 독립 확률의 곱으로 당첨 확률이 결정됩니다.',
          '잭팟 심볼 2개가 맞고 마지막 1칸이 아깝게 빗나가는 니어미스(Near-miss)는 당첨이 가까워졌다는 착각을 유발합니다.',
          '베팅액보다 적은 금액을 돌려받는 경우(LDW: Losses Disguised as Wins)에도 축하 연출이 나와 손실 체감을 흐립니다.',
        ],
        supportsGroup: false,
      };

    case 'videopoker':
      return {
        gameType: 'videopoker',
        title: '비디오 포커 (Jacks or Better)',
        subtitle: '52장 중 5장 조합과 기댓값 기반의 홀드(Hold) 의사결정',
        houseEdgeLabel: '0.46% ~ 2.50%',
        rtpLabel: '97.50% ~ 99.54%',
        formula: '전체 5장 조합 = C(52, 5) = 2,598,960가지 (로열 플러시 4가지)',
        keyPoints: [
          '5장 중 어떤 카드를 남기고(Hold) 교체할지에 따라 남은 47장에서 완성될 족보의 기댓값이 크게 달라집니다.',
          '예를 들어 4장 플러시 드로우는 남은 47장 중 9장이 유효 카드(Outs)로, 약 19.15% 확률로 플러시가 완성됩니다.',
          '완벽한 수학 전략을 쓰면 카지노에서 가장 낮은 수준(0.46%)의 하우스 엣지를 기록하지만, 단 한 번의 감정적 선택으로도 크게 벌어집니다.',
        ],
        supportsGroup: false,
      };
  }
}

export interface ToastContext {
  gameType: GameType;
  wager: number;
  prevWager?: number;
  prevLost?: boolean;
  tableLimit: number;
  netProfit: number;
  payout: number;
  meta?: Record<string, unknown>;
}

/** Detects interesting mathematical moments and returns a brief 1-line insight toast */
export function detectMathToast(ctx: ToastContext): MathToast | null {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  // 1. Martingale behavior detection (doubling bet right after a loss)
  if (
    ctx.prevLost &&
    ctx.prevWager &&
    ctx.prevWager > 0 &&
    ctx.wager >= ctx.prevWager * 1.9 &&
    ctx.wager <= ctx.prevWager * 2.2
  ) {
    return {
      id,
      tag: '마틴게일 전략 주의',
      title: '베팅 2배 증액 감지',
      message: `연패 후 2배 베팅은 테이블 한도(${ctx.tableLimit.toLocaleString()}칩)와 자본 고갈 때문에 장기 기댓값을 바꾸지 못합니다.`,
    };
  }

  // 2. Roulette Gambler's fallacy (4+ streak of same color)
  if (ctx.gameType === 'roulette') {
    const colorStreak = Number(ctx.meta?.colorStreak ?? 0);
    const streakColor = ctx.meta?.streakColor as string | undefined;
    if (colorStreak >= 4 && streakColor) {
      const label = streakColor === 'red' ? '빨강' : '검정';
      return {
        id,
        tag: '도박사의 오류',
        title: `${label} ${colorStreak}연속 출현!`,
        message: `이전 결과와 무관하게 다음 판도 독립시행이므로 ${label}이 다시 나올 확률은 그대로입니다.`,
      };
    }
    if (ctx.meta?.hitZero) {
      return {
        id,
        tag: '하우스 엣지의 정체',
        title: '초록색 0 구간 적중!',
        message: '바로 이 0(또는 00) 칸 때문에 색상·홀짝 베팅의 승률이 50% 미만으로 내려갑니다.',
      };
    }
  }

  // 3. Baccarat insights
  if (ctx.gameType === 'baccarat') {
    if (ctx.meta?.betOnTie) {
      return {
        id,
        tag: '고배당의 함정',
        title: '타이(8:1) 베팅 선택',
        message:
          '타이는 배당이 8:1로 크지만 실제 확률은 9.52%뿐이라 하우스 엣지가 14.36%에 달합니다.',
      };
    }
    const streak = Number(ctx.meta?.roadmapStreak ?? 0);
    if (streak >= 4) {
      return {
        id,
        tag: '로드맵 착시',
        title: `${streak}연속 장줄 진행 중`,
        message: '바카라 기록표에 패턴이 보여도, 다음 판 확률은 직전 줄 길이와 거의 무관합니다.',
      };
    }
  }

  // 4. Crash insights
  if (ctx.gameType === 'crash') {
    const crashPoint = Number(ctx.meta?.crashPoint ?? 0);
    if (crashPoint <= 1.01) {
      return {
        id,
        tag: '즉시 크래시 (3%)',
        title: '1.00x 즉시 폭발!',
        message:
          '약 3% 확률의 1.00x 즉시 크래시가 바로 크래시 게임의 하우스 엣지(3.00%)를 만듭니다.',
      };
    }
    const target = Number(ctx.meta?.cashedOutAt ?? 0);
    if (target >= 3) {
      return {
        id,
        tag: '분산 vs 기댓값',
        title: `${target.toFixed(2)}x 고배율 캐시아웃!`,
        message:
          '고배율 성공은 짜릿하지만, P(M≥m)=0.97/m 구조상 목표 배율과 무관하게 기댓값은 -3%입니다.',
      };
    }
  }

  // 5. Sic Bo insights
  if (ctx.gameType === 'sicbo') {
    if (ctx.meta?.isTripleBet) {
      return {
        id,
        tag: '희귀 사건 배당 격차',
        title: '트리플 고배당 베팅',
        message:
          '특정 트리플 확률은 1/216(0.46%)인데 배당은 150:1이라 하우스 엣지가 약 30%로 매우 높습니다.',
      };
    }
    if (ctx.meta?.tripleKilledBigSmall) {
      return {
        id,
        tag: '하우스 엣지 2.78%',
        title: '트리플 출현으로 대/소 몰수!',
        message:
          '216가지 중 6가지 트리플에서 대/소 베팅이 몰수되면서 2.78%의 하우스 엣지가 발생합니다.',
      };
    }
  }

  // 6. Slots insights
  if (ctx.gameType === 'slots') {
    if (ctx.meta?.nearMiss) {
      return {
        id,
        tag: '니어미스(Near-miss) 효과',
        title: '아깝게 한 칸 빗나감!',
        message: '심볼 2개가 맞아도 "곧 터질 것 같은" 착각일 뿐, 각 스핀은 완전히 독립적입니다.',
      };
    }
    if (ctx.payout > 0 && ctx.payout < ctx.wager) {
      return {
        id,
        tag: '손실 위장 승리 (LDW)',
        title: '당첨처럼 보이지만 순손실',
        message: `베팅액(${ctx.wager.toLocaleString()})보다 적은 ${ctx.payout.toLocaleString()}칩 환급은 실제로는 순손실입니다.`,
      };
    }
  }

  // 7. Blackjack insights
  if (ctx.gameType === 'blackjack') {
    if (ctx.meta?.playerBusted && ctx.meta?.dealerWouldBust) {
      return {
        id,
        tag: '선공 버스트의 불리함',
        title: '플레이어 선공 패배',
        message:
          '딜러도 버스트할 패였지만 플레이어가 먼저 21을 넘겨 패배—이것이 블랙잭 하우스 엣지의 핵심입니다.',
      };
    }
    if (ctx.meta?.blackjackNatural) {
      return {
        id,
        tag: '내추럴 블랙잭 3:2',
        title: '블랙잭 3:2 보너스!',
        message:
          '첫 2장 21의 3:2(1.5배) 보너스 덕분에 블랙잭은 다른 카지노 게임보다 하우스 엣지가 낮습니다.',
      };
    }
  }

  // 8. Video Poker insights
  if (ctx.gameType === 'videopoker') {
    if (ctx.meta?.fourCardFlushDraw) {
      return {
        id,
        tag: '아웃츠(Outs) 확률',
        title: '4장 플러시 드로우 도전',
        message:
          '남은 47장 중 같은 무늬 9장(19.15%)을 노리는 선택은 원페어가 없을 때 기댓값이 높습니다.',
      };
    }
  }

  return null;
}

export const GAME_META: Record<
  GameType,
  { name: string; shortName: string; supportsGroup: boolean; tagline: string }
> = {
  roulette: {
    name: '룰렛',
    shortName: '룰렛',
    supportsGroup: true,
    tagline: '유럽식(0) vs 미국식(00) 하우스 엣지',
  },
  baccarat: {
    name: '바카라',
    shortName: '바카라',
    supportsGroup: true,
    tagline: '뱅커·플레이어·타이 기댓값과 로드맵',
  },
  crash: {
    name: '크래시',
    shortName: '크래시',
    supportsGroup: true,
    tagline: '터지기 전 캐시아웃 · 파레토 분포',
  },
  sicbo: {
    name: '다이사이',
    shortName: '주사위',
    supportsGroup: true,
    tagline: '3주사위 합(216경우) 종형 확률분포',
  },
  blackjack: {
    name: '블랙잭',
    shortName: '블랙잭',
    supportsGroup: false,
    tagline: '조건부 확률과 선공 버스트 비대칭',
  },
  slots: {
    name: '슬롯머신',
    shortName: '슬롯',
    supportsGroup: false,
    tagline: '가중치 확률 · RTP 95% · 니어미스',
  },
  videopoker: {
    name: '비디오 포커',
    shortName: '포커',
    supportsGroup: false,
    tagline: 'Jacks or Better · 족보 조합 확률',
  },
};
