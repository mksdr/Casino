import { AlertCircle, ArrowRight, BookOpen, Compass, HelpCircle, Radio, X } from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';
import type { GameType, RouletteVariant } from '../adapters/types';
import {
  CASINO_GLOSSARY,
  type GameDifficulty,
  getGameGuide,
  VIDEO_POKER_HAND_EXAMPLES,
} from '../engine/gameGuides';
import { GAME_META } from '../engine/mathInsights';
import { VIDEO_POKER_PAYTABLE } from '../engine/videoPoker';
import { DieFace } from './DieFace';
import { MiniCardStrip } from './MiniCardStrip';
import { PlayingCard } from './PlayingCard';
import { ReelArt } from './ReelArt';

const ALL_GAMES: GameType[] = [
  'roulette',
  'baccarat',
  'crash',
  'sicbo',
  'blackjack',
  'slots',
  'videopoker',
];

const DIFFICULTY_BADGE: Record<GameDifficulty, string> = {
  '입문 추천': 'border-jade/50 bg-jade/12 text-jade',
  간단함: 'border-navy/50 bg-navy/12 text-navy',
  '카드 전략': 'border-vermilion/50 bg-vermilion/12 text-vermilion',
};

interface GameGuideModalProps {
  target: GameType | 'all' | null;
  rouletteVariant?: RouletteVariant;
  onClose: () => void;
  onSelectGame?: (game: GameType) => void;
}

