import { ShieldCheck } from 'lucide-react';
import type React from 'react';

export const LegalBanner: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div
      className={`flex items-center justify-center gap-2 border-t border-ink/15 bg-paper/90 text-ink ${
        compact ? 'px-3 py-1.5 text-[11px]' : 'px-4 py-2.5 text-xs'
      }`}
    >
      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-ink/80" />
      <p className="text-center leading-relaxed">
        <strong className="font-semibold text-ink">교육·체험용 가상 시뮬레이터</strong> · 본 게임은
        확률과 기댓값 체험을 위한 모사 프로그램이며, 실제 현금 결제·충전·환전·경품 지급 기능이 전혀
        없습니다.
      </p>
    </div>
  );
};
