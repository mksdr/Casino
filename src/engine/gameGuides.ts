import type { GameType, RouletteVariant } from '../adapters/types';
import type { Card } from './cards';
import type { VideoPokerRankId } from './videoPoker';

export type GameDifficulty = '입문 추천' | '간단함' | '카드 전략';

export interface GuidePayoutRow {
  name: string;
  condition: string;
  totalMultiplierLabel: string;
  casinoOddsLabel: string;
  example500: string;
}

export interface GameGuideData {
  gameType: GameType;
  name: string;
  englishName: string;
  difficulty: GameDifficulty;
  difficultyReason: string;
  oneLineGoal: string;
  displayCaption: string;
  steps: [string, string, string];
  watchOut: string;
  payoutRows: GuidePayoutRow[];
  extraRules: string[];
}

export interface GlossaryItem {
  term: string;
  shortTag: string;
  meaning: string;
  example?: string;
}

export interface VideoPokerHandExample {
  rankId: Exclude<VideoPokerRankId, 'nothing'>;
  shortDesc: string;
  cards: [Card, Card, Card, Card, Card];
}

export const VIDEO_POKER_HAND_EXAMPLES: Record<
  Exclude<VideoPokerRankId, 'nothing'>,
  VideoPokerHandExample
> = {
  royal_flush: {
    rankId: 'royal_flush',
    shortDesc: '같은 무늬 10·J·Q·K·A (최고 족보)',
    cards: [
      { suit: 'spades', rank: '10' },
      { suit: 'spades', rank: 'J' },
      { suit: 'spades', rank: 'Q' },
      { suit: 'spades', rank: 'K' },
      { suit: 'spades', rank: 'A' },
    ],
  },
  straight_flush: {
    rankId: 'straight_flush',
    shortDesc: '같은 무늬의 연속된 숫자 5장',
    cards: [
      { suit: 'hearts', rank: '5' },
      { suit: 'hearts', rank: '6' },
      { suit: 'hearts', rank: '7' },
      { suit: 'hearts', rank: '8' },
      { suit: 'hearts', rank: '9' },
    ],
  },
  four_of_a_kind: {
    rankId: 'four_of_a_kind',
    shortDesc: '같은 숫자(문자) 4장',
    cards: [
      { suit: 'spades', rank: '9' },
      { suit: 'hearts', rank: '9' },
      { suit: 'diamonds', rank: '9' },
      { suit: 'clubs', rank: '9' },
      { suit: 'spades', rank: 'K' },
    ],
  },
  full_house: {
    rankId: 'full_house',
    shortDesc: '같은 숫자 3장 + 다른 같은 숫자 2장',
    cards: [
      { suit: 'spades', rank: '7' },
      { suit: 'hearts', rank: '7' },
      { suit: 'clubs', rank: '7' },
      { suit: 'diamonds', rank: 'K' },
      { suit: 'spades', rank: 'K' },
    ],
  },
  flush: {
    rankId: 'flush',
    shortDesc: '숫자 상관없이 모두 같은 무늬 5장',
    cards: [
      { suit: 'diamonds', rank: '2' },
      { suit: 'diamonds', rank: '6' },
      { suit: 'diamonds', rank: '9' },
      { suit: 'diamonds', rank: 'J' },
      { suit: 'diamonds', rank: 'A' },
    ],
  },
  straight: {
    rankId: 'straight',
    shortDesc: '무늬 상관없이 연속된 숫자 5장 (A-2-3-4-5 가능)',
    cards: [
      { suit: 'spades', rank: '4' },
      { suit: 'hearts', rank: '5' },
      { suit: 'clubs', rank: '6' },
      { suit: 'diamonds', rank: '7' },
      { suit: 'spades', rank: '8' },
    ],
  },
  three_of_a_kind: {
    rankId: 'three_of_a_kind',
    shortDesc: '같은 숫자 3장',
    cards: [
      { suit: 'spades', rank: 'Q' },
      { suit: 'hearts', rank: 'Q' },
      { suit: 'diamonds', rank: 'Q' },
      { suit: 'clubs', rank: '4' },
      { suit: 'spades', rank: '9' },
    ],
  },
  two_pair: {
    rankId: 'two_pair',
    shortDesc: '같은 숫자 2장짜리 쌍이 2개',
    cards: [
      { suit: 'spades', rank: '8' },
      { suit: 'hearts', rank: '8' },
      { suit: 'clubs', rank: '3' },
      { suit: 'diamonds', rank: '3' },
      { suit: 'spades', rank: 'A' },
    ],
  },
  jacks_or_better: {
    rankId: 'jacks_or_better',
    shortDesc: 'J·Q·K·A 중 같은 카드 2장 (원금 회수)',
    cards: [
      { suit: 'spades', rank: 'J' },
      { suit: 'hearts', rank: 'J' },
      { suit: 'clubs', rank: '4' },
      { suit: 'diamonds', rank: '7' },
      { suit: 'spades', rank: '2' },
    ],
  },
};

