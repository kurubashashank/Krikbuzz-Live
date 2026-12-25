import React from 'react';

export const Logo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-electric-500/20 to-sky-500/20 border border-electric-500/40 shadow-lg shadow-electric-500/10">
        <svg viewBox="0 0 32 32" className="h-6 w-6" fill="none">
          <circle cx="16" cy="16" r="12" stroke="var(--accent-primary, #EF4444)" strokeWidth="2.2" />
          <path
            d="M9.5 8.5C13.5 12.5 13.5 19.5 9.5 23.5"
            stroke="var(--accent-secondary, #3B82F6)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeDasharray="2.5 2.5"
          />
          <path
            d="M22.5 8.5C18.5 12.5 18.5 19.5 22.5 23.5"
            stroke="var(--accent-secondary, #3B82F6)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeDasharray="2.5 2.5"
          />
          <path
            d="M17.5 7L13 16.5H17L14.5 25L20 14.5H16L17.5 7Z"
            fill="var(--accent-primary, #EF4444)"
          />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="text-base font-extrabold tracking-tight text-white">
            KRIKBUZZ <span className="text-electric-500">LIVE</span>
          </div>
          <div className="text-[10px] font-medium tracking-wider text-slate-400 uppercase">
            Match Centre
          </div>
        </div>
      )}
    </div>
  );
};
