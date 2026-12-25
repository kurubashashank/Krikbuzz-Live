import React from 'react';
import { Radio } from 'lucide-react';
import { MatchData } from '../types';

interface BroadcastHeaderProps {
  match: MatchData | null;
  activeIndex: number;
  totalMatches: number;
  accentColor: string;
}

export const BroadcastHeader: React.FC<BroadcastHeaderProps> = ({
  match,
  activeIndex,
  totalMatches,
  accentColor,
}) => {
  return (
    <div className="relative z-20 flex items-center justify-between gap-2 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="inline-flex items-center gap-2 rounded bg-navy-950/80 backdrop-blur-sm border border-white/15 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate-200 min-w-0">
        <Radio className="h-3.5 w-3.5 animate-pulse shrink-0" style={{ color: accentColor }} />
        <span className="font-extrabold uppercase shrink-0" style={{ color: accentColor }}>
          {match?.format || 'T20'}
        </span>
        <span className="text-slate-500 shrink-0">|</span>
        <span className="truncate">{match?.venue || 'Live Stadium Broadcast'}</span>
      </div>

      {totalMatches > 1 && (
        <div className="inline-flex items-center gap-2 rounded bg-navy-950/80 backdrop-blur-sm border border-white/15 px-2.5 py-1 text-[11px] font-mono font-bold text-slate-200 whitespace-nowrap shrink-0">
          <span
            className="h-1.5 w-1.5 rounded-full animate-pulse"
            style={{ backgroundColor: accentColor }}
          />
          <span>
            Match {activeIndex + 1} / {totalMatches}
          </span>
        </div>
      )}
    </div>
  );
};
