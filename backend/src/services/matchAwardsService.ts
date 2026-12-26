import { IInningsScorecard } from '../models/MatchHistory';

export interface MatchAwardsSummary {
  playerOfTheMatch: { name: string; teamShortName: string; reason: string };
  bestBatter: {
    name: string;
    teamShortName: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
  };
  bestBowler: {
    name: string;
    teamShortName: string;
    wickets: number;
    runs: number;
    overs: string;
    economy: number;
  };
  mostSixes: { name: string; teamShortName: string; sixes: number; runs: number };
  superStriker: { name: string; teamShortName: string; strikeRate: number; runs: number; balls: number };
}

export interface MatchStatsSummary {
  totalRuns: number;
  totalWickets: number;
  totalFours: number;
  totalSixes: number;
  totalExtras: number;
  innings1RunRate: number;
  innings2RunRate: number;
}

function parseOversToDecimal(overs: string | undefined): number {
  if (!overs) return 0;
  const parts = String(overs).split('.');
  const whole = Number(parts[0] || 0);
  const balls = Number(parts[1] || 0);
  return whole + balls / 6;
}

function formatLegalBalls(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function computeMatchAwardsAndStats(
  scorecard?: { innings1?: IInningsScorecard; innings2?: IInningsScorecard } | null,
  fallbackPotm?: string
): { awards?: MatchAwardsSummary; matchStats?: MatchStatsSummary } {
  if (!scorecard?.innings1 || !scorecard?.innings2) return {};

  const i1 = scorecard.innings1;
  const i2 = scorecard.innings2;

  const allBatters = [
    ...(i1.batsmanStats || []).map((b) => ({ ...b, teamShortName: i1.shortName })),
    ...(i2.batsmanStats || []).map((b) => ({ ...b, teamShortName: i2.shortName })),
  ];
  // Innings 1 bowlers belong to innings2 batting team, and vice versa
  const allBowlers = [
    ...(i1.bowlerStats || []).map((b) => ({ ...b, teamShortName: i2.shortName })),
    ...(i2.bowlerStats || []).map((b) => ({ ...b, teamShortName: i1.shortName })),
  ];

  const sortedBatters = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
  const topBat = sortedBatters[0];

  const sortedBowlers = [...allBowlers].sort(
    (a, b) => b.wickets - a.wickets || a.runs - b.runs
  );
  const topBowl = sortedBowlers[0];

  const sortedSixes = [...allBatters].sort((a, b) => b.sixes - a.sixes || b.runs - a.runs);
  const topSix = sortedSixes[0];

  const eligibleStriker = allBatters
    .filter((b) => b.balls >= 8)
    .map((b) => ({ ...b, sr: Number(((b.runs / Math.max(1, b.balls)) * 100).toFixed(1)) }))
    .sort((a, b) => b.sr - a.sr || b.runs - a.runs);
  const topStriker = eligibleStriker[0] || (topBat ? { ...topBat, sr: Number(((topBat.runs / Math.max(1, topBat.balls)) * 100).toFixed(1)) } : undefined);

  const potmName = fallbackPotm || topBat?.name || topBowl?.name || 'TBD';
  const potmBat = allBatters.find((b) => b.name === potmName);
  const potmBowl = allBowlers.find((b) => b.name === potmName);
  const potmTeam = potmBat?.teamShortName || potmBowl?.teamShortName || i1.shortName;
  const potmReasonParts: string[] = [];
  if (potmBat && potmBat.runs > 0) potmReasonParts.push(`${potmBat.runs}${potmBat.out ? '' : '*'} (${potmBat.balls}b)`);
  if (potmBowl && potmBowl.wickets > 0) potmReasonParts.push(`${potmBowl.wickets}/${potmBowl.runs}`);

  const totalFours = allBatters.reduce((s, b) => s + (b.fours || 0), 0);
  const totalSixes = allBatters.reduce((s, b) => s + (b.sixes || 0), 0);
  const totalExtras = (i1.extras?.total || 0) + (i2.extras?.total || 0);
  const ov1 = parseOversToDecimal(i1.overs);
  const ov2 = parseOversToDecimal(i2.overs);

  const awards: MatchAwardsSummary = {
    playerOfTheMatch: {
      name: potmName,
      teamShortName: potmTeam,
      reason: potmReasonParts.join(' & ') || 'Match-winning impact',
    },
    bestBatter: topBat
      ? {
          name: topBat.name,
          teamShortName: topBat.teamShortName,
          runs: topBat.runs,
          balls: topBat.balls,
          fours: topBat.fours,
          sixes: topBat.sixes,
          strikeRate: Number(((topBat.runs / Math.max(1, topBat.balls)) * 100).toFixed(1)),
        }
      : { name: '—', teamShortName: i1.shortName, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0 },
    bestBowler: topBowl
      ? {
          name: topBowl.name,
          teamShortName: topBowl.teamShortName,
          wickets: topBowl.wickets,
          runs: topBowl.runs,
          overs: formatLegalBalls(topBowl.legalBalls),
          economy:
            topBowl.legalBalls > 0
              ? Number((topBowl.runs / (topBowl.legalBalls / 6)).toFixed(2))
              : 0,
        }
      : { name: '—', teamShortName: i2.shortName, wickets: 0, runs: 0, overs: '0.0', economy: 0 },
    mostSixes: topSix
      ? { name: topSix.name, teamShortName: topSix.teamShortName, sixes: topSix.sixes, runs: topSix.runs }
      : { name: '—', teamShortName: i1.shortName, sixes: 0, runs: 0 },
    superStriker: topStriker
      ? {
          name: topStriker.name,
          teamShortName: topStriker.teamShortName,
          strikeRate: topStriker.sr,
          runs: topStriker.runs,
          balls: topStriker.balls,
        }
      : { name: '—', teamShortName: i1.shortName, strikeRate: 0, runs: 0, balls: 0 },
  };

  const matchStats: MatchStatsSummary = {
    totalRuns: (i1.score || 0) + (i2.score || 0),
    totalWickets: (i1.wickets || 0) + (i2.wickets || 0),
    totalFours,
    totalSixes,
    totalExtras,
    innings1RunRate: ov1 > 0 ? Number((i1.score / ov1).toFixed(2)) : 0,
    innings2RunRate: ov2 > 0 ? Number((i2.score / ov2).toFixed(2)) : 0,
  };

  return { awards, matchStats };
}
