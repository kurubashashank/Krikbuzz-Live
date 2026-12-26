import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trophy, Medal, Table2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { MatchSwitcher } from '../components/MatchSwitcher';
import { FilterDropdown } from '../components/FilterDropdown';
import { LeaderboardEntry, MatchCategory, MatchFormat } from '../types';

interface TeamStanding {
  team: string;
  shortName: string;
  color: string;
  matchCategory: MatchCategory;
  played: number;
  won: number;
  lost: number;
  drawn: number;
  points: number;
  nrr: string;
  form: string[];
}

const CATEGORIES: Array<'All' | MatchCategory> = [
  'All',
  'International',
  'League',
  'Domestic',
  'Women',
];
const FORMATS: MatchFormat[] = ['T20', 'ODI', 'TEST'];

export const LeaderboardPage: React.FC = () => {
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const user = useAppStore((s) => s.user);
  const [typeFilter, setTypeFilter] = useState<'All' | MatchCategory>('All');
  const [formatTab, setFormatTab] = useState<MatchFormat>('T20');

  const { data: standingsData, isLoading: standingsLoading } = useQuery({
    queryKey: ['standings'],
    queryFn: () =>
      apiRequest<{ standings: Record<MatchFormat, TeamStanding[]> }>('/api/matches/standings'),
    refetchInterval: 15000,
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['leaderboard', activeMatchId],
    queryFn: () =>
      apiRequest<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${activeMatchId}/leaderboard`),
    refetchInterval: 5000,
  });

  const activeTable = (standingsData?.standings?.[formatTab] || []).filter(
    (row) => typeFilter === 'All' || row.matchCategory === typeFilter
  );

  const SERIES_LABELS: Record<MatchCategory, string> = {
    League: `Krikbuzz Premier ${formatTab} League`,
    International: `International ${formatTab} Series`,
    Women: `Women's Champions ${formatTab} Series`,
    Domestic: `National Domestic ${formatTab} Trophy`,
  };

  const groupedTables = (['League', 'International', 'Women', 'Domestic'] as MatchCategory[])
    .map((cat) => ({
      category: cat,
      title: SERIES_LABELS[cat],
      rows: activeTable.filter((r) => r.matchCategory === cat),
    }))
    .filter((g) => g.rows.length > 0);

  return (
    <div className="space-y-6">
      <MatchSwitcher />

      {/* Format-wise Cricket Points Tables (T20 / ODI / TEST) */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2.5">
              <Table2 className="h-6 w-6 text-electric-400" />
              Points Table & Standings
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Official team standings across T20, ODI, and Test formats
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
              value={formatTab}
              onChange={setFormatTab}
              accent="sky"
              options={FORMATS.map((f) => ({
                value: f,
                label: f,
              }))}
            />
          </div>
        </div>

        {standingsLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 bg-navy-900 rounded-xl" />
            ))}
          </div>
        ) : activeTable.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <p className="text-sm text-slate-400">
              No {formatTab} standings available for {typeFilter}.
            </p>
            <button
              type="button"
              onClick={() => setTypeFilter('All')}
              className="text-xs font-bold text-electric-400 hover:underline"
            >
              Show All Types
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedTables.map((group) => (
              <div key={group.category} className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-electric-400">
                    {group.title}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {group.category} • {formatTab}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="pb-2.5 font-medium">Pos</th>
                        <th className="pb-2.5 font-medium">Team</th>
                        <th className="pb-2.5 font-medium text-right">M</th>
                        <th className="pb-2.5 font-medium text-right">W</th>
                        <th className="pb-2.5 font-medium text-right">L</th>
                        {formatTab === 'TEST' && <th className="pb-2.5 font-medium text-right">D</th>}
                        <th className="pb-2.5 font-medium text-right">
                          {formatTab === 'TEST' ? 'PCT' : 'NRR'}
                        </th>
                        <th className="pb-2.5 font-medium text-right">Pts</th>
                        <th className="pb-2.5 font-medium text-right hidden sm:table-cell">Form</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {group.rows.map((row, idx) => (
                        <tr key={row.shortName} className="text-slate-200 hover:bg-white/[0.02]">
                          <td className="py-2.5 font-mono font-bold text-slate-400 w-10">{idx + 1}</td>
                          <td className="py-2.5">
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
                          <td className="py-2.5 text-right font-mono">{row.played}</td>
                          <td className="py-2.5 text-right font-mono text-white font-semibold">{row.won}</td>
                          <td className="py-2.5 text-right font-mono text-slate-400">{row.lost}</td>
                          {formatTab === 'TEST' && (
                            <td className="py-2.5 text-right font-mono text-slate-400">{row.drawn}</td>
                          )}
                          <td className="py-2.5 text-right font-mono text-slate-300">{row.nrr}</td>
                          <td className="py-2.5 text-right font-mono font-extrabold text-electric-400">
                            {row.points}
                          </td>
                          <td className="py-2.5 text-right hidden sm:table-cell">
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
            ))}
          </div>
        )}
      </div>

      {/* Fan Prediction Leaderboard */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Trophy className="h-5 w-5 text-electric-400" />
            Fan Prediction Leaderboard
          </h2>
          <p className="text-xs text-slate-400">
            Rankings update automatically as overs complete
          </p>
        </div>

        {isLoading ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 bg-navy-900 rounded-xl" />
            ))}
          </div>
        ) : isError ? (
          <p className="text-sm text-rose-400 py-6 text-center">Failed to load leaderboard.</p>
        ) : !data?.leaderboard || data.leaderboard.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <Medal className="h-10 w-10 text-slate-500 mx-auto" />
            <p className="text-sm text-slate-400">
              No predictions on the leaderboard yet. Submit a prediction to claim #1!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="pb-3 font-medium">Rank</th>
                  <th className="pb-3 font-medium">Fan</th>
                  <th className="pb-3 font-medium text-right">Correct</th>
                  <th className="pb-3 font-medium text-right">Total Picks</th>
                  <th className="pb-3 font-medium text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.leaderboard.map((row) => {
                  const isMe = user && row.userId === user._id;
                  return (
                    <tr
                      key={row.userId}
                      className={
                        isMe
                          ? 'bg-electric-500/10 text-white font-semibold'
                          : 'text-slate-200 hover:bg-white/[0.02]'
                      }
                    >
                      <td className="py-3 font-mono font-bold text-electric-400">#{row.rank}</td>
                      <td className="py-3">
                        {row.name}
                        {isMe && (
                          <span className="ml-2 rounded bg-electric-500/20 px-1.5 py-0.5 text-[10px] font-bold text-electric-400">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right font-mono">{row.correctPredictions}</td>
                      <td className="py-3 text-right font-mono text-slate-400">
                        {row.totalPredictions}
                      </td>
                      <td className="py-3 text-right font-mono font-extrabold text-electric-400">
                        {row.totalPoints}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
