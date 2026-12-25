import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { MatchData } from '../types';
import { calcRunRateDisplay, formatOversDisplay } from './ScoreboardCard';

interface LiveScoreOverlayProps {
  match: MatchData | null;
  primaryColor: string;
  secondaryColor: string;
}

/**
 * Physical stadium-mounted giant electronic LED scoreboard.
 * Anchored to the grandstand structure (not fixed to viewport) with LED pixel matrix,
 * metallic housing, mounting struts, and live score/wicket/run animations.
 */
export const LiveScoreOverlay: React.FC<LiveScoreOverlayProps> = ({
  match,
  primaryColor,
  secondaryColor,
}) => {
  const navigate = useNavigate();
  const scoreRef = useRef<HTMLDivElement | null>(null);
  const lastSeqRef = useRef<number | undefined>(undefined);
  const [flashKind, setFlashKind] = useState<'none' | 'boundary' | 'wicket'>('none');

  const batTeam = match?.teams[match.battingTeamIndex];
  const bowlTeam = match?.teams[match.bowlingTeamIndex];
  const overs = match ? formatOversDisplay(match.legalBalls) : '0.0';
  const crr = match ? calcRunRateDisplay(match.currentScore, match.legalBalls) : '0.00';

  useEffect(() => {
    const latestBall = match?.recentBalls?.[match.recentBalls.length - 1];
    if (!latestBall || latestBall.seq === lastSeqRef.current) return;
    lastSeqRef.current = latestBall.seq;

    if (scoreRef.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      gsap.fromTo(
        scoreRef.current,
        { opacity: 0.72, y: 2 },
        { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }
      );
    }

    if (latestBall.wicket) {
      setFlashKind('wicket');
      const timer = setTimeout(() => setFlashKind('none'), 2200);
      return () => clearTimeout(timer);
    }
    if (latestBall.runs >= 4) {
      setFlashKind('boundary');
      const timer = setTimeout(() => setFlashKind('none'), 1800);
      return () => clearTimeout(timer);
    }
  }, [match]);

  return (
    <div className="relative flex flex-col items-center">
      {/* Physical LED Grandstand Cabinet */}
      <button
        type="button"
        onClick={() => navigate('/live')}
        aria-label="Open Live Match Scorecard"
        className="group relative w-[224px] sm:w-[272px] rounded-sm bg-[#050914] border-2 border-slate-700/90 p-1 text-left cursor-pointer transition-transform duration-200 hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-white/70"
        style={{
          boxShadow: `0 18px 36px rgba(0,0,0,0.85), 0 0 38px ${
            flashKind === 'wicket' ? '#ef444460' : `${primaryColor}38`
          }`,
        }}
      >
        {/* Metallic inner LED screen */}
        <div
          className="relative overflow-hidden bg-[#060b19] px-3 py-2.5 sm:px-4 sm:py-3 border border-white/10"
          style={{
            backgroundImage: `radial-gradient(${primaryColor}14 0%, transparent 70%), linear-gradient(180deg, rgba(15,23,42,0.55) 0%, rgba(3,7,18,0.95) 100%)`,
          }}
        >
          {/* Realistic LED Dot-Matrix Pixel Texture */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-35"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
              backgroundSize: '3px 3px',
            }}
          />

          {/* Top LED Status Row */}
          <div className="relative flex items-center justify-between gap-2 text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider">
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {match?.status === 'live' ? 'LIVE' : match?.status?.toUpperCase() || 'LIVE'}
              <span className="text-slate-500">•</span>
              <span className="text-slate-300">
                INN {match?.innings || 1} • {match?.format || 'T20'}
              </span>
            </span>
            <span className="text-slate-400">CRR {crr}</span>
          </div>

          {/* Main LED Match & Score */}
          <div ref={scoreRef} className="relative mt-1.5 flex items-baseline justify-between gap-2">
            <div>
              <div className="text-[11px] sm:text-xs font-extrabold tracking-widest uppercase text-slate-200">
                <span style={{ color: primaryColor }}>{batTeam?.shortName || 'BAT'}</span>
                <span className="text-slate-500 mx-1">VS</span>
                <span style={{ color: secondaryColor }}>{bowlTeam?.shortName || 'BOWL'}</span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span
                  className={`text-2xl sm:text-3xl font-black font-mono tracking-tight transition-colors duration-300 ${
                    flashKind === 'wicket'
                      ? 'text-red-400'
                      : flashKind === 'boundary'
                      ? 'text-emerald-300'
                      : 'text-white'
                  }`}
                >
                  {match ? `${match.currentScore}/${match.currentWickets}` : '—/—'}
                </span>
                <span className="text-xs font-mono font-semibold text-slate-300">
                  {overs} OV
                </span>
              </div>
            </div>

            {flashKind !== 'none' && (
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-black font-mono uppercase tracking-wider ${
                  flashKind === 'wicket'
                    ? 'bg-red-500/25 text-red-300 border border-red-500/50'
                    : 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/50'
                }`}
              >
                {flashKind === 'wicket' ? 'WICKET' : 'BOUNDARY'}
              </span>
            )}
          </div>
        </div>
      </button>

      {/* Physical Grandstand Steel Mounting Struts anchoring the LED board to the stand */}
      <div aria-hidden="true" className="flex items-start justify-between w-[140px] sm:w-[176px] pointer-events-none">
        <div className="h-3 sm:h-4 w-2 bg-gradient-to-b from-slate-700 to-slate-900 border-x border-slate-600/40 shadow-md" />
        <div className="h-3 sm:h-4 w-2 bg-gradient-to-b from-slate-700 to-slate-900 border-x border-slate-600/40 shadow-md" />
      </div>
    </div>
  );
};