const GameVisualExample: React.FC<{
  gameType: GameType;
  rouletteVariant: RouletteVariant;
}> = ({ gameType, rouletteVariant }) => {
  switch (gameType) {
    case 'roulette': {
      const isAmerican = rouletteVariant === 'american';
      const total = isAmerican ? 38 : 37;
      return (
        <div className="space-y-3 rounded-sm border border-ink/20 bg-paper/80 p-3.5">
          <p className="text-xs font-extrabold text-ink">
            그림으로 이해하기 · 휠 칸 구성 ({isAmerican ? '미국식 38칸' : '유럽식 37칸'})
          </p>
          <div className="flex h-7 w-full overflow-hidden rounded-sm border border-ink/40 font-mono text-[11px] font-bold">
            <div
              className="solid-bet flex items-center justify-center bg-vermilion text-paper"
              style={{ width: `${(18 / total) * 100}%` }}
            >
              빨강 18칸
            </div>
            <div
              className="solid-bet flex items-center justify-center bg-ink text-paper"
              style={{ width: `${(18 / total) * 100}%` }}
            >
              검정 18칸
            </div>
            <div
              className="solid-bet flex items-center justify-center bg-jade text-paper px-1"
              style={{ width: `${((isAmerican ? 2 : 1) / total) * 100}%`, minWidth: '48px' }}
            >
              {isAmerican ? '0·00' : '0'}
            </div>
          </div>
          <p className="text-xs leading-relaxed text-ink">
            빨강·검정에 걸면 정확히 반반(50%) 같지만, 초록색{' '}
            <strong>{isAmerican ? '0과 00 (2칸)' : '0 (1칸)'}</strong>이 나오면 색·홀짝·구간 베팅이
            모두 패배해 실제 승률은{' '}
            <strong>
              18/{total} ({((18 / total) * 100).toFixed(1)}%)
            </strong>
            입니다.
          </p>
        </div>
      );
    }

    case 'baccarat':
      return (
        <div className="space-y-3 rounded-sm border border-ink/20 bg-paper/80 p-3.5">
          <p className="text-xs font-extrabold text-ink">
            그림으로 이해하기 · 카드 점수 계산법 (합의 일의 자리만 사용!)
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-sm border border-ink/20 bg-paper p-3 space-y-2 text-center">
              <p className="text-[11px] font-bold text-navy">예시 1 · 10·J·Q·K는 0점!</p>
              <div className="flex justify-center gap-2">
                <PlayingCard card={{ suit: 'spades', rank: 'K' }} size="sm" />
                <PlayingCard card={{ suit: 'hearts', rank: '9' }} size="sm" />
              </div>
              <p className="font-mono text-xs font-bold text-ink">K(0) + 9 = 9점 (내추럴!)</p>
            </div>
            <div className="rounded-sm border border-ink/20 bg-paper p-3 space-y-2 text-center">
              <p className="text-[11px] font-bold text-vermilion">
                예시 2 · 10이 넘으면 일의 자리만!
              </p>
              <div className="flex justify-center gap-2">
                <PlayingCard card={{ suit: 'diamonds', rank: '7' }} size="sm" />
                <PlayingCard card={{ suit: 'clubs', rank: '8' }} size="sm" />
              </div>
              <p className="font-mono text-xs font-bold text-ink">7 + 8 = 15 → 일의 자리 5점</p>
            </div>
          </div>
          <p className="rounded-sm border border-navy/30 bg-navy/10 px-3 py-2 text-xs text-ink">
            <strong>헷갈리기 쉬운 점:</strong> &ldquo;플레이어&rdquo;는 내가 아니고,
            &ldquo;뱅커&rdquo;는 컴퓨터가 아닙니다! 파랑 팀(플레이어)과 빨강 팀(뱅커) 중 9에 가까울
            쪽을 골라 응원하는 게임이에요.
          </p>
        </div>
      );

    case 'crash':
      return (
        <div className="space-y-3 rounded-sm border border-ink/20 bg-paper/80 p-3.5">
          <p className="text-xs font-extrabold text-ink">
            그림으로 이해하기 · 터지기 전에 멈추기(캐시아웃)
          </p>
          <svg
            viewBox="0 0 360 120"
            className="w-full rounded-sm border border-ink/20 bg-paper"
            role="img"
            aria-label="배율이 1.00배부터 올라가다 폭발하기 전에 캐시아웃하면 승리하는 예시 그래프"
          >
            <line x1="24" y1="98" x2="340" y2="98" stroke="currentColor" strokeOpacity="0.25" />
            <line x1="24" y1="14" x2="24" y2="98" stroke="currentColor" strokeOpacity="0.25" />
            <path
              d="M 24 98 Q 150 92, 260 28"
              fill="none"
              stroke="var(--color-jade)"
              strokeWidth="3"
            />
            <path
              d="M 260 28 Q 280 18, 294 14"
              fill="none"
              stroke="var(--red)"
              strokeWidth="3"
              strokeDasharray="4 3"
            />
            <circle cx="195" cy="60" r="5" fill="var(--color-jade)" />
            <text x="115" y="46" fontSize="11" fontWeight="700" fill="var(--color-jade)">
              2.00x 멈추기 성공! (2배 수령)
            </text>
            <circle cx="294" cy="14" r="5" fill="var(--red)" />
            <text x="206" y="24" fontSize="11" fontWeight="700" fill="var(--red)">
              3.40x 폭발 (CRASH)
            </text>
            <text x="28" y="112" fontSize="10" fill="currentColor">
              1.00x 출발 (3% 확률로 즉시 폭발)
            </text>
          </svg>
          <p className="text-xs text-ink">
            목표 배율을 미리 정해 <strong>자동 멈추기</strong>를 켜 두면, 손이 느려도 목표 지점에서
            자동으로 수익을 확정할 수 있어요.
          </p>
        </div>
      );

    case 'sicbo':
      return (
        <div className="space-y-3 rounded-sm border border-ink/20 bg-paper/80 p-3.5">
          <p className="text-xs font-extrabold text-ink">
            그림으로 이해하기 · 대/소와 트리플(같은 눈 3개) 예외 규칙
          </p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div className="rounded-sm border border-ink/20 bg-paper p-2.5 text-center space-y-1.5">
              <p className="text-[11px] font-bold text-navy">소 (합 4~10)</p>
              <div className="flex justify-center gap-1.5">
                <DieFace value={2} size={32} />
                <DieFace value={3} size={32} />
                <DieFace value={4} size={32} />
              </div>
              <p className="font-mono text-[11px] text-ink">합계 9 → 소 적중 (2배)</p>
            </div>
            <div className="rounded-sm border border-ink/20 bg-paper p-2.5 text-center space-y-1.5">
              <p className="text-[11px] font-bold text-jade">대 (합 11~17)</p>
              <div className="flex justify-center gap-1.5">
                <DieFace value={4} size={32} />
                <DieFace value={5} size={32} />
                <DieFace value={6} size={32} />
              </div>
              <p className="font-mono text-[11px] text-ink">합계 15 → 대 적중 (2배)</p>
            </div>
            <div className="rounded-sm border border-vermilion/40 bg-vermilion/8 p-2.5 text-center space-y-1.5">
              <p className="text-[11px] font-bold text-vermilion">트리플 주의!</p>
              <div className="flex justify-center gap-1.5">
                <DieFace value={4} size={32} />
                <DieFace value={4} size={32} />
                <DieFace value={4} size={32} />
              </div>
              <p className="font-mono text-[11px] font-bold text-vermilion">
                합 12지만 대·소·홀·짝 패배!
              </p>
            </div>
          </div>
        </div>
      );

    case 'blackjack':
      return (
        <div className="space-y-3 rounded-sm border border-ink/20 bg-paper/80 p-3.5">
          <p className="text-xs font-extrabold text-ink">
            그림으로 이해하기 · 블랙잭 점수 &amp; 버튼 4종
          </p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div className="rounded-sm border border-jade/40 bg-paper p-2.5 text-center space-y-1.5">
              <p className="text-[11px] font-bold text-jade">블랙잭 (2.5배!)</p>
              <div className="flex justify-center gap-1.5">
                <PlayingCard card={{ suit: 'spades', rank: 'A' }} size="sm" />
                <PlayingCard card={{ suit: 'hearts', rank: 'K' }} size="sm" />
              </div>
              <p className="font-mono text-[11px] text-ink">A(11) + K(10) = 21</p>
            </div>
            <div className="rounded-sm border border-navy/35 bg-paper p-2.5 text-center space-y-1.5">
              <p className="text-[11px] font-bold text-navy">Soft 17 (안전!)</p>
              <div className="flex justify-center gap-1.5">
                <PlayingCard card={{ suit: 'clubs', rank: 'A' }} size="sm" />
                <PlayingCard card={{ suit: 'diamonds', rank: '6' }} size="sm" />
              </div>
              <p className="font-mono text-[11px] text-ink">17점 (넘으면 A=1 → 7점)</p>
            </div>
            <div className="rounded-sm border border-vermilion/40 bg-paper p-2.5 text-center space-y-1.5">
              <p className="text-[11px] font-bold text-vermilion">버스트 (즉시 패배)</p>
              <div className="flex justify-center gap-1">
                <PlayingCard card={{ suit: 'spades', rank: '10' }} size="sm" />
                <PlayingCard card={{ suit: 'hearts', rank: '6' }} size="sm" />
                <PlayingCard card={{ suit: 'clubs', rank: '8' }} size="sm" />
              </div>
              <p className="font-mono text-[11px] text-vermilion">합 24 (21 초과!)</p>
            </div>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2 text-[11px]">
            <div className="rounded-sm border border-ink/15 bg-paper px-2.5 py-1.5">
              <strong>카드 1장 더 (히트):</strong> 점수를 높이려고 1장 더 받기
            </div>
            <div className="rounded-sm border border-ink/15 bg-paper px-2.5 py-1.5">
              <strong>여기서 멈추기 (스탠드):</strong> 현재 점수로 딜러와 승부
            </div>
            <div className="rounded-sm border border-ink/15 bg-paper px-2.5 py-1.5">
              <strong>베팅 2배·1장만 (더블다운):</strong> 칩 2배 걸고 딱 1장 받고 종료
            </div>
            <div className="rounded-sm border border-ink/15 bg-paper px-2.5 py-1.5">
              <strong>패 나누기 (스플릿):</strong> 같은 점수 2장을 두 패로 분리해 승부
            </div>
          </div>
        </div>
      );

    case 'slots':
      return (
        <div className="space-y-3 rounded-sm border border-ink/20 bg-paper/80 p-3.5">
          <p className="text-xs font-extrabold text-ink">
            그림으로 이해하기 · 당첨 조합과 &ldquo;손실 위장 승리(LDW)&rdquo;
          </p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div className="rounded-sm border border-jade/40 bg-paper p-2.5 text-center space-y-1.5">
              <p className="text-[11px] font-bold text-jade">같은 그림 3개 (최대 180배)</p>
              <div className="flex justify-center gap-1.5 text-2xl">
                <ReelArt id="seven" />
                <ReelArt id="seven" />
                <ReelArt id="seven" />
              </div>
              <p className="font-mono text-[11px] text-ink">500칩 → 90,000칩</p>
            </div>
            <div className="rounded-sm border border-jade/30 bg-paper p-2.5 text-center space-y-1.5">
              <p className="text-[11px] font-bold text-jade">체리 아무 위치 2개 (1.5배)</p>
              <div className="flex justify-center gap-1.5 text-2xl">
                <ReelArt id="cherry" />
                <ReelArt id="lemon" />
                <ReelArt id="cherry" />
              </div>
              <p className="font-mono text-[11px] text-ink">500칩 → 750칩 (+250)</p>
            </div>
            <div className="rounded-sm border border-vermilion/45 bg-vermilion/8 p-2.5 text-center space-y-1.5">
              <p className="text-[11px] font-bold text-vermilion">체리 1개 (0.5배 · 손실!)</p>
              <div className="flex justify-center gap-1.5 text-2xl">
                <ReelArt id="cherry" />
                <ReelArt id="bell" />
                <ReelArt id="lemon" />
              </div>
              <p className="font-mono text-[11px] font-bold text-vermilion">
                500칩 → 250칩 (−250!)
              </p>
            </div>
          </div>
        </div>
      );

    case 'videopoker':
      return (
        <div className="space-y-3 rounded-sm border border-ink/20 bg-paper/80 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-ink">
              카드로 바로 보는 포커 족보 9종 (높은 순서)
            </p>
            <span className="rounded-full bg-vermilion/15 px-2 py-0.5 text-[10px] font-bold text-vermilion">
              2~10 원페어는 꽝! J 이상부터 당첨
            </span>
          </div>
          <div className="space-y-1.5">
            {VIDEO_POKER_PAYTABLE.map((row) => {
              const ex =
                VIDEO_POKER_HAND_EXAMPLES[row.id as keyof typeof VIDEO_POKER_HAND_EXAMPLES];
              return (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-ink/15 bg-paper px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-ink">{row.name}</span>
                      <span className="font-mono text-[11px] font-extrabold text-vermilion">
                        {row.multiplier === 1 ? '1배 (본전)' : `${row.multiplier}배`}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink/80">{ex.shortDesc}</p>
                  </div>
                  <MiniCardStrip cards={ex.cards} compact />
                </div>
              );
            })}
          </div>
        </div>
      );
  }
};

