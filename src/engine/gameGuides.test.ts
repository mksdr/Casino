import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { GameType } from '../adapters/types';
import { GameGuideModal } from '../components/GameGuideModal';
import { GameInfoHeaderView } from '../components/GameInfoHeader';
import {
  CASINO_GLOSSARY,
  getGameGuide,
  VIDEO_POKER_HAND_EXAMPLES,
} from './gameGuides';
import { evaluateVideoPokerHand, VIDEO_POKER_PAYTABLE } from './videoPoker';

const ALL_GAMES: GameType[] = [
  'roulette',
  'baccarat',
  'crash',
  'sicbo',
  'blackjack',
  'slots',
  'videopoker',
];

describe('Game Guides Data & Visual Components', () => {
  it('provides complete structured beginner guides for all 7 games and roulette variants', () => {
    for (const g of ALL_GAMES) {
      const guide = getGameGuide(g);
      expect(guide.name.length).toBeGreaterThan(0);
      expect(guide.oneLineGoal.length).toBeGreaterThan(5);
      expect(guide.displayCaption.length).toBeGreaterThan(5);
      expect(guide.steps).toHaveLength(3);
      for (const s of guide.steps) {
        expect(s.length).toBeGreaterThan(5);
      }
      expect(guide.watchOut.length).toBeGreaterThan(5);
      expect(guide.payoutRows.length).toBeGreaterThanOrEqual(3);
      expect(guide.extraRules.length).toBeGreaterThanOrEqual(2);
    }

    const eu = getGameGuide('roulette', 'european');
    const us = getGameGuide('roulette', 'american');
    expect(eu.displayCaption).not.toBe(us.displayCaption);
    expect(us.watchOut).toContain('00');
    expect(CASINO_GLOSSARY.length).toBeGreaterThanOrEqual(5);
  });

  it('has accurate 5-card visual examples matching evaluateVideoPokerHand for every paytable rank', () => {
    for (const row of VIDEO_POKER_PAYTABLE) {
      const ex = VIDEO_POKER_HAND_EXAMPLES[row.id as keyof typeof VIDEO_POKER_HAND_EXAMPLES];
      expect(ex).toBeDefined();
      expect(ex.cards).toHaveLength(5);
      const evaluated = evaluateVideoPokerHand(ex.cards);
      expect(evaluated.rankId).toBe(row.id);
      expect(evaluated.multiplier).toBe(row.multiplier);
    }
  });

  it('renders GameInfoHeaderView and GameGuideModal cleanly across all games', () => {
    for (const g of ALL_GAMES) {
      const headerHtml = renderToStaticMarkup(
        createElement(GameInfoHeaderView, {
          gameType: g,
          guideOpen: true,
          onToggleGuide: () => {},
          onOpenModal: () => {},
        }),
      );
      expect(headerHtml).toContain('핵심 규칙');
      expect(headerHtml).toContain('자세히·예시');
      expect(headerHtml).toContain('수학 원리');

      const modalHtml = renderToStaticMarkup(
        createElement(GameGuideModal, {
          target: g,
          onClose: () => {},
        }),
      );
      expect(modalHtml).toContain('배당표 쉽게 읽기');
      expect(modalHtml).toContain('500칩 걸면');
    }

    const allModalHtml = renderToStaticMarkup(
      createElement(GameGuideModal, {
        target: 'all',
        onClose: () => {},
      }),
    );
    expect(allModalHtml).toContain('7종 게임 둘러보기');
    expect(allModalHtml).toContain('용어·배당 사전');

    const euModalHtml = renderToStaticMarkup(
      createElement(GameGuideModal, {
        target: 'roulette',
        rouletteVariant: 'european',
        onClose: () => {},
      }),
    );
    const usModalHtml = renderToStaticMarkup(
      createElement(GameGuideModal, {
        target: 'roulette',
        rouletteVariant: 'american',
        onClose: () => {},
      }),
    );
    expect(euModalHtml).toContain('유럽식 37칸');
    expect(usModalHtml).toContain('미국식 38칸');
    expect(usModalHtml).toContain('0·00');
  });
});
