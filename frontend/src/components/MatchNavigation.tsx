import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface MatchNavigationProps {
  onPrev: () => void;
  onNext: () => void;
}

/**
 * Compact, subtle broadcast navigation controls (replaces oversized pill buttons).
 */
export const MatchNavigation: React.FC<MatchNavigationProps> = ({ onPrev, onNext }) => {
  return (
    <div className="flex items-center justify-between w-full px-3 sm:px-6 pointer-events-none">
      <button
        type="button"
        aria-label="Previous live match"
        onClick={onPrev}
        className="pointer-events-auto group inline-flex items-center gap-1 rounded bg-navy-950/75 hover:bg-navy-900/90 backdrop-blur-sm border border-white/15 hover:border-white/35 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:text-white transition"
      >
        <ChevronLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
        <span>Prev</span>
      </button>

      <button
        type="button"
        aria-label="Next live match"
        onClick={onNext}
        className="pointer-events-auto group inline-flex items-center gap-1 rounded bg-navy-950/75 hover:bg-navy-900/90 backdrop-blur-sm border border-white/15 hover:border-white/35 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:text-white transition"
      >
        <span>Next</span>
        <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </button>
    </div>
  );
};
