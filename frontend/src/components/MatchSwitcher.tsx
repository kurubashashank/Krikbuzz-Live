import React, { useState } from 'react';
import { ChevronDown, Radio } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { MatchCategory } from '../types';
import { formatOversDisplay } from './ScoreboardCard';

const CATEGORY_ORDER: MatchCategory[] = ['International', 'League', 'Domestic', 'Women'];

export const MatchSwitcher: React.FC = () => {
  const allMatches = useAppStore((s) => s.allMatches);
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const setActiveMatchId = useAppStore((s) => s.setActiveMatchId);
  const [open, setOpen] = useState(false);

  if (allMatches.length <= 1) return null;

  const current = allMatches.find((m) => m.matchId === activeMatchId) || allMatches[0];
  const curBat = current?.teams[current.battingTeamIndex];
  const curBowl = current?.teams[current.bowlingTeamIndex];

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2.5 rounded-xl bg-navy-800/90 hover:bg-navy-800 border border-white/10 hover:border-electric-500/40 px-3.5 py-2 text-xs transition"
      >
        <span className="h-2 w-2 rounded-full bg-electric-500 animate-pulse" />
        <span className="rounded bg-electric-500/15 text-electric-400 border border-electric-500/30 px-1.5 py-0.5 text-[10px] font-extrabold">
          {current?.format || 'T20'}
        </span>
        {current?.matchCategory && (
          <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {current.matchCategory}
          </span>
        )}
        <span className="font-bold text-white">
          {curBat?.shortName} vs {curBowl?.shortName}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 mt-2 w-80 sm:w-96 max-h-96 overflow-y-auto z-40 glass-card rounded-2xl p-2.5 shadow-2xl border border-white/15 space-y-3">
          <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Radio className="h-3 w-3 text-electric-400" />
            Switch Live Match
          </div>

          {CATEGORY_ORDER.map((cat) => {
            const catMatches = allMatches.filter(
              (m) => (m.matchCategory || 'League') === cat
            );
            if (catMatches.length === 0) return null;

            return (
              <div key={cat} className="space-y-1">
                <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-sky-400">
                  {cat}
                </div>
                {catMatches.map((m) => {
                  const isActive = m.matchId === activeMatchId;
                  const bat = m.teams[m.battingTeamIndex];
                  const bowl = m.teams[m.bowlingTeamIndex];
                  return (
                    <button
                      key={m.matchId}
                      type="button"
                      onClick={() => {
                        setActiveMatchId(m.matchId);
                        setOpen(false);
                      }}
                      className={`w-full text-left flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition ${
                        isActive
                          ? 'bg-electric-500/15 text-white border border-electric-500/30'
                          : 'text-slate-300 hover:bg-white/5 border border-transparent'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="text-[10px] font-extrabold text-electric-400 font-mono w-9 shrink-0">
                          {m.format || 'T20'}
                        </span>
                        <span className="font-bold truncate">
                          {bat?.shortName} vs {bowl?.shortName}
                        </span>
                      </div>
                      <div className="font-mono text-xs font-bold text-slate-200 shrink-0">
                        {m.currentScore}/{m.currentWickets} ({formatOversDisplay(m.legalBalls)})
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
