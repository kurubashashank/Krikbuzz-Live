import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Layers, Radio, ArrowRight, Table2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { MatchCategory, MatchFormat } from '../types';

interface SeriesStandingRow {
  team: string;
  shortName: string;
  color: string;
  played: number;
  won: number;
  lost: number;
  drawn: number;
  points: number;
  nrr: string;
  form: string[];
}

interface SeriesDetail {
  seriesId: string;
  name: string;
  matchCategory: MatchCategory;
  format: MatchFormat;
  status: string;
  seriesScore: string;
  totalMatches: number;
  fixtures: Array<{
    label: string;
    matchId: string;
    title: string;
    status: 'Live' | 'Upcoming' | 'Completed';
    note: string;
  }>;
  standings: SeriesStandingRow[];
}

export const SeriesDetailPage: React.FC = () => {
  const { seriesId } = useParams<{ seriesId: string }>();
  const navigate = useNavigate();
  const setActiveMatchId = useAppStore((s) => s.setActiveMatchId);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['series-detail', seriesId],
    queryFn: () =>
      apiRequest<{ series: SeriesDetail }>(`/api/matches/series/${seriesId}`),
    enabled: Boolean(seriesId),
    refetchInterval: 8000,
  });

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-32 rounded-2xl bg-navy-800/70" />
        <div className="h-64 rounded-2xl bg-navy-800/70" />
      </div>
    );
  }

  if (isError || !data?.series) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm text-rose-400">Series details not found.</p>
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-electric-400 hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
      </div>
    );
  }

  const s = data.series;

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-electric-400 transition"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Home
      </Link>

      {/* Series Header */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded px-2 py-0.5 text-[11px] font-extrabold font-mono bg-electric-500/15 text-electric-400 border border-electric-500/30">
              {s.format}
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {s.matchCategory} • {s.totalMatches} Matches
            </span>
          </div>
          <span className="rounded-xl bg-navy-900/80 border border-white/10 px-3 py-1.5 text-xs font-semibold text-sky-400">
            {s.seriesScore}
          </span>
        </div>

        <h1 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2.5">
          <Layers className="h-6 w-6 text-electric-400" />
          {s.name}
        </h1>
      </div>

      {/* All Matches in This Series */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <h2 className="text-base font-bold text-white">
          All Matches in Series ({s.fixtures.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {s.fixtures.map((fix, idx) => (
            <button
              key={`${s.seriesId}-${fix.label}`}
              type="button"
              onClick={() => {
                if (fix.status === 'Live') {
                  setActiveMatchId(fix.matchId);
                  navigate('/live');
                } else {
                  navigate(`/matches/${fix.matchId}`);
                }
              }}
              className={`text-left rounded-xl bg-navy-900/75 hover:bg-navy-900 border border-white/10 hover:border-electric-500/40 p-4 transition group flex flex-col justify-between gap-2 ${
                s.fixtures.length % 2 === 1 && idx === 0 ? 'md:col-span-2' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider ${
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
              <div className="text-sm font-bold text-white">{fix.title}</div>
              <div className="text-xs font-mono text-slate-300">{fix.note}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Series Leaderboard / Points Table */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <Table2 className="h-5 w-5 text-electric-400" />
          Series Standings & Leaderboard
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="pb-3 font-medium">Pos</th>
                <th className="pb-3 font-medium">Team</th>
                <th className="pb-3 font-medium text-right">M</th>
                <th className="pb-3 font-medium text-right">W</th>
                <th className="pb-3 font-medium text-right">L</th>
                {s.format === 'TEST' && <th className="pb-3 font-medium text-right">D</th>}
                <th className="pb-3 font-medium text-right">
                  {s.format === 'TEST' ? 'PCT' : 'NRR'}
                </th>
                <th className="pb-3 font-medium text-right">Pts</th>
                <th className="pb-3 font-medium text-right hidden sm:table-cell">Form</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {s.standings.map((row, idx) => (
                <tr key={row.shortName} className="text-slate-200 hover:bg-white/[0.02]">
                  <td className="py-3 font-mono font-bold text-slate-400 w-10">{idx + 1}</td>
                  <td className="py-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="inline-flex h-6 w-10 items-center justify-center rounded-md text-[10px] font-extrabold border"
                        style={{
                          backgroundColor: `${row.color}20`,
                          borderColor: `${row.color}55`,
                          color: row.color,
                        }}
                      >
                        {row.shortName}
                      </span>
                      <span className="font-semibold text-white">{row.team}</span>
                    </div>
                  </td>
                  <td className="py-3 text-right font-mono">{row.played}</td>
                  <td className="py-3 text-right font-mono text-white font-semibold">{row.won}</td>
                  <td className="py-3 text-right font-mono text-slate-400">{row.lost}</td>
                  {s.format === 'TEST' && (
                    <td className="py-3 text-right font-mono text-slate-400">{row.drawn}</td>
                  )}
                  <td className="py-3 text-right font-mono text-slate-300">{row.nrr}</td>
                  <td className="py-3 text-right font-mono font-extrabold text-electric-400">
                    {row.points}
                  </td>
                  <td className="py-3 text-right hidden sm:table-cell">
                    <div className="inline-flex items-center gap-1">
                      {row.form.map((f, i) => (
                        <span
                          key={i}
                          className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${
                            f === 'W'
                              ? 'bg-electric-500/20 text-electric-400'
                              : f === 'L'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
