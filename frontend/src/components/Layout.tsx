import React from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  Home,
  Radio,
  Target,
  Trophy,
  MessageSquare,
  Sparkles,
  LogIn,
} from 'lucide-react';
import { Logo } from './Logo';
import { ConnectionBadge } from './ConnectionBadge';
import { Avatar } from './Avatar';
import { getMatchTheme } from '../lib/themeUtils';
import { useAppStore } from '../store/useAppStore';
import { formatOversDisplay } from './ScoreboardCard';

const NAV_ITEMS = [
  { to: '/', label: 'Home', mobileLabel: 'Home', icon: Home },
  { to: '/live', label: 'Live Match', mobileLabel: 'Live', icon: Radio },
  { to: '/predictions', label: 'Predictions', mobileLabel: 'Predict', icon: Target },
  { to: '/leaderboard', label: 'Leaderboard', mobileLabel: 'Leaders', icon: Trophy },
  { to: '/chat', label: 'Fan Chat', mobileLabel: 'Chat', icon: MessageSquare },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const user = useAppStore((s) => s.user);
  const match = useAppStore((s) => s.match);
  const location = useLocation();

  const batTeam = match?.teams[match.battingTeamIndex];
  const theme = getMatchTheme(match);
  const isAskActive = location.pathname === '/ask';
  const isProfileActive = location.pathname === '/profile';

  return (
    <div className="min-h-screen bg-transparent text-slate-50 flex flex-col lg:flex-row relative z-10">
      {/* Full-Website Ambient Stadium Background */}
      <div aria-hidden="true" className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-navy-950">
        <img
          src="/stadium-bg.jpg"
          alt=""
          className="w-full h-full object-cover object-center opacity-25 brightness-[0.65] saturate-[0.85] scale-105"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,10,23,0.68) 0%, rgba(6,10,23,0.86) 42%, rgba(6,10,23,0.94) 100%)',
          }}
        />
      </div>

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 glass-panel border-r border-white/10 px-4 py-5 z-30">
        <Link to="/" className="mb-6 px-2">
          <Logo />
        </Link>

        <nav className="flex-1 space-y-1.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-electric-500/15 text-electric-400 border border-electric-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto pt-4 border-t border-white/10 space-y-3">
          <div className="flex items-center justify-between px-2">
            <span className="text-xs text-slate-400">Stream</span>
            <ConnectionBadge />
          </div>
          {!user && (
            <Link
              to="/auth"
              className="flex items-center justify-center gap-2 rounded-xl bg-electric-500 hover:bg-electric-400 text-navy-950 font-bold text-xs py-2.5 transition"
            >
              <LogIn className="h-4 w-4" />
              Sign In / Join
            </Link>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header Bar (Mobile + Desktop) with Ask Match & Profile Picture on Top Right */}
        <header className="sticky top-0 z-30 glass-panel border-b border-white/10 px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="lg:hidden shrink-0">
              <Logo compact />
            </Link>
            {match && (
              <Link
                to="/live"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-navy-800 border px-2.5 py-1 text-xs font-mono font-bold text-white transition"
                style={{ borderColor: `${theme.primary}55` }}
              >
                <span style={{ color: theme.primary }}>{batTeam?.shortName}</span>
                {match.currentScore}/{match.currentWickets} ({formatOversDisplay(match.legalBalls)})
              </Link>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="lg:hidden">
              <ConnectionBadge />
            </div>

            <Link
              to="/ask"
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-bold border transition ${
                isAskActive
                  ? 'bg-electric-500 text-navy-950 border-electric-400 shadow-lg shadow-electric-500/20'
                  : 'bg-navy-800/90 hover:bg-navy-700 text-slate-100 border-white/10 hover:border-electric-500/40'
              }`}
            >
              <Sparkles className={`h-3.5 w-3.5 ${isAskActive ? 'text-navy-950' : 'text-electric-400'}`} />
              <span>Ask Match</span>
            </Link>

            <Link
              to={user ? '/profile' : '/auth'}
              className={`inline-flex items-center gap-2 rounded-full p-0.5 sm:pr-3 border transition ${
                isProfileActive
                  ? 'bg-electric-500/15 border-electric-500/50'
                  : 'bg-navy-800/80 hover:bg-navy-700 border-white/10 hover:border-white/25'
              }`}
              aria-label="Profile"
            >
              <Avatar name={user?.name || 'Fan'} size="sm" />
              <span className="hidden sm:inline text-xs font-semibold text-white max-w-[100px] truncate">
                {user ? user.name : 'Sign In'}
              </span>
            </Link>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 pb-20 lg:pb-8 min-w-0">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 sm:py-7">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation (5 clean items, zero truncation) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-panel border-t border-white/10 px-2 py-1.5 flex items-center justify-around">
        {NAV_ITEMS.map(({ to, mobileLabel, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition min-w-[52px] ${
                isActive ? 'text-electric-400' : 'text-slate-400 hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4" />
            <span>{mobileLabel}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};
