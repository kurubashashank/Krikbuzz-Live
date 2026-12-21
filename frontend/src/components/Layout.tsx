import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Home,
  Radio,
  Target,
  Trophy,
  MessageSquare,
  Sparkles,
  User,
  LogIn,
} from 'lucide-react';
import { Logo } from './Logo';
import { ConnectionBadge } from './ConnectionBadge';
import { useAppStore } from '../store/useAppStore';
import { formatOversDisplay } from './ScoreboardCard';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/live', label: 'Live Match', icon: Radio },
  { to: '/predictions', label: 'Predictions', icon: Target },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/chat', label: 'Fan Chat', icon: MessageSquare },
  { to: '/ask', label: 'Ask Match', icon: Sparkles },
  { to: '/profile', label: 'Profile', icon: User },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const user = useAppStore((s) => s.user);
  const match = useAppStore((s) => s.match);

  const batTeam = match?.teams[match.battingTeamIndex];

  return (
    <div className="min-h-screen bg-navy-950 text-slate-50 flex flex-col lg:flex-row">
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
          {user ? (
            <Link
              to="/profile"
              className="flex items-center gap-2.5 rounded-xl bg-navy-800/80 border border-white/10 p-2.5 hover:border-electric-500/30 transition"
            >
              <div className="h-8 w-8 rounded-lg bg-electric-500/20 text-electric-400 flex items-center justify-center font-bold text-xs uppercase">
                {user.name.slice(0, 2)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white truncate">{user.name}</div>
                <div className="text-[10px] uppercase tracking-wider text-electric-400">
                  {user.role}
                </div>
              </div>
            </Link>
          ) : (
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

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 glass-panel border-b border-white/10 px-4 py-3 flex items-center justify-between gap-3">
        <Link to="/">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          {match && (
            <Link
              to="/live"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-navy-800 border border-white/10 px-2.5 py-1 text-xs font-mono font-bold text-white"
            >
              <span className="text-electric-400">{batTeam?.shortName}</span>
              {match.currentScore}/{match.currentWickets} ({formatOversDisplay(match.legalBalls)})
            </Link>
          )}
          <ConnectionBadge />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-8 min-w-0">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 sm:py-7">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-panel border-t border-white/10 px-1 py-1.5 flex items-center justify-around">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-medium transition min-w-[44px] ${
                isActive ? 'text-electric-400' : 'text-slate-400 hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4" />
            <span className="truncate max-w-[52px]">{label.split(' ')[0]}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};
