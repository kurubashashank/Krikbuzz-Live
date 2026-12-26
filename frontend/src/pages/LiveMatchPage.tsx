import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Play, Pause, RotateCcw, Zap } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { ScoreboardCard, formatOversDisplay } from '../components/ScoreboardCard';
import { MatchSwitcher } from '../components/MatchSwitcher';
import { TeamTifoBanner } from '../components/TeamTifoBanner';
import { InningsSummaryCard } from '../components/InningsSummaryCard';
import { WicketNotifyButton } from '../components/WicketNotifyButton';
import { getMatchTheme } from '../lib/themeUtils';

export const LiveMatchPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const match = useAppStore((s) => s.match);
  const balls = useAppStore((s) => s.balls);
  const user = useAppStore((s) => s.user);
  const addToast = useAppStore((s) => s.addToast);
  const [adminBusy, setAdminBusy] = useState(false);
  const teamParam = searchParams.get('team');
  const [scorecardTab, setScorecardTab] = useState<0 | 1>(teamParam === '1' ? 1 : 0);

  useEffect(() => {
    if (teamParam === '0' || teamParam === '1') {
      setScorecardTab(teamParam === '1' ? 1 : 0);
      setTimeout(() => {
        document.getElementById('full-scorecard')?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    }
  }, [teamParam]);

  const overChartData = useMemo(() => {
    const map = new Map<number, number>();
    for (const b of balls) {
      if (match && b.innings !== match.innings) continue;
      map.set(b.over, (map.get(b.over) || 0) + b.runs);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([over, runs]) => ({ over: `Ov ${over + 1}`, runs }));
  }, [balls, match]);

  const handleAdminAction = async (action: 'tick' | 'pause' | 'resume' | 'reset') => {
    setAdminBusy(true);
    try {
      await apiRequest(`/api/matches/${activeMatchId}/simulate`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      addToast('success', `Simulator action "${action}" executed`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Simulator command failed');
    } finally {
      setAdminBusy(false);
    }
  };

  if (!match) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-44 rounded-2xl bg-navy-800/70" />
        <div className="h-64 rounded-2xl bg-navy-800/70" />
      </div>
    );
  }

  const strikerStat = match.batsmanStats.find((b) => b.name === match.striker);
  const nonStrikerStat = match.batsmanStats.find((b) => b.name === match.nonStriker);
  const currentBowlerStat = match.bowlerStats.find((b) => b.name === match.bowler);
  const theme = getMatchTheme(match);

  const timelineBalls = [...balls].reverse();

  return (
    <div className="space-y-6">
      <MatchSwitcher />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white">{match.title}</h1>
          <p className="text-xs text-slate-400">
            Live Ball-by-Ball Commentary & Real-Time Telemetry
          </p>
        </div>

        {user?.role === 'admin' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              disabled={adminBusy}
              onClick={() => handleAdminAction('tick')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-electric-500 hover:bg-electric-400 text-navy-950 font-bold text-xs px-3 py-2 transition disabled:opacity-50"
            >
              <Zap className="h-3.5 w-3.5" />
              Next Ball
            </button>
            <button
              disabled={adminBusy}
              onClick={() => handleAdminAction(match.simulatorPaused ? 'resume' : 'pause')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 border border-white/10 text-slate-200 hover:text-white text-xs font-semibold px-3 py-2 transition"
            >
              {match.simulatorPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {match.simulatorPaused ? 'Resume' : 'Pause'}
            </button>
            <button
              disabled={adminBusy}
              onClick={() => handleAdminAction('reset')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 text-xs font-semibold px-3 py-2 transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Cycle
            </button>
          </div>
        )}
      </div>

      <ScoreboardCard match={match} />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <WicketNotifyButton />
      </div>

      <InningsSummaryCard matchId={activeMatchId} />

      {/* Team Stand Cloth Tifo Banners inside the Live Match view (Click -> jump to team scorecard) */}
      <div className="flex items-center justify-between gap-4 px-2 py-1">
        <TeamTifoBanner
          compact
          side="left"
          shortName={match.teams[match.battingTeamIndex]?.shortName || 'BAT'}
          teamName={match.teams[match.battingTeamIndex]?.name || 'Batting'}
          primaryColor={theme.primary}
          onClick={() => {
            setScorecardTab(match.battingTeamIndex);
            setSearchParams({ team: String(match.battingTeamIndex) });
          }}
        />
        <div className="text-center space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
            Click a Team Cloth to Open Scorecard
          </div>
          <div className="text-xs font-mono text-slate-300">
            {match.teams[0]?.shortName} vs {match.teams[1]?.shortName}
          </div>
        </div>
        <TeamTifoBanner
          compact
          side="right"
          shortName={match.teams[match.bowlingTeamIndex]?.shortName || 'BOWL'}
          teamName={match.teams[match.bowlingTeamIndex]?.name || 'Bowling'}
          primaryColor={theme.secondary}
          delayMs={900}
          onClick={() => {
            setScorecardTab(match.bowlingTeamIndex);
            setSearchParams({ team: String(match.bowlingTeamIndex) });
          }}
        />
      </div>

      {/* Active Batters & Bowler */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass-card rounded-2xl p-5">
          <h2 className="text-sm font-bold text-slate-300 uppercase tracking-wider mb-3">
            Batters at the Crease
          </h2>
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
                {[strikerStat, nonStrikerStat].filter(Boolean).map((b) => {
                  const isStriker = b!.name === match.striker;
                  const sr = b!.balls > 0 ? ((b!.runs / b!.balls) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={b!.name} className="text-slate-100">
                      <td className="py-2.5 font-semibold">
                        <Link
                          to={`/players/${encodeURIComponent(b!.name)}`}
                          className="hover:text-electric-400 transition"
                        >
                          {b!.name}
                        </Link>
                        {isStriker && (
                          <span className="ml-1.5 text-electric-400 font-bold">*</span>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-white">{b!.runs}</td>
                      <td className="py-2.5 text-right font-mono text-slate-300">{b!.balls}</td>
                      <td className="py-2.5 text-right font-mono text-slate-300">{b!.fours}</td>
                      <td className="py-2.5 text-right font-mono text-slate-300">{b!.sixes}</td>
                      <td className="py-2.5 text-right font-mono text-slate-400">{sr}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-300 uppercase tracking-wider mb-3">
              Current Bowler
            </h2>
            {currentBowlerStat ? (
              <div className="space-y-3">
                <Link
                  to={`/players/${encodeURIComponent(currentBowlerStat.name)}`}
                  className="text-lg font-bold text-white hover:text-electric-400 transition inline-block"
                >
                  {currentBowlerStat.name}
                </Link>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-navy-900/70 p-2.5 border border-white/5">
                    <div className="text-[10px] text-slate-400 uppercase">Overs</div>
                    <div className="font-mono font-bold text-white">
                      {formatOversDisplay(currentBowlerStat.legalBalls)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-navy-900/70 p-2.5 border border-white/5">
                    <div className="text-[10px] text-slate-400 uppercase">Runs</div>
                    <div className="font-mono font-bold text-white">{currentBowlerStat.runs}</div>
                  </div>
                  <div className="rounded-xl bg-navy-900/70 p-2.5 border border-white/5">
                    <div className="text-[10px] text-slate-400 uppercase">Wkts</div>
                    <div className="font-mono font-bold text-electric-400">
                      {currentBowlerStat.wickets}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-400">No bowler active</p>
            )}
          </div>
          <div className="mt-4 pt-3 border-t border-white/10 text-xs text-slate-400 flex justify-between">
            <span>Extras: {match.extras.total}</span>
            <span className="font-mono">
              Wd {match.extras.wides} • Nb {match.extras.noBalls} • B {match.extras.byes} • Lb{' '}
              {match.extras.legByes}
            </span>
          </div>
        </div>
      </div>

      {/* Over-by-Over Runs Chart & Fall of Wickets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-5">
          <h2 className="text-sm font-bold text-slate-300 uppercase tracking-wider mb-4">
            Runs Per Over
          </h2>
          {overChartData.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-400">
              Chart populates as overs are bowled...
            </div>
          ) : (
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overChartData}>
                  <XAxis dataKey="over" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0E1629',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '10px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="runs" fill={theme.primary} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5">
          <h2 className="text-sm font-bold text-slate-300 uppercase tracking-wider mb-3">
            Fall of Wickets
          </h2>
          {match.fallOfWickets.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-400">
              No wickets fallen yet in this innings.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {match.fallOfWickets.map((fow) => (
                <div
                  key={fow.wicketNumber}
                  className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2 text-xs"
                >
                  <span className="font-mono font-bold text-rose-400">
                    {fow.runs}/{fow.wicketNumber}
                  </span>{' '}
                  <span className="text-slate-200 font-semibold">{fow.batsman}</span>{' '}
                  <span className="text-slate-400">({fow.overs} ov)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Full Team Scorecards (Both Teams) */}
      <div id="full-scorecard" className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-white">Full Match Scorecard</h2>
          <div className="inline-flex rounded-xl bg-navy-900 p-1 border border-white/10">
            {match.teams.map((team, idx) => (
              <button
                key={team.shortName}
                type="button"
                onClick={() => setScorecardTab(idx as 0 | 1)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  scorecardTab === idx
                    ? 'bg-electric-500 text-navy-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {team.name}
              </button>
            ))}
          </div>
        </div>

        {(() => {
          const selectedTeam = match.teams[scorecardTab];
          const otherTeam = match.teams[scorecardTab === 0 ? 1 : 0];
          const isCurrentlyBatting = match.battingTeamIndex === scorecardTab;
          const isInnings1TeamInInnings2 =
            match.innings >= 2 &&
            Boolean(match.innings1Summary) &&
            match.innings1Summary?.shortName === selectedTeam.shortName;

          const batStats = isCurrentlyBatting
            ? match.batsmanStats
            : isInnings1TeamInInnings2
            ? match.innings1Summary?.batsmanStats || []
            : [];

          // Bowling stats for selected team (when the OTHER team is batting, selected team is bowling)
          const bowlStats = !isCurrentlyBatting
            ? match.bowlerStats
            : isInnings1TeamInInnings2
            ? []
            : match.innings1Summary?.bowlerStats || [];

          const battedNames = new Set(batStats.map((b) => b.name));
          const yetToBat = selectedTeam.players.filter((p) => !battedNames.has(p));

          return (
            <div className="space-y-5">
              {/* Batting Table */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Batting — {selectedTeam.name}
                </h3>
                {batStats.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">
                    {selectedTeam.name} have not batted yet.
                  </p>
                ) : (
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
                        {batStats.map((b) => {
                          const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                          return (
                            <tr key={b.name} className="text-slate-100">
                              <td className="py-2.5">
                                <div className="font-semibold">
                                  <Link
                                    to={`/players/${encodeURIComponent(b.name)}`}
                                    className="hover:text-electric-400 transition"
                                  >
                                    {b.name}
                                  </Link>
                                  {isCurrentlyBatting && b.name === match.striker && (
                                    <span className="ml-1 text-electric-400">*</span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {b.out ? b.dismissalText || 'out' : 'not out'}
                                </div>
                              </td>
                              <td className="py-2.5 text-right font-mono font-bold text-white">
                                {b.runs}
                              </td>
                              <td className="py-2.5 text-right font-mono text-slate-300">
                                {b.balls}
                              </td>
                              <td className="py-2.5 text-right font-mono text-slate-300">
                                {b.fours}
                              </td>
                              <td className="py-2.5 text-right font-mono text-slate-300">
                                {b.sixes}
                              </td>
                              <td className="py-2.5 text-right font-mono text-slate-400">{sr}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {yetToBat.length > 0 && (
                  <div className="mt-3 text-xs text-slate-400 bg-navy-900/60 rounded-xl p-3 border border-white/5">
                    <span className="font-semibold text-slate-300">
                      {batStats.length === 0 ? 'Playing XI: ' : 'Yet to bat: '}
                    </span>
                    {yetToBat.join(', ')}
                  </div>
                )}
              </div>

              {/* Bowling Table */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Bowling — {selectedTeam.name} (vs {otherTeam?.shortName || 'OPP'})
                </h3>
                {bowlStats.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    No bowling figures recorded yet for {selectedTeam.name}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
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
                        {bowlStats.map((bw) => {
                          const econ =
                            bw.legalBalls > 0
                              ? (bw.runs / (bw.legalBalls / 6)).toFixed(2)
                              : '0.00';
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
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Ball-by-Ball Commentary Timeline */}
      <div className="glass-card rounded-2xl p-5">
        <h2 className="text-base font-bold text-white mb-4">Ball-by-Ball Commentary</h2>
        {timelineBalls.length === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">
            Waiting for live deliveries from the simulator...
          </p>
        ) : (
          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
            {timelineBalls.map((b) => (
              <div
                key={b.seq}
                className="flex items-start gap-3.5 rounded-xl bg-navy-900/75 border border-white/5 p-3.5"
              >
                <div className="flex flex-col items-center shrink-0 gap-1">
                  <span className="font-mono text-xs font-bold text-slate-300">
                    {b.over}.{b.ball}
                  </span>
                  <span
                    className={`inline-flex h-7 min-w-[28px] px-1.5 items-center justify-center rounded-full text-xs font-mono font-extrabold ${
                      b.wicket
                        ? 'bg-rose-500 text-white'
                        : b.batRuns === 6
                        ? 'bg-electric-500 text-navy-950'
                        : b.batRuns === 4
                        ? 'bg-sky-500 text-navy-950'
                        : 'bg-navy-800 text-slate-300 border border-white/10'
                    }`}
                  >
                    {b.wicket ? 'W' : b.extraType ? `${b.runs}E` : b.runs}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-300">
                      {b.bowler} to {b.batsman}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">#{b.seq}</span>
                  </div>
                  <p className="text-sm text-slate-100 mt-1 leading-relaxed">{b.commentary}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
