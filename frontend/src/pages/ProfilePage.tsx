import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LogOut, Shield, Trophy, Target, User as UserIcon, Bell } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { NotificationCategory, useAppStore } from '../store/useAppStore';
import { Avatar } from '../components/Avatar';
import { subscribeWicketWebPush } from '../components/WicketNotifyButton';

interface MeResponse {
  user: {
    _id: string;
    name: string;
    email: string;
    role: string;
  };
  stats: {
    totalPoints: number;
    totalPredictions: number;
    correctPredictions: number;
    pendingPredictions?: number;
    scoredPredictions?: number;
  };
  matchStats?: {
    matchId: string;
    rank: number | null;
    totalPoints: number;
    totalPredictions: number;
    correctPredictions: number;
    pendingPredictions?: number;
    scoredPredictions?: number;
  };
}

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const logout = useAppStore((s) => s.logout);
  const addToast = useAppStore((s) => s.addToast);
  const notificationPrefs = useAppStore((s) => s.notificationPrefs);
  const setNotificationPref = useAppStore((s) => s.setNotificationPref);

  const { data, isLoading } = useQuery({
    queryKey: ['auth', 'me', user?._id, activeMatchId],
    queryFn: () => apiRequest<MeResponse>(`/api/auth/me?matchId=${encodeURIComponent(activeMatchId)}`),
    enabled: Boolean(user),
    refetchOnMount: 'always',
  });

  const statsLoaded = Boolean(data);
  const displayStats = data?.matchStats || data?.stats;

  if (!user) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center space-y-3 max-w-md mx-auto">
        <UserIcon className="h-10 w-10 text-slate-400 mx-auto" />
        <h1 className="text-xl font-bold text-white">Not Signed In</h1>
        <p className="text-sm text-slate-400">
          Sign in or create an account to view your prediction stats and role.
        </p>
        <Link
          to="/auth"
          className="inline-flex items-center justify-center rounded-xl bg-electric-500 hover:bg-electric-400 text-navy-950 font-bold text-sm px-5 py-2.5 transition"
        >
          Sign In / Sign Up
        </Link>
      </div>
    );
  }

  const handleLogout = () => {
    logout();
    addToast('info', 'Signed out successfully');
    navigate('/auth');
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="glass-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <Avatar name={user.name} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-extrabold text-white truncate">{user.name}</h1>
            <p className="text-sm text-slate-400 truncate">{user.email}</p>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-navy-900 border border-white/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-electric-400">
              <Shield className="h-3 w-3" />
              {user.role}
            </span>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-semibold text-sm px-4 py-2.5 transition"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
        <div className="sm:col-span-6 glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400 uppercase font-semibold">
            <span className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-electric-400" />
              Total Points
            </span>
            {data?.matchStats?.rank && (
              <span className="font-mono text-electric-400">Rank #{data.matchStats.rank}</span>
            )}
          </div>
          <div className="mt-2 text-3xl font-extrabold font-mono text-electric-400">
            {isLoading || !statsLoaded ? (
              <span className="inline-block h-8 w-16 rounded-lg bg-white/10 animate-pulse" />
            ) : (
              displayStats?.totalPoints ?? 0
            )}
          </div>
        </div>

        <div className="sm:col-span-3 glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs text-slate-400 uppercase font-semibold">
            <Target className="h-4 w-4 text-sky-400" />
            Predictions
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            {isLoading || !statsLoaded ? (
              <span className="inline-block h-8 w-12 rounded-lg bg-white/10 animate-pulse" />
            ) : (
              <>
                <span className="text-3xl font-extrabold font-mono text-white">
                  {displayStats?.totalPredictions ?? 0}
                </span>
                {(displayStats?.pendingPredictions ?? 0) > 0 && (
                  <span className="text-xs font-semibold text-amber-400">
                    ({displayStats?.pendingPredictions} pending)
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <div className="sm:col-span-3 glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs text-slate-400 uppercase font-semibold">
            <Target className="h-4 w-4 text-electric-400" />
            Exact Hits
          </div>
          <div className="mt-2 text-3xl font-extrabold font-mono text-white">
            {isLoading || !statsLoaded ? (
              <span className="inline-block h-8 w-12 rounded-lg bg-white/10 animate-pulse" />
            ) : (
              displayStats?.correctPredictions ?? 0
            )}
          </div>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Bell className="h-4 w-4 text-electric-400" />
            Notification Preferences
          </h2>
          <p className="text-xs text-slate-400">
            Opt-in alerts delivered to your header notification bell (and browser push for wickets when enabled).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              {
                key: 'wickets' as NotificationCategory,
                label: 'Wickets',
                desc: 'Priority Web Push + instant wicket alerts',
              },
              {
                key: 'matchAlerts' as NotificationCategory,
                label: 'Match alerts',
                desc: 'Match start, toss result, innings break & final result',
              },
              {
                key: 'predictionResults' as NotificationCategory,
                label: 'Prediction results',
                desc: 'Over scored notifications & points won',
              },
              {
                key: 'announcements' as NotificationCategory,
                label: 'Announcements',
                desc: 'Admin broadcasts & match updates',
              },
            ] as const
          ).map((item) => {
            const on = notificationPrefs[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={async () => {
                  const nextVal = !on;
                  if (nextVal && typeof window !== 'undefined' && 'Notification' in window) {
                    const perm = await Notification.requestPermission().catch(() => 'denied');
                    if (perm === 'granted' && item.key === 'wickets') {
                      await subscribeWicketWebPush(activeMatchId).catch(() => undefined);
                    }
                  }
                  setNotificationPref(item.key, nextVal);
                  addToast('info', `${item.label} notifications ${nextVal ? 'enabled' : 'disabled'}`);
                }}
                className={`text-left rounded-xl p-3.5 border transition flex items-center justify-between gap-3 ${
                  on
                    ? 'bg-electric-500/15 border-electric-500/40'
                    : 'bg-navy-900/60 border-white/10 hover:border-white/20'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-white">{item.label}</div>
                  <div className="text-[11px] text-slate-400">{item.desc}</div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    on ? 'bg-electric-500 text-navy-950' : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {on ? 'On' : 'Off'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
