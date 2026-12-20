import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { useCasino } from '../context/CasinoContext';

export const MathToastStack: React.FC = () => {
  const { toasts, dismissToast } = useCasino();

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2.5 px-2 sm:px-0">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="animate-toast-in pointer-events-auto gold-glow rounded-xl border border-gold-400/50 bg-[#0b2319]/95 p-3.5 backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-gold-300" />
                <span className="rounded bg-gold-500/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-gold-300">
                  {toast.tag}
                </span>
                <span className="text-xs font-bold text-[#faf4e8]">{toast.title}</span>
              </div>
              <p className="text-xs leading-relaxed text-[#d7cfc0]">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-0.5 text-[#9c9484] hover:bg-white/10 hover:text-white"
              aria-label="알림 닫기"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
