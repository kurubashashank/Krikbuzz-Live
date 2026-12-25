import { MatchData, MatchFormat } from '../types';

interface RGB {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 0, g: 230, b: 118 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function mixColors(hexA: string, hexB: string, weightB = 0.45): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const wA = 1 - weightB;
  return rgbToHex({
    r: a.r * wA + b.r * weightB,
    g: a.g * wA + b.g * weightB,
    b: a.b * wA + b.b * weightB,
  });
}

export function colorDistance(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return Math.sqrt(
    Math.pow(a.r - b.r, 2) + Math.pow(a.g - b.g, 2) + Math.pow(a.b - b.b, 2)
  );
}

export function getBallColorForFormat(format?: MatchFormat): string {
  // Test matches use a traditional Red leather ball; T20/ODI use a White ball
  return format === 'TEST' ? '#EF4444' : '#F8FAFC';
}

export interface MatchTheme {
  primary: string;
  secondary: string;
  ballColor: string;
  isSameJersey: boolean;
}

export function getMatchTheme(match: MatchData | null): MatchTheme {
  if (!match || !match.teams || match.teams.length < 2) {
    return {
      primary: '#00E676',
      secondary: '#38BDF8',
      ballColor: '#F8FAFC',
      isSameJersey: false,
    };
  }

  const batColor = match.teams[match.battingTeamIndex]?.color || '#00E676';
  const bowlColor = match.teams[match.bowlingTeamIndex]?.color || '#38BDF8';
  const ballColor = getBallColorForFormat(match.format);

  // If both teams have the same or visually very close jersey colors, mix with the match ball color
  const isSameJersey = colorDistance(batColor, bowlColor) < 95;

  if (isSameJersey) {
    return {
      primary: mixColors(batColor, ballColor, 0.35),
      secondary: mixColors(bowlColor, ballColor, 0.65),
      ballColor,
      isSameJersey: true,
    };
  }

  return {
    primary: batColor,
    secondary: bowlColor,
    ballColor,
    isSameJersey: false,
  };
}
