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

  const latestBall = match?.recentBalls?.[match.recentBalls.length - 1];

  const getBallLabel = (b: NonNullable<typeof latestBall>) => {
    if (b.wicket) return 'W';
    if (b.extraType === 'wide') return 'WD';
    if (b.extraType === 'no_ball') return 'NB';
    return String(b.runs);
  };

  const getBallTextClass = (b: NonNullable<typeof latestBall>) => {
    if (b.wicket) return 'text-red-400';
    if (b.runs === 6) return 'text-amber-300';
    if (b.runs === 4) return 'text-emerald-300';
    if (b.runs > 0) return 'text-sky-300';
    return 'text-slate-300';
  };

  return (
    <div className="relative flex flex-col items-center">
      {/* Physical LED Grandstand Screen (Compact Slightly-Wide Stadium Board) */}
      <button
        type="button"
        onClick={() => navigate('/live')}
        aria-label="Open Live Match Scorecard"
        className="group relative w-[152px] h-[104px] sm:w-[176px] sm:h-[118px] rounded-[2px] bg-[#080f1e]/90 border border-slate-500/55 p-[2px] text-left cursor-pointer transition-transform duration-200 hover:scale-[1.03] focus:outline-none focus:ring-2 focus:ring-white/70 flex"
        style={{
          boxShadow: `0 10px 24px rgba(0,0,0,0.75), 0 0 24px ${
            flashKind === 'wicket' ? '#ef444455' : `${primaryColor}30`
          }`,
        }}
      >
        {/* Metallic inner LED screen */}
        <div
          className="relative flex-1 flex flex-col justify-center gap-1.5 overflow-hidden bg-[#0a1224]/90 px-2 py-1.5 sm:px-2.5 sm:py-2 border border-white/10"
          style={{
            backgroundImage: `radial-gradient(${primaryColor}1a 0%, transparent 72%), linear-gradient(180deg, rgba(20,32,58,0.45) 0%, rgba(6,11,24,0.92) 100%)`,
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
          <div className="relative flex items-center justify-between gap-1 text-[7px] sm:text-[8px] font-mono font-bold uppercase tracking-wider">
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <span className="h-1 w-1 rounded-full bg-emerald-400 animate-pulse" />
              {match?.status === 'live' ? 'LIVE' : match?.status?.toUpperCase() || 'LIVE'}
              <span className="text-slate-500">•</span>
              <span className="text-slate-300">{match?.format || 'T20'}</span>
            </span>
            <span className="text-slate-400">CRR {crr}</span>
          </div>

          {/* Main LED Match, Score & Live Ball Indicator Beside Score */}
          <div ref={scoreRef} className="relative flex items-center justify-between gap-1.5">
            <div className="min-w-0">
              <div className="text-[9px] sm:text-[10px] font-extrabold tracking-wider uppercase text-slate-200">
                <span style={{ color: primaryColor }}>{batTeam?.shortName || 'BAT'}</span>
                <span className="text-slate-500 mx-0.5">VS</span>
                <span style={{ color: secondaryColor }}>{bowlTeam?.shortName || 'BOWL'}</span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span
                  className={`text-base sm:text-lg font-black font-mono tracking-tight transition-colors duration-300 ${
                    flashKind === 'wicket'
                      ? 'text-red-400'
                      : flashKind === 'boundary'
                      ? 'text-emerald-300'
                      : 'text-white'
                  }`}
                >
                  {match ? `${match.currentScore}/${match.currentWickets}` : '—/—'}
                </span>
                <span className="text-[8px] sm:text-[9px] font-mono font-semibold text-slate-300">
                  {overs} OV
                </span>
              </div>
            </div>

            {/* Live Ball Score Text Beside the Score (No box, no previous balls) */}
            {latestBall && (
              <span
                aria-label={`Latest ball ${getBallLabel(latestBall)}`}
                className={`font-mono font-black text-base sm:text-lg tracking-tight shrink-0 ${getBallTextClass(
                  latestBall
                )}`}
                style={{ textShadow: '0 0 10px currentColor' }}
              >
                {getBallLabel(latestBall)}
              </span>
            )}
          </div>
        </div>
      </button>

      {/* Physical Grandstand Steel Mounting Struts anchoring the LED board to the stand */}
      <div aria-hidden="true" className="flex items-start justify-between w-[86px] sm:w-[98px] pointer-events-none">
        <div className="h-2 sm:h-2.5 w-1.5 bg-gradient-to-b from-slate-700 to-slate-900 border-x border-slate-600/40 shadow-md" />
        <div className="h-2 sm:h-2.5 w-1.5 bg-gradient-to-b from-slate-700 to-slate-900 border-x border-slate-600/40 shadow-md" />
      </div>

      {/* Subtle LED Light Spill Casting Downward Onto the Ground */}
      <div
        aria-hidden="true"
        className="pointer-events-none -mt-1 h-10 sm:h-14 w-[148px] sm:w-[176px] blur-xl opacity-45"
        style={{
          background: `radial-gradient(ellipse at 50% 0%, ${
            flashKind === 'wicket' ? '#ef444488' : `${primaryColor}70`
          } 0%, transparent 75%)`,
        }}
      />
    </div>
  );
};
