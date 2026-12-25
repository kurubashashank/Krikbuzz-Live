import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Layers, ArrowRight, Radio } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { FilterDropdown } from '../components/FilterDropdown';
import { MatchCategory, MatchFormat } from '../types';

interface SeriesFixture {
  label: string;
  matchId: string;
  title: string;
  status: 'Live' | 'Upcoming' | 'Completed';
  note: string;
}

interface SeriesItem {
  seriesId: string;
  name: string;
  matchCategory: MatchCategory;
  format: MatchFormat;
  status: string;
  seriesScore: string;
  totalMatches: number;
  fixtures: SeriesFixture[];
}

const CATEGORIES: Array<'All' | MatchCategory> = [
  'All',
  'International',
  'League',
  'Domestic',
  'Women',
];
const FORMATS: Array<'All' | MatchFormat> = ['All', 'T20', 'ODI', 'TEST'];

export const SeriesPage: React.FC = () => {
  const navigate = useNavigate();
  const setActiveMatchId = useAppStore((s) => s.setActiveMatchId);
  const [typeFilter, setTypeFilter] = useState<'All' | MatchCategory>('All');
  const [formatFilter, setFormatFilter] = useState<'All' | MatchFormat>('All');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['series'],
    queryFn: () => apiRequest<{ series: SeriesItem[] }>('/api/matches/series'),
    refetchInterval: 8000,
  });

  const filtered = (data?.series || []).filter((s) => {
    const catOk = typeFilter === 'All' || s.matchCategory === typeFilter;
    const fmtOk = formatFilter === 'All' || s.format === formatFilter;
    return catOk && fmtOk;
  });

  const handleOpenFixture = (fix: SeriesFixture) => {
    if (fix.status === 'Live') {
      setActiveMatchId(fix.matchId);
      navigate('/live');
    } else {
      navigate(`/matches/${fix.matchId}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2.5">
            <Layers className="h-6 w-6 text-electric-400" />
            Cricket Series & Tours
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Bilateral series, T20 leagues, domestic red-ball trophies, and women&apos;s tours
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <FilterDropdown
            label="Type"
            value={typeFilter}
            onChange={setTypeFilter}
            accent="green"
            options={CATEGORIES.map((c) => ({
              value: c,
              label: c === 'All' ? 'All Types' : c,
            }))}
          />
          <FilterDropdown
            label="Format"
            value={formatFilter}
            onChange={setFormatFilter}
            accent="sky"
            options={FORMATS.map((f) => ({
              value: f,
              label: f === 'All' ? 'All Formats' : f,
            }))}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-40 rounded-2xl bg-navy-800/70" />
          ))}
        </div>
      ) : isError ? (
        <div className="glass-card rounded-2xl p-8 text-center text-sm text-rose-400">
          Failed to load series data.
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm text-slate-400">
            No {formatFilter !== 'All' ? formatFilter : ''} series found in {typeFilter}.
          </p>
          <button
            type="button"
            onClick={() => {
              setTypeFilter('All');
              setFormatFilter('All');
            }}
            className="text-xs font-bold text-electric-400 hover:underline"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filtered.map((s) => (
            <div key={s.seriesId} className="glass-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded px-2 py-0.5 text-[10px] font-extrabold font-mono bg-electric-500/15 text-electric-400 border border-electric-500/30">
                      {s.format}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {s.matchCategory} • {s.totalMatches} Matches
                    </span>
                  </div>
                  <h2 className="text-lg font-extrabold text-white">{s.name}</h2>
                </div>
                <span className="rounded-xl bg-navy-900/80 border border-white/10 px-3 py-1.5 text-xs font-semibold text-sky-400">
                  {s.seriesScore}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {s.fixtures.map((fix, idx) => (
                  <button
                    key={`${s.seriesId}-${fix.label}`}
                    type="button"
                    onClick={() => handleOpenFixture(fix)}
                    className={`text-left rounded-xl bg-navy-900/75 hover:bg-navy-900 border border-white/10 hover:border-electric-500/40 p-3.5 transition group flex flex-col justify-between gap-2 ${
                      s.fixtures.length % 2 === 1 && idx === 0 ? 'md:col-span-2' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${
                          fix.status === 'Live'
                            ? 'text-electric-400'
                            : fix.status === 'Upcoming'
                            ? 'text-sky-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {fix.status === 'Live' && <Radio className="h-3 w-3 animate-pulse" />}
                        {fix.label}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-electric-400 transition" />
                    </div>
                    <div className="text-xs font-bold text-white truncate">{fix.title}</div>
                    <div className="text-[11px] font-mono text-slate-300 truncate">{fix.note}</div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
