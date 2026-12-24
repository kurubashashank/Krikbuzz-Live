import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Radio } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { MatchCategory, MatchFormat } from '../types';
import { formatOversDisplay } from './ScoreboardCard';
import { FilterDropdown } from './FilterDropdown';

const CATEGORIES: Array<'All' | MatchCategory> = [
  'All',
  'International',
  'League',
  'Domestic',
  'Women',
];
const FORMATS: Array<'All' | MatchFormat> = ['All', 'T20', 'ODI', 'TEST'];

export const MatchSwitcher: React.FC = () => {
  const allMatches = useAppStore((s) => s.allMatches);
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const setActiveMatchId = useAppStore((s) => s.setActiveMatchId);

  const [typeFilter, setTypeFilter] = useState<'All' | MatchCategory>('All');
  const [formatFilter, setFormatFilter] = useState<'All' | MatchFormat>('All');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (allMatches.length <= 1) return null;

  const filtered = allMatches.filter((m) => {
    const catOk = typeFilter === 'All' || (m.matchCategory || 'League') === typeFilter;
    const fmtOk = formatFilter === 'All' || (m.format || 'T20') === formatFilter;
    return catOk && fmtOk;
  });

  const current = allMatches.find((m) => m.matchId === activeMatchId) || allMatches[0];
  const curBat = current?.teams[current.battingTeamIndex];
  const curBowl = current?.teams[current.bowlingTeamIndex];

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <FilterDropdown
        label="Type"
        value={typeFilter}
        onChange={(val) => {
          setTypeFilter(val);
          const next = allMatches.find(
            (m) =>
              (val === 'All' || (m.matchCategory || 'League') === val) &&
              (formatFilter === 'All' || (m.format || 'T20') === formatFilter)
          );
          if (next) setActiveMatchId(next.matchId);
        }}
        accent="green"
        options={CATEGORIES.map((c) => ({
          value: c,
          label: c === 'All' ? 'All Types' : c,
        }))}
      />

      <FilterDropdown
        label="Format"
        value={formatFilter}
        onChange={(val) => {
          setFormatFilter(val);
          const next = allMatches.find(
            (m) =>
              (typeFilter === 'All' || (m.matchCategory || 'League') === typeFilter) &&
              (val === 'All' || (m.format || 'T20') === val)
          );
          if (next) setActiveMatchId(next.matchId);
        }}
        accent="sky"
        options={FORMATS.map((f) => ({
          value: f,
          label: f === 'All' ? 'All Formats' : f,
        }))}
      />

      <div ref={ref} className="relative inline-block">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2.5 rounded-xl bg-navy-900/90 hover:bg-navy-800 border border-white/10 hover:border-electric-500/40 px-3.5 py-2 text-xs transition"
        >
          <span className="h-2 w-2 rounded-full bg-electric-500 animate-pulse" />
          <span className="rounded bg-electric-500/15 text-electric-400 border border-electric-500/30 px-1.5 py-0.5 text-[10px] font-extrabold">
            {current?.format || 'T20'}
          </span>
          <span className="font-bold text-white">
            {curBat?.shortName} vs {curBowl?.shortName}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {open && (
          <div className="absolute left-0 mt-1.5 w-80 sm:w-96 max-h-80 overflow-y-auto z-40 glass-card rounded-2xl p-2 shadow-2xl border border-white/15 space-y-1">
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Radio className="h-3 w-3 text-electric-400" />
              Live Matches ({filtered.length})
            </div>

            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                No live matches for this filter.
              </div>
            ) : (
              filtered.map((m) => {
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
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-extrabold text-electric-400 font-mono">
                          {m.format || 'T20'}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          • {m.matchCategory || 'League'}
                        </span>
                      </div>
                      <div className="font-bold truncate">
                        {bat?.name} vs {bowl?.name}
                      </div>
                    </div>
                    <div className="font-mono text-xs font-bold text-slate-200 shrink-0">
                      {m.currentScore}/{m.currentWickets} ({formatOversDisplay(m.legalBalls)})
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
