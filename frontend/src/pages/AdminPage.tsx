import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Trophy,
  Radio,
  Users,
  Shield,
  MessageSquare,
  Target,
  Bell,
  FileText,
  Settings,
  Layers,
  Mic,
  Plus,
  Trash2,
  RotateCcw,
  Copy,
  Pin,
  Edit3,
  AlertTriangle,
  Play,
  Pause,
  SkipForward,
  Undo2,
  Ban,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { filterAdminMatches } from '../lib/adminFilters';
import { useAppStore } from '../store/useAppStore';
import { MatchCategory, MatchData, MatchFormat } from '../types';

type AdminTab =
  | 'dashboard'
  | 'matches'
  | 'live'
  | 'teams'
  | 'series'
  | 'commentary'
  | 'chat'
  | 'predictions'
  | 'users'
  | 'notifications'
  | 'audit'
  | 'settings';

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'matches', label: 'Matches', icon: Trophy },
  { id: 'live', label: 'Live Scoring', icon: Radio },
  { id: 'teams', label: 'Teams & Players', icon: Users },
  { id: 'series', label: 'Series & Standings', icon: Layers },
  { id: 'commentary', label: 'Commentary', icon: Mic },
  { id: 'chat', label: 'Chat Moderation', icon: MessageSquare },
  { id: 'predictions', label: 'Predictions', icon: Target },
  { id: 'users', label: 'Users', icon: Shield },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'audit', label: 'Audit Log', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AdminPage: React.FC = () => {
  const user = useAppStore((s) => s.user);
  const addToast = useAppStore((s) => s.addToast);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    skipToast?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Filters & Selection
  const [matchFilterStatus, setMatchFilterStatus] = useState('all');
  const [matchFilterFormat, setMatchFilterFormat] = useState('all');
  const [matchSearch, setMatchSearch] = useState('');
  const [includeTrash, setIncludeTrash] = useState(false);
  const [selectedMatchId, setSelectedMatchId] = useState('demo');
  const [userSearch, setUserSearch] = useState('');

  // Add Match Form
  const [showAddMatch, setShowAddMatch] = useState(false);
  const [newMatch, setNewMatch] = useState({
    team1Name: '',
    team1Short: '',
    team1Color: '#EF4444',
    team2Name: '',
    team2Short: '',
    team2Color: '#3B82F6',
    format: 'T20' as MatchFormat,
    matchCategory: 'League' as MatchCategory,
    seriesName: '',
    venue: 'M. Chinnaswamy Stadium',
    city: 'Bengaluru',
    status: 'live' as 'upcoming' | 'live',
    tossWinner: '',
    tossDecision: 'bat' as 'bat' | 'bowl',
    umpires: '',
    matchReferee: '',
  });

  // Edit Match Modal
  const [editingMatch, setEditingMatch] = useState<MatchData | null>(null);
  const [editFields, setEditFields] = useState({
    venue: '',
    status: 'live',
    resultText: '',
    playerOfTheMatch: '',
    statusBanner: '',
  });

  // Live scoring inputs
  const [manualScore, setManualScore] = useState('');
  const [manualWickets, setManualWickets] = useState('');
  const [manualOvers, setManualOvers] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [bannerInput, setBannerInput] = useState('');
  const [strikerInput, setStrikerInput] = useState('');
  const [nonStrikerInput, setNonStrikerInput] = useState('');
  const [bowlerInput, setBowlerInput] = useState('');

  // Teams & Players forms
  const [teamForm, setTeamForm] = useState({ shortName: '', name: '', color: '#38BDF8', city: '' });
  const [playerForm, setPlayerForm] = useState({
    name: '',
    teamShortName: 'BLR',
    role: 'Batter',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm medium',
  });

  // Series & Standings forms
  const [seriesForm, setSeriesForm] = useState({
    seriesId: '',
    name: '',
    format: 'T20' as MatchFormat,
    matchCategory: 'League' as MatchCategory,
    status: 'Ongoing',
    seriesScore: '0-0',
    totalMatches: 3,
  });

  // Commentary edit
  const [editingBallId, setEditingBallId] = useState<string | null>(null);
  const [editingBallText, setEditingBallText] = useState('');

  // Notifications
  const [announceText, setAnnounceText] = useState('');

  // Settings
  const [settingsForm, setSettingsForm] = useState({
    simulatorIntervalMs: 3000,
    aiCommentaryEnabled: true,
    chatRateLimitMax: 5,
    blockedWordsText: '',
    maintenanceBanner: '',
  });

  const isAdmin = user?.role === 'admin';

  const { data: dashData, refetch: refetchDash } = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () =>
      apiRequest<{
        stats: {
          matches: { live: number; upcoming: number; completed: number; deleted: number; total: number };
          users: number;
          predictionsToday: number;
          chatMessages: number;
          simulatorRunning: boolean;
          simulatorIntervalMs: number;
          wsConnectedClients: number;
          featuredMatchId: string;
        };
        recentAuditLogs: Array<{
          _id: string;
          adminEmail: string;
          action: string;
          summary: string;
          timestamp: string;
        }>;
      }>('/api/admin/dashboard'),
    enabled: isAdmin,
    refetchInterval: 5000,
  });

  const { data: matchesData, refetch: refetchMatches } = useQuery({
    queryKey: ['admin', 'matches', includeTrash],
    queryFn: () =>
      apiRequest<{ matches: MatchData[] }>(
        `/api/admin/matches?status=all&format=all&includeDeleted=${includeTrash}`
      ),
    enabled: isAdmin,
  });

  const { data: teamsData, refetch: refetchTeams } = useQuery({
    queryKey: ['admin', 'teams'],
    queryFn: () =>
      apiRequest<{ teams: Array<{ shortName: string; name: string; color: string; players: string[]; source: string }> }>(
        '/api/admin/teams'
      ),
    enabled: isAdmin && activeTab === 'teams',
  });

  const { data: playersData, refetch: refetchPlayers } = useQuery({
    queryKey: ['admin', 'players'],
    queryFn: () =>
      apiRequest<{
        players: Array<{ name: string; teamShortName: string; role: string; battingStyle: string; bowlingStyle: string }>;
      }>('/api/admin/players'),
    enabled: isAdmin && activeTab === 'teams',
  });

  const { data: seriesData, refetch: refetchSeries } = useQuery({
    queryKey: ['admin', 'series'],
    queryFn: () =>
      apiRequest<{
        series: Array<{ seriesId: string; name: string; format: string; status: string; seriesScore: string }>;
        standings: Record<MatchFormat, Array<{ shortName: string; team: string; played: number; won: number; lost: number; points: number; nrr: string }>>;
      }>('/api/admin/series'),
    enabled: isAdmin && activeTab === 'series',
  });

  const { data: commentaryData, refetch: refetchCommentary } = useQuery({
    queryKey: ['admin', 'commentary', selectedMatchId],
    queryFn: () =>
      apiRequest<{
        balls: Array<{ _id: string; seq: number; over: number; ball: number; batsman: string; bowler: string; runs: number; commentary: string }>;
      }>(`/api/admin/matches/${selectedMatchId}/commentary`),
    enabled: isAdmin && activeTab === 'commentary',
  });

  const { data: chatData, refetch: refetchChat } = useQuery({
    queryKey: ['admin', 'chat', selectedMatchId],
    queryFn: () =>
      apiRequest<{
        messages: Array<{ _id: string; userId: string; userName: string; matchId: string; text: string; timestamp: string }>;
      }>(`/api/admin/chat?matchId=${selectedMatchId}`),
    enabled: isAdmin && activeTab === 'chat',
  });

  const { data: predData, refetch: refetchPred } = useQuery({
    queryKey: ['admin', 'predictions', selectedMatchId],
    queryFn: () =>
      apiRequest<{
        predictions: Array<{
          _id: string;
          innings: number;
          over: number;
          bucket: string;
          actualRuns: number | null;
          points: number;
          status: string;
          userId?: { name?: string; email?: string };
        }>;
      }>(`/api/admin/predictions?matchId=${selectedMatchId}`),
    enabled: isAdmin && activeTab === 'predictions',
  });

  const { data: usersData, refetch: refetchUsers } = useQuery({
    queryKey: ['admin', 'users', userSearch],
    queryFn: () =>
      apiRequest<{
        users: Array<{ _id: string; name: string; email: string; role: 'fan' | 'admin'; disabled?: boolean; chatMutedUntil?: string | null }>;
      }>(`/api/admin/users?q=${encodeURIComponent(userSearch)}`),
    enabled: isAdmin && activeTab === 'users',
  });

  const { data: auditData } = useQuery({
    queryKey: ['admin', 'audit'],
    queryFn: () =>
      apiRequest<{
        logs: Array<{ _id: string; adminEmail: string; action: string; targetType: string; targetId: string; summary: string; timestamp: string }>;
      }>('/api/admin/audit-logs'),
    enabled: isAdmin && activeTab === 'audit',
  });

  useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: async () => {
      const res = await apiRequest<{
        settings: {
          simulatorIntervalMs: number;
          aiCommentaryEnabled: boolean;
          chatRateLimitMax: number;
          blockedWords: string[];
          maintenanceBanner: string;
        };
      }>('/api/admin/settings');
      setSettingsForm({
        simulatorIntervalMs: res.settings.simulatorIntervalMs,
        aiCommentaryEnabled: res.settings.aiCommentaryEnabled,
        chatRateLimitMax: res.settings.chatRateLimitMax,
        blockedWordsText: (res.settings.blockedWords || []).join(', '),
        maintenanceBanner: res.settings.maintenanceBanner || '',
      });
      return res;
    },
    enabled: isAdmin && (activeTab === 'settings' || activeTab === 'chat'),
  });

  if (!isAdmin) {
    return (
      <div className="glass-card rounded-2xl p-8 max-w-md mx-auto text-center space-y-3 my-8">
        <Shield className="h-10 w-10 text-rose-400 mx-auto" />
        <h1 className="text-xl font-extrabold text-white">Admin Access Required</h1>
        <p className="text-sm text-slate-400">
          This dashboard is restricted to Match Admin accounts (`403` enforced server-side).
        </p>
        <Link
          to={user ? '/' : '/auth'}
          className="inline-flex items-center justify-center rounded-xl bg-electric-500 text-navy-950 font-bold text-sm px-5 py-2.5"
        >
          {user ? 'Back to Home' : 'Sign In as Admin'}
        </Link>
      </div>
    );
  }

  const rawMatchesList = matchesData?.matches || [];
  const allMatchesList = filterAdminMatches(rawMatchesList, {
    search: matchSearch,
    status: matchFilterStatus,
    format: matchFilterFormat,
    includeTrash,
  });
  const activeMatch = rawMatchesList.find((m) => m.matchId === selectedMatchId) || rawMatchesList[0];

  const removeFromMatchesCache = (targetMatchId: string) => {
    queryClient.setQueriesData<{ matches: MatchData[] }>(
      { queryKey: ['admin', 'matches'] },
      (old) =>
        old
          ? { matches: old.matches.filter((item) => item.matchId !== targetMatchId) }
          : old
    );
  };

  const runOptimisticMatchMutation = async (
    targetMatchId: string,
    apiFn: () => Promise<unknown>,
    successMsg: string
  ) => {
    const snapshots = queryClient.getQueriesData<{ matches: MatchData[] }>({
      queryKey: ['admin', 'matches'],
    });
    removeFromMatchesCache(targetMatchId);
    try {
      await apiFn();
      addToast('success', successMsg);
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    } catch (err) {
      for (const [key, data] of snapshots) {
        queryClient.setQueryData(key, data);
      }
      addToast('error', err instanceof Error ? err.message : 'Action failed');
    }
  };

  const runAction = async (fn: () => Promise<void>, successMsg: string) => {
    try {
      await fn();
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
      addToast('success', successMsg);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Action failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2.5">
            <Shield className="h-6 w-6 text-electric-400" />
            Match Centre Admin CMS
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Full live scoring, match management, moderation, and audit controls
          </p>
        </div>
        <span className="rounded-full bg-electric-500/15 border border-electric-500/30 px-3 py-1 text-xs font-bold text-electric-400">
          Signed in: {user.email}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Admin Sidebar */}
        <aside className="lg:col-span-3 glass-card rounded-2xl p-3 h-fit space-y-1">
          {ADMIN_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold transition text-left ${
                activeTab === id
                  ? 'bg-electric-500/20 text-electric-400 border border-electric-500/30'
                  : 'text-slate-300 hover:bg-white/5 border border-transparent'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </aside>

        {/* Admin Content Area */}
        <div className="lg:col-span-9 space-y-5">
          {/* 1. DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Live Matches', value: dashData?.stats.matches.live ?? 0 },
                  { label: 'Upcoming / Done', value: `${dashData?.stats.matches.upcoming ?? 0} / ${dashData?.stats.matches.completed ?? 0}` },
                  { label: 'Total Users', value: dashData?.stats.users ?? 0 },
                  { label: 'Predictions Today', value: dashData?.stats.predictionsToday ?? 0 },
                  { label: 'Chat Messages', value: dashData?.stats.chatMessages ?? 0 },
                  { label: 'WS Clients', value: dashData?.stats.wsConnectedClients ?? 0 },
                  { label: 'Simulator', value: dashData?.stats.simulatorRunning ? `${dashData?.stats.simulatorIntervalMs}ms` : 'Paused' },
                  { label: 'Trash Matches', value: dashData?.stats.matches.deleted ?? 0 },
                ].map((c) => (
                  <div key={c.label} className="glass-card rounded-2xl p-4">
                    <div className="text-[11px] uppercase font-bold text-slate-400">{c.label}</div>
                    <div className="mt-1 text-xl font-extrabold font-mono text-white">{c.value}</div>
                  </div>
                ))}
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Recent Admin Actions</h2>
                  <button
                    type="button"
                    onClick={() => void refetchDash()}
                    className="text-xs text-electric-400 hover:underline"
                  >
                    Refresh
                  </button>
                </div>
                <div className="space-y-2">
                  {(dashData?.recentAuditLogs || []).map((log) => (
                    <div
                      key={log._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-navy-900/70 border border-white/5 px-3.5 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-electric-400 mr-2">{log.action}</span>
                        <span className="text-slate-200">{log.summary}</span>
                      </div>
                      <span className="text-slate-500 font-mono">
                        {log.adminEmail} • {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                  {(!dashData?.recentAuditLogs || dashData.recentAuditLogs.length === 0) && (
                    <p className="text-xs text-slate-400">No admin actions logged yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. MATCHES MANAGEMENT */}
          {activeTab === 'matches' && (
            <div className="space-y-4">
              <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={matchSearch}
                    onChange={(e) => setMatchSearch(e.target.value)}
                    placeholder="Search title, ID, venue..."
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-1.5 text-xs text-white"
                  />
                  <select
                    value={matchFilterStatus}
                    onChange={(e) => setMatchFilterStatus(e.target.value)}
                    className="rounded-xl bg-navy-900 border border-white/10 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="all">All Status</option>
                    <option value="live">Live</option>
                    <option value="upcoming">Upcoming</option>
                    <option value="innings_break">Innings Break</option>
                    <option value="completed">Completed</option>
                    <option value="abandoned">Abandoned</option>
                  </select>
                  <select
                    value={matchFilterFormat}
                    onChange={(e) => setMatchFilterFormat(e.target.value)}
                    className="rounded-xl bg-navy-900 border border-white/10 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="all">All Formats</option>
                    <option value="T20">T20</option>
                    <option value="ODI">ODI</option>
                    <option value="TEST">TEST</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setIncludeTrash((v) => !v)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      includeTrash
                        ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                        : 'bg-navy-900 border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {includeTrash ? 'Viewing Trash' : 'Trash'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddMatch((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-electric-500 text-navy-950 font-bold text-xs px-3.5 py-2"
                >
                  <Plus className="h-4 w-4" />
                  Add Match
                </button>
              </div>

              {showAddMatch && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      const createdRes = await apiRequest<{ match: MatchData }>('/api/admin/matches', {
                        method: 'POST',
                        body: JSON.stringify({
                          ...newMatch,
                          umpires: newMatch.umpires
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        }),
                      });
                      setShowAddMatch(false);
                      if (createdRes?.match) {
                        queryClient.setQueryData<{ matches: MatchData[] }>(
                          ['admin', 'matches', false],
                          (old) =>
                            old
                              ? { matches: [createdRes.match, ...old.matches] }
                              : { matches: [createdRes.match] }
                        );
                      }
                      void refetchMatches();
                    }, 'Match created and broadcast live!');
                  }}
                  className="glass-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
                >
                  <input
                    required
                    placeholder="Team 1 Name (e.g. Chennai Super Kings)"
                    value={newMatch.team1Name}
                    onChange={(e) => setNewMatch({ ...newMatch, team1Name: e.target.value })}
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  />
                  <input
                    required
                    placeholder="Team 1 Short (e.g. CHE)"
                    value={newMatch.team1Short}
                    onChange={(e) => setNewMatch({ ...newMatch, team1Short: e.target.value })}
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  />
                  <input
                    required
                    placeholder="Team 2 Name (e.g. Rajasthan Royals)"
                    value={newMatch.team2Name}
                    onChange={(e) => setNewMatch({ ...newMatch, team2Name: e.target.value })}
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  />
                  <input
                    required
                    placeholder="Team 2 Short (e.g. RAJ)"
                    value={newMatch.team2Short}
                    onChange={(e) => setNewMatch({ ...newMatch, team2Short: e.target.value })}
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  />
                  <select
                    value={newMatch.format}
                    onChange={(e) => setNewMatch({ ...newMatch, format: e.target.value as MatchFormat })}
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  >
                    <option value="T20">T20</option>
                    <option value="ODI">ODI</option>
                    <option value="TEST">TEST</option>
                  </select>
                  <select
                    value={newMatch.matchCategory}
                    onChange={(e) =>
                      setNewMatch({ ...newMatch, matchCategory: e.target.value as MatchCategory })
                    }
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  >
                    <option value="League">League</option>
                    <option value="International">International</option>
                    <option value="Domestic">Domestic</option>
                    <option value="Women">Women</option>
                  </select>
                  <input
                    placeholder="Venue"
                    value={newMatch.venue}
                    onChange={(e) => setNewMatch({ ...newMatch, venue: e.target.value })}
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  />
                  <input
                    placeholder="City"
                    value={newMatch.city}
                    onChange={(e) => setNewMatch({ ...newMatch, city: e.target.value })}
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  />
                  <input
                    placeholder="Series / Tournament"
                    value={newMatch.seriesName}
                    onChange={(e) => setNewMatch({ ...newMatch, seriesName: e.target.value })}
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  />
                  <input
                    placeholder="Umpires (comma-separated)"
                    value={newMatch.umpires}
                    onChange={(e) => setNewMatch({ ...newMatch, umpires: e.target.value })}
                    className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  />
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddMatch(false)}
                      className="rounded-xl border border-white/10 px-4 py-2 text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-electric-500 text-navy-950 font-bold px-4 py-2"
                    >
                      Create Match
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2.5">
                {allMatchesList.map((m) => (
                  <div
                    key={m.matchId}
                    className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-electric-400">{m.matchId}</span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {m.format || 'T20'}
                        </span>
                        <span className="text-[11px] text-slate-400 uppercase">{m.status}</span>
                        {m.featured && (
                          <span className="rounded bg-amber-500/20 text-amber-300 px-1.5 py-0.5 text-[10px] font-bold">
                            HERO PINNED
                          </span>
                        )}
                        {m.isDeleted && (
                          <span className="rounded bg-rose-500/20 text-rose-300 px-1.5 py-0.5 text-[10px] font-bold">
                            TRASH
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5">{m.title}</div>
                      <div className="text-xs text-slate-400">
                        Score: {m.currentScore}/{m.currentWickets} • {m.venue}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMatch(m);
                          setEditFields({
                            venue: m.venue || '',
                            status: m.status,
                            resultText: m.resultText || '',
                            playerOfTheMatch: m.playerOfTheMatch || '',
                            statusBanner: m.statusBanner || '',
                          });
                        }}
                        className="rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-2 text-xs text-slate-200"
                        title="Edit Match"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(async () => {
                            await apiRequest(`/api/admin/matches/${m.matchId}/feature`, { method: 'POST' });
                            void refetchMatches();
                          }, 'Match pinned to hero!')
                        }
                        className="rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-2 text-xs text-amber-300"
                        title="Pin to Homepage Hero"
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(async () => {
                            await apiRequest(`/api/admin/matches/${m.matchId}/duplicate`, { method: 'POST' });
                            void refetchMatches();
                          }, 'Match duplicated!')
                        }
                        className="rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-2 text-xs text-sky-300"
                        title="Duplicate Match"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {m.isDeleted ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void runOptimisticMatchMutation(
                                m.matchId,
                                () => apiRequest(`/api/admin/matches/${m.matchId}/restore`, { method: 'POST' }),
                                'Match restored!'
                              )
                            }
                            className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1"
                            title="Restore Match"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Restore
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDialog({
                                title: 'Delete Permanently',
                                message: `Permanently delete "${m.title}" (${m.matchId})? This cannot be undone.`,
                                skipToast: true,
                                onConfirm: () =>
                                  runOptimisticMatchMutation(
                                    m.matchId,
                                    () =>
                                      apiRequest(`/api/admin/matches/${m.matchId}/permanent`, {
                                        method: 'DELETE',
                                      }),
                                    'Match permanently deleted!'
                                  ),
                              })
                            }
                            className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 inline-flex items-center gap-1"
                            title="Delete Permanently"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Purge
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (m.matchId === 'demo') {
                              addToast('error', 'The permanent live demo match cannot be deleted.');
                              return;
                            }
                            setConfirmDialog({
                              title: 'Soft-Delete Match',
                              message: `Move "${m.title}" (${m.matchId}) to trash? Fans will no longer see it.`,
                              skipToast: true,
                              onConfirm: () =>
                                runOptimisticMatchMutation(
                                  m.matchId,
                                  () => apiRequest(`/api/admin/matches/${m.matchId}`, { method: 'DELETE' }),
                                  'Match deleted!'
                                ),
                            });
                          }}
                          className={`rounded-lg border p-2 text-xs ${
                            m.matchId === 'demo'
                              ? 'border-white/5 bg-white/5 text-slate-600 cursor-not-allowed'
                              : 'border-rose-500/30 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300'
                          }`}
                          title={m.matchId === 'demo' ? 'Protected demo match' : 'Delete Match'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {allMatchesList.length === 0 && (
                  <div className="glass-card rounded-2xl p-6 text-center text-xs text-slate-400">
                    {includeTrash ? 'Trash is empty.' : 'No matches found.'}
                  </div>
                )}
              </div>

              {editingMatch && (
                <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                  <div className="glass-card rounded-2xl p-6 max-w-md w-full space-y-3 text-xs">
                    <h3 className="text-base font-bold text-white">Edit {editingMatch.title}</h3>
                    <input
                      value={editFields.venue}
                      onChange={(e) => setEditFields({ ...editFields, venue: e.target.value })}
                      placeholder="Venue"
                      className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                    />
                    <select
                      value={editFields.status}
                      onChange={(e) => setEditFields({ ...editFields, status: e.target.value })}
                      className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                    >
                      <option value="upcoming">upcoming</option>
                      <option value="live">live</option>
                      <option value="innings_break">innings_break</option>
                      <option value="completed">completed</option>
                      <option value="abandoned">abandoned</option>
                    </select>
                    <input
                      value={editFields.resultText}
                      onChange={(e) => setEditFields({ ...editFields, resultText: e.target.value })}
                      placeholder="Result text"
                      className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                    />
                    <input
                      value={editFields.playerOfTheMatch}
                      onChange={(e) => setEditFields({ ...editFields, playerOfTheMatch: e.target.value })}
                      placeholder="Player of the Match"
                      className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                    />
                    <input
                      value={editFields.statusBanner}
                      onChange={(e) => setEditFields({ ...editFields, statusBanner: e.target.value })}
                      placeholder="Rain delay / Innings break banner"
                      className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                    />
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingMatch(null)}
                        className="rounded-xl border border-white/10 px-4 py-2 text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(async () => {
                            await apiRequest(`/api/admin/matches/${editingMatch.matchId}`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                ...editFields,
                                resultText: editFields.resultText || null,
                                statusBanner: editFields.statusBanner || null,
                              }),
                            });
                            setEditingMatch(null);
                            void refetchMatches();
                          }, 'Match updated!')
                        }
                        className="rounded-xl bg-electric-500 text-navy-950 font-bold px-4 py-2"
                      >
                        Save Changes
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. LIVE SCORING CONTROL */}
          {activeTab === 'live' && (
            <div className="space-y-4">
              <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <select
                  value={selectedMatchId}
                  onChange={(e) => setSelectedMatchId(e.target.value)}
                  className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-xs text-white"
                >
                  {allMatchesList.map((m) => (
                    <option key={m.matchId} value={m.matchId}>
                      {m.title} ({m.matchId})
                    </option>
                  ))}
                </select>
                {activeMatch && (
                  <div className="text-sm font-mono font-bold text-electric-400">
                    {activeMatch.currentScore}/{activeMatch.currentWickets} • Inn {activeMatch.innings} ({activeMatch.status})
                  </div>
                )}
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/api/admin/matches/${selectedMatchId}/control`, { method: 'POST', body: JSON.stringify({ action: 'start_simulator' }) }),
                        'Simulator started'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-bold px-3 py-2"
                  >
                    <Play className="h-3.5 w-3.5" /> Start/Resume
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/api/admin/matches/${selectedMatchId}/control`, { method: 'POST', body: JSON.stringify({ action: 'pause' }) }),
                        'Match paused'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold px-3 py-2"
                  >
                    <Pause className="h-3.5 w-3.5" /> Pause
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/api/admin/matches/${selectedMatchId}/control`, { method: 'POST', body: JSON.stringify({ action: 'next_ball' }) }),
                        'Delivered next ball'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500/20 border border-sky-500/30 text-sky-300 text-xs font-bold px-3 py-2"
                  >
                    <SkipForward className="h-3.5 w-3.5" /> Next Ball
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/api/admin/matches/${selectedMatchId}/control`, { method: 'POST', body: JSON.stringify({ action: 'undo_last_ball' }) }),
                        'Last ball undone'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-bold px-3 py-2"
                  >
                    <Undo2 className="h-3.5 w-3.5" /> Undo Last Ball
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDialog({
                        title: 'Reset Match Cycle',
                        message: `Reset ${selectedMatchId} to 0/0?`,
                        onConfirm: () =>
                          apiRequest(`/api/admin/matches/${selectedMatchId}/control`, {
                            method: 'POST',
                            body: JSON.stringify({ action: 'reset' }),
                          }),
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-bold px-3 py-2"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Cycle
                  </button>
                </div>

                <div>
                  <div className="text-xs font-bold text-slate-300 mb-2">Force Ball Outcome</div>
                  <div className="flex flex-wrap gap-2">
                    {(['0', '1', '2', '3', '4', '6', 'wicket', 'wide', 'no_ball'] as const).map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/api/admin/matches/${selectedMatchId}/control`, {
                                method: 'POST',
                                body: JSON.stringify({ action: 'force_outcome', outcome: o }),
                              }),
                            `Forced outcome: ${o}`
                          )
                        }
                        className="rounded-lg bg-navy-900 border border-white/15 hover:border-electric-500/50 px-3 py-1.5 text-xs font-mono font-bold text-white uppercase"
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
                  <div className="space-y-2">
                    <div className="font-bold text-slate-300">Manual Score Edit</div>
                    <div className="grid grid-cols-3 gap-2">
                      <input type="number" placeholder="Runs" value={manualScore} onChange={(e) => setManualScore(e.target.value)} className="rounded-lg bg-navy-900 border border-white/10 px-2.5 py-1.5 text-white" />
                      <input type="number" placeholder="Wkts" value={manualWickets} onChange={(e) => setManualWickets(e.target.value)} className="rounded-lg bg-navy-900 border border-white/10 px-2.5 py-1.5 text-white" />
                      <input type="number" step="0.1" placeholder="Overs" value={manualOvers} onChange={(e) => setManualOvers(e.target.value)} className="rounded-lg bg-navy-900 border border-white/10 px-2.5 py-1.5 text-white" />
                    </div>
                    <input placeholder="Reason for audit log" value={manualReason} onChange={(e) => setManualReason(e.target.value)} className="w-full rounded-lg bg-navy-900 border border-white/10 px-2.5 py-1.5 text-white" />
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/api/admin/matches/${selectedMatchId}/control`, {
                              method: 'POST',
                              body: JSON.stringify({
                                action: 'edit_score',
                                score: manualScore ? Number(manualScore) : undefined,
                                wickets: manualWickets ? Number(manualWickets) : undefined,
                                overs: manualOvers ? Number(manualOvers) : undefined,
                                reason: manualReason || 'Manual admin adjustment',
                              }),
                            }),
                          'Score updated manually'
                        )
                      }
                      className="rounded-xl bg-electric-500 text-navy-950 font-bold px-3.5 py-1.5"
                    >
                      Apply Score
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="font-bold text-slate-300">Target (DLS) & Status Banner</div>
                    <div className="flex gap-2">
                      <input type="number" placeholder="Revised Target" value={targetInput} onChange={(e) => setTargetInput(e.target.value)} className="flex-1 rounded-lg bg-navy-900 border border-white/10 px-2.5 py-1.5 text-white" />
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/api/admin/matches/${selectedMatchId}/control`, {
                                method: 'POST',
                                body: JSON.stringify({ action: 'set_target', target: targetInput ? Number(targetInput) : null }),
                              }),
                            'Target updated'
                          )
                        }
                        className="rounded-lg bg-sky-500 text-navy-950 font-bold px-3 py-1.5"
                      >
                        Set Target
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input placeholder="Rain delay / Break banner" value={bannerInput} onChange={(e) => setBannerInput(e.target.value)} className="flex-1 rounded-lg bg-navy-900 border border-white/10 px-2.5 py-1.5 text-white" />
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/api/admin/matches/${selectedMatchId}/control`, {
                                method: 'POST',
                                body: JSON.stringify({ action: 'set_banner', statusBanner: bannerInput || null }),
                              }),
                            'Status banner updated'
                          )
                        }
                        className="rounded-lg bg-amber-500 text-navy-950 font-bold px-3 py-1.5"
                      >
                        Set Banner
                      </button>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input placeholder="Striker" value={strikerInput} onChange={(e) => setStrikerInput(e.target.value)} className="flex-1 rounded-lg bg-navy-900 border border-white/10 px-2 py-1 text-white" />
                      <input placeholder="Non-striker" value={nonStrikerInput} onChange={(e) => setNonStrikerInput(e.target.value)} className="flex-1 rounded-lg bg-navy-900 border border-white/10 px-2 py-1 text-white" />
                      <input placeholder="Bowler" value={bowlerInput} onChange={(e) => setBowlerInput(e.target.value)} className="flex-1 rounded-lg bg-navy-900 border border-white/10 px-2 py-1 text-white" />
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/api/admin/matches/${selectedMatchId}/control`, {
                                method: 'POST',
                                body: JSON.stringify({
                                  action: 'change_players',
                                  striker: strikerInput || undefined,
                                  nonStriker: nonStrikerInput || undefined,
                                  bowler: bowlerInput || undefined,
                                }),
                              }),
                            'Active players updated'
                          )
                        }
                        className="rounded-lg bg-white/15 text-white font-bold px-2.5 py-1"
                      >
                        Swap
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 4. TEAMS & PLAYERS */}
          {activeTab === 'teams' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      await apiRequest('/api/admin/teams', { method: 'POST', body: JSON.stringify(teamForm) });
                      setTeamForm({ shortName: '', name: '', color: '#38BDF8', city: '' });
                      void refetchTeams();
                    }, 'Team saved');
                  }}
                  className="glass-card rounded-2xl p-4 space-y-2.5"
                >
                  <div className="text-sm font-bold text-white">Add / Update Team</div>
                  <input required placeholder="Short Code (e.g. GUJ)" value={teamForm.shortName} onChange={(e) => setTeamForm({ ...teamForm, shortName: e.target.value })} className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
                  <input required placeholder="Team Name" value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
                  <div className="flex gap-2">
                    <input type="color" value={teamForm.color} onChange={(e) => setTeamForm({ ...teamForm, color: e.target.value })} className="h-9 w-14 rounded bg-navy-900 border border-white/10" />
                    <input placeholder="Home City" value={teamForm.city} onChange={(e) => setTeamForm({ ...teamForm, city: e.target.value })} className="flex-1 rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
                  </div>
                  <button type="submit" className="rounded-xl bg-electric-500 text-navy-950 font-bold px-4 py-2">Save Team</button>
                </form>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      await apiRequest('/api/admin/players', { method: 'POST', body: JSON.stringify(playerForm) });
                      setPlayerForm({ ...playerForm, name: '' });
                      void refetchPlayers();
                    }, 'Player saved');
                  }}
                  className="glass-card rounded-2xl p-4 space-y-2.5"
                >
                  <div className="text-sm font-bold text-white">Add / Update Player</div>
                  <input required placeholder="Player Name" value={playerForm.name} onChange={(e) => setPlayerForm({ ...playerForm, name: e.target.value })} className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
                  <div className="grid grid-cols-2 gap-2">
                    <input required placeholder="Team Code" value={playerForm.teamShortName} onChange={(e) => setPlayerForm({ ...playerForm, teamShortName: e.target.value })} className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
                    <input required placeholder="Role" value={playerForm.role} onChange={(e) => setPlayerForm({ ...playerForm, role: e.target.value })} className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
                  </div>
                  <button type="submit" className="rounded-xl bg-sky-500 text-navy-950 font-bold px-4 py-2">Save Player</button>
                </form>
              </div>

              <div className="glass-card rounded-2xl p-4 space-y-2">
                <div className="text-sm font-bold text-white">Teams ({teamsData?.teams.length ?? 0}) & Custom Players ({playersData?.players.length ?? 0})</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(teamsData?.teams || []).map((t) => (
                    <div key={t.shortName} className="rounded-xl bg-navy-900/70 border border-white/10 p-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-bold mr-1.5" style={{ color: t.color }}>{t.shortName}</span>
                        <span className="text-slate-200">{t.name}</span>
                      </div>
                      {t.source === 'admin' && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(async () => {
                              await apiRequest(`/api/admin/teams/${t.shortName}`, { method: 'DELETE' });
                              void refetchTeams();
                            }, 'Custom team deleted')
                          }
                          className="text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. SERIES & STANDINGS */}
          {activeTab === 'series' && (
            <div className="space-y-4 text-xs">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest('/api/admin/series', { method: 'POST', body: JSON.stringify(seriesForm) });
                    setSeriesForm({ ...seriesForm, seriesId: '', name: '' });
                    void refetchSeries();
                  }, 'Series saved');
                }}
                className="glass-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5"
              >
                <input required placeholder="Series ID (e.g. bgt-2026)" value={seriesForm.seriesId} onChange={(e) => setSeriesForm({ ...seriesForm, seriesId: e.target.value })} className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
                <input required placeholder="Series Name" value={seriesForm.name} onChange={(e) => setSeriesForm({ ...seriesForm, name: e.target.value })} className="rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
                <button type="submit" className="rounded-xl bg-electric-500 text-navy-950 font-bold px-4 py-2">Save Series</button>
              </form>

              <div className="glass-card rounded-2xl p-4 space-y-2">
                <div className="text-sm font-bold text-white">Active Series ({seriesData?.series.length ?? 0})</div>
                {(seriesData?.series || []).map((s) => (
                  <div key={s.seriesId} className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2 flex justify-between">
                    <span className="font-semibold text-white">{s.name} ({s.format})</span>
                    <span className="text-electric-400 font-mono">{s.seriesScore} • {s.status}</span>
                  </div>
                ))}
              </div>

              <div className="glass-card rounded-2xl p-4 space-y-2">
                <div className="text-sm font-bold text-white">T20 Points Table (Auto-calculated + Overrides)</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="pb-2">Team</th>
                        <th className="pb-2 text-right">P</th>
                        <th className="pb-2 text-right">W</th>
                        <th className="pb-2 text-right">L</th>
                        <th className="pb-2 text-right">Pts</th>
                        <th className="pb-2 text-right">NRR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {(seriesData?.standings?.T20 || []).slice(0, 8).map((row) => (
                        <tr key={row.shortName} className="text-slate-200">
                          <td className="py-1.5 font-semibold">{row.team}</td>
                          <td className="py-1.5 text-right font-mono">{row.played}</td>
                          <td className="py-1.5 text-right font-mono">{row.won}</td>
                          <td className="py-1.5 text-right font-mono">{row.lost}</td>
                          <td className="py-1.5 text-right font-mono font-bold text-electric-400">{row.points}</td>
                          <td className="py-1.5 text-right font-mono text-slate-400">{row.nrr}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 6. COMMENTARY MANAGEMENT */}
          {activeTab === 'commentary' && (
            <div className="glass-card rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Ball-by-Ball Commentary ({selectedMatchId})</h2>
                <select value={selectedMatchId} onChange={(e) => setSelectedMatchId(e.target.value)} className="rounded-xl bg-navy-900 border border-white/10 px-2.5 py-1.5 text-white">
                  {allMatchesList.map((m) => (
                    <option key={m.matchId} value={m.matchId}>{m.title}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {(commentaryData?.balls || []).map((b) => (
                  <div key={b._id} className="rounded-xl bg-navy-900/70 border border-white/5 p-3 space-y-1.5">
                    <div className="flex justify-between text-slate-400 font-mono">
                      <span>{b.over}.{b.ball} • {b.bowler} to {b.batsman} ({b.runs}r)</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBallId(b._id);
                          setEditingBallText(b.commentary);
                        }}
                        className="text-electric-400 hover:underline"
                      >
                        Edit
                      </button>
                    </div>
                    {editingBallId === b._id ? (
                      <div className="flex gap-2">
                        <input value={editingBallText} onChange={(e) => setEditingBallText(e.target.value)} className="flex-1 rounded-lg bg-navy-950 border border-white/15 px-2.5 py-1.5 text-white" />
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(async () => {
                              await apiRequest(`/api/admin/balls/${b._id}`, { method: 'PATCH', body: JSON.stringify({ commentary: editingBallText }) });
                              setEditingBallId(null);
                              void refetchCommentary();
                            }, 'Commentary updated live')
                          }
                          className="rounded-lg bg-electric-500 text-navy-950 font-bold px-3 py-1"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <p className="text-slate-200">{b.commentary}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7. CHAT MODERATION */}
          {activeTab === 'chat' && (
            <div className="glass-card rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">Fan Chat Moderation</h2>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmDialog({
                      title: 'Clear Match Chat',
                      message: `Delete ALL chat messages for ${selectedMatchId}?`,
                      onConfirm: async () => {
                        await apiRequest(`/api/admin/matches/${selectedMatchId}/chat`, { method: 'DELETE' });
                        void refetchChat();
                      },
                    })
                  }
                  className="rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 font-bold px-3 py-1.5"
                >
                  Clear Match Chat
                </button>
              </div>
              <div className="space-y-2 max-h-[380px] overflow-y-auto">
                {(chatData?.messages || []).map((msg) => (
                  <div key={msg._id} className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-electric-400 mr-2">{msg.userName}</span>
                      <span className="text-slate-200">{msg.text}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            () => apiRequest(`/api/admin/users/${msg.userId}/mute`, { method: 'POST', body: JSON.stringify({ minutes: 30 }) }),
                            `Muted ${msg.userName} for 30m`
                          )
                        }
                        className="rounded-lg border border-amber-500/30 px-2 py-1 text-amber-300"
                        title="Mute 30m"
                      >
                        <Ban className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDialog({
                            title: 'Delete Message',
                            message: `Delete message from ${msg.userName}?`,
                            onConfirm: async () => {
                              await apiRequest(`/api/admin/chat/${msg._id}`, { method: 'DELETE' });
                              void refetchChat();
                            },
                          })
                        }
                        className="rounded-lg border border-rose-500/30 px-2 py-1 text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. PREDICTIONS & LEADERBOARD */}
          {activeTab === 'predictions' && (
            <div className="glass-card rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">Predictions & Leaderboard ({selectedMatchId})</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(async () => {
                        await apiRequest('/api/admin/predictions/recalculate', { method: 'POST', body: JSON.stringify({ matchId: selectedMatchId }) });
                        void refetchPred();
                      }, 'Scores recalculated')
                    }
                    className="rounded-xl bg-sky-500/20 border border-sky-500/30 text-sky-300 font-bold px-3 py-1.5"
                  >
                    Recalculate
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDialog({
                        title: 'Reset Leaderboard',
                        message: `Clear all predictions for ${selectedMatchId}?`,
                        onConfirm: async () => {
                          await apiRequest('/api/admin/leaderboard/reset', { method: 'POST', body: JSON.stringify({ matchId: selectedMatchId }) });
                          void refetchPred();
                        },
                      })
                    }
                    className="rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 font-bold px-3 py-1.5"
                  >
                    Reset Leaderboard
                  </button>
                </div>
              </div>
              <div className="space-y-1.5 max-h-[380px] overflow-y-auto">
                {(predData?.predictions || []).map((p) => (
                  <div key={p._id} className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2 flex justify-between">
                    <span>
                      <strong className="text-white">{p.userId?.name || 'Fan'}</strong> • Inn {p.innings} Over {p.over + 1} • Pick: {p.bucket}
                    </span>
                    <span className="font-mono text-electric-400">
                      {p.status} ({p.points} pts)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. USERS */}
          {activeTab === 'users' && (
            <div className="glass-card rounded-2xl p-4 space-y-3 text-xs">
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users by name or email..."
                className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
              />
              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {(usersData?.users || []).map((u) => (
                  <div key={u._id} className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-white mr-2">{u.name}</span>
                      <span className="text-slate-400">{u.email}</span>
                      <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[10px] uppercase text-electric-400">{u.role}</span>
                      {u.disabled && <span className="ml-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-300">DISABLED</span>}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(async () => {
                            await apiRequest(`/api/admin/users/${u._id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ role: u.role === 'admin' ? 'fan' : 'admin' }),
                            });
                            void refetchUsers();
                          }, 'Updated user role')
                        }
                        className="rounded-lg border border-white/15 px-2.5 py-1 text-slate-200"
                      >
                        Toggle Role
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDialog({
                            title: u.disabled ? 'Enable User' : 'Disable User',
                            message: `${u.disabled ? 'Enable' : 'Disable'} ${u.email}?`,
                            onConfirm: async () => {
                              await apiRequest(`/api/admin/users/${u._id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ disabled: !u.disabled }),
                              });
                              void refetchUsers();
                            },
                          })
                        }
                        className="rounded-lg border border-rose-500/30 px-2.5 py-1 text-rose-300"
                      >
                        {u.disabled ? 'Enable' : 'Disable'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 10. NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <div className="glass-card rounded-2xl p-5 space-y-4 text-xs">
              <div className="space-y-2">
                <div className="text-sm font-bold text-white">Broadcast Fan Announcement Banner</div>
                <div className="flex gap-2">
                  <input
                    value={announceText}
                    onChange={(e) => setAnnounceText(e.target.value)}
                    placeholder="Announcement shown live across homepage & match centre (leave empty to clear)"
                    className="flex-1 rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        () => apiRequest('/api/admin/notifications/announce', { method: 'POST', body: JSON.stringify({ message: announceText }) }),
                        announceText ? 'Announcement sent live!' : 'Announcement cleared'
                      )
                    }
                    className="rounded-xl bg-electric-500 text-navy-950 font-bold px-4 py-2"
                  >
                    Broadcast
                  </button>
                </div>
              </div>
              <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                <span className="text-slate-300">Send a test wicket notification alert to connected fans</span>
                <button
                  type="button"
                  onClick={() =>
                    void runAction(
                      () => apiRequest('/api/admin/notifications/test-wicket', { method: 'POST', body: JSON.stringify({ matchId: selectedMatchId }) }),
                      'Test wicket alert triggered!'
                    )
                  }
                  className="rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 font-bold px-4 py-2"
                >
                  Trigger Test Wicket Alert
                </button>
              </div>
            </div>
          )}

          {/* 11. AUDIT LOG */}
          {activeTab === 'audit' && (
            <div className="glass-card rounded-2xl p-4 space-y-2 text-xs max-h-[480px] overflow-y-auto">
              <div className="text-sm font-bold text-white mb-2">Admin Audit Log</div>
              {(auditData?.logs || []).map((log) => (
                <div key={log._id} className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2 flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-electric-400 mr-2">{log.action}</span>
                    <span className="text-slate-200">{log.summary}</span>
                  </div>
                  <span className="text-slate-500 font-mono">
                    {log.adminEmail} • {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* 12. SETTINGS */}
          {activeTab === 'settings' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () =>
                    apiRequest('/api/admin/settings', {
                      method: 'PUT',
                      body: JSON.stringify({
                        simulatorIntervalMs: Number(settingsForm.simulatorIntervalMs),
                        aiCommentaryEnabled: settingsForm.aiCommentaryEnabled,
                        chatRateLimitMax: Number(settingsForm.chatRateLimitMax),
                        blockedWords: settingsForm.blockedWordsText
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                        maintenanceBanner: settingsForm.maintenanceBanner,
                      }),
                    }),
                  'Platform settings saved'
                );
              }}
              className="glass-card rounded-2xl p-5 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Simulator Speed (ms)</label>
                  <input type="number" min={1000} max={30000} value={settingsForm.simulatorIntervalMs} onChange={(e) => setSettingsForm({ ...settingsForm, simulatorIntervalMs: Number(e.target.value) })} className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Chat Rate Limit (msgs / 10s)</label>
                  <input type="number" min={1} max={30} value={settingsForm.chatRateLimitMax} onChange={(e) => setSettingsForm({ ...settingsForm, chatRateLimitMax: Number(e.target.value) })} className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input type="checkbox" checked={settingsForm.aiCommentaryEnabled} onChange={(e) => setSettingsForm({ ...settingsForm, aiCommentaryEnabled: e.target.checked })} />
                Enable AI Ball Commentary Enrichment
              </label>
              <div>
                <label className="block text-slate-400 mb-1">Blocked Words (comma-separated)</label>
                <input value={settingsForm.blockedWordsText} onChange={(e) => setSettingsForm({ ...settingsForm, blockedWordsText: e.target.value })} className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Maintenance Banner Text</label>
                <input value={settingsForm.maintenanceBanner} onChange={(e) => setSettingsForm({ ...settingsForm, maintenanceBanner: e.target.value })} className="w-full rounded-xl bg-navy-900 border border-white/10 px-3 py-2 text-white" />
              </div>
              <button type="submit" className="rounded-xl bg-electric-500 text-navy-950 font-bold px-5 py-2">
                Save Settings
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Confirm Dialog */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="glass-card rounded-2xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center gap-2.5 text-rose-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h3 className="text-base font-bold text-white">{confirmDialog.title}</h3>
            </div>
            <p className="text-xs text-slate-300">{confirmDialog.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmDialog.onConfirm;
                  const skip = confirmDialog.skipToast;
                  setConfirmDialog(null);
                  if (skip) {
                    void fn();
                  } else {
                    void runAction(fn, 'Action completed');
                  }
                }}
                className="rounded-xl bg-rose-500 text-white font-bold px-4 py-2 text-xs"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
