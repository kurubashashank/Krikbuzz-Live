import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, MapPin, Users, Award, Radio, ClipboardList, BarChart3, Trophy } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { MatchHistoryItem } from '../types';
import { formatOversDisplay } from '../components/ScoreboardCard';
import { InningsSummaryCard } from '../components/InningsSummaryCard';

export const MatchDetailPage: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const [teamTab, setTeamTab] = useState<'team1' | 'team2'>('team1');
  const [inningsTab, setInningsTab] = useState<'innings1' | 'innings2'>('innings1');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['match-detail', matchId],
    queryFn: () =>
      apiRequest<{ match: MatchHistoryItem }>(`/api/matches/history/${matchId}`),
    enabled: Boolean(matchId),
  });

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-36 rounded-2xl bg-navy-800/70" />
        <div className="h-64 rounded-2xl bg-navy-800/70" />
      </div>
    );
  }

  if (isError || !data?.match) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm text-rose-400">Match details could not be loaded.</p>
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-electric-400 hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
      </div>
    );
  }

  const m = data.match;
  const activeTeam = teamTab === 'team1' ? m.team1 : m.team2;
  const activeInnings = m.scorecard
    ? inningsTab === 'innings1'
      ? m.scorecard.innings1
      : m.scorecard.innings2
    : null;

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-electric-400 transition"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Match Centre
      </Link>

      {/* Match Header */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider border ${
              m.category === 'upcoming'
                ? 'bg-sky-500/15 border-sky-500/30 text-sky-400'
                : 'bg-electric-500/15 border-electric-500/30 text-electric-400'
            }`}
          >
            {m.category === 'upcoming' ? 'Upcoming Fixture' : 'Completed Match'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <MapPin className="h-3.5 w-3.5 text-electric-400" />
            {m.venue}
          </span>
        </div>

        <h1 className="text-xl sm:text-2xl font-extrabold text-white">{m.title}</h1>

        {m.category === 'completed' && matchId && <InningsSummaryCard matchId={matchId} />}

        {m.category === 'completed' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-navy-900/70 border border-white/5 px-4 py-3 flex items-center justify-between">
              <span className="font-bold text-slate-200">{m.team1.name}</span>
              <span className="font-mono font-extrabold text-white">{m.team1.score || '—'}</span>
            </div>
            <div className="rounded-xl bg-navy-900/70 border border-white/5 px-4 py-3 flex items-center justify-between">
              <span className="font-bold text-slate-200">{m.team2.name}</span>
              <span className="font-mono font-extrabold text-white">{m.team2.score || '—'}</span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-sm font-bold text-electric-400">{m.resultText}</div>
          {m.playerOfTheMatch && (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-1.5 text-xs font-semibold text-amber-300">
              <Award className="h-4 w-4" />
              Player of the Match: {m.playerOfTheMatch}
            </div>
          )}
        </div>
      </div>

      {/* Ground Updates */}
      {m.groundUpdates && m.groundUpdates.length > 0 && (
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Radio className="h-4 w-4 text-electric-400" />
            Updates from the Ground
          </h2>
          <div className="space-y-2.5">
            {m.groundUpdates.map((upd, i) => (
              <div
                key={i}
                className="flex items-start gap-3 rounded-xl bg-navy-900/70 border border-white/5 p-3"
              >
                <span className="font-mono text-[11px] font-bold text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded shrink-0">
                  {upd.time}
                </span>
                <p className="text-xs sm:text-sm text-slate-200">{upd.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Match Awards (Completed Matches) */}
      {m.category === 'completed' && m.awards && (
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            Match Awards
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Player of the Match
              </div>
              <Link
                to={`/players/${encodeURIComponent(m.awards.playerOfTheMatch.name)}`}
                className="block text-sm font-extrabold text-white hover:text-amber-300 transition truncate"
              >
                {m.awards.playerOfTheMatch.name}
              </Link>
              <div className="text-xs text-slate-300">
                {m.awards.playerOfTheMatch.teamShortName} • {m.awards.playerOfTheMatch.reason}
              </div>
            </div>

            <div className="rounded-xl bg-navy-900/75 border border-white/10 p-3.5 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-electric-400">
                Best Batter
              </div>
              <Link
                to={`/players/${encodeURIComponent(m.awards.bestBatter.name)}`}
                className="block text-sm font-extrabold text-white hover:text-electric-400 transition truncate"
              >
                {m.awards.bestBatter.name}
              </Link>
              <div className="text-xs text-slate-300 font-mono">
                {m.awards.bestBatter.runs} ({m.awards.bestBatter.balls}b) • SR {m.awards.bestBatter.strikeRate}
              </div>
            </div>

            <div className="rounded-xl bg-navy-900/75 border border-white/10 p-3.5 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                Best Bowler
              </div>
              <Link
                to={`/players/${encodeURIComponent(m.awards.bestBowler.name)}`}
                className="block text-sm font-extrabold text-white hover:text-sky-400 transition truncate"
              >
                {m.awards.bestBowler.name}
              </Link>
              <div className="text-xs text-slate-300 font-mono">
                {m.awards.bestBowler.wickets}/{m.awards.bestBowler.runs} ({m.awards.bestBowler.overs} ov) • Econ {m.awards.bestBowler.economy}
              </div>
            </div>

            <div className="rounded-xl bg-navy-900/75 border border-white/10 p-3.5 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
                Most Sixes
              </div>
              <Link
                to={`/players/${encodeURIComponent(m.awards.mostSixes.name)}`}
                className="block text-sm font-extrabold text-white hover:text-rose-400 transition truncate"
              >
                {m.awards.mostSixes.name}
              </Link>
              <div className="text-xs text-slate-300 font-mono">
                {m.awards.mostSixes.sixes} sixes • {m.awards.mostSixes.runs} runs
              </div>
            </div>

            <div className="rounded-xl bg-navy-900/75 border border-white/10 p-3.5 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Super Striker
              </div>
              <Link
                to={`/players/${encodeURIComponent(m.awards.superStriker.name)}`}
                className="block text-sm font-extrabold text-white hover:text-emerald-400 transition truncate"
              >
                {m.awards.superStriker.name}
              </Link>
              <div className="text-xs text-slate-300 font-mono">
                SR {m.awards.superStriker.strikeRate} ({m.awards.superStriker.runs} off {m.awards.superStriker.balls}b)
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Match Statistics Summary (Completed Matches) */}
      {m.category === 'completed' && m.matchStats && (
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-electric-400" />
            Match Statistics
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Runs', value: String(m.matchStats.totalRuns) },
              { label: 'Total Wickets', value: String(m.matchStats.totalWickets) },
              { label: 'Total Fours', value: String(m.matchStats.totalFours) },
              { label: 'Total Sixes', value: String(m.matchStats.totalSixes) },
              { label: 'Total Extras', value: String(m.matchStats.totalExtras) },
              {
                label: 'Run Rate (Inn 1 / 2)',
                value: `${m.matchStats.innings1RunRate} / ${m.matchStats.innings2RunRate}`,
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl bg-navy-900/70 border border-white/5 p-3 text-center"
              >
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  {stat.label}
                </div>
                <div className="text-lg font-extrabold font-mono text-white mt-1">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Scorecard for Completed Matches */}
      {m.category === 'completed' && m.scorecard && activeInnings && (
        <div className="glass-card rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-electric-400" />
              Full Match Scorecard
            </h2>
            <div className="inline-flex rounded-xl bg-navy-900 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setInningsTab('innings1')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  inningsTab === 'innings1'
                    ? 'bg-electric-500 text-navy-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.scorecard.innings1.shortName} ({m.scorecard.innings1.score}/{m.scorecard.innings1.wickets})
              </button>
              <button
                type="button"
                onClick={() => setInningsTab('innings2')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  inningsTab === 'innings2'
                    ? 'bg-electric-500 text-navy-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.scorecard.innings2.shortName} ({m.scorecard.innings2.score}/{m.scorecard.innings2.wickets})
              </button>
            </div>
          </div>

          {/* Batting */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="pb-2 font-medium">Batter</th>
                  <th className="pb-2 font-medium text-right">R</th>
                  <th className="pb-2 font-medium text-right">B</th>
                  <th className="pb-2 font-medium text-right">4s</th>
                  <th className="pb-2 font-medium text-right">6s</th>
                  <th className="pb-2 font-medium text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activeInnings.batsmanStats.map((b) => {
                  const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={b.name} className="text-slate-100">
                      <td className="py-2.5">
                        <Link
                          to={`/players/${encodeURIComponent(b.name)}`}
                          className="font-semibold hover:text-electric-400 transition"
                        >
                          {b.name}
                        </Link>
                        <div className="text-[11px] text-slate-400">
                          {b.out ? b.dismissalText || 'out' : 'not out'}
                        </div>
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-white">{b.runs}</td>
                      <td className="py-2.5 text-right font-mono text-slate-300">{b.balls}</td>
                      <td className="py-2.5 text-right font-mono text-slate-300">{b.fours}</td>
                      <td className="py-2.5 text-right font-mono text-slate-300">{b.sixes}</td>
                      <td className="py-2.5 text-right font-mono text-slate-400">{sr}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="text-xs text-slate-400 bg-navy-900/60 rounded-xl px-3.5 py-2 border border-white/5 flex flex-wrap justify-between gap-2">
            <span>
              Extras: <strong className="text-white">{activeInnings.extras.total}</strong> (Wd{' '}
              {activeInnings.extras.wides}, Nb {activeInnings.extras.noBalls}, B{' '}
              {activeInnings.extras.byes}, Lb {activeInnings.extras.legByes})
            </span>
            <span className="font-mono font-bold text-white">
              Total: {activeInnings.score}/{activeInnings.wickets} ({activeInnings.overs} ov)
            </span>
          </div>

          {/* Fall of Wickets */}
          {activeInnings.fallOfWickets.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Fall of Wickets
              </div>
              <div className="flex flex-wrap gap-2">
                {activeInnings.fallOfWickets.map((f) => (
                  <span
                    key={f.wicketNumber}
                    className="rounded-lg bg-navy-900/70 border border-white/5 px-2.5 py-1 text-xs text-slate-300"
                  >
                    <strong className="text-rose-400 font-mono">
                      {f.runs}/{f.wicketNumber}
                    </strong>{' '}
                    {f.batsman} ({f.overs})
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Bowling */}
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="pb-2 font-medium">Bowler</th>
                  <th className="pb-2 font-medium text-right">O</th>
                  <th className="pb-2 font-medium text-right">R</th>
                  <th className="pb-2 font-medium text-right">W</th>
                  <th className="pb-2 font-medium text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activeInnings.bowlerStats.map((bw) => {
                  const econ =
                    bw.legalBalls > 0 ? (bw.runs / (bw.legalBalls / 6)).toFixed(2) : '0.00';
                  return (
                    <tr key={bw.name} className="text-slate-100">
                      <td className="py-2 font-semibold">
                        <Link
                          to={`/players/${encodeURIComponent(bw.name)}`}
                          className="hover:text-electric-400 transition"
                        >
                          {bw.name}
                        </Link>
                      </td>
                      <td className="py-2 text-right font-mono">
                        {formatOversDisplay(bw.legalBalls)}
                      </td>
                      <td className="py-2 text-right font-mono">{bw.runs}</td>
                      <td className="py-2 text-right font-mono font-bold text-electric-400">
                        {bw.wickets}
                      </td>
                      <td className="py-2 text-right font-mono text-slate-400">{econ}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full Squads, Coaches, Mentors & Support Staff */}
      <div className="glass-card rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-electric-400" />
            Squads, Coaches, Mentors & Staff
          </h2>
          <div className="inline-flex rounded-xl bg-navy-900 p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setTeamTab('team1')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                teamTab === 'team1'
                  ? 'bg-electric-500 text-navy-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.team1.name}
            </button>
            <button
              type="button"
              onClick={() => setTeamTab('team2')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                teamTab === 'team2'
                  ? 'bg-electric-500 text-navy-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.team2.name}
            </button>
          </div>
        </div>

        {/* Coaching & Support Staff */}
        {activeTeam.staff && (
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Coaching & Support Staff — {activeTeam.name}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: 'Head Coach', value: activeTeam.staff.headCoach },
                { label: 'Team Mentor', value: activeTeam.staff.mentor },
                { label: 'Batting Coach', value: activeTeam.staff.battingCoach },
                { label: 'Bowling Coach', value: activeTeam.staff.bowlingCoach },
                { label: 'Physiotherapist', value: activeTeam.staff.physiotherapist },
                { label: 'Team Manager', value: activeTeam.staff.teamManager },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl bg-navy-900/75 border border-white/5 p-3"
                >
                  <div className="text-[11px] uppercase tracking-wider text-electric-400 font-semibold">
                    {item.label}
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">{item.value}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Full Playing Squad */}
        {activeTeam.squad && activeTeam.squad.length > 0 && (
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Full Squad ({activeTeam.squad.length} Players)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {activeTeam.squad.map((player, idx) => (
                <div
                  key={player.name}
                  className="flex items-center justify-between rounded-xl bg-navy-900/70 border border-white/5 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-xs text-slate-500 w-5">{idx + 1}.</span>
                    <Link
                      to={`/players/${encodeURIComponent(player.name)}`}
                      className="text-sm font-semibold text-white hover:text-electric-400 transition truncate"
                    >
                      {player.name}
                    </Link>
                  </div>
                  <span className="text-[11px] font-medium text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded-md shrink-0 ml-2">
                    {player.role}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
