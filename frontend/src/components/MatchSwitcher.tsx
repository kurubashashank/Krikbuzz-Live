import React from 'react';
import { useAppStore } from '../store/useAppStore';
import { formatOversDisplay } from './ScoreboardCard';

export const MatchSwitcher: React.FC = () => {
  const allMatches = useAppStore((s) => s.allMatches);
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const setActiveMatchId = useAppStore((s) => s.setActiveMatchId);

  if (allMatches.length <= 1) return null;

  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1">
      {allMatches.map((m) => {
        const isActive = m.matchId === activeMatchId;
        const bat = m.teams[m.battingTeamIndex];
        const bowl = m.teams[m.bowlingTeamIndex];
        const fmt = m.format || 'T20';
        const fmtBadge =
          fmt === 'TEST'
            ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
            : fmt === 'ODI'
            ? 'bg-sky-500/20 text-sky-300 border-sky-500/30'
            : 'bg-electric-500/20 text-electric-400 border-electric-500/30';

        return (
          <button
            key={m.matchId}
            type="button"
            onClick={() => setActiveMatchId(m.matchId)}
            className={`shrink-0 flex items-center gap-2 rounded-xl px-3 py-2 text-xs border transition ${
              isActive
                ? 'bg-navy-800 border-electric-500/60 text-white shadow-md shadow-electric-500/10'
                : 'bg-navy-900/70 border-white/10 text-slate-400 hover:text-white hover:border-white/25'
            }`}
          >
            <span className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold border ${fmtBadge}`}>
              {fmt}
            </span>
            <span className="font-bold">
              {bat?.shortName} vs {bowl?.shortName}
            </span>
            <span className="font-mono text-[11px] text-slate-300">
              {m.currentScore}/{m.currentWickets} ({formatOversDisplay(m.legalBalls)})
            </span>
          </button>
        );
      })}
    </div>
  );
};
