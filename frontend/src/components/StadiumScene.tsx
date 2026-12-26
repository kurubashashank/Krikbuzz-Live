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
      className="relative -mx-4 sm:-mx-6 lg:-mx-8 -mt-5 overflow-hidden bg-transparent min-h-[450px] sm:min-h-[520px] lg:min-h-[600px] flex flex-col justify-between"
    >
      {/* Photorealistic Night Cricket Stadium Photograph */}
      <img
        src="/stadium-bg.jpg"
        alt="Night Cricket Stadium"
        className="absolute inset-0 w-full h-full object-cover object-center brightness-[0.94] contrast-[1.04]"
        style={{
          maskImage: 'linear-gradient(to bottom, black 0%, black 80%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 80%, transparent 100%)',
        }}
      />

      {/* Team-Color Crowd Jersey & Floodlight Atmosphere + Top/Bottom Cinematic Blend */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none transition-all duration-700"
        style={{
          background: `radial-gradient(circle at 12% 14%, ${theme.primary}28 0%, transparent 40%), radial-gradient(circle at 88% 14%, ${theme.secondary}28 0%, transparent 40%), radial-gradient(ellipse at 16% 58%, ${theme.primary}34 0%, transparent 32%), radial-gradient(ellipse at 84% 58%, ${theme.secondary}34 0%, transparent 32%), linear-gradient(to bottom, rgba(6,10,23,0.52) 0%, rgba(6,10,23,0.10) 32%, rgba(6,10,23,0.10) 70%, rgba(6,10,23,0.55) 92%, transparent 100%)`,
        }}
      />

      {/* Top Broadcast Header */}
      <BroadcastHeader
        match={match}
        activeIndex={activeIdx}
        totalMatches={allMatches.length}
        accentColor={theme.primary}
      />

      {/* Giant Fan Banners Embedded Directly Inside Left & Right Stadium Stands (Behind Scoreboard, 100% Clickable) */}
      {match && (
        <div className="absolute inset-x-0 top-[44%] sm:top-[41%] z-[12] flex items-center justify-between px-2 sm:px-6 lg:px-10 pointer-events-none">
          <div className="pointer-events-auto">
            {batTeam && (
              <StadiumTeamDisplay
                side="left"
                shortName={batTeam.shortName}
                teamName={batTeam.name}
                ledColor={theme.primary}
                onClick={() => navigate(`/live?team=${match.battingTeamIndex}`)}
              />
            )}
          </div>
          <div className="pointer-events-auto">
            {bowlTeam && (
              <StadiumTeamDisplay
                side="right"
                shortName={bowlTeam.shortName}
                teamName={bowlTeam.name}
                ledColor={theme.secondary}
                onClick={() => navigate(`/live?team=${match.bowlingTeamIndex}`)}
              />
            )}
          </div>
        </div>
      )}

      {/* Physical Grandstand LED Scoreboard (Positioned Inside the Stadium Stands Below Roofline) */}
      <div className="relative z-20 flex-1 flex flex-col justify-start items-center px-3 sm:px-8 lg:px-12 pt-20 sm:pt-28 lg:pt-32 pointer-events-none">
        <div className="pointer-events-auto">
          <LiveScoreOverlay
            match={match}
            primaryColor={theme.primary}
            secondaryColor={theme.secondary}
          />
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
