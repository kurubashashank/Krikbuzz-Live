import React from 'react';

interface StadiumTeamDisplayProps {
  shortName: string;
  teamName: string;
  ledColor: string;
  side: 'left' | 'right';
  onClick: () => void;
}

/**
 * Physical stadium-mounted illuminated LED team display integrated into the left/right grandstand stands.
 * Uses CSS 3D perspective matching the stadium bowl, LED pixel matrix, and ambient light emission.
 */
export const StadiumTeamDisplay: React.FC<StadiumTeamDisplayProps> = ({
  shortName,
  teamName,
  ledColor,
  side,
  onClick,
}) => {
  const rotateY = side === 'left' ? 'rotateY(20deg)' : 'rotateY(-20deg)';

  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={onClick}
        aria-label={`Open ${teamName} scorecard`}
        style={{
          transform: `perspective(680px) ${rotateY} rotateX(4deg)`,
          boxShadow: `0 16px 32px rgba(0,0,0,0.8), 0 0 34px ${ledColor}35`,
        }}
        className="group relative w-[112px] sm:w-[148px] md:w-[168px] bg-[#060a16] border-2 border-slate-700/85 p-1 text-left cursor-pointer transition-all duration-200 hover:scale-[1.03] focus:outline-none focus:ring-2 focus:ring-white/70"
      >
        {/* Illuminated LED Screen Surface */}
        <div
          className="relative overflow-hidden px-2.5 py-2 sm:px-3.5 sm:py-3 border border-white/10"
          style={{
            background: `linear-gradient(155deg, ${ledColor}38 0%, #070d1f 62%, ${ledColor}22 100%)`,
          }}
        >
          {/* LED Pixel Grid */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-40"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
              backgroundSize: '3px 3px',
            }}
          />

          {/* Top & Bottom LED Light Bars */}
          <div
            aria-hidden="true"
            className="h-[2px] w-full mb-1.5 opacity-85"
            style={{ backgroundColor: ledColor }}
          />

          <div className="relative text-center space-y-0.5">
            <div
              className="text-lg sm:text-2xl font-black tracking-wider uppercase leading-none"
              style={{
                color: '#ffffff',
                textShadow: `0 0 14px ${ledColor}cc`,
              }}
            >
              {shortName}
            </div>
            <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-200/90 truncate">
              {teamName}
            </div>
          </div>

          <div
            aria-hidden="true"
            className="h-[2px] w-full mt-1.5 opacity-60"
            style={{ backgroundColor: ledColor }}
          />
        </div>
      </button>

      {/* Stand Mounting Brackets */}
      <div aria-hidden="true" className="flex justify-between w-[72px] sm:w-[96px] pointer-events-none">
        <div className="h-2.5 w-1.5 bg-slate-800 border-x border-slate-600/40" />
        <div className="h-2.5 w-1.5 bg-slate-800 border-x border-slate-600/40" />
      </div>
    </div>
  );
};
