import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { MatchData } from '../types';
import { getMatchTheme } from '../lib/themeUtils';

export function formatOversDisplay(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function calcRunRateDisplay(score: number, legalBalls: number): string {
  if (legalBalls <= 0) return '0.00';
  return (score / (legalBalls / 6)).toFixed(2);
}

export function calcReqRunRateDisplay(
  target: number | null,
  score: number,
  legalBalls: number,
  totalOvers: number
): string | null {
  if (target === null) return null;
  const remRuns = Math.max(0, target - score);
  const remBalls = Math.max(0, totalOvers * 6 - legalBalls);
  if (remRuns === 0) return '0.00';
  if (remBalls <= 0) return null;
  return (remRuns / (remBalls / 6)).toFixed(2);
}

export const ScoreboardCard: React.FC<{ match: MatchData; compact?: boolean }> = ({
  match,
  compact = false,
}) => {
  const batTeam = match.teams[match.battingTeamIndex];
  const bowlTeam = match.teams[match.bowlingTeamIndex];
  const theme = getMatchTheme(match);
  const overs = formatOversDisplay(match.legalBalls);
  const crr = calcRunRateDisplay(match.currentScore, match.legalBalls);
  const rrr = calcReqRunRateDisplay(match.target, match.currentScore, match.legalBalls, match.totalOvers);
  const runsNeeded = match.target !== null ? Math.max(0, match.target - match.currentScore) : null;

  const scoreRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!scoreRef.current) return;
    gsap.fromTo(
      scoreRef.current,
      { scale: 1.07, opacity: 0.85 },
      { scale: 1, opacity: 1, duration: 0.35, ease: 'power2.out' }
    );
  }, [match.currentScore, match.currentWickets]);

  return (
    <div
      className="glass-card rounded-2xl p-4 sm:p-6 relative overflow-hidden transition-colors duration-500"
      style={{ borderColor: `${theme.primary}45` }}
    >
      <div
        className="absolute inset-0 pointer-events-none transition-all duration-500"
        style={{
          background: `linear-gradient(135deg, ${theme.primary}18 0%, transparent 50%, ${theme.secondary}18 100%)`,
        }}
      />
      <div className="relative flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider border"
              style={{
                backgroundColor: `${theme.primary}20`,
                borderColor: `${theme.primary}50`,
                color: theme.primary,
              }}
            >
              {match.status === 'live'
                ? `Innings ${match.innings} • Live`
                : match.status === 'innings_break'
                ? 'Innings Break'
                : 'Completed'}
            </span>
            <span className="text-xs text-slate-400 font-medium">
              {match.format || 'T20'}
              {match.format === 'TEST' && match.day ? ` • Day ${match.day}` : ''}
              {match.session ? ` • ${match.session}` : ''} • Cycle #{match.cycleNumber}
            </span>
            {theme.isSameJersey && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border border-white/15 bg-navy-900/70 text-slate-200"
                title="Teams share a similar jersey color — blended with match ball color"
              >
                <span
                  className="h-2 w-2 rounded-full border border-white/30"
                  style={{ backgroundColor: theme.ballColor }}
                />
                Jersey + Ball Blend
              </span>
            )}
          </div>
          {match.target !== null && (
            <div className="text-xs font-semibold text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2.5 py-1 rounded-lg">
              Target: {match.target} • Need {runsNeeded}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-extrabold text-sm border shadow-inner transition-colors duration-500"
              style={{
                backgroundColor: `${theme.primary}22`,
                borderColor: `${theme.primary}55`,
                color: theme.primary,
              }}
            >
              {batTeam?.shortName || 'BAT'}
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-300">{batTeam?.name}</div>
              <div className="flex items-baseline gap-2.5">
                <span
                  ref={scoreRef}
                  className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white font-mono inline-block origin-left"
                >
                  {match.currentScore}/{match.currentWickets}
                </span>
                <span className="text-base sm:text-lg font-semibold text-slate-400 font-mono">
                  ({overs} ov)
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
            <div className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2">
              <div className="text-[11px] text-slate-400 uppercase">CRR</div>
              <div className="font-mono font-bold text-white">{crr}</div>
            </div>
            {rrr !== null && (
              <div className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2">
                <div className="text-[11px] text-slate-400 uppercase">RRR</div>
                <div className="font-mono font-bold" style={{ color: theme.secondary }}>
                  {rrr}
                </div>
              </div>
            )}
            <div className="rounded-xl bg-navy-900/70 border border-white/5 px-3 py-2">
              <div className="text-[11px] text-slate-400 uppercase">Bowling</div>
              <div className="font-semibold text-slate-200">{bowlTeam?.shortName}</div>
            </div>
          </div>
        </div>

        {match.innings1Summary && (
          <div className="text-xs text-slate-400 bg-navy-900/50 rounded-lg px-3 py-1.5 border border-white/5">
            1st Innings: <span className="text-slate-200 font-semibold">{match.innings1Summary.teamName}</span>{' '}
            {match.innings1Summary.score}/{match.innings1Summary.wickets} ({match.innings1Summary.overs} ov)
          </div>
        )}

        {match.resultText && (
          <div className="text-sm font-bold text-electric-400 bg-electric-500/10 border border-electric-500/25 rounded-xl px-3.5 py-2">
            {match.resultText}
          </div>
        )}

        {!compact && (
          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-400">
              Partnership:{' '}
              <span className="text-white font-semibold font-mono">
                {match.partnership.runs} ({match.partnership.balls})
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <span className="text-[11px] text-slate-400 mr-1 uppercase font-semibold">Recent:</span>
              {match.recentBalls.slice(-8).map((b) => {
                const badgeClass = b.wicket
                  ? 'bg-rose-500 text-white border-rose-400'
                  : b.label === '6'
                  ? 'bg-electric-500 text-navy-950 border-electric-400 font-extrabold'
                  : b.label === '4'
                  ? 'bg-sky-500 text-navy-950 border-sky-400 font-extrabold'
                  : 'bg-navy-900 text-slate-200 border-white/10';
                return (
                  <span
                    key={b.seq}
                    className={`inline-flex h-7 min-w-[28px] px-1.5 items-center justify-center rounded-full border text-xs font-mono font-bold ${badgeClass}`}
                  >
                    {b.label}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
