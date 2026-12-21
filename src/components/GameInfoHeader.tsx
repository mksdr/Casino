import { AlertCircle, BookOpen, ChevronDown, ChevronUp, HelpCircle, Percent } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import type { GameType, RouletteVariant } from '../adapters/types';
import { useCasino } from '../context/CasinoContext';
import { type GameDifficulty, getGameGuide } from '../engine/gameGuides';
import { getGameMathCard } from '../engine/mathInsights';

interface GameInfoHeaderViewProps {
  gameType: GameType;
  rouletteVariant?: RouletteVariant;
  guideOpen: boolean;
  onToggleGuide: () => void;
  onOpenModal: () => void;
}

const DIFFICULTY_STYLE: Record<GameDifficulty, string> = {
  '입문 추천': 'border-jade/50 bg-jade/12 text-jade',
  간단함: 'border-navy/50 bg-navy/12 text-navy',
  '카드 전략': 'border-vermilion/50 bg-vermilion/12 text-vermilion',
};

export const GameInfoHeaderView: React.FC<GameInfoHeaderViewProps> = ({
  gameType,
  rouletteVariant = 'european',
  guideOpen,
  onToggleGuide,
  onOpenModal,
}) => {
  const [mathOpen, setMathOpen] = useState(false);
  const guide = getGameGuide(gameType, rouletteVariant);
  const mathCard = getGameMathCard(gameType, rouletteVariant);

  return (
    <section className="game-info-header rounded-sm border border-ink/25 bg-paper/75 overflow-hidden">
      {/* Compact Top Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${DIFFICULTY_STYLE[guide.difficulty]}`}
          >
            {guide.difficulty}
          </span>
          <p className="truncate text-xs font-semibold text-ink" title={guide.oneLineGoal}>
            {guide.oneLineGoal}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-expanded={guideOpen}
            onClick={onToggleGuide}
            className={`inline-flex items-center gap-1 rounded-sm border px-2.5 py-1 text-[11px] font-bold transition ${
              guideOpen
                ? 'border-ink bg-ink text-paper'
                : 'border-ink/35 bg-paper text-ink hover:border-ink'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>핵심 규칙</span>
            {guideOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenModal}
            className="inline-flex items-center gap-1 rounded-sm border border-vermilion/50 bg-vermilion/10 px-2.5 py-1 text-[11px] font-bold text-vermilion transition hover:bg-vermilion/20"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>자세히·예시</span>
          </button>

          <button
            type="button"
            aria-expanded={mathOpen}
            aria-label="수학 원리"
            onClick={() => setMathOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-sm border px-2.5 py-1 text-[11px] font-bold transition ${
              mathOpen
                ? 'border-jade bg-jade/15 text-jade'
                : 'border-ink/25 bg-paper/90 text-ink hover:border-ink/50'
            }`}
          >
            <Percent className="h-3 w-3" />
            <span className="hidden sm:inline">수학 원리</span>
            <span className="font-mono text-[10px]">HE {mathCard.houseEdgeLabel}</span>
            {mathOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Auto-Expanded 3-Step Quick Rule Card */}
      {guideOpen && (
        <div className="border-t border-ink/20 bg-paper/90 px-3 py-2.5 sm:px-4 space-y-2.5">
          <ol className="grid gap-2 md:grid-cols-3">
            {guide.steps.map((step, idx) => (
              <li
                key={step}
                className="flex items-start gap-2 rounded-sm border border-ink/15 bg-paper px-2.5 py-2 text-xs leading-snug text-ink"
              >
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-vermilion font-mono text-[11px] font-extrabold text-paper">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-vermilion/30 bg-vermilion/8 px-3 py-1.5 text-[11px] text-ink">
            <div className="flex items-start gap-1.5 min-w-0 flex-1">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vermilion" />
              <p className="leading-snug">
                <strong className="text-vermilion">주의:</strong> {guide.watchOut}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onOpenModal}
                className="font-bold text-vermilion underline underline-offset-2"
              >
                그림 예시·배당 자세히 →
              </button>
              <button
                type="button"
                onClick={onToggleGuide}
                className="rounded-sm border border-ink/25 bg-paper px-2 py-0.5 font-semibold text-ink hover:border-ink"
              >
                접기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Math Principle Drawer */}
      {mathOpen && (
        <div className="border-t border-ink/20 bg-paper/65 px-3 py-3 sm:px-4 space-y-2.5 text-xs leading-relaxed">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-sm border border-vermilion/30 bg-paper px-3 py-2">
              <p className="font-mono text-[11px] font-extrabold text-vermilion">
                하우스 엣지 (House Edge): {mathCard.houseEdgeLabel}
              </p>
              <p className="mt-0.5 text-[11px] text-ink">
                오래 플레이할수록 전체 베팅 중 카지노가 평균적으로 가져가는 이익 비율입니다.
              </p>
            </div>
            <div className="rounded-sm border border-jade/35 bg-paper px-3 py-2">
              <p className="font-mono text-[11px] font-extrabold text-jade">
                이론 환수율 (RTP): {mathCard.rtpLabel}
              </p>
              <p className="mt-0.5 text-[11px] text-ink">
                베팅한 칩 중 장기적으로 플레이어에게 되돌아오는 평균 비율(100% − 하우스 엣지)입니다.
              </p>
            </div>
          </div>

          <div className="rounded-sm border border-ink/20 bg-paper px-3 py-2 font-mono text-[11px] text-ink">
            {mathCard.formula}
          </div>

          <ul className="space-y-1.5 text-ink">
            {mathCard.keyPoints.map((pt) => (
              <li key={pt} className="flex gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-vermilion" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

interface GameInfoHeaderProps {
  gameType: GameType;
  rouletteVariant?: RouletteVariant;
}

export const GameInfoHeader: React.FC<GameInfoHeaderProps> = ({
  gameType,
  rouletteVariant = 'european',
}) => {
  const { isGuideExpanded, toggleGuideExpanded, openGuideModal } = useCasino();

  return (
    <GameInfoHeaderView
      gameType={gameType}
      rouletteVariant={rouletteVariant}
      guideOpen={isGuideExpanded(gameType)}
      onToggleGuide={() => toggleGuideExpanded(gameType)}
      onOpenModal={() =>
        openGuideModal(gameType, gameType === 'roulette' ? rouletteVariant : undefined)
      }
    />
  );
};
