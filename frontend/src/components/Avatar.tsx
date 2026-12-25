import React from 'react';

interface AvatarProps {
  name?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const Avatar: React.FC<AvatarProps> = ({ name = 'Fan', size = 'sm' }) => {
  const dims =
    size === 'lg' ? 'h-14 w-14' : size === 'md' ? 'h-9 w-9' : 'h-8 w-8';

  // Deterministic accent hue from user name
  const charCode = name.charCodeAt(0) || 65;
  const hue = (charCode * 37) % 360;

  return (
    <div
      className={`${dims} shrink-0 rounded-full p-[2px] bg-gradient-to-tr from-electric-500 to-sky-400 shadow-md shadow-electric-500/15`}
      title={name}
    >
      <div className="h-full w-full rounded-full bg-navy-900 overflow-hidden flex items-center justify-center">
        <svg viewBox="0 0 40 40" className="h-full w-full" fill="none">
          <defs>
            <linearGradient id={`bg-${hue}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0E1629" />
              <stop offset="100%" stopColor="#16213A" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#bg-${hue})`} />
          {/* Head */}
          <circle cx="20" cy="15.5" r="6.5" fill="#FDE68A" />
          {/* Cricket Cap / Helmet */}
          <path
            d="M13 14.5C13 10.5 16.2 8 20 8C23.8 8 27 10.5 27 14.5H13Z"
            fill="var(--accent-primary, #EF4444)"
          />
          <path d="M12 14.5H28.5" stroke="var(--accent-secondary, #3B82F6)" strokeWidth="1.6" strokeLinecap="round" />
          {/* Shoulders / Jersey */}
          <path
            d="M8 37C8 29.8 13.4 25 20 25C26.6 25 32 29.8 32 37"
            fill="var(--accent-secondary, #3B82F6)"
          />
          <path
            d="M16 25.5L20 30L24 25.5"
            stroke="#050811"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
};
