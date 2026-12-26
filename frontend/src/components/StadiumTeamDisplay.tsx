import React from 'react';

interface StadiumTeamDisplayProps {
  shortName: string;
  teamName: string;
  ledColor: string;
  side: 'left' | 'right';
  onClick: () => void;
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.64;
}

/**
 * Giant realistic fabric fan banner draped across the left/right stadium stands.
 * Contains ONLY the team's actual name with fabric folds, wrinkles, perspective,
 * stadium lighting shadows, and gentle wind movement.
 */
export const StadiumTeamDisplay: React.FC<StadiumTeamDisplayProps> = ({
  teamName,
  ledColor,
  side,
  onClick,
}) => {
  const lightCloth = isLightColor(ledColor);
  const waveClass = side === 'left' ? 'tifo-cloth-left' : 'tifo-cloth-right';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Open ${teamName} scorecard`}
      className={`${waveClass} group relative w-[132px] sm:w-[205px] md:w-[250px] lg:w-[295px] min-h-[54px] sm:min-h-[76px] lg:min-h-[90px] px-3 sm:px-5 py-2 sm:py-3 flex items-center justify-center text-center cursor-pointer focus:outline-none overflow-hidden opacity-90 hover:opacity-100 transition-opacity`}
      style={{
        background: `linear-gradient(135deg, ${ledColor}cc 0%, ${ledColor}99 50%, ${ledColor}c4 100%)`,
        boxShadow:
          '0 14px 28px rgba(0,0,0,0.75), inset 0 2px 6px rgba(255,255,255,0.18), inset 0 -10px 20px rgba(0,0,0,0.52)',
        clipPath:
          side === 'left'
            ? 'polygon(0% 4%, 98% 0%, 100% 96%, 2% 100%)'
            : 'polygon(2% 0%, 100% 4%, 98% 100%, 0% 96%)',
        maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, black 18%, black 82%, rgba(0,0,0,0.85) 100%)',
        WebkitMaskImage:
          'linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, black 18%, black 82%, rgba(0,0,0,0.85) 100%)',
      }}
    >
      {/* Realistic Fabric Folds & Drape Wrinkles */}
      <span
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-65 mix-blend-multiply"
        style={{
          backgroundImage:
            'repeating-linear-gradient(106deg, rgba(0,0,0,0.26) 0px, rgba(0,0,0,0.26) 5px, rgba(255,255,255,0.08) 11px, rgba(0,0,0,0.06) 19px, rgba(0,0,0,0.22) 26px)',
        }}
      />

      {/* Stadium Floodlight Cloth Sheen */}
      <span
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-35"
        style={{
          background:
            'radial-gradient(ellipse at 50% 15%, rgba(255,255,255,0.42) 0%, transparent 65%), linear-gradient(to bottom, transparent 55%, rgba(0,0,0,0.42) 100%)',
        }}
      />

      {/* Woven Fabric Micro-Texture */}
      <span
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(0,0,0,0.2) 0px, rgba(0,0,0,0.2) 1px, transparent 1px, transparent 3px), repeating-linear-gradient(90deg, rgba(0,0,0,0.16) 0px, rgba(0,0,0,0.16) 1px, transparent 1px, transparent 3px)',
        }}
      />

      {/* Team Name Only — Printed on Cloth */}
      <span
        className={`relative z-10 font-black uppercase tracking-wider leading-[1.12] text-xs sm:text-base md:text-lg lg:text-xl select-none transition-transform duration-300 group-hover:scale-[1.02] ${
          lightCloth ? 'text-slate-950' : 'text-white'
        }`}
        style={{
          textShadow: lightCloth
            ? '0 1px 0 rgba(255,255,255,0.35)'
            : '0 2px 10px rgba(0,0,0,0.8), 0 1px 2px rgba(0,0,0,0.9)',
        }}
      >
        {teamName}
      </span>
    </button>
  );
};
