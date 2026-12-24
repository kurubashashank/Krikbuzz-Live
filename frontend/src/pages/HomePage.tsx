import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Radio, Target, Trophy, Sparkles, MessageSquare, Calendar, History } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { ScoreboardCard, formatOversDisplay } from '../components/ScoreboardCard';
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
  });

  const { data: historyData } = useQuery({
    queryKey: ['matches', 'history'],
    queryFn: () =>
      apiRequest<{ upcoming: MatchHistoryItem[]; completed: MatchHistoryItem[] }>(
        '/api/matches/history'
      ),
    refetchInterval: 15000,
  });

  const latestBalls = [...balls].slice(-5).reverse();

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="glass-card rounded-2xl p-6 sm:p-8 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-electric-500/10 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-electric-500/10 border border-electric-500/25 px-3 py-1 text-xs font-semibold text-electric-400 mb-3">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              Real-Time AI Match Centre
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Every Ball. Every Moment. Every Fan.
            </h1>
            <p className="mt-1.5 text-sm text-slate-400 max-w-xl">
              Follow live ball-by-ball action, predict upcoming overs, chat with fans, and ask AI
              grounded match questions in real time.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/live"
              className="inline-flex items-center gap-2 rounded-xl bg-electric-500 hover:bg-electric-400 text-navy-950 font-bold text-sm px-4 py-2.5 transition"
            >
              Watch Live
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/ask"
              className="inline-flex items-center gap-2 rounded-xl bg-navy-700/80 hover:bg-navy-700 border border-white/10 text-white font-semibold text-sm px-4 py-2.5 transition"
            >
              <Sparkles className="h-4 w-4 text-electric-400" />
              Ask the Match
            </Link>
          </div>
        </div>
      </div>

      {/* Live Scoreboard */}
      {match ? (
        <ScoreboardCard match={match} />
      ) : (
        <div className="glass-card rounded-2xl p-6 animate-pulse space-y-4">
          <div className="h-5 w-40 bg-navy-700 rounded" />
          <div className="h-10 w-56 bg-navy-700 rounded" />
          <div className="h-4 w-full bg-navy-700 rounded" />
        </div>
      )}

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

          {/* Separate Type Filter */}
          <div className="glass-card rounded-2xl p-3.5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Type:
            </span>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                  categoryFilter === cat
                    ? 'bg-electric-500 text-navy-950 border-electric-400 font-bold'
                    : 'bg-navy-900/70 text-slate-300 border-white/10 hover:border-white/25'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Separate Format Filter */}
          <div className="glass-card rounded-2xl p-3.5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Format:
            </span>
            {FORMATS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`rounded-lg px-3 py-1.5 text-xs font-mono font-bold border transition ${
                  formatFilter === fmt
                    ? 'bg-sky-500 text-navy-950 border-sky-400'
                    : 'bg-navy-900/70 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                {fmt}
              </button>
            ))}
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {group.items.map((m) => {
                      const bat = m.teams[m.battingTeamIndex];
                      const bowl = m.teams[m.bowlingTeamIndex];
                      const fmt = m.format || 'T20';
                      const cat = m.matchCategory || 'League';
                      const isSelected = m.matchId === activeMatchId;
                      const fmtColor =
                        fmt === 'TEST'
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          : fmt === 'ODI'
                          ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                          : 'bg-electric-500/15 text-electric-400 border-electric-500/30';

                      return (
                        <button
                          key={m.matchId}
                          type="button"
                          onClick={() => {
                            setActiveMatchId(m.matchId);
                            navigate('/live');
                          }}
                          className={`text-left glass-card rounded-2xl p-4 border transition group ${
                            isSelected
                              ? 'border-electric-500/60 bg-navy-800/90'
                              : 'border-white/10 hover:border-electric-500/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-extrabold border ${fmtColor}`}
                              >
                                {fmt}
                              </span>
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                {cat}
                              </span>
                            </div>
                            <span className="text-[10px] font-semibold text-electric-400 uppercase">
                              {m.status === 'live'
                                ? `Inn ${m.innings} • Live`
                                : m.status.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-200 truncate">
                            {bat?.name} vs {bowl?.name}
                          </div>
                          <div className="mt-1.5 flex items-baseline gap-2">
                            <span className="text-xl font-extrabold font-mono text-white">
                              {m.currentScore}/{m.currentWickets}
                            </span>
                            <span className="text-xs font-mono text-slate-400">
                              ({formatOversDisplay(m.legalBalls)} ov)
                            </span>
                          </div>
                          <div className="mt-2 text-[11px] text-slate-400 truncate group-hover:text-electric-400 transition">
                            {m.venue || m.title} →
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

      {/* Upcoming & Completed Matches History (Each with its own separate filter) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-sky-400" />
              Upcoming Matches
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setUpcomingFilter(cat)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold border transition ${
                  upcomingFilter === cat
                    ? 'bg-sky-500 text-navy-950 border-sky-400 font-bold'
                    : 'bg-navy-900/70 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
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

        <div className="glass-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <History className="h-4 w-4 text-electric-400" />
              Recent Results & History
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCompletedFilter(cat)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold border transition ${
                  completedFilter === cat
                    ? 'bg-electric-500 text-navy-950 border-electric-400 font-bold'
                    : 'bg-navy-900/70 text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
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
              <div className="space-y-3">
                {items.slice(0, 4).map((m) => (
                  <Link
                    key={m._id}
                    to={`/matches/${m.matchId}`}
                    className="block rounded-xl bg-navy-900/70 hover:bg-navy-900 border border-white/5 hover:border-electric-500/40 p-3.5 space-y-1.5 transition group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-200 group-hover:text-white transition">
                        {m.title}
                      </span>
                      <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-electric-400">
                        Scorecard →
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
                    <div className="text-xs font-semibold text-electric-400">{m.resultText}</div>
                  </Link>
                ))}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Quick Action Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          to="/predictions"
          className="glass-card rounded-2xl p-5 hover:border-electric-500/40 transition group"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="h-10 w-10 rounded-xl bg-electric-500/15 text-electric-400 flex items-center justify-center">
              <Target className="h-5 w-5" />
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-electric-400 transition" />
          </div>
          <h3 className="font-bold text-white">Predict Next Over</h3>
          <p className="text-xs text-slate-400 mt-1">
            Pick 0-5, 6-10, or 11+ runs before the over starts to earn up to 10 pts.
          </p>
        </Link>

        <Link
          to="/chat"
          className="glass-card rounded-2xl p-5 hover:border-sky-500/40 transition group"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="h-10 w-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
              <MessageSquare className="h-5 w-5" />
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-sky-400 transition" />
          </div>
          <h3 className="font-bold text-white">Live Fan Chat</h3>
          <p className="text-xs text-slate-400 mt-1">
            Join the match-day conversation with AI-moderated real-time messaging.
          </p>
        </Link>

        <Link
          to="/ask"
          className="glass-card rounded-2xl p-5 hover:border-purple-500/40 transition group"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="h-10 w-10 rounded-xl bg-purple-500/15 text-purple-400 flex items-center justify-center">
              <Sparkles className="h-5 w-5" />
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-purple-400 transition" />
          </div>
          <h3 className="font-bold text-white">Ask the Match AI</h3>
          <p className="text-xs text-slate-400 mt-1">
            Get instant, verified stats on top scorers, partnerships, and run rates.
          </p>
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
              <Trophy className="h-4 w-4 text-amber-400" />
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
                    <span className="font-mono text-xs font-bold text-amber-400 w-5">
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
  );
};
