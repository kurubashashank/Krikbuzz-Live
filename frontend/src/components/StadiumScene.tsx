import React from 'react';
import { useNavigate } from 'react-router-dom';
import { MatchData } from '../types';
import { getMatchTheme } from '../lib/themeUtils';
import { BroadcastHeader } from './BroadcastHeader';
import { LiveScoreOverlay } from './LiveScoreOverlay';
import { StadiumTeamDisplay } from './StadiumTeamDisplay';
import { MatchNavigation } from './MatchNavigation';

interface StadiumSceneProps {
  match: MatchData | null;
  allMatches: MatchData[];
  activeMatchId: string;
  onSelectMatch: (matchId: string) => void;
}

/**
 * Full-bleed, self-contained stadium broadcast stage.
 * Zero fixed positioning: the stadium, grandstand LED scoreboard, physical LED team displays,
 * and broadcast controls move and scale together as one physical environment.
 */
export const StadiumScene: React.FC<StadiumSceneProps> = ({
  match,
  allMatches,
  activeMatchId,
  onSelectMatch,
}) => {
  const navigate = useNavigate();
  const theme = getMatchTheme(match);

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
      aria-label="Live Stadium Broadcast"
      className="relative -mx-4 sm:-mx-6 lg:-mx-8 -mt-5 overflow-hidden bg-navy-950 min-h-[450px] sm:min-h-[520px] lg:min-h-[600px] flex flex-col justify-between"
    >
      {/* Photorealistic Night Cricket Stadium Photograph */}
      <img
        src="/stadium-bg.jpg"
        alt="Night Cricket Stadium"
        className="absolute inset-0 w-full h-full object-cover object-center brightness-[0.94] contrast-[1.04]"
      />

      {/* Team-Color Floodlight Atmosphere & Top/Bottom Cinematic Blend */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none transition-all duration-700"
        style={{
          background: `radial-gradient(circle at 12% 14%, ${theme.primary}28 0%, transparent 40%), radial-gradient(circle at 88% 14%, ${theme.secondary}28 0%, transparent 40%), linear-gradient(to bottom, rgba(6,10,23,0.55) 0%, rgba(6,10,23,0.12) 32%, rgba(6,10,23,0.10) 68%, rgba(6,10,23,0.92) 95%, #060a17 100%)`,
        }}
      />

      {/* Top Broadcast Header */}
      <BroadcastHeader
        match={match}
        activeIndex={activeIdx}
        totalMatches={allMatches.length}
        accentColor={theme.primary}
      />

      {/* Physical Grandstand LED Scoreboard + Left/Right Stand LED Team Displays */}
      <div className="relative z-10 flex-1 flex flex-col justify-center px-3 sm:px-8 lg:px-12 py-4 sm:py-6">
        {/* Desktop & Tablet: Grandstand LED Scoreboard above, Left & Right Stand LED Displays flanking */}
        <div className="flex flex-col items-center gap-4 sm:gap-2">
          {/* Center Grandstand Mounted Electronic Scoreboard */}
          <div className="sm:mb-2">
            <LiveScoreOverlay
              match={match}
              primaryColor={theme.primary}
              secondaryColor={theme.secondary}
            />
          </div>

          {/* Left & Right Physical Stadium Stand LED Displays */}
          {match && (
            <div className="w-full flex items-center justify-between gap-3 sm:px-2 lg:px-8">
              {batTeam ? (
                <StadiumTeamDisplay
                  side="left"
                  shortName={batTeam.shortName}
                  teamName={batTeam.name}
                  ledColor={theme.primary}
                  onClick={() => navigate(`/live?team=${match.battingTeamIndex}`)}
                />
              ) : (
                <div />
              )}

              {bowlTeam ? (
                <StadiumTeamDisplay
                  side="right"
                  shortName={bowlTeam.shortName}
                  teamName={bowlTeam.name}
                  ledColor={theme.secondary}
                  onClick={() => navigate(`/live?team=${match.bowlingTeamIndex}`)}
                />
              ) : (
                <div />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Broadcast Match Navigation + Seamless Blend into Live Matches */}
      <div className="relative z-20 pb-8 sm:pb-10">
        {allMatches.length > 1 && (
          <MatchNavigation onPrev={() => handleCycle(-1)} onNext={() => handleCycle(1)} />
        )}
      </div>
    </section>
  );
};
