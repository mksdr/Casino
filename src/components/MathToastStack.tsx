import React from 'react';
import { ArrowRight, X } from 'lucide-react';
import { useCasino } from '../context/CasinoContext';

export const MathToastStack: React.FC = () => {
  const { toasts, dismissToast } = useCasino();

  if (toasts.length === 0) return null;

  return (
    <div aria-live="polite" className="mx-auto w-full max-w-7xl px-4">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="animate-toast-in border-t border-ink/30 py-1"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="flex items-center gap-1.5">
                <ArrowRight className="h-3.5 w-3.5 text-ink" />
                <span className="rounded bg-vermilion/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-ink">
                  {toast.tag}
                </span>
                <span className="text-xs font-bold text-ink">{toast.title}</span>
              </div>
              <p className="text-xs leading-relaxed text-ink">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-0.5 text-ink hover:bg-white/10 hover:text-vermilion"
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