export const CASINO_GLOSSARY: GlossaryItem[] = [
  {
    term: '배당 표기 (2배 vs 1:1)',
    shortTag: '가장 헷갈리는 개념',
    meaning:
      '카지노의 "1:1"은 본전이 아니라 "건 돈만큼 이익(+1배)"을 뜻해 원금 포함 총 2배를 돌려받습니다. 이 앱에서는 헷갈리지 않도록 "2배 (1:1)"처럼 총 수령 배수를 앞에 적었습니다.',
    example: '500칩 베팅 시: 2배(1:1) → 1,000칩 수령(+500) / 1배(본전) → 500칩 그대로 반환(0)',
  },
  {
    term: '가상 칩 & 테이블 한도',
    shortTag: '100% 교육용',
    meaning:
      '실제 돈이 전혀 아닌 체험용 가상 점수입니다. 한 판에 걸 수 있는 최대 칩(테이블 한도)이 정해져 있어 무한히 2배씩 베팅할 수 없습니다.',
  },
  {
    term: '하우스 엣지 (House Edge · HE)',
    shortTag: '카지노가 유리한 비율',
    meaning:
      '같은 게임을 아주 오래 반복했을 때, 전체 베팅 금액 중 카지노가 평균적으로 가져가는 이익 비율입니다. 숫자가 높을수록 플레이어에게 불리합니다.',
    example: '하우스 엣지 2.7% = 10,000칩을 베팅할 때마다 장기 평균 약 270칩 손실',
  },
  {
    term: '이론 환수율 (RTP)',
    shortTag: '되돌아오는 비율',
    meaning:
      'Return To Player의 약자로, 베팅한 칩 중 장기적으로 플레이어에게 돌아오는 평균 비율입니다. 항상 "100% − 하우스 엣지"와 같습니다.',
    example: 'RTP 97.3% = 장기 평균 베팅액의 97.3% 회수, 2.7%는 카지노 몫',
  },
  {
    term: '푸시 (Push · 무승부)',
    shortTag: '원금 반환',
    meaning:
      '승부가 비겨서 건 칩을 잃지도 따지도 않고 그대로 돌려받는 상태입니다. 바카라에서 타이(무승부)가 나면 플레이어·뱅커 베팅은 푸시 처리됩니다.',
  },
  {
    term: '파산과 부활',
    shortTag: '도박사의 파산',
    meaning:
      '보유 칩이 0이 되면 게임이 종료되고 개인 통계 리포트가 표시됩니다. 추가 칩 지급(부활)은 운영자(호스트) 화면에서만 가능합니다.',
  },
];

