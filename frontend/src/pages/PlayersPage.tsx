import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Award, Flame, Search, Shield, Trophy, Users, Zap } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { FilterDropdown } from '../components/FilterDropdown';
import { FormatLeadersResponse, PlayerLeaderItem, PlayerProfile, StatsFormat } from '../types';

const FORMAT_TABS: Array<{ value: StatsFormat; label: string }> = [
  { value: 'ALL', label: 'All Formats' },
  { value: 'T20', label: 'T20' },
  { value: 'ODI', label: 'ODI' },
  { value: 'TEST', label: 'Test' },
];

export const PlayersPage: React.FC = () => {
  const [format, setFormat] = useState<StatsFormat>('ALL');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');

  const { data: playersData, isLoading: playersLoading } = useQuery({
    queryKey: ['players', format],
    queryFn: () =>
      apiRequest<{ format: StatsFormat; players: PlayerProfile[] }>(
        `/api/matches/players?format=${format}`
      ),
    refetchInterval: 15000,
  });

  const { data: leadersData, isLoading: leadersLoading } = useQuery({
    queryKey: ['players-leaders', format],
    queryFn: () =>
      apiRequest<FormatLeadersResponse>(`/api/matches/players/leaders?format=${format}`),
    refetchInterval: 15000,
  });

  const teamOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of playersData?.players || []) {
      map.set(p.teamShortName, `${p.teamShortName} — ${p.teamName}`);
    }
    return [
      { value: 'ALL', label: 'All Teams' },
      ...Array.from(map.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [playersData]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (playersData?.players || []).filter((p) => {
      const teamOk = teamFilter === 'ALL' || p.teamShortName === teamFilter;
      const searchOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.teamName.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q);
      return teamOk && searchOk;
    });
  }, [playersData, teamFilter, search]);

  const recordPanels: Array<{
    title: string;
    metricLabel: string;
    icon: React.FC<{ className?: string }>;
    accentClass: string;
    items: PlayerLeaderItem[];
  }> = [
    {
      title: 'Most Runs',
      metricLabel: 'Runs',
      icon: Trophy,
      accentClass: 'text-amber-400',
      items: leadersData?.mostRuns || [],
    },
    {
      title: 'Highest Individual Score',
      metricLabel: 'HS',
      icon: Flame,
      accentClass: 'text-electric-400',
      items: leadersData?.highestScore || [],
    },
    {
      title: 'Most Wickets',
      metricLabel: 'Wkts',
      icon: Zap,
      accentClass: 'text-sky-400',
      items: leadersData?.mostWickets || [],
    },
    {
      title: 'Best Bowling Figures',
      metricLabel: 'BBI',
      icon: Award,
      accentClass: 'text-emerald-400',
      items: leadersData?.bestBowling || [],
    },
    {
      title: 'Most Sixes',
      metricLabel: '6s',
      icon: Flame,
      accentClass: 'text-orange-400',
      items: leadersData?.mostSixes || [],
    },
    {
      title: 'Best Strike Rate',
      metricLabel: 'SR',
      icon: Zap,
      accentClass: 'text-cyan-400',
      items: leadersData?.bestStrikeRate || [],
    },
    {
      title: 'Best Economy',
      metricLabel: 'Econ',
      icon: Shield,
      accentClass: 'text-teal-400',
      items: leadersData?.bestEconomy || [],
    },
    {
      title: 'Most Centuries & Catches',
      metricLabel: '100s',
      icon: Users,
      accentClass: 'text-indigo-400',
      items: leadersData?.mostHundreds || [],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Format Tabs */}
      <div className="glass-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2.5">
            <Users className="h-6 w-6 text-electric-400" />
            Players & Format Records
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Career & live stats across All Formats, T20, ODI, and Test cricket. Click any player for their full profile.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl bg-navy-900/90 p-1 border border-white/10">
          {FORMAT_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFormat(tab.value)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                format === tab.value
                  ? 'bg-electric-500 text-navy-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Format Leaders Grid (2-column asymmetric/clean layout, no 3 equal cards) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">
            {format === 'ALL' ? 'All-Format' : format} Leaders & Records
          </h2>
          <span className="text-xs text-slate-400">
            Click a player to view full career stats
          </span>
        </div>

        {leadersLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="glass-card rounded-2xl h-52 bg-navy-800/60" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recordPanels.map((panel) => {
              const Icon = panel.icon;
              return (
                <div key={panel.title} className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Icon className={`h-4 w-4 ${panel.accentClass}`} />
                      {panel.title}
                    </h3>
                    <span className="text-[11px] font-mono uppercase text-slate-400">
                      {panel.metricLabel}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {panel.items.slice(0, 4).map((item, idx) => (
                      <Link
                        key={`${panel.title}-${item.name}`}
                        to={`/players/${encodeURIComponent(item.name)}`}
                        className="flex items-center justify-between gap-3 rounded-xl bg-navy-900/65 hover:bg-navy-900 border border-white/5 hover:border-electric-500/40 px-3 py-2 transition group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs font-bold text-slate-400 w-5">
                            #{idx + 1}
                          </span>
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.teamColor }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-white group-hover:text-electric-400 transition truncate">
                              {item.name}
                              <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                                ({item.teamShortName})
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {item.subLabel}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-sm sm:text-base font-extrabold text-white shrink-0">
                          {item.value}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Complete Player Directory & Stats Table */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-white">
            All Players ({filteredPlayers.length}) — {format === 'ALL' ? 'Combined Career' : format}
          </h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player or role..."
                className="rounded-xl bg-navy-900 border border-white/10 focus:border-electric-500/50 pl-9 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none w-48 sm:w-56"
              />
            </div>
            <FilterDropdown
              label="Team"
              value={teamFilter}
              onChange={setTeamFilter}
              accent="sky"
              options={teamOptions}
            />
          </div>
        </div>

        {playersLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 rounded bg-navy-800" />
            ))}
          </div>
        ) : filteredPlayers.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            No players matched your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="pb-2.5 font-medium">Player</th>
                  <th className="pb-2.5 font-medium">Team</th>
                  <th className="pb-2.5 font-medium text-right">Mat</th>
                  <th className="pb-2.5 font-medium text-right">Runs</th>
                  <th className="pb-2.5 font-medium text-right">HS</th>
                  <th className="pb-2.5 font-medium text-right">Avg</th>
                  <th className="pb-2.5 font-medium text-right">SR</th>
                  <th className="pb-2.5 font-medium text-right">50/100</th>
                  <th className="pb-2.5 font-medium text-right">Wkts</th>
                  <th className="pb-2.5 font-medium text-right">BBI</th>
                  <th className="pb-2.5 font-medium text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-mono">
                {filteredPlayers.map((p) => {
                  const s = p.stats[format];
                  return (
                    <tr key={p.name} className="hover:bg-white/[0.03] transition">
                      <td className="py-2.5 font-sans">
                        <Link
                          to={`/players/${encodeURIComponent(p.name)}`}
                          className="font-bold text-white hover:text-electric-400 transition block"
                        >
                          {p.name}
                        </Link>
                        <span className="text-[11px] text-slate-400">{p.role}</span>
                      </td>
                      <td className="py-2.5 font-sans">
                        <span
                          className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-bold border"
                          style={{
                            backgroundColor: `${p.teamColor}18`,
                            borderColor: `${p.teamColor}45`,
                            color: p.teamColor,
                          }}
                        >
                          {p.teamShortName}
                        </span>
                      </td>
                      <td className="py-2.5 text-right text-slate-300">{s.matches}</td>
                      <td className="py-2.5 text-right font-bold text-white">{s.runs}</td>
                      <td className="py-2.5 text-right text-slate-200">
                        {s.highestScore}
                        {s.highestNotOut ? '*' : ''}
                      </td>
                      <td className="py-2.5 text-right text-slate-300">{s.battingAvg}</td>
                      <td className="py-2.5 text-right text-slate-300">{s.strikeRate}</td>
                      <td className="py-2.5 text-right text-slate-300">
                        {s.fifties}/{s.hundreds}
                      </td>
                      <td className="py-2.5 text-right font-bold text-sky-400">{s.wickets}</td>
                      <td className="py-2.5 text-right text-slate-200">{s.bestBowling}</td>
                      <td className="py-2.5 text-right text-slate-300">
                        {s.economy > 0 ? s.economy : '—'}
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
