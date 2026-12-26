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
        className="pointer-events-auto group inline-flex items-center gap-1 rounded-full border-0 bg-transparent hover:bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80 hover:text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] transition focus:outline-none"
      >
        <ChevronLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
        <span>Prev</span>
      </button>

      <button
        type="button"
        aria-label="Next live match"
        onClick={onNext}
        className="pointer-events-auto group inline-flex items-center gap-1 rounded-full border-0 bg-transparent hover:bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80 hover:text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] transition focus:outline-none"
      >
        <span>Next</span>
        <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </button>
    </div>
  );
};