export function getGameGuide(
  gameType: GameType,
  rouletteVariant: RouletteVariant = 'european',
): GameGuideData {
  switch (gameType) {
    case 'roulette': {
      const isAmerican = rouletteVariant === 'american';
      return {
        gameType: 'roulette',
        name: '룰렛',
        englishName: 'ROULETTE',
        difficulty: '입문 추천',
        difficultyReason: '색이나 홀짝만 골라도 바로 즐길 수 있어요',
        oneLineGoal: '돌아가는 휠의 공이 멈출 색·구간·숫자를 예측해 맞히는 게임',
        displayCaption: isAmerican
          ? '공이 멈출 색·홀짝·숫자를 맞히세요 · 미국식(38칸)은 초록 0·00이 나오면 색/홀짝 베팅 패배!'
          : '공이 멈출 색·홀짝·숫자를 맞히세요 · 초록 0이 나오면 빨강·검정·홀짝 베팅은 모두 패배!',
        steps: [
          '아래에서 칩 금액을 고른 뒤, 나올 것 같은 색·홀짝·숫자 칸을 눌러 칩을 올립니다.',
          '원하면 여러 칸에 나눠서 걸 수도 있어요. (같은 칸을 여러 번 누르면 금액 추가)',
          '스핀 시작을 눌러 휠이 멈춘 번호가 내가 고른 칸에 포함되면 배수만큼 수령!',
        ],
        watchOut: isAmerican
          ? '미국식 룰렛은 초록 칸(0, 00)이 2개입니다. 초록 칸이 나오면 빨강·검정·홀짝·구간 베팅은 모두 패배해요.'
          : '초록색 0 칸이 나오면 빨강·검정·홀짝·구간 베팅은 모두 패배합니다. 이 0 한 칸이 카지노의 수익 원천이에요.',
        payoutRows: [
          {
            name: '빨강 / 검정 · 홀수 / 짝수 · 1~18 / 19~36',
            condition: '해당 18개 숫자 중 하나 적중 (0·00 제외)',
            totalMultiplierLabel: '2배 수령',
            casinoOddsLabel: '1:1',
            example500: '500칩 → 1,000칩 (+500)',
          },
          {
            name: '구간 묶음 (1~12 / 13~24 / 25~36)',
            condition: '선택한 12개 숫자 구간 중 하나 적중',
            totalMultiplierLabel: '3배 수령',
            casinoOddsLabel: '2:1',
            example500: '500칩 → 1,500칩 (+1,000)',
          },
          {
            name: '단일 숫자 (0, 00, 1~36 중 1개)',
            condition: '정확히 그 숫자 1칸에 공이 멈춤',
            totalMultiplierLabel: '36배 수령',
            casinoOddsLabel: '35:1',
            example500: '500칩 → 18,000칩 (+17,500)',
          },
        ],
        extraRules: [
          '유럽식(37칸: 0 하나)은 카지노 유리 비율이 2.70%, 미국식(38칸: 0과 00)은 5.26%로 약 2배 불리합니다.',
          '초록 0(또는 00) 칸에 직접 단일 숫자 베팅을 걸어 맞히면 동일하게 36배(35:1)를 받습니다.',
          '이전 판에 빨강이 연속으로 나와도 다음 스핀 확률은 매번 똑같습니다.',
        ],
      };
    }

    case 'baccarat':
      return {
        gameType: 'baccarat',
        name: '바카라',
        englishName: 'BACCARAT',
        difficulty: '입문 추천',
        difficultyReason: '카드 뽑기는 전부 자동! 이길 쪽만 고르면 돼요',
        oneLineGoal:
          '플레이어 패와 뱅커 패 중 카드 합의 일의 자리가 9에 더 가까운 쪽을 맞히는 게임',
        displayCaption:
          '플레이어 vs 뱅커 중 카드 합계의 일의 자리가 9에 더 가까운 쪽을 맞히세요 (10·J·Q·K는 0점!)',
        steps: [
          '어느 쪽이 이길지(플레이어 승 · 무승부 · 뱅커 승) 고르고 칩을 베팅합니다.',
          '카드 오픈을 누르면 양쪽에 2장씩 배부되고, 합계의 일의 자리로 점수가 자동 계산됩니다.',
          '9에 더 가까운 쪽이 승리! 내가 걸어둔 쪽이 이기면 배수만큼 칩을 받습니다.',
        ],
        watchOut:
          '"플레이어"가 내가 아니고, "뱅커"가 컴퓨터도 아닙니다! 둘 다 테이블 위의 패 이름일 뿐이라 뱅커에 걸고 뱅커가 이기면 내 승리예요.',
        payoutRows: [
          {
            name: '플레이어 승 (PLAYER)',
            condition: '플레이어 점수가 뱅커보다 높음',
            totalMultiplierLabel: '2배 수령',
            casinoOddsLabel: '1:1',
            example500: '500칩 → 1,000칩 (+500)',
          },
          {
            name: '뱅커 승 (BANKER)',
            condition: '뱅커 점수가 플레이어보다 높음 (수수료 5%)',
            totalMultiplierLabel: '1.95배 수령',
            casinoOddsLabel: '0.95:1',
            example500: '500칩 → 975칩 (+475)',
          },
          {
            name: '무승부 (TIE)',
            condition: '양쪽 점수가 정확히 같음 (확률 약 9.5%)',
            totalMultiplierLabel: '9배 수령',
            casinoOddsLabel: '8:1',
            example500: '500칩 → 4,500칩 (+4,000)',
          },
        ],
        extraRules: [
          '카드 점수: A = 1점, 2~9 = 숫자 그대로, 10·J·Q·K = 모두 0점! 합이 두 자리면 십의 자리는 버리고 일의 자리만 씁니다 (예: 7 + 8 = 15 → 5점).',
          '내추럴(Natural): 처음 2장 합이 8 또는 9점이면 3번째 카드 없이 즉시 승부가 납니다.',
          '3번째 카드 규칙: 내추럴이 없을 때 플레이어는 0~5점이면 1장 더 뽑고 6~7점이면 멈춥니다. 뱅커도 정해진 표준 표에 따라 자동으로 뽑습니다.',
          '무승부(타이)가 나왔을 때 플레이어나 뱅커에 걸었다면 잃지 않고 원금을 그대로 돌려받습니다(본전).',
        ],
      };

    case 'crash':
      return {
        gameType: 'crash',
        name: '크래시',
        englishName: 'CRASH',
        difficulty: '입문 추천',
        difficultyReason: '버튼 한 번으로 타이밍만 잡으면 끝!',
        oneLineGoal: '계속 올라가는 배율 그래프가 폭발(크래시)하기 전에 멈춰 수익을 챙기는 게임',
        displayCaption:
          '배율이 1.00배부터 올라갑니다! 그래프가 터지기(크래시) 전에 멈추기(캐시아웃)를 누르면 현재 배율만큼 획득!',
        steps: [
          '베팅할 칩을 고르고(원하면 자동 멈추기 목표 배율 설정) 발사 시작을 누릅니다.',
          '배율이 1.00배부터 실시간으로 올라갑니다. 언제 터질지는 아무도 모릅니다!',
          '터지기 전에 "지금 멈추기(캐시아웃)"를 누르면 그 순간 배율만큼 칩을 수령합니다.',
        ],
        watchOut:
          '약 3% 확률로 시작하자마자 1.00배에서 즉시 터질 수 있습니다. 멈추기 전에 터지면 건 칩을 모두 잃어요.',
        payoutRows: [
          {
            name: '1.50배에서 멈추기 성공',
            condition: '크래시 지점이 1.50배 이상일 때 탈출',
            totalMultiplierLabel: '1.5배 수령',
            casinoOddsLabel: '1.50×',
            example500: '500칩 → 750칩 (+250)',
          },
          {
            name: '2.00배에서 멈추기 성공',
            condition: '크래시 지점이 2.00배 이상일 때 탈출',
            totalMultiplierLabel: '2배 수령',
            casinoOddsLabel: '2.00×',
            example500: '500칩 → 1,000칩 (+500)',
          },
          {
            name: '5.00배에서 멈추기 성공',
            condition: '크래시 지점이 5.00배 이상일 때 탈출',
            totalMultiplierLabel: '5배 수령',
            casinoOddsLabel: '5.00×',
            example500: '500칩 → 2,500칩 (+2,000)',
          },
        ],
        extraRules: [
          '자동 멈추기(자동 캐시아웃)를 켜고 목표 배율(최소 1.05배)을 적어두면, 그 배율에 닿는 순간 손으로 누르지 않아도 자동 정산됩니다.',
          '낮은 배율에서 안전하게 자주 따든, 높은 배율을 노리든 장기 평균 수익률(RTP 97%, 하우스 엣지 3%)은 수학적으로 동일합니다.',
        ],
      };

    case 'sicbo':
      return {
        gameType: 'sicbo',
        name: '다이사이',
        englishName: 'SIC BO',
        difficulty: '간단함',
        difficultyReason: '주사위 3개의 합을 맞히는 직관적인 게임이에요',
        oneLineGoal:
          '주사위 3개를 굴려 나올 눈의 합계(대·소·숫자)나 같은 눈 3개(트리플)를 맞히는 게임',
        displayCaption:
          '주사위 3개의 합(소 4~10 / 대 11~17 / 홀·짝)이나 트리플을 맞히세요 · 단, 같은 눈 3개(트리플)면 대·소·홀·짝 패배!',
        steps: [
          '칩을 고르고 소(4~10)·대(11~17)·홀·짝·합계 숫자·트리플 중 원하는 칸에 베팅합니다.',
          '여러 칸에 동시에 베팅한 뒤 "주사위 굴리기"를 누릅니다.',
          '주사위 3개의 합계와 눈을 확인해 맞춘 칸의 배수만큼 칩을 받습니다.',
        ],
        watchOut:
          '1-1-1부터 6-6-6처럼 주사위 3개가 모두 같은 눈(트리플)이 나오면, 소·대·홀·짝 베팅은 모두 카지노 승(패배)이 됩니다!',
        payoutRows: [
          {
            name: '소(4~10) / 대(11~17) / 홀 / 짝',
            condition: '조건 일치 + 트리플이 아닐 때',
            totalMultiplierLabel: '2배 수령',
            casinoOddsLabel: '1:1',
            example500: '500칩 → 1,000칩 (+500)',
          },
          {
            name: '합계 숫자 맞히기 (4~17)',
            condition: '3개 합이 선택한 숫자와 정확히 일치 (가운데 10·11이 최다)',
            totalMultiplierLabel: '7배 ~ 51배',
            casinoOddsLabel: '6:1 ~ 50:1',
            example500: '합 10(7배): 500칩 → 3,500칩',
          },
          {
            name: '아무 트리플 (1-1-1 ~ 6-6-6)',
            condition: '어떤 눈이든 3개가 모두 똑같이 나옴 (6/216)',
            totalMultiplierLabel: '31배 수령',
            casinoOddsLabel: '30:1',
            example500: '500칩 → 15,500칩 (+15,000)',
          },
          {
            name: '특정 트리플 (예: 6-6-6 지정)',
            condition: '지정한 눈 1가지로 3개 모두 일치 (1/216)',
            totalMultiplierLabel: '151배 수령',
            casinoOddsLabel: '150:1',
            example500: '500칩 → 75,500칩 (+75,000)',
          },
        ],
        extraRules: [
          '주사위 3개의 모든 조합은 6×6×6 = 216가지입니다. 합계 10과 11은 각 27가지(12.5%)로 가장 흔하고, 4와 17은 각 3가지(1.4%)로 매우 드뭅니다.',
          '고배당 칸(특정 트리플 151배 등)일수록 실제 확률 대비 배당이 낮아져 카지노에 훨씬 유리해집니다(하우스 엣지 최대 30%).',
        ],
      };

    case 'blackjack':
      return {
        gameType: 'blackjack',
        name: '블랙잭',
        englishName: 'BLACKJACK',
        difficulty: '카드 전략',
        difficultyReason: '카드 받기·멈추기를 직접 결정하는 대표 카드 게임',
        oneLineGoal: '카드 합을 21을 넘기지 않으면서 딜러보다 21에 더 가깝게 만드는 게임',
        displayCaption:
          '카드 합이 21을 넘지 않게 딜러와 겨루는 게임 (J·Q·K는 10점, A는 1 또는 11점)',
        steps: [
          '칩을 걸고 카드를 2장 받습니다. 딜러는 1장을 공개하고 1장은 숨겨 둡니다.',
          '내 점수를 보고 "카드 1장 더(히트)" 또는 "여기서 멈추기(스탠드)"를 선택합니다.',
          '21을 넘기면(버스트) 즉시 패배! 멈추면 딜러가 17점 이상 될 때까지 뽑아 높은 쪽이 승리합니다.',
        ],
        watchOut:
          'J·Q·K는 모두 10점, A는 11점 또는 1점 중 유리한 쪽으로 자동 계산됩니다. 내가 먼저 21을 넘기면 딜러가 나중에 넘겨도 패배예요!',
        payoutRows: [
          {
            name: '내추럴 블랙잭 (첫 2장으로 21)',
            condition: 'A + (10·J·Q·K) 2장 완성 (딜러 블랙잭 제외)',
            totalMultiplierLabel: '2.5배 수령',
            casinoOddsLabel: '3:2',
            example500: '500칩 → 1,250칩 (+750)',
          },
          {
            name: '일반 승리',
            condition: '21 이하로 딜러보다 높거나, 딜러가 21 초과(버스트)',
            totalMultiplierLabel: '2배 수령',
            casinoOddsLabel: '1:1',
            example500: '500칩 → 1,000칩 (+500)',
          },
          {
            name: '무승부 (푸시 · Push)',
            condition: '나와 딜러의 최종 점수가 같음',
            totalMultiplierLabel: '1배 (본전)',
            casinoOddsLabel: '원금 반환',
            example500: '500칩 → 500칩 (0)',
          },
        ],
        extraRules: [
          'Soft 점수란? A를 11점으로 계산 중인 상태입니다(예: A+6 = Soft 17). 여기서 한 장 더 받아 21을 넘기면 A가 자동으로 1점으로 바뀌어 버스트되지 않습니다.',
          '더블다운 (2×): 처음 2장일 때만 가능하며, 베팅을 2배로 올리는 대신 카드를 딱 1장만 더 받고 자동으로 멈춥니다.',
          '스플릿 (패 나누기): 처음 2장의 점수가 같을 때(예: 8-8, 10-Q) 한 번만 가능하며, 같은 베팅을 추가해 두 패로 따로 승부합니다.',
          '딜러 규칙: 딜러는 선택권 없이 16점 이하면 무조건 카드를 더 뽑고, 17점 이상이 되면 무조건 멈춥니다.',
        ],
      };

    case 'slots':
      return {
        gameType: 'slots',
        name: '슬롯머신',
        englishName: 'SLOTS',
        difficulty: '입문 추천',
        difficultyReason: '레버 한 번 당기면 끝! 규칙이 가장 단순해요',
        oneLineGoal: '3개의 릴을 돌려 같은 그림 3개 또는 체리 조합을 맞추는 게임',
        displayCaption: '레버를 당겨 같은 그림 3개나 체리 조합을 맞추는 3릴 슬롯머신',
        steps: [
          '한 번 돌릴 칩 금액을 고르고 "레버 당기기"를 누릅니다.',
          '3개의 릴이 왼쪽부터 차례대로 멈추며 그림이 결정됩니다.',
          '같은 그림 3개가 나오거나, 체리가 1~2개 나오면 오른쪽 배당표대로 칩을 받습니다.',
        ],
        watchOut:
          '체리 1개가 나오면 축하 소리와 함께 0.5배를 돌려받지만, 실제로는 베팅액의 절반을 잃은 손실(LDW)입니다!',
        payoutRows: [
          {
            name: '럭키 세븐 3개 (7-7-7)',
            condition: '세 칸 모두 럭키 세븐 (확률 0.013%)',
            totalMultiplierLabel: '180배 수령',
            casinoOddsLabel: '180×',
            example500: '500칩 → 90,000칩',
          },
          {
            name: '다이아몬드 / 벨 / 클로버 / 레몬 / 체리 3개',
            condition: '같은 그림 3칸 일치',
            totalMultiplierLabel: '4배 ~ 80배',
            casinoOddsLabel: '4× ~ 80×',
            example500: '체리 3개(4배): 500칩 → 2,000칩',
          },
          {
            name: '체리 아무 위치 2개',
            condition: '3칸 중 위치 상관없이 체리 2개',
            totalMultiplierLabel: '1.5배 수령',
            casinoOddsLabel: '1.5×',
            example500: '500칩 → 750칩 (+250)',
          },
          {
            name: '체리 아무 위치 1개 (부분 환급 · 실제 손실)',
            condition: '3칸 중 체리 1개 (LDW 체험용)',
            totalMultiplierLabel: '0.5배 (절반 회수)',
            casinoOddsLabel: '0.5×',
            example500: '500칩 → 250칩 (−250 손실!)',
          },
        ],
        extraRules: [
          '이 슬롯은 각 릴(40칸)에 그림별 등장 비중(가중치)이 투명하게 공개되어 있습니다. 럭키 세븐은 40칸 중 2칸뿐이라 3개가 동시에 나올 확률이 매우 낮습니다.',
          '앞의 2칸이 맞고 마지막 1칸이 빗나가는 "니어미스"는 곧 터질 것 같은 착각을 주지만, 매 회전은 완전히 독립적입니다.',
        ],
      };

    case 'videopoker':
      return {
        gameType: 'videopoker',
        name: '비디오 포커',
        englishName: 'VIDEO POKER',
        difficulty: '카드 전략',
        difficultyReason: '카드 5장 중 남길 것을 골라 포커 족보를 완성해요',
        oneLineGoal: '받은 카드 5장 중 원하는 카드만 남기고 1번 교체해 포커 족보를 만드는 게임',
        displayCaption:
          '5장 중 남길 카드(유지)를 고르고 1번 교체해 J·Q·K·A 페어 이상의 포커 족보를 완성하세요',
        steps: [
          '칩을 걸고 "5장 받기"를 누르면 트럼프 카드 5장이 펼쳐집니다.',
          '남기고 싶은 카드를 탭해 "유지(HOLD)"로 표시합니다. (안 고른 카드는 전부 바뀝니다)',
          '"나머지 교체(Draw)"를 눌러 완성된 최종 5장이 J 이상 페어 족보에 해당하면 당첨!',
        ],
        watchOut:
          '숫자 2~10 원페어는 꽝(0칩)입니다! 최소 J·Q·K·A 중 같은 카드 2장(잭스 오어 베터)부터 원금(1배·본전)을 돌려받아요.',
        payoutRows: [
          {
            name: '잭스 오어 베터 (J·Q·K·A 원페어)',
            condition: 'J, Q, K, A 중 같은 카드 2장',
            totalMultiplierLabel: '1배 (본전 회수)',
            casinoOddsLabel: '1×',
            example500: '500칩 → 500칩 (0)',
          },
          {
            name: '투 페어 / 트리플 / 스트레이트',
            condition: '두 쌍 / 같은 숫자 3장 / 연속 숫자 5장',
            totalMultiplierLabel: '2배 / 3배 / 4배',
            casinoOddsLabel: '2× / 3× / 4×',
            example500: '투 페어(2배): 500칩 → 1,000칩',
          },
          {
            name: '플러시 / 풀 하우스',
            condition: '같은 무늬 5장 / 3장+2장 조합',
            totalMultiplierLabel: '6배 / 9배 수령',
            casinoOddsLabel: '6× / 9×',
            example500: '풀 하우스(9배): 500칩 → 4,500칩',
          },
          {
            name: '포카드 / 스트레이트 플러시 / 로열 플러시',
            condition: '4장 일치 / 같은 무늬 연속 / 10-J-Q-K-A 같은 무늬',
            totalMultiplierLabel: '25배 / 50배 / 800배',
            casinoOddsLabel: '25× / 50× / 800×',
            example500: '로열 플러시: 500칩 → 400,000칩',
          },
        ],
        extraRules: [
          '상대방 없이 나 혼자 배당표와 승부하는 1인 포커입니다. 남길 카드 선택에 따라 승률과 기댓값이 크게 달라집니다.',
          '무늬가 같은 4장이 모였을 때 나머지 1장을 바꾸면 47장 중 9장(약 19.15%)으로 플러시가 완성됩니다.',
          '오른쪽 배당표 옆의 미니 카드 그림을 보면서 족보를 바로 확인할 수 있고, 초보 힌트를 켜두면 남길 카드를 추천받을 수 있어요.',
        ],
      };
  }
}