const GameGuideModalContent: React.FC<{
  initialTarget: GameType | 'all';
  rouletteVariant: RouletteVariant;
  onClose: () => void;
  onSelectGame?: (game: GameType) => void;
}> = ({ initialTarget, rouletteVariant, onClose, onSelectGame }) => {
  const [activeTab, setActiveTab] = useState<'detail' | 'overview' | 'glossary'>(
    initialTarget === 'all' ? 'overview' : 'detail',
  );
  const [detailGame, setDetailGame] = useState<GameType>(
    initialTarget !== 'all' ? initialTarget : 'roulette',
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const guide = getGameGuide(detailGame, rouletteVariant);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="카지노 게임 규칙 가이드"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="guide-modal print-panel flex max-h-[90vh] w-full max-w-3xl flex-col rounded-sm border-2 border-ink overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-ink bg-paper px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-vermilion" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-ink">
                GRAND FELT · 쉬운 규칙 가이드
              </h2>
              <p className="text-[11px] text-ink/80">
                처음 해보는 분도 바로 즐길 수 있도록 그림과 500칩 예시로 정리했어요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="가이드 닫기"
            className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-ink/30 bg-paper text-ink hover:border-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-ink/20 bg-paper/85 px-4 py-2 sm:px-5">
          <button
            type="button"
            onClick={() => setActiveTab('detail')}
            className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-bold transition ${
              activeTab === 'detail'
                ? 'border-ink bg-ink text-paper'
                : 'border-ink/25 bg-paper text-ink hover:border-ink'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            {guide.name} 규칙·예시
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-bold transition ${
              activeTab === 'overview'
                ? 'border-ink bg-ink text-paper'
                : 'border-ink/25 bg-paper text-ink hover:border-ink'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            7종 게임 둘러보기
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('glossary')}
            className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-bold transition ${
              activeTab === 'glossary'
                ? 'border-ink bg-ink text-paper'
                : 'border-ink/25 bg-paper text-ink hover:border-ink'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            용어·배당 사전
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {activeTab === 'detail' && (
            <>
              {/* Quick Game Switcher inside Detail Tab */}
              <div className="flex flex-wrap gap-1.5">
                {ALL_GAMES.map((g) => {
                  const active = g === detailGame;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setDetailGame(g)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'border-vermilion bg-vermilion text-paper'
                          : 'border-ink/25 bg-paper text-ink hover:border-ink'
                      }`}
                    >
                      {GAME_META[g].name}
                    </button>
                  );
                })}
              </div>

              {/* Game Title + One-Line Goal */}
              <div className="rounded-sm border-2 border-ink/35 bg-paper p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-extrabold text-vermilion">
                      {guide.name} ({guide.englishName})
                    </h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${DIFFICULTY_BADGE[guide.difficulty]}`}
                    >
                      {guide.difficulty}
                    </span>
                  </div>
                  {onSelectGame && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectGame(detailGame);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded-sm press px-3 py-1.5 text-xs font-extrabold text-paper"
                    >
                      이 게임 해보기
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-sm font-semibold text-ink">{guide.oneLineGoal}</p>
              </div>

              {/* 3-Step Flow */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-ink">
                  3단계 진행 방법
                </h4>
                <ol className="grid gap-2 sm:grid-cols-3">
                  {guide.steps.map((step, i) => (
                    <li
                      key={step}
                      className="rounded-sm border border-ink/20 bg-paper p-3 text-xs leading-relaxed text-ink space-y-1.5"
                    >
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-vermilion font-mono text-[11px] font-extrabold text-paper">
                        {i + 1}
                      </span>
                      <p>{step}</p>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Watch Out Callout */}
              <div className="flex items-start gap-2 rounded-sm border border-vermilion/40 bg-vermilion/10 p-3 text-xs leading-relaxed text-ink">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-vermilion" />
                <p>
                  <strong className="text-vermilion">꼭 알아둘 주의점: </strong>
                  {guide.watchOut}
                </p>
              </div>

              {/* Game-Specific Visual Example */}
              <GameVisualExample gameType={detailGame} rouletteVariant={rouletteVariant} />

              {/* Payout Table with 500-chip examples */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-ink">
                  배당표 쉽게 읽기 (원금 포함 총 수령 기준 · 500칩 예시)
                </h4>
                <div className="overflow-x-auto rounded-sm border border-ink/25">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-ink/25 bg-paper/90 text-[11px] font-bold text-ink">
                        <th className="px-3 py-2">베팅 / 결과</th>
                        <th className="px-3 py-2">이기는 조건</th>
                        <th className="px-3 py-2">수령 배수</th>
                        <th className="px-3 py-2">500칩 걸면</th>
                      </tr>
                    </thead>
                    <tbody>
                      {guide.payoutRows.map((row) => (
                        <tr
                          key={`${row.name}-${row.condition}`}
                          className="border-b border-ink/15 last:border-b-0 bg-paper/60"
                        >
                          <td className="px-3 py-2 font-bold text-ink">{row.name}</td>
                          <td className="px-3 py-2 text-ink/90">{row.condition}</td>
                          <td className="px-3 py-2 font-mono font-bold text-vermilion whitespace-nowrap">
                            {row.totalMultiplierLabel}{' '}
                            <span className="font-normal text-ink/75">({row.casinoOddsLabel})</span>
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-ink whitespace-nowrap">
                            {row.example500}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Extra Rules */}
              <div className="space-y-1.5 rounded-sm border border-ink/20 bg-paper/70 p-3.5 text-xs leading-relaxed">
                <h4 className="font-extrabold text-ink">알아두면 좋은 세부 규칙</h4>
                <ul className="space-y-1.5 text-ink">
                  {guide.extraRules.map((rule) => (
                    <li key={rule} className="flex gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-vermilion" />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {activeTab === 'overview' && (
            <div className="space-y-3">
              <div className="rounded-sm border border-jade/40 bg-jade/10 p-3 text-xs leading-relaxed text-ink">
                <strong className="text-jade">처음이신가요?</strong> 규칙이 가장 단순한{' '}
                <strong>슬롯머신 · 룰렛 · 크래시 · 바카라</strong>부터 시작해 보시고, 카드 선택이
                재미있는 <strong>블랙잭 · 비디오 포커</strong>는 초보 추천 힌트를 켠 채로 체험해
                보세요!
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {ALL_GAMES.map((g, idx) => {
                  const item = getGameGuide(g, rouletteVariant);
                  const meta = GAME_META[g];
                  return (
                    <div
                      key={g}
                      className="flex flex-col justify-between gap-3 rounded-sm border border-ink/25 bg-paper p-3.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-extrabold text-vermilion">
                              0{idx + 1}
                            </span>
                            <h3 className="text-sm font-extrabold text-ink">{item.name}</h3>
                            {meta.supportsGroup && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-jade/15 px-1.5 py-0.5 text-[10px] font-bold text-jade">
                                <Radio className="h-2.5 w-2.5" />
                                단체전
                              </span>
                            )}
                          </div>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${DIFFICULTY_BADGE[item.difficulty]}`}
                          >
                            {item.difficulty}
                          </span>
                        </div>
                        <p className="text-xs leading-snug text-ink">{item.oneLineGoal}</p>
                        <p className="text-[11px] text-ink/75">{item.difficultyReason}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailGame(g);
                            setActiveTab('detail');
                          }}
                          className="flex-1 rounded-sm border border-ink/30 bg-paper py-1.5 text-xs font-bold text-ink hover:border-ink"
                        >
                          규칙·예시 보기
                        </button>
                        {onSelectGame && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectGame(g);
                              onClose();
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-sm press py-1.5 text-xs font-extrabold text-paper"
                          >
                            바로 해보기
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'glossary' && (
            <div className="space-y-2.5">
              {CASINO_GLOSSARY.map((item) => (
                <div
                  key={item.term}
                  className="rounded-sm border border-ink/20 bg-paper p-3.5 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-extrabold text-ink">{item.term}</h3>
                    <span className="rounded-full border border-vermilion/40 bg-vermilion/10 px-2 py-0.5 text-[10px] font-bold text-vermilion">
                      {item.shortTag}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-ink">{item.meaning}</p>
                  {item.example && (
                    <p className="rounded-sm border border-ink/15 bg-paper/70 px-2.5 py-1.5 font-mono text-[11px] text-ink">
                      {item.example}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-ink/20 bg-paper px-4 py-2.5 sm:px-5">
          <span className="text-[11px] text-ink/75">
            언제든 상단 <strong>자세히·예시</strong> 또는 <strong>전체 가이드</strong>에서 다시 볼
            수 있어요.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm press px-4 py-1.5 text-xs font-extrabold text-paper"
          >
            이해했어요, 닫기
          </button>
        </div>
      </div>
    </div>
  );
};

export const GameGuideModal: React.FC<GameGuideModalProps> = ({
  target,
  rouletteVariant = 'european',
  onClose,
  onSelectGame,
}) => {
  if (!target) return null;
  return (
    <GameGuideModalContent
      key={target}
      initialTarget={target}
      rouletteVariant={rouletteVariant}
      onClose={onClose}
      onSelectGame={onSelectGame}
    />
  );
};
