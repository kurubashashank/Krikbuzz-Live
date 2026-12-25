import React from 'react';

interface TeamTifoBannerProps {
  shortName: string;
  teamName: string;
  primaryColor: string;
  accentColor?: string;
  side?: 'left' | 'right';
  onClick: () => void;
  delayMs?: number;
  compact?: boolean;
}

/**
 * Realistic stadium-stand draped cloth tifo ("TEAM FOR LIFE") with matte fabric folds,
 * perspective matching the stadium bowl, and ambient night lighting.
 */
export const TeamTifoBanner: React.FC<TeamTifoBannerProps> = ({
  shortName,
  teamName,
  primaryColor,
  accentColor = '#0c152d',
  side = 'left',
  onClick,
  delayMs = 0,
  compact = false,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Open ${teamName} scorecard`}
      style={{ animationDelay: `${delayMs}ms` }}
      className={`${
        side === 'left' ? 'tifo-cloth-left' : 'tifo-cloth-right'
      } group relative cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-white/60 transition-transform duration-200 hover:scale-[1.03] active:scale-95 brightness-[0.86] hover:brightness-100 ${
        compact
          ? 'w-[98px] h-[112px] sm:w-[132px] sm:h-[148px]'
          : 'w-[106px] h-[122px] sm:w-[154px] sm:h-[172px]'
      }`}
    >
      {/* Realistic cast shadow onto the stadium crowd behind the hanging cloth */}
      <div
        aria-hidden="true"
        className="absolute inset-x-1 top-2 -bottom-2 bg-black/65 blur-md rounded-b-lg pointer-events-none"
      />

      {/* Draped cloth body (matte, no UI border, vertical gravity folds + woven texture) */}
      <div
        className="relative w-full h-full overflow-hidden flex shadow-[0_14px_28px_rgba(0,0,0,0.75)]"
        style={{
          backgroundColor: accentColor,
          clipPath:
            'polygon(0% 0%, 100% 0%, 98% 98%, 78% 99.5%, 50% 98%, 22% 99.5%, 2% 98%)',
        }}
      >
        {/* Left & Right side fabric drape panels */}
        <div
          className="w-[15%] h-full"
          style={{
            background: `linear-gradient(180deg, ${accentColor} 0%, #070b18 100%)`,
          }}
        />

        {/* Center matte team cloth panel with screen-printed ink */}
        <div
          className="relative flex-1 h-full flex flex-col items-center justify-center px-1.5 text-center"
          style={{
            background: `linear-gradient(180deg, ${primaryColor}d8 0%, ${primaryColor}c2 68%, ${primaryColor}95 100%)`,
          }}
        >
          {/* Subtle woven canvas/cloth grain + vertical hanging creases */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-40"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0) 7px, rgba(255,255,255,0.09) 14px, rgba(0,0,0,0.18) 21px)',
            }}
          />

          <span className="relative text-[17px] sm:text-[25px] font-black uppercase tracking-tight leading-[0.92] text-slate-100/95">
            {shortName}
          </span>
          <span className="relative text-[12px] sm:text-[16px] font-black uppercase tracking-wide leading-[1.0] text-slate-100/90 mt-0.5">
            FOR
          </span>
          <span className="relative text-[12px] sm:text-[16px] font-black uppercase tracking-wide leading-[1.0] text-slate-100/90">
            LIFE
          </span>
          <span className="relative mt-1.5 text-[7px] sm:text-[8.5px] font-extrabold uppercase tracking-widest text-slate-100/85 truncate max-w-full">
            {teamName}
          </span>
        </div>

        <div
          className="w-[15%] h-full"
          style={{
            background: `linear-gradient(180deg, ${accentColor} 0%, #070b18 100%)`,
          }}
        />

        {/* Top tier overhang shadow + bottom ambient night falloff */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(5,8,18,0.52) 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,0) 76%, rgba(5,8,18,0.48) 100%)',
          }}
        />

        {/* Animated wind-fold light & shadow sheen */}
        <div
          className="tifo-sheen absolute inset-0 pointer-events-none"
          style={{ animationDelay: `${delayMs}ms` }}
        />
      </div>

      {/* Hover cue */}
      <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-navy-950/95 border border-white/25 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-lg">
        {shortName} Scorecard →
      </span>
    </button>
  );
};
