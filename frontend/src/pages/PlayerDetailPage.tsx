import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Award, Flame, Globe, Radio, Shield, UserCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { PlayerProfile, StatsFormat } from '../types';

const FORMAT_TABS: Array<{ key: StatsFormat; label: string }> = [
  { key: 'ALL', label: 'All Formats' },
  { key: 'T20', label: 'T20' },
  { key: 'ODI', label: 'ODI' },
  { key: 'TEST', label: 'Test' },
];

export const PlayerDetailPage: React.FC = () => {
  const { playerName } = useParams<{ playerName: string }>();
  const navigate = useNavigate();
  const [selectedFormat, setSelectedFormat] = useState<StatsFormat>('ALL');

  const { data, isLoading, error } = useQuery({
    queryKey: ['player-detail', playerName],
    queryFn: () =>
      apiRequest<{ player: PlayerProfile }>(
        `/api/matches/players/${encodeURIComponent(playerName || '')}`
      ),
    enabled: Boolean(playerName),
    refetchInterval: 10000,
  });

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-44 rounded-2xl bg-navy-800/70" />
        <div className="h-64 rounded-2xl bg-navy-800/70" />
      </div>
    );
  }

  if (error || !data?.player) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center space-y-3">
        <h2 className="text-lg font-bold text-white">Player Not Found</h2>
        <p className="text-sm text-slate-400">
          {error instanceof Error ? error.message : 'Unable to load cricketer profile.'}
        </p>
        <Link
          to="/players"
          className="inline-flex items-center gap-2 rounded-xl bg-electric-500 text-navy-950 font-bold text-xs px-4 py-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Players & Records
        </Link>
      </div>
    );
  }

  const p = data.player;
  const activeStats = p.stats[selectedFormat];
  const initials = p.name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <Link
          to="/players"
          className="text-xs font-semibold text-electric-400 hover:underline"
        >
          All Players & Format Records →
        </Link>
      </div>

      {/* Cricketer Hero Profile Card */}
      <div
        className="glass-card rounded-2xl p-5 sm:p-6 relative overflow-hidden"
        style={{
          borderColor: `${p.teamColor}50`,
          backgroundImage: `linear-gradient(135deg, ${p.teamColor}18 0%, transparent 55%)`,
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div
              className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl flex flex-col items-center justify-center font-black text-xl sm:text-2xl text-white border-2 shrink-0 shadow-lg"
              style={{
                backgroundColor: `${p.teamColor}28`,
                borderColor: p.teamColor,
              }}
            >
              <span>{initials}</span>
              <span className="text-[10px] font-mono opacity-80">#{p.jerseyNumber}</span>
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase border"
                  style={{
                    backgroundColor: `${p.teamColor}22`,
                    borderColor: `${p.teamColor}55`,
                    color: p.teamColor,
                  }}
                >
                  {p.teamShortName} • {p.teamName}
                </span>
                <span className="text-xs text-slate-400 font-semibold">{p.role}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white">{p.name}</h1>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">{p.bio}</p>
            </div>
          </div>
        </div>

        {/* Bio Metadata Grid (2-col on mobile, 4-col on desktop) */}
        <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2.5">
            <div className="text-slate-400 flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              Country & Age
            </div>
            <div className="font-bold text-white mt-0.5">
              {p.nationality} • {p.age} yrs
            </div>
          </div>
          <div className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2.5">
            <div className="text-slate-400 flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5 text-electric-400" />
              Batting Style
            </div>
            <div className="font-bold text-white mt-0.5">{p.battingStyle}</div>
          </div>
          <div className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2.5">
            <div className="text-slate-400 flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-emerald-400" />
              Bowling Style
            </div>
            <div className="font-bold text-white mt-0.5">{p.bowlingStyle}</div>
          </div>
          <div className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2.5">
            <div className="text-slate-400 flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-amber-400" />
              Debut & Jersey
            </div>
            <div className="font-bold text-white mt-0.5">
              Since {p.debutYear} • #{p.jerseyNumber}
            </div>
          </div>
        </div>
      </div>

      {/* Live Match Performances (if active in any current match) */}
      {p.livePerformances.length > 0 && (
        <div className="glass-card rounded-2xl p-5 space-y-3 border border-electric-500/30">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Radio className="h-4 w-4 text-electric-400 animate-pulse" />
            Live Match Contributions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {p.livePerformances.map((lp) => (
              <Link
                key={lp.matchId}
                to="/live"
                className="rounded-xl bg-navy-900/75 hover:bg-navy-900 border border-white/10 p-3.5 flex items-center justify-between gap-3 transition"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase text-electric-400">
                    {lp.format} • Live Match
                  </div>
                  <div className="text-sm font-bold text-white truncate">{lp.matchTitle}</div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div className="text-sm font-extrabold text-white">
                    {lp.runs} ({lp.balls}) {lp.out ? '' : '*'}
                  </div>
                  <div className="text-[11px] text-sky-400">
                    {lp.wickets} wkts ({lp.oversBowled} ov)
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Format Switcher + Key Milestones */}
      <div className="glass-card rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Award className="h-5 w-5 text-electric-400" />
            Stats Breakdown — {selectedFormat === 'ALL' ? 'All Formats' : selectedFormat}
          </h2>
          <div className="inline-flex rounded-xl bg-navy-900 p-1 border border-white/10">
            {FORMAT_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSelectedFormat(t.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  selectedFormat === t.key
                    ? 'bg-electric-500 text-navy-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl bg-navy-900/75 border border-white/10 p-3.5">
            <div className="text-[11px] font-sans text-slate-400">Total Runs (HS)</div>
            <div className="text-xl font-black text-white mt-1">
              {activeStats.runs}{' '}
              <span className="text-xs text-electric-400">
                (HS {activeStats.highestScore}
                {activeStats.highestNotOut ? '*' : ''})
              </span>
            </div>
          </div>
          <div className="rounded-xl bg-navy-900/75 border border-white/10 p-3.5">
            <div className="text-[11px] font-sans text-slate-400">Avg / Strike Rate</div>
            <div className="text-xl font-black text-white mt-1">
              {activeStats.battingAvg}{' '}
              <span className="text-xs text-slate-400">/ {activeStats.strikeRate}</span>
            </div>
          </div>
          <div className="rounded-xl bg-navy-900/75 border border-white/10 p-3.5">
            <div className="text-[11px] font-sans text-slate-400">Wickets (Best)</div>
            <div className="text-xl font-black text-sky-400 mt-1">
              {activeStats.wickets}{' '}
              <span className="text-xs text-slate-300">({activeStats.bestBowling})</span>
            </div>
          </div>
          <div className="rounded-xl bg-navy-900/75 border border-white/10 p-3.5">
            <div className="text-[11px] font-sans text-slate-400">50s / 100s / Catches</div>
            <div className="text-xl font-black text-white mt-1">
              {activeStats.fifties}/{activeStats.hundreds}{' '}
              <span className="text-xs text-emerald-400">({activeStats.catches} ct)</span>
            </div>
          </div>
        </div>
      </div>

      {/* All Formats Side-by-Side Career Batting Table */}
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-bold text-white">Career Batting Across All Formats</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="pb-2.5 font-medium">Format</th>
                <th className="pb-2.5 font-medium text-right">Mat</th>
                <th className="pb-2.5 font-medium text-right">Inns</th>
                <th className="pb-2.5 font-medium text-right">Runs</th>
                <th className="pb-2.5 font-medium text-right">HS</th>
                <th className="pb-2.5 font-medium text-right">Avg</th>
                <th className="pb-2.5 font-medium text-right">SR</th>
                <th className="pb-2.5 font-medium text-right">100s</th>
                <th className="pb-2.5 font-medium text-right">50s</th>
                <th className="pb-2.5 font-medium text-right">4s</th>
                <th className="pb-2.5 font-medium text-right">6s</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-mono">
              {FORMAT_TABS.map((t) => {
                const s = p.stats[t.key];
                return (
                  <tr
                    key={`bat-${t.key}`}
                    className={selectedFormat === t.key ? 'bg-white/[0.04]' : ''}
                  >
                    <td className="py-2.5 font-sans font-bold text-white">{t.label}</td>
                    <td className="py-2.5 text-right text-slate-300">{s.matches}</td>
                    <td className="py-2.5 text-right text-slate-300">{s.innings}</td>
                    <td className="py-2.5 text-right font-bold text-white">{s.runs}</td>
                    <td className="py-2.5 text-right text-electric-400">
                      {s.highestScore}
                      {s.highestNotOut ? '*' : ''}
                    </td>
                    <td className="py-2.5 text-right text-slate-200">{s.battingAvg}</td>
                    <td className="py-2.5 text-right text-slate-200">{s.strikeRate}</td>
                    <td className="py-2.5 text-right text-amber-400">{s.hundreds}</td>
                    <td className="py-2.5 text-right text-slate-200">{s.fifties}</td>
                    <td className="py-2.5 text-right text-slate-300">{s.fours}</td>
                    <td className="py-2.5 text-right text-slate-300">{s.sixes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* All Formats Side-by-Side Career Bowling & Fielding Table */}
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-bold text-white">Career Bowling & Fielding Across All Formats</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="pb-2.5 font-medium">Format</th>
                <th className="pb-2.5 font-medium text-right">Mat</th>
                <th className="pb-2.5 font-medium text-right">Overs</th>
                <th className="pb-2.5 font-medium text-right">Runs</th>
                <th className="pb-2.5 font-medium text-right">Wkts</th>
                <th className="pb-2.5 font-medium text-right">BBI</th>
                <th className="pb-2.5 font-medium text-right">Avg</th>
                <th className="pb-2.5 font-medium text-right">Econ</th>
                <th className="pb-2.5 font-medium text-right">3W</th>
                <th className="pb-2.5 font-medium text-right">5W</th>
                <th className="pb-2.5 font-medium text-right">Catches</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-mono">
              {FORMAT_TABS.map((t) => {
                const s = p.stats[t.key];
                return (
                  <tr
                    key={`bowl-${t.key}`}
                    className={selectedFormat === t.key ? 'bg-white/[0.04]' : ''}
                  >
                    <td className="py-2.5 font-sans font-bold text-white">{t.label}</td>
                    <td className="py-2.5 text-right text-slate-300">{s.matches}</td>
                    <td className="py-2.5 text-right text-slate-300">{s.overs}</td>
                    <td className="py-2.5 text-right text-slate-300">{s.runsConceded}</td>
                    <td className="py-2.5 text-right font-bold text-sky-400">{s.wickets}</td>
                    <td className="py-2.5 text-right text-emerald-400">{s.bestBowling}</td>
                    <td className="py-2.5 text-right text-slate-200">
                      {s.bowlingAvg > 0 ? s.bowlingAvg : '—'}
                    </td>
                    <td className="py-2.5 text-right text-slate-200">
                      {s.economy > 0 ? s.economy : '—'}
                    </td>
                    <td className="py-2.5 text-right text-slate-300">{s.threeWickets}</td>
                    <td className="py-2.5 text-right text-slate-300">{s.fiveWickets}</td>
                    <td className="py-2.5 text-right text-slate-200">{s.catches}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
