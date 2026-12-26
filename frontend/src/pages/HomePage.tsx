import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Radio,
  Target,
  Trophy,
  MessageSquare,
  Calendar,
  History,
  Layers,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { formatOversDisplay } from '../components/ScoreboardCard';
import { StadiumScene } from '../components/StadiumScene';
import { FilterDropdown } from '../components/FilterDropdown';
import { getMatchTheme } from '../lib/themeUtils';
import { LeaderboardEntry, MatchCategory, MatchFormat, MatchHistoryItem } from '../types';

const CATEGORIES: Array<'All' | MatchCategory> = [
  'All',
  'International',
  'League',
  'Domestic',
  'Women',
];
const FORMATS: Array<'All' | MatchFormat> = ['All', 'T20', 'ODI', 'TEST'];

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const setActiveMatchId = useAppStore((s) => s.setActiveMatchId);
  const allMatches = useAppStore((s) => s.allMatches);
  const match = useAppStore((s) => s.match);
  const balls = useAppStore((s) => s.balls);

  const [categoryFilter, setCategoryFilter] = useState<'All' | MatchCategory>('All');
  const [formatFilter, setFormatFilter] = useState<'All' | MatchFormat>('All');
  const [upcomingFilter, setUpcomingFilter] = useState<'All' | MatchCategory>('All');
  const [completedFilter, setCompletedFilter] = useState<'All' | MatchCategory>('All');
  const [seriesTypeFilter, setSeriesTypeFilter] = useState<'All' | MatchCategory>('All');
  const [seriesFormatFilter, setSeriesFormatFilter] = useState<'All' | MatchFormat>('All');

  const filteredMatches = allMatches.filter((m) => {
    const catOk = categoryFilter === 'All' || (m.matchCategory || 'League') === categoryFilter;
    const fmtOk = formatFilter === 'All' || (m.format || 'T20') === formatFilter;
    return catOk && fmtOk;
  });

  const matchesByFormat = (['T20', 'ODI', 'TEST'] as MatchFormat[])
    .map((fmt) => ({
      format: fmt,
      items: filteredMatches.filter((m) => (m.format || 'T20') === fmt),
    }))
    .filter((group) => group.items.length > 0);

  const { data: lbData } = useQuery({
    queryKey: ['leaderboard', activeMatchId],
    queryFn: () =>
      apiRequest<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${activeMatchId}/leaderboard`),
    refetchInterval: 10000,
    placeholderData: (prev) => prev,
  });

  const { data: historyData } = useQuery({
    queryKey: ['matches', 'history'],
    queryFn: () =>
      apiRequest<{ upcoming: MatchHistoryItem[]; completed: MatchHistoryItem[] }>(
        '/api/matches/history'
      ),
    refetchInterval: 15000,
  });

  const { data: seriesData } = useQuery({
    queryKey: ['series'],
    queryFn: () =>
      apiRequest<{
        series: Array<{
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
        }>;
      }>('/api/matches/series'),
    refetchInterval: 10000,
  });

  const latestBalls = [...balls].slice(-5).reverse();

  return (
    <div className="space-y-6">
      {/* Immersive Live Stadium Broadcast Stage */}
      <StadiumScene
        match={match}
        allMatches={allMatches}
        activeMatchId={activeMatchId}
        onSelectMatch={setActiveMatchId}
      />

      {/* Live Matches Section emerging smoothly below the stadium */}
      <div className="relative z-10 -mt-2 space-y-6">
      {/* All Live Matches Across Categories & Formats */}
      {allMatches.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Radio className="h-4 w-4 text-electric-400 animate-pulse" />
              Live Matches
            </h2>
            <span className="text-xs text-slate-400">
              {filteredMatches.length} of {allMatches.length} active
            </span>
          </div>

          {/* Separate Dropdown Filters (Type & Format) */}
          <div className="flex flex-wrap items-center gap-3">
            <FilterDropdown
              label="Type"
              value={categoryFilter}
              onChange={setCategoryFilter}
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

          {matchesByFormat.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center space-y-2">
              <p className="text-sm text-slate-400">
                No live {formatFilter !== 'All' ? formatFilter : ''} matches in {categoryFilter}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('All');
                  setFormatFilter('All');
                }}
                className="text-xs font-bold text-electric-400 hover:underline"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {matchesByFormat.map((group) => (
                <div key={group.format} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                      {group.format === 'TEST'
                        ? 'Test Matches'
                        : group.format === 'ODI'
                        ? 'ODI Matches'
                        : 'T20 Matches'}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono">
                      ({group.items.length})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {group.items.map((rawMatch, idx) => {
                      const m =
                        match && rawMatch.matchId === match.matchId ? match : rawMatch;
                      const bat = m.teams[m.battingTeamIndex];
                      const bowl = m.teams[m.bowlingTeamIndex];
                      const fmt = m.format || 'T20';
                      const cat = m.matchCategory || 'League';
                      const isSelected = m.matchId === activeMatchId;
                      const cardTheme = getMatchTheme(m);
                      const spanFull = group.items.length % 2 === 1 && idx === 0;

                      return (
                        <button
                          key={m.matchId}
                          type="button"
                          onClick={() => {
                            setActiveMatchId(m.matchId);
                            navigate('/live');
                          }}
                          className={`text-left glass-card rounded-2xl p-4 border transition relative overflow-hidden group ${
                            spanFull
                              ? 'md:col-span-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3'
                              : ''
                          } ${isSelected ? 'bg-navy-800/95' : 'hover:bg-navy-800/80'}`}
                          style={{
                            borderColor: isSelected
                              ? cardTheme.primary
                              : `${cardTheme.primary}35`,
                            backgroundImage: `linear-gradient(135deg, ${cardTheme.primary}12 0%, transparent 55%, ${cardTheme.secondary}12 100%)`,
                          }}
                        >
                          <div className={spanFull ? 'space-y-1.5 min-w-0' : ''}>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="rounded px-2 py-0.5 text-[10px] font-extrabold border"
                                  style={{
                                    backgroundColor: `${cardTheme.primary}20`,
                                    borderColor: `${cardTheme.primary}50`,
                                    color: cardTheme.primary,
                                  }}
                                >
                                  {fmt}
                                </span>
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                  {cat}
                                </span>
                              </div>
                              {!spanFull && (
                                <span
                                  className="text-[10px] font-semibold uppercase"
                                  style={{ color: cardTheme.primary }}
                                >
                                  {m.status === 'live'
                                    ? `Inn ${m.innings} • Live`
                                    : m.status.replace('_', ' ')}
                                </span>
                              )}
                            </div>
                            <div className="text-xs sm:text-sm font-bold text-slate-200 truncate">
                              {bat?.name} vs {bowl?.name}
                            </div>
                            <div className="mt-1 text-[11px] text-slate-400 truncate group-hover:text-electric-400 transition">
                              {m.venue || m.title} →
                            </div>
                          </div>
                          <div
                            className={
                              spanFull
                                ? 'flex sm:flex-col items-baseline sm:items-end justify-between gap-1 shrink-0'
                                : 'mt-1.5 flex items-baseline gap-2'
                            }
                          >
                            {spanFull && (
                              <span
                                className="text-[10px] font-semibold uppercase"
                                style={{ color: cardTheme.primary }}
                              >
                                {m.status === 'live'
                                  ? `Inn ${m.innings} • Live`
                                  : m.status.replace('_', ' ')}
                              </span>
                            )}
                            <div className="flex items-baseline gap-2">
                              <span className="text-xl sm:text-2xl font-extrabold font-mono text-white">
                                {m.currentScore}/{m.currentWickets}
                              </span>
                              <span className="text-xs font-mono text-slate-400">
                                ({formatOversDisplay(m.legalBalls)} ov)
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Cricket Series & Tours (Inside Home with own Type & Format Dropdowns) */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Layers className="h-4 w-4 text-electric-400" />
            Cricket Series & Tours
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Type"
              value={seriesTypeFilter}
              onChange={setSeriesTypeFilter}
              accent="green"
              options={CATEGORIES.map((c) => ({
                value: c,
                label: c === 'All' ? 'All Types' : c,
              }))}
            />
            <FilterDropdown
              label="Format"
              value={seriesFormatFilter}
              onChange={setSeriesFormatFilter}
              accent="sky"
              options={FORMATS.map((f) => ({
                value: f,
                label: f === 'All' ? 'All Formats' : f,
              }))}
            />
          </div>
        </div>

        {(() => {
          const filteredSeries = (seriesData?.series || []).filter((s) => {
            const catOk = seriesTypeFilter === 'All' || s.matchCategory === seriesTypeFilter;
            const fmtOk = seriesFormatFilter === 'All' || s.format === seriesFormatFilter;
            return catOk && fmtOk;
          });

          if (filteredSeries.length === 0) {
            return (
              <div className="glass-card rounded-2xl p-6 text-center space-y-2">
                <p className="text-sm text-slate-400">
                  No {seriesFormatFilter !== 'All' ? seriesFormatFilter : ''} series found in{' '}
                  {seriesTypeFilter}.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSeriesTypeFilter('All');
                    setSeriesFormatFilter('All');
                  }}
                  className="text-xs font-bold text-electric-400 hover:underline"
                >
                  Reset Series Filters
                </button>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              {filteredSeries.map((s) => (
                <div key={s.seriesId} className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="rounded px-2 py-0.5 text-[10px] font-extrabold font-mono bg-electric-500/15 text-electric-400 border border-electric-500/30">
                          {s.format}
                        </span>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {s.matchCategory} • {s.totalMatches} Matches
                        </span>
                      </div>
                      <Link
                        to={`/series/${s.seriesId}`}
                        className="text-sm sm:text-base font-extrabold text-white hover:text-electric-400 transition inline-flex items-center gap-1.5"
                      >
                        {s.name}
                        <ArrowRight className="h-3.5 w-3.5 text-electric-400" />
                      </Link>
                    </div>
                    <Link
                      to={`/series/${s.seriesId}`}
                      className="rounded-xl bg-navy-900/80 hover:bg-navy-900 border border-white/10 hover:border-electric-500/40 px-3 py-1 text-xs font-semibold text-sky-400 transition"
                    >
                      {s.seriesScore} • Standings →
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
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
                        className={`text-left rounded-xl bg-navy-900/75 hover:bg-navy-900 border border-white/10 hover:border-electric-500/40 p-3 transition group flex flex-col justify-between gap-1.5 ${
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
                        <div className="text-[11px] font-mono text-slate-300 truncate">
                          {fix.note}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </div>

      {/* Upcoming & Completed Matches History (Each with its own separate filter) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-5 space-y-3 relative z-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-sky-400" />
              Upcoming Matches
            </h2>
            <FilterDropdown
              label="Type"
              value={upcomingFilter}
              onChange={setUpcomingFilter}
              accent="sky"
              options={CATEGORIES.map((c) => ({
                value: c,
                label: c === 'All' ? 'All' : c,
              }))}
            />
          </div>
          {(() => {
            const items = (historyData?.upcoming || []).filter(
              (m) => upcomingFilter === 'All' || (m.matchCategory || 'League') === upcomingFilter
            );
            if (items.length === 0) {
              return (
                <p className="text-sm text-slate-400 py-4 text-center">
                  No upcoming fixtures in {upcomingFilter}.
                </p>
              );
            }
            return (
              <div className="space-y-3">
                {items.map((m) => (
                  <Link
                    key={m._id}
                    to={`/matches/${m.matchId}`}
                    className="rounded-xl bg-navy-900/70 hover:bg-navy-900 border border-white/5 hover:border-sky-500/40 p-3.5 flex items-center justify-between gap-3 transition group"
                  >
                    <div>
                      <div className="text-sm font-bold text-white group-hover:text-sky-300 transition">
                        {m.title}
                      </div>
                      <div className="text-xs text-sky-400 mt-0.5">{m.resultText}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {m.venue} • Tap for squad, staff & ground updates
                      </div>
                    </div>
                    <span className="rounded-md bg-sky-500/10 border border-sky-500/20 px-2 py-1 text-[10px] font-bold uppercase text-sky-400 shrink-0">
                      Details →
                    </span>
                  </Link>
                ))}
              </div>
            );
          })()}
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-3 relative z-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <History className="h-4 w-4 text-electric-400" />
              Recent Results & History
            </h2>
            <FilterDropdown
              label="Type"
              value={completedFilter}
              onChange={setCompletedFilter}
              accent="green"
              options={CATEGORIES.map((c) => ({
                value: c,
                label: c === 'All' ? 'All' : c,
              }))}
            />
          </div>
          {(() => {
            const items = (historyData?.completed || []).filter(
              (m) => completedFilter === 'All' || (m.matchCategory || 'League') === completedFilter
            );
            if (items.length === 0) {
              return (
                <p className="text-sm text-slate-400 py-4 text-center">
                  No completed matches in {completedFilter}.
                </p>
              );
            }
            return (
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {items.map((m) => (
                  <Link
                    key={m._id}
                    to={`/matches/${m.matchId}`}
                    className="block rounded-xl bg-navy-900/70 hover:bg-navy-900 border border-white/5 hover:border-electric-500/40 p-3.5 space-y-2 transition group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {m.format && (
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 shrink-0">
                            {m.format}
                          </span>
                        )}
                        <span className="text-xs font-bold text-slate-200 group-hover:text-white transition truncate">
                          {m.title}
                        </span>
                      </div>
                      <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-electric-400 shrink-0">
                        Scorecard, Stats & Awards →
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-300">
                      <span>
                        {m.team1.shortName}: {m.team1.score || '—'}
                      </span>
                      <span className="text-slate-600">•</span>
                      <span>
                        {m.team2.shortName}: {m.team2.score || '—'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-electric-400">{m.resultText}</div>
                      {(m.awards?.playerOfTheMatch?.name || m.playerOfTheMatch) && (
                        <span className="text-[11px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md">
                          POTM: {m.awards?.playerOfTheMatch?.name || m.playerOfTheMatch}
                        </span>
                      )}
                    </div>
                    {m.matchStats && (
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-0.5 border-t border-white/5">
                        <span>Total: {m.matchStats.totalRuns} runs</span>
                        <span>•</span>
                        <span>{m.matchStats.totalWickets} wkts</span>
                        <span>•</span>
                        <span>{m.matchStats.totalFours} fours</span>
                        <span>•</span>
                        <span>{m.matchStats.totalSixes} sixes</span>
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Asymmetric Interactive Tools (2-column, no purple, no 3 equal cards) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <Link
          to="/predictions"
          className="md:col-span-7 glass-card rounded-2xl p-5 hover:border-electric-500/40 transition group flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-electric-500/15 text-electric-400 flex items-center justify-center shrink-0">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-white">Over-by-Over Predictions</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Pick 0-5, 6-10, or 11+ runs before each over locks (10 pts exact, 3 pts adjacent).
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-electric-400 transition shrink-0" />
        </Link>

        <Link
          to="/chat"
          className="md:col-span-5 glass-card rounded-2xl p-5 hover:border-sky-500/40 transition group flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-white">Live Fan Chat</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Real-time match room with AI moderation.
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-sky-400 transition shrink-0" />
        </Link>
      </div>

      {/* Recent Activity + Top Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-white">Recent Deliveries</h2>
            <Link to="/live" className="text-xs font-semibold text-electric-400 hover:underline">
              Full Timeline
            </Link>
          </div>
          {latestBalls.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              Waiting for the next delivery...
            </p>
          ) : (
            <div className="space-y-2.5">
              {latestBalls.map((b) => (
                <div
                  key={b.seq}
                  className="flex items-start gap-3 rounded-xl bg-navy-900/70 border border-white/5 p-3"
                >
                  <span className="font-mono text-xs font-bold text-electric-400 bg-electric-500/10 px-2 py-1 rounded-md shrink-0">
                    {b.over}.{b.ball}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-200">
                      {b.bowler} to {b.batsman} •{' '}
                      <span className={b.wicket ? 'text-rose-400' : 'text-electric-400'}>
                        {b.wicket ? 'WICKET' : `${b.runs} run(s)`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{b.commentary}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Trophy className="h-4 w-4 text-electric-400" />
              Top Predictors
            </h2>
            <Link
              to="/leaderboard"
              className="text-xs font-semibold text-electric-400 hover:underline"
            >
              View All
            </Link>
          </div>
          {!lbData?.leaderboard || lbData.leaderboard.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No predictions scored yet. Be the first on the board!
            </p>
          ) : (
            <div className="space-y-2">
              {lbData.leaderboard.slice(0, 5).map((entry) => (
                <div
                  key={entry.userId}
                  className="flex items-center justify-between rounded-xl bg-navy-900/70 border border-white/5 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-electric-400 w-5">
                      #{entry.rank}
                    </span>
                    <span className="text-sm font-medium text-white">{entry.name}</span>
                  </div>
                  <div className="text-xs font-mono font-bold text-electric-400">
                    {entry.totalPoints} pts
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
