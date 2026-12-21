import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const ToastContainer: React.FC = () => {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none">
      {toasts.map((t) => {
        const colors =
          t.type === 'success'
            ? 'bg-navy-800/95 border-electric-500/40 text-electric-400'
            : t.type === 'error'
            ? 'bg-navy-800/95 border-rose-500/40 text-rose-400'
            : 'bg-navy-800/95 border-sky-500/40 text-sky-400';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-2xl backdrop-blur-md ${colors}`}
          >
            {t.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />}
            {t.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />}
            {t.type === 'info' && <Info className="h-4 w-4 shrink-0 mt-0.5" />}
            <span className="text-xs sm:text-sm font-medium text-slate-100 flex-1">{t.message}</span>
            <button
              onClick={() => removeToast(t.id)}
              className="text-slate-400 hover:text-white transition"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
