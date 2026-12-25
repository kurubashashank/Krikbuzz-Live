import React, { useLayoutEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Radio } from 'lucide-react';
import { MatchData } from '../types';
import { getMatchTheme } from '../lib/themeUtils';
import { getStadiumCoverRect } from '../lib/stadiumLayout';
import { formatOversDisplay } from './ScoreboardCard';
import { TeamTifoBanner } from './TeamTifoBanner';

interface StadiumHeroProps {
  match: MatchData | null;
  allMatches: MatchData[];
  activeMatchId: string;
  onSelectMatch: (matchId: string) => void;
}

export const StadiumHero: React.FC<StadiumHeroProps> = ({
  match,
  allMatches,
  activeMatchId,
  onSelectMatch,
}) => {
  const navigate = useNavigate();
  const theme = getMatchTheme(match);

  const [coords, setCoords] = useState({
    jumbotronLeft: 660,
    jumbotronTop: 220,
    jumbotronW: 137,
    jumbotronH: 96,
    standY: 360,
    leftTifoX: 320,
    rightTifoX: 1020,
    groundY: 580,
    leftArrowX: 300,
    rightArrowX: 1100,
    heroHeight: 540,
    isDesktop: true,
  });

  useLayoutEffect(() => {
    const update = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const { dw, dh, toX, toY } = getStadiumCoverRect(vw, vh);
      const isDesktop = vw >= 1024;
      const sidebarW = isDesktop ? 256 : 0;

      const jW = Math.max(116, dw * 0.085);
      const jH = Math.max(78, dh * 0.106);
      const jLeft = toX(0.4915);
      const jTop = toY(0.288);

      const tifoW = vw >= 640 ? 152 : 104;
      const sY = Math.max(jTop + 48, toY(0.405));
      const lTifoX = Math.max(sidebarW + 12, toX(0.27) - tifoW * 0.5);
      const rTifoX = Math.min(vw - tifoW - 12, toX(0.75) - tifoW * 0.5);

      const gY = Math.max(jTop + jH + 72, toY(0.675));
      const hHeight = Math.max(300, gY - 56);

      const lX = Math.max(sidebarW + 16, toX(0.25));
      const rX = Math.min(vw - 140, toX(0.75));

      setCoords({
        jumbotronLeft: jLeft,
        jumbotronTop: jTop,
        jumbotronW: jW,
        jumbotronH: jH,
        standY: sY,
        leftTifoX: lTifoX,
        rightTifoX: rTifoX,
        groundY: gY,
        leftArrowX: lX,
        rightArrowX: rX,
        heroHeight: hHeight,
        isDesktop,
      });
    };

    update();
    window.addEventListener('resize', update, { passive: true });
    return () => window.removeEventListener('resize', update);
  }, []);

  const activeIdx = Math.max(
    0,
    allMatches.findIndex((m) => m.matchId === activeMatchId)
  );

  const handleCycle = (dir: -1 | 1) => {
    if (allMatches.length <= 1) return;
    const nextIdx = (activeIdx + dir + allMatches.length) % allMatches.length;
    const next = allMatches[nextIdx];
    if (next) onSelectMatch(next.matchId);
  };

  const batTeam = match?.teams[match.battingTeamIndex];
  const bowlTeam = match?.teams[match.bowlingTeamIndex];

  return (
    <section
      aria-label="Interactive Stadium Match Centre"
      className="relative w-full"
      style={{ height: `${coords.heroHeight}px` }}
    >
      {/* Top Telemetry Strip */}
      <div className="relative z-10 flex items-center justify-between gap-2 pt-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-navy-950/65 backdrop-blur-md border border-white/15 px-3 py-1 text-[11px] font-bold text-slate-200 min-w-0">
          <Radio className="h-3.5 w-3.5 animate-pulse shrink-0" style={{ color: theme.primary }} />
          <span className="shrink-0">{match?.format || 'T20'}</span>
          <span className="text-slate-500 shrink-0">•</span>
          <span className="truncate">{match?.venue || 'Live Stadium Feed'}</span>
        </div>

        {allMatches.length > 1 && (
          <div className="rounded-full bg-navy-950/65 backdrop-blur-md border border-white/15 px-3 py-1 text-[11px] font-mono font-bold text-slate-200 whitespace-nowrap shrink-0">
            Match {activeIdx + 1} / {allMatches.length}
          </div>
        )}
      </div>

      {/* Left & Right Huge Draped Stadium Cloth Tifo Banners (Click -> Team Scorecard) */}
      {match && batTeam && (
        <div
          className="fixed z-10"
          style={{ left: `${coords.leftTifoX}px`, top: `${coords.standY}px` }}
        >
          <TeamTifoBanner
            side="left"
            shortName={batTeam.shortName}
            teamName={batTeam.name}
            primaryColor={theme.primary}
            accentColor="#0b132b"
            onClick={() => navigate(`/live?team=${match.battingTeamIndex}`)}
          />
        </div>
      )}

      {match && bowlTeam && (
        <div
          className="fixed z-10"
          style={{ left: `${coords.rightTifoX}px`, top: `${coords.standY}px` }}
        >
          <TeamTifoBanner
            side="right"
            shortName={bowlTeam.shortName}
            teamName={bowlTeam.name}
            primaryColor={theme.secondary}
            accentColor="#0b132b"
            delayMs={900}
            onClick={() => navigate(`/live?team=${match.bowlingTeamIndex}`)}
          />
        </div>
      )}

      {/* Fixed Jumbotron Scoreboard — stuck to the stadium's black board */}
      <button
        type="button"
        aria-label="Open Live Match Scorecard"
        onClick={() => navigate('/live')}
        style={{
          left: `${coords.jumbotronLeft}px`,
          top: `${coords.jumbotronTop}px`,
          width: `${coords.jumbotronW}px`,
          height: `${coords.jumbotronH}px`,
          borderColor: theme.primary,
          boxShadow: `0 0 24px ${theme.primary}38`,
        }}
        className="group fixed z-10 flex flex-col items-center justify-center rounded-md bg-[#070d1e]/95 border-2 px-2 py-1 text-center transition-transform duration-200 hover:scale-[1.04] hover:ring-2 hover:ring-white/80 focus:outline-none focus:ring-2 focus:ring-white cursor-pointer"
      >
        {match ? (
          <>
            <span
              className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider leading-tight truncate max-w-full"
              style={{ color: theme.primary }}
            >
              {batTeam?.shortName} vs {bowlTeam?.shortName}
            </span>
            <span className="text-base sm:text-xl font-black font-mono text-white leading-tight mt-0.5">
              {match.currentScore}/{match.currentWickets}
            </span>
            <span className="text-[9px] sm:text-[10px] font-mono text-slate-300 leading-tight">
              {formatOversDisplay(match.legalBalls)} OV
            </span>
          </>
        ) : (
          <span className="text-xs font-mono text-slate-400 animate-pulse">LIVE</span>
        )}
        <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-navy-950/95 border border-white/25 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-lg">
          Open Live Match →
        </span>
      </button>

      {/* Fixed Ground Arrows */}
      {allMatches.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous live match"
            onClick={() => handleCycle(-1)}
            style={{
              left: coords.isDesktop ? `${coords.leftArrowX}px` : '12px',
              top: `${coords.groundY}px`,
              borderColor: `${theme.primary}85`,
              boxShadow: `0 0 20px ${theme.primary}40`,
            }}
            className="group fixed z-10 -translate-y-1/2 flex items-center gap-1.5 rounded-full bg-navy-950/75 hover:bg-navy-900/95 backdrop-blur-md border px-3 py-2 sm:px-4 sm:py-2.5 text-white shadow-xl transition-all duration-200 hover:scale-110 active:scale-95"
          >
            <ChevronLeft className="h-5 w-5 animate-pulse group-hover:-translate-x-1 transition-transform" />
            <span className="hidden sm:inline text-xs font-bold">Prev Match</span>
          </button>

          <button
            type="button"
            aria-label="Next live match"
            onClick={() => handleCycle(1)}
            style={{
              left: coords.isDesktop ? `${coords.rightArrowX}px` : undefined,
              right: coords.isDesktop ? undefined : '12px',
              top: `${coords.groundY}px`,
              borderColor: `${theme.secondary}85`,
              boxShadow: `0 0 20px ${theme.secondary}40`,
            }}
            className="group fixed z-10 -translate-y-1/2 flex items-center gap-1.5 rounded-full bg-navy-950/75 hover:bg-navy-900/95 backdrop-blur-md border px-3 py-2 sm:px-4 sm:py-2.5 text-white shadow-xl transition-all duration-200 hover:scale-110 active:scale-95"
          >
            <span className="hidden sm:inline text-xs font-bold">Next Match</span>
            <ChevronRight className="h-5 w-5 animate-pulse group-hover:translate-x-1 transition-transform" />
          </button>
        </>
      )}
    </section>
  );
};
