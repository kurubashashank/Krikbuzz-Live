import { Match, IMatch } from '../models/Match';
import { Ball } from '../models/Ball';
import { MatchHistory } from '../models/MatchHistory';
import { FRANCHISE_ROSTERS } from './teamRosters';

export type StatsFormat = 'ALL' | 'T20' | 'ODI' | 'TEST';

export interface FormatStatLine {
  format: 'T20' | 'ODI' | 'TEST' | 'ALL';
  matches: number;
  innings: number;
  runs: number;
  ballsFaced: number;
  highestScore: number;
  highestNotOut: boolean;
  battingAvg: number;
  strikeRate: number;
  fifties: number;
  hundreds: number;
  fours: number;
  sixes: number;
  overs: number;
  wickets: number;
  runsConceded: number;
  bowlingAvg: number;
  economy: number;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  bestBowling: string;
  threeWickets: number;
  fiveWickets: number;
  catches: number;
  stumpings: number;
}

export interface LivePerformance {
  matchId: string;
  matchTitle: string;
  format: 'T20' | 'ODI' | 'TEST';
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  wickets: number;
  oversBowled: string;
  runsConceded: number;
}

export interface PlayerProfile {
  name: string;
  slug: string;
  teamShortName: string;
  teamName: string;
  teamColor: string;
  role: string;
  jerseyNumber: number;
  nationality: string;
  age: number;
  battingStyle: string;
  bowlingStyle: string;
  debutYear: number;
  bio: string;
  stats: {
    ALL: FormatStatLine;
    T20: FormatStatLine;
    ODI: FormatStatLine;
    TEST: FormatStatLine;
  };
  livePerformances: LivePerformance[];
}

export interface LeaderItem {
  name: string;
  teamShortName: string;
  teamName: string;
  teamColor: string;
  role: string;
  value: string;
  numericValue: number;
  subLabel: string;
}

export interface FormatLeadersResponse {
  format: StatsFormat;
  mostRuns: LeaderItem[];
  highestScore: LeaderItem[];
  mostWickets: LeaderItem[];
  bestBowling: LeaderItem[];
  mostSixes: LeaderItem[];
  mostFours: LeaderItem[];
  bestStrikeRate: LeaderItem[];
  bestAverage: LeaderItem[];
  bestEconomy: LeaderItem[];
  mostHundreds: LeaderItem[];
  mostFifties: LeaderItem[];
  mostCatches: LeaderItem[];
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededFloat(seed: number, salt: number): number {
  const x = Math.sin(seed * 0.001 + salt * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

const TEAM_NATIONALITY: Record<string, string> = {
  BLR: 'India',
  MUM: 'India',
  CHE: 'India',
  RAJ: 'India',
  KOL: 'India',
  DEL: 'India',
  IND: 'India',
  INDW: 'India',
  AUS: 'Australia',
  AUSW: 'Australia',
  ENG: 'England',
  RSA: 'South Africa',
  PAK: 'Pakistan',
};

function inferStyles(role: string, seed: number): {
  battingStyle: string;
  bowlingStyle: string;
  isBatter: boolean;
  isBowler: boolean;
  isKeeper: boolean;
  isAllRounder: boolean;
} {
  const lower = role.toLowerCase();
  const isKeeper = lower.includes('keeper');
  const isAllRounder = lower.includes('all-rounder');
  const isBowler =
    !isAllRounder &&
    (lower.includes('fast') ||
      lower.includes('pace') ||
      lower.includes('pacer') ||
      lower.includes('spinner') ||
      lower.includes('chinaman'));
  const isBatter = !isBowler;

  const leftBat = seededFloat(seed, 3) < 0.3;
  const battingStyle = leftBat ? 'Left-hand bat' : 'Right-hand bat';

  let bowlingStyle = 'Right-arm medium';
  if (lower.includes('left-arm') && (lower.includes('pace') || lower.includes('fast'))) {
    bowlingStyle = 'Left-arm fast';
  } else if (lower.includes('left-arm') && lower.includes('spin')) {
    bowlingStyle = 'Slow left-arm orthodox';
  } else if (lower.includes('chinaman')) {
    bowlingStyle = 'Left-arm wrist-spin';
  } else if (lower.includes('leg-spin') || lower.includes('mystery')) {
    bowlingStyle = 'Right-arm leg-break';
  } else if (lower.includes('off-spin')) {
    bowlingStyle = 'Right-arm off-break';
  } else if (lower.includes('fast') || lower.includes('pace') || lower.includes('pacer')) {
    bowlingStyle = 'Right-arm fast';
  } else if (isKeeper) {
    bowlingStyle = 'Wicketkeeper';
  } else if (!isAllRounder && isBatter) {
    bowlingStyle = seededFloat(seed, 5) < 0.5 ? 'Right-arm off-break' : 'Right-arm medium';
  }

  return { battingStyle, bowlingStyle, isBatter, isBowler, isKeeper, isAllRounder };
}

function buildCareerFormatStat(
  format: 'T20' | 'ODI' | 'TEST',
  role: string,
  seed: number
): FormatStatLine {
  const { isBatter, isBowler, isKeeper, isAllRounder } = inferStyles(role, seed);
  const fSalt = format === 'T20' ? 11 : format === 'ODI' ? 29 : 47;

  const matches =
    format === 'T20'
      ? 28 + Math.floor(seededFloat(seed, fSalt + 1) * 95)
      : format === 'ODI'
      ? 18 + Math.floor(seededFloat(seed, fSalt + 1) * 82)
      : 10 + Math.floor(seededFloat(seed, fSalt + 1) * 55);

  const batSkill = isBatter && !isAllRounder ? 1.0 : isAllRounder ? 0.72 : 0.25;
  const bowlSkill = isBowler ? 1.0 : isAllRounder ? 0.75 : 0.08;

  const innings = Math.max(
    1,
    Math.round(matches * (isBatter ? 0.92 : 0.52) * (format === 'TEST' ? 1.75 : 1))
  );

  const baseAvg =
    format === 'T20'
      ? 14 + batSkill * (16 + seededFloat(seed, fSalt + 2) * 18)
      : format === 'ODI'
      ? 15 + batSkill * (20 + seededFloat(seed, fSalt + 2) * 22)
      : 14 + batSkill * (22 + seededFloat(seed, fSalt + 2) * 24);

  const notOuts = Math.max(1, Math.round(innings * (0.12 + seededFloat(seed, fSalt + 3) * 0.14)));
  const runs = Math.max(12, Math.round(baseAvg * Math.max(1, innings - notOuts)));

  const strikeRate =
    format === 'T20'
      ? Number((112 + batSkill * 28 + seededFloat(seed, fSalt + 4) * 26).toFixed(1))
      : format === 'ODI'
      ? Number((74 + batSkill * 18 + seededFloat(seed, fSalt + 4) * 22).toFixed(1))
      : Number((42 + batSkill * 14 + seededFloat(seed, fSalt + 4) * 18).toFixed(1));

  const ballsFaced = Math.max(10, Math.round((runs / strikeRate) * 100));

  const hsCap = format === 'T20' ? 124 : format === 'ODI' ? 178 : 235;
  const highestScore = Math.min(
    runs,
    Math.max(
      14,
      Math.round((format === 'T20' ? 28 : format === 'ODI' ? 35 : 42) + batSkill * seededFloat(seed, fSalt + 5) * (hsCap - 35))
    )
  );
  const highestNotOut = seededFloat(seed, fSalt + 6) < 0.35;

  const hundreds =
    batSkill < 0.5
      ? 0
      : Math.floor(
          (runs / (format === 'T20' ? 1800 : format === 'ODI' ? 950 : 720)) *
            (0.6 + seededFloat(seed, fSalt + 7) * 0.8)
        );
  const fifties = Math.max(
    hundreds > 0 ? 1 : 0,
    Math.floor((runs / (format === 'T20' ? 340 : 310)) * batSkill * (0.8 + seededFloat(seed, fSalt + 8) * 0.5))
  );

  const sixes = Math.round(
    (runs * (format === 'T20' ? 0.048 : format === 'ODI' ? 0.024 : 0.012)) *
      (0.75 + seededFloat(seed, fSalt + 9) * 0.6)
  );
  const fours = Math.round(
    (runs * (format === 'T20' ? 0.095 : format === 'ODI' ? 0.088 : 0.11)) *
      (0.8 + seededFloat(seed, fSalt + 10) * 0.4)
  );

  // Bowling
  const bowlInnings = bowlSkill > 0.2 ? Math.round(matches * (format === 'TEST' ? 1.7 : 0.94)) : 0;
  const overs =
    bowlSkill > 0.2
      ? Math.round(
          bowlInnings *
            (format === 'T20' ? 3.4 : format === 'ODI' ? 7.8 : 16.5) *
            (0.8 + seededFloat(seed, fSalt + 11) * 0.3)
        )
      : 0;
  const economy =
    overs > 0
      ? Number(
          (
            (format === 'T20' ? 6.6 : format === 'ODI' ? 4.8 : 2.95) +
            seededFloat(seed, fSalt + 12) * 1.9
          ).toFixed(2)
        )
      : 0;
  const runsConceded = Math.round(overs * economy);
  const wickets =
    overs > 0
      ? Math.max(
          1,
          Math.round(
            overs *
              (format === 'T20' ? 0.31 : format === 'ODI' ? 0.19 : 0.12) *
              bowlSkill *
              (0.8 + seededFloat(seed, fSalt + 13) * 0.4)
          )
        )
      : 0;
  const bowlingAvg = wickets > 0 ? Number((runsConceded / wickets).toFixed(2)) : 0;

  const bestBowlingWickets =
    wickets === 0
      ? 0
      : Math.min(format === 'TEST' ? 7 : 6, Math.max(1, Math.round(2 + bowlSkill * seededFloat(seed, fSalt + 14) * 3.5)));
  const bestBowlingRuns =
    bestBowlingWickets > 0
      ? Math.round(11 + bestBowlingWickets * (4 + seededFloat(seed, fSalt + 15) * 4))
      : 0;
  const bestBowling = bestBowlingWickets > 0 ? `${bestBowlingWickets}/${bestBowlingRuns}` : '—';

  const threeWickets = wickets > 0 ? Math.floor(wickets / 18) : 0;
  const fiveWickets = wickets > 0 && bestBowlingWickets >= 5 ? Math.max(1, Math.floor(wickets / 48)) : 0;

  const catches = Math.round(matches * (isKeeper ? 0.85 : 0.42) * (0.7 + seededFloat(seed, fSalt + 16) * 0.6));
  const stumpings = isKeeper ? Math.round(matches * 0.18 * (0.6 + seededFloat(seed, fSalt + 17) * 0.8)) : 0;

  return {
    format,
    matches,
    innings,
    runs,
    ballsFaced,
    highestScore,
    highestNotOut,
    battingAvg: Number((runs / Math.max(1, innings - notOuts)).toFixed(2)),
    strikeRate,
    fifties,
    hundreds,
    fours,
    sixes,
    overs,
    wickets,
    runsConceded,
    bowlingAvg,
    economy,
    bestBowlingWickets,
    bestBowlingRuns,
    bestBowling,
    threeWickets,
    fiveWickets,
    catches,
    stumpings,
  };
}

function combineFormatStats(
  t20: FormatStatLine,
  odi: FormatStatLine,
  test: FormatStatLine
): FormatStatLine {
  const list = [t20, odi, test];
  const matches = list.reduce((s, x) => s + x.matches, 0);
  const innings = list.reduce((s, x) => s + x.innings, 0);
  const runs = list.reduce((s, x) => s + x.runs, 0);
  const ballsFaced = list.reduce((s, x) => s + x.ballsFaced, 0);
  const fifties = list.reduce((s, x) => s + x.fifties, 0);
  const hundreds = list.reduce((s, x) => s + x.hundreds, 0);
  const fours = list.reduce((s, x) => s + x.fours, 0);
  const sixes = list.reduce((s, x) => s + x.sixes, 0);
  const overs = list.reduce((s, x) => s + x.overs, 0);
  const wickets = list.reduce((s, x) => s + x.wickets, 0);
  const runsConceded = list.reduce((s, x) => s + x.runsConceded, 0);
  const threeWickets = list.reduce((s, x) => s + x.threeWickets, 0);
  const fiveWickets = list.reduce((s, x) => s + x.fiveWickets, 0);
  const catches = list.reduce((s, x) => s + x.catches, 0);
  const stumpings = list.reduce((s, x) => s + x.stumpings, 0);

  let highestScore = 0;
  let highestNotOut = false;
  for (const x of list) {
    if (x.highestScore > highestScore) {
      highestScore = x.highestScore;
      highestNotOut = x.highestNotOut;
    }
  }

  let bestW = 0;
  let bestR = 999;
  for (const x of list) {
    if (
      x.bestBowlingWickets > bestW ||
      (x.bestBowlingWickets === bestW && x.bestBowlingWickets > 0 && x.bestBowlingRuns < bestR)
    ) {
      bestW = x.bestBowlingWickets;
      bestR = x.bestBowlingRuns;
    }
  }

  return {
    format: 'ALL',
    matches,
    innings,
    runs,
    ballsFaced,
    highestScore,
    highestNotOut,
    battingAvg: Number((runs / Math.max(1, Math.round(innings * 0.85))).toFixed(2)),
    strikeRate: ballsFaced > 0 ? Number(((runs / ballsFaced) * 100).toFixed(1)) : 0,
    fifties,
    hundreds,
    fours,
    sixes,
    overs,
    wickets,
    runsConceded,
    bowlingAvg: wickets > 0 ? Number((runsConceded / wickets).toFixed(2)) : 0,
    economy: overs > 0 ? Number((runsConceded / overs).toFixed(2)) : 0,
    bestBowlingWickets: bestW,
    bestBowlingRuns: bestW > 0 ? bestR : 0,
    bestBowling: bestW > 0 ? `${bestW}/${bestR}` : '—',
    threeWickets,
    fiveWickets,
    catches,
    stumpings,
  };
}

function applyLiveMatchStats(
  profile: PlayerProfile,
  matches: IMatch[]
): void {
  for (const m of matches) {
    const fmt = (m.format || 'T20') as 'T20' | 'ODI' | 'TEST';
    const bat = m.batsmanStats.find((b) => b.name === profile.name);
    const bowl = m.bowlerStats.find((b) => b.name === profile.name);
    if (!bat && !bowl) continue;

    const target = profile.stats[fmt];
    target.matches += 1;
    if (bat && bat.balls > 0) {
      target.innings += 1;
      target.runs += bat.runs;
      target.ballsFaced += bat.balls;
      target.fours += bat.fours;
      target.sixes += bat.sixes;
      if (bat.runs >= 100) target.hundreds += 1;
      else if (bat.runs >= 50) target.fifties += 1;
      if (bat.runs > target.highestScore) {
        target.highestScore = bat.runs;
        target.highestNotOut = !bat.out;
      }
      target.strikeRate = Number(((target.runs / Math.max(1, target.ballsFaced)) * 100).toFixed(1));
      target.battingAvg = Number((target.runs / Math.max(1, Math.round(target.innings * 0.85))).toFixed(2));
    }

    if (bowl && bowl.legalBalls > 0) {
      const ov = Math.floor(bowl.legalBalls / 6) + (bowl.legalBalls % 6) / 6;
      target.overs = Number((target.overs + ov).toFixed(1));
      target.wickets += bowl.wickets;
      target.runsConceded += bowl.runs;
      target.economy = target.overs > 0 ? Number((target.runsConceded / target.overs).toFixed(2)) : 0;
      target.bowlingAvg = target.wickets > 0 ? Number((target.runsConceded / target.wickets).toFixed(2)) : 0;
      if (
        bowl.wickets > target.bestBowlingWickets ||
        (bowl.wickets === target.bestBowlingWickets && bowl.wickets > 0 && bowl.runs < target.bestBowlingRuns)
      ) {
        target.bestBowlingWickets = bowl.wickets;
        target.bestBowlingRuns = bowl.runs;
        target.bestBowling = `${bowl.wickets}/${bowl.runs}`;
      }
    }

    profile.livePerformances.push({
      matchId: m.matchId,
      matchTitle: m.title,
      format: fmt,
      runs: bat?.runs || 0,
      balls: bat?.balls || 0,
      fours: bat?.fours || 0,
      sixes: bat?.sixes || 0,
      out: bat?.out || false,
      wickets: bowl?.wickets || 0,
      oversBowled: bowl ? `${Math.floor(bowl.legalBalls / 6)}.${bowl.legalBalls % 6}` : '0.0',
      runsConceded: bowl?.runs || 0,
    });
  }

  profile.stats.ALL = combineFormatStats(
    profile.stats.T20,
    profile.stats.ODI,
    profile.stats.TEST
  );
}

export async function getAllPlayerProfiles(): Promise<PlayerProfile[]> {
  const [liveMatches, completedMatches, ballInningsAgg] = await Promise.all([
    Match.find({}).lean(),
    MatchHistory.find({ category: 'completed' }).lean(),
    Ball.aggregate<{ _id: { batsman: string; matchId: string; innings: number }; runs: number; dismissed: number; balls: number }>([
      {
        $group: {
          _id: { batsman: '$batsman', matchId: '$matchId', innings: '$innings' },
          runs: { $sum: '$batRuns' },
          dismissed: { $sum: { $cond: ['$wicket', 1, 0] } },
          balls: { $sum: { $cond: [{ $ne: ['$extraType', 'wide'] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const matchFormatMap = new Map<string, 'T20' | 'ODI' | 'TEST'>();
  for (const m of liveMatches) {
    matchFormatMap.set(m.matchId, (m.format || 'T20') as 'T20' | 'ODI' | 'TEST');
  }
  for (const ch of completedMatches) {
    matchFormatMap.set(ch.matchId, (ch.format || 'T20') as 'T20' | 'ODI' | 'TEST');
  }

  // Track max individual innings score per (playerLower -> format -> { score, notOut })
  const extraHighScores = new Map<string, Map<'T20' | 'ODI' | 'TEST', { score: number; notOut: boolean }>>();
  const recordHigh = (playerName: string | undefined, fmt: 'T20' | 'ODI' | 'TEST', score: number, notOut: boolean) => {
    if (!playerName || score <= 0) return;
    const key = playerName.toLowerCase();
    let fmtMap = extraHighScores.get(key);
    if (!fmtMap) {
      fmtMap = new Map();
      extraHighScores.set(key, fmtMap);
    }
    const prev = fmtMap.get(fmt);
    if (!prev || score > prev.score || (score === prev.score && notOut && !prev.notOut)) {
      fmtMap.set(fmt, { score, notOut });
    }
  };

  for (const m of liveMatches) {
    const fmt = (m.format || 'T20') as 'T20' | 'ODI' | 'TEST';
    if (m.innings1Summary?.batsmanStats) {
      for (const b of m.innings1Summary.batsmanStats) {
        if (b.balls > 0 || b.runs > 0) recordHigh(b.name, fmt, b.runs, !b.out);
      }
    }
  }
  for (const ch of completedMatches) {
    const fmt = (ch.format || 'T20') as 'T20' | 'ODI' | 'TEST';
    for (const inn of [ch.scorecard?.innings1, ch.scorecard?.innings2]) {
      if (!inn?.batsmanStats) continue;
      for (const b of inn.batsmanStats) {
        if (b.balls > 0 || b.runs > 0) recordHigh(b.name, fmt, b.runs, !b.out);
      }
    }
  }
  for (const row of ballInningsAgg) {
    const fmt = matchFormatMap.get(row._id.matchId);
    if (!fmt) continue;
    recordHigh(row._id.batsman, fmt, row.runs, row.dismissed === 0);
  }

  const seen = new Set<string>();
  const profiles: PlayerProfile[] = [];

  for (const [shortName, roster] of Object.entries(FRANCHISE_ROSTERS)) {
    for (let idx = 0; idx < roster.squad.length; idx++) {
      const member = roster.squad[idx];
      if (seen.has(member.name)) continue;
      seen.add(member.name);

      const seed = hashString(`${member.name}-${shortName}`);
      const styles = inferStyles(member.role, seed);
      const t20 = buildCareerFormatStat('T20', member.role, seed);
      const odi = buildCareerFormatStat('ODI', member.role, seed);
      const test = buildCareerFormatStat('TEST', member.role, seed);

      const profile: PlayerProfile = {
        name: member.name,
        slug: encodeURIComponent(member.name),
        teamShortName: shortName,
        teamName: roster.name,
        teamColor: roster.color,
        role: member.role,
        jerseyNumber: ((seed % 98) + 1),
        nationality: TEAM_NATIONALITY[shortName] || 'International',
        age: 21 + (seed % 14),
        battingStyle: styles.battingStyle,
        bowlingStyle: styles.bowlingStyle,
        debutYear: 2016 + (seed % 9),
        bio: `${member.name} is a key ${member.role.toLowerCase()} for ${roster.name} (${shortName}), featuring across T20, ODI, and Test cricket with ${styles.battingStyle.toLowerCase()} and ${styles.bowlingStyle.toLowerCase()}.`,
        stats: {
          ALL: combineFormatStats(t20, odi, test),
          T20: t20,
          ODI: odi,
          TEST: test,
        },
        livePerformances: [],
      };

      applyLiveMatchStats(profile, liveMatches as unknown as IMatch[]);
      const extraMap = extraHighScores.get(member.name.toLowerCase());
      if (extraMap) {
        let changed = false;
        for (const fmt of ['T20', 'ODI', 'TEST'] as const) {
          const rec = extraMap.get(fmt);
          if (!rec) continue;
          const target = profile.stats[fmt];
          if (
            rec.score > target.highestScore ||
            (rec.score === target.highestScore && rec.notOut && !target.highestNotOut)
          ) {
            target.highestScore = rec.score;
            target.highestNotOut = rec.notOut;
            changed = true;
          }
        }
        if (changed) {
          profile.stats.ALL = combineFormatStats(
            profile.stats.T20,
            profile.stats.ODI,
            profile.stats.TEST
          );
        }
      }
      profiles.push(profile);
    }
  }

  return profiles;
}

export async function getPlayerProfileByName(nameQuery: string): Promise<PlayerProfile | null> {
  const decoded = decodeURIComponent(nameQuery).trim().toLowerCase();
  const all = await getAllPlayerProfiles();
  return all.find((p) => p.name.toLowerCase() === decoded) || null;
}

export interface PlayerHighestScoreResult {
  playerName: string;
  highestScore: number;
  notOut: boolean;
  format: StatsFormat;
  scope: 'match' | 'innings' | 'career';
  inningsCount: number;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Unified highest-score calculation shared by both Player Profile and Ask the Match.
 * Separates individual innings (never summing across Test innings) and excludes extras.
 */
export async function getPlayerHighestScore(
  playerName: string,
  scope?: { format?: StatsFormat; matchId?: string; innings?: number }
): Promise<PlayerHighestScoreResult | null> {
  const cleanName = playerName.trim();
  if (!cleanName) return null;

  // Match- or innings-scoped highest score from Ball + Match/MatchHistory records
  if (scope?.matchId) {
    const nameRegex = new RegExp(`^${escapeRegExp(cleanName)}$`, 'i');
    const ballQuery: Record<string, unknown> = {
      matchId: scope.matchId,
      batsman: { $regex: nameRegex },
    };
    if (scope.innings) {
      ballQuery.innings = scope.innings;
    }

    const [balls, matchDoc, historyDoc] = await Promise.all([
      Ball.find(ballQuery).lean(),
      Match.findOne({ matchId: scope.matchId }).lean(),
      MatchHistory.findOne({ matchId: scope.matchId }).lean(),
    ]);

    const detectedFmt = ((matchDoc?.format || historyDoc?.format || scope.format || 'T20') as StatsFormat);
    const inningsScores = new Map<number, { runs: number; notOut: boolean; balls: number }>();

    // 1. Aggregate Ball-by-Ball per individual innings (excluding extras via batRuns)
    for (const b of balls) {
      const entry = inningsScores.get(b.innings) || { runs: 0, notOut: true, balls: 0 };
      entry.runs += Number(b.batRuns || 0);
      if (b.extraType !== 'wide') entry.balls += 1;
      if (b.wicket) entry.notOut = false;
      inningsScores.set(b.innings, entry);
    }

    // 2. Supplement from Match / MatchHistory scorecard if an innings has no Ball records
    if (matchDoc) {
      if (matchDoc.innings1Summary?.batsmanStats && (!scope.innings || scope.innings === 1) && !inningsScores.has(1)) {
        const b1 = matchDoc.innings1Summary.batsmanStats.find((s) => nameRegex.test(s.name));
        if (b1 && (b1.balls > 0 || b1.runs > 0)) {
          inningsScores.set(1, { runs: b1.runs, notOut: !b1.out, balls: b1.balls });
        }
      }
      const curInn = matchDoc.innings || 1;
      if ((!scope.innings || scope.innings === curInn) && !inningsScores.has(curInn)) {
        const bCur = matchDoc.batsmanStats?.find((s) => nameRegex.test(s.name));
        if (bCur && (bCur.balls > 0 || bCur.runs > 0)) {
          inningsScores.set(curInn, { runs: bCur.runs, notOut: !bCur.out, balls: bCur.balls });
        }
      }
    }

    if (historyDoc?.scorecard) {
      const sc = historyDoc.scorecard;
      if ((!scope.innings || scope.innings === 1) && !inningsScores.has(1)) {
        const b1 = sc.innings1?.batsmanStats?.find((s) => nameRegex.test(s.name));
        if (b1 && (b1.balls > 0 || b1.runs > 0)) {
          inningsScores.set(1, { runs: b1.runs, notOut: !b1.out, balls: b1.balls });
        }
      }
      if ((!scope.innings || scope.innings === 2) && !inningsScores.has(2)) {
        const b2 = sc.innings2?.batsmanStats?.find((s) => nameRegex.test(s.name));
        if (b2 && (b2.balls > 0 || b2.runs > 0)) {
          inningsScores.set(2, { runs: b2.runs, notOut: !b2.out, balls: b2.balls });
        }
      }
    }

    if (inningsScores.size === 0) return null;

    let best: { runs: number; notOut: boolean } | null = null;
    for (const val of inningsScores.values()) {
      if (!best || val.runs > best.runs || (val.runs === best.runs && val.notOut && !best.notOut)) {
        best = { runs: val.runs, notOut: val.notOut };
      }
    }

    return best
      ? {
          playerName: cleanName,
          highestScore: best.runs,
          notOut: best.notOut,
          format: detectedFmt,
          scope: scope.innings ? 'innings' : 'match',
          inningsCount: inningsScores.size,
        }
      : null;
  }

  // Career / format-scoped highest score: exact same source of truth as Player Profile page
  const fmt: StatsFormat = scope?.format || 'ALL';
  const profile = await getPlayerProfileByName(cleanName);
  if (profile) {
    const stat = profile.stats[fmt];
    return {
      playerName: profile.name,
      highestScore: stat.highestScore,
      notOut: stat.highestNotOut,
      format: fmt,
      scope: 'career',
      inningsCount: stat.innings,
    };
  }

  // Fallback for players present only in Ball/Match records (not in FRANCHISE_ROSTERS)
  const nameRegex = new RegExp(`^${escapeRegExp(cleanName)}$`, 'i');
  const [balls, matches] = await Promise.all([
    Ball.find({ batsman: { $regex: nameRegex } }).lean(),
    Match.find({ 'batsmanStats.name': { $regex: nameRegex } }).lean(),
  ]);

  const matchFormatById = new Map<string, 'T20' | 'ODI' | 'TEST'>();
  for (const m of matches) {
    matchFormatById.set(m.matchId, (m.format || 'T20') as 'T20' | 'ODI' | 'TEST');
  }
  if (balls.length > 0) {
    const extraMatchIds = [...new Set(balls.map((b) => b.matchId))].filter((id) => !matchFormatById.has(id));
    if (extraMatchIds.length > 0) {
      const moreMatches = await Match.find({ matchId: { $in: extraMatchIds } }).lean();
      for (const m of moreMatches) {
        matchFormatById.set(m.matchId, (m.format || 'T20') as 'T20' | 'ODI' | 'TEST');
      }
    }
  }

  const inningsMap = new Map<string, { runs: number; notOut: boolean }>();
  for (const b of balls) {
    const mFmt = matchFormatById.get(b.matchId) || 'T20';
    if (fmt !== 'ALL' && mFmt !== fmt) continue;
    const key = `${b.matchId}::${b.innings}`;
    const entry = inningsMap.get(key) || { runs: 0, notOut: true };
    entry.runs += Number(b.batRuns || 0);
    if (b.wicket) entry.notOut = false;
    inningsMap.set(key, entry);
  }
  for (const m of matches) {
    const mFmt = (m.format || 'T20') as 'T20' | 'ODI' | 'TEST';
    if (fmt !== 'ALL' && mFmt !== fmt) continue;
    const curKey = `${m.matchId}::${m.innings || 1}`;
    if (!inningsMap.has(curKey)) {
      const stat = m.batsmanStats.find((s) => nameRegex.test(s.name));
      if (stat && (stat.balls > 0 || stat.runs > 0)) {
        inningsMap.set(curKey, { runs: stat.runs, notOut: !stat.out });
      }
    }
  }

  if (inningsMap.size === 0) return null;

  let best: { runs: number; notOut: boolean } | null = null;
  for (const val of inningsMap.values()) {
    if (!best || val.runs > best.runs || (val.runs === best.runs && val.notOut && !best.notOut)) {
      best = val;
    }
  }

  return best
    ? {
        playerName: cleanName,
        highestScore: best.runs,
        notOut: best.notOut,
        format: fmt,
        scope: 'career',
        inningsCount: inningsMap.size,
      }
    : null;
}

export interface LeaderFilterOptions {
  teamShortNames?: string[];
  nationality?: string;
}

export async function getFormatLeaders(
  format: StatsFormat,
  filter?: LeaderFilterOptions
): Promise<FormatLeadersResponse> {
  let all = await getAllPlayerProfiles();
  if (filter?.teamShortNames && filter.teamShortNames.length > 0) {
    const allowed = new Set(filter.teamShortNames.map((t) => t.toUpperCase()));
    all = all.filter((p) => allowed.has(p.teamShortName.toUpperCase()));
  }
  if (filter?.nationality) {
    const nat = filter.nationality.toLowerCase();
    all = all.filter((p) => p.nationality.toLowerCase() === nat);
  }
  const toLeader = (
    p: PlayerProfile,
    value: string,
    numericValue: number,
    subLabel: string
  ): LeaderItem => ({
    name: p.name,
    teamShortName: p.teamShortName,
    teamName: p.teamName,
    teamColor: p.teamColor,
    role: p.role,
    value,
    numericValue,
    subLabel,
  });

  const mostRuns = [...all]
    .sort((a, b) => b.stats[format].runs - a.stats[format].runs)
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        `${p.stats[format].runs}`,
        p.stats[format].runs,
        `Avg ${p.stats[format].battingAvg} • SR ${p.stats[format].strikeRate}`
      )
    );

  const highestScore = [...all]
    .sort((a, b) => b.stats[format].highestScore - a.stats[format].highestScore)
    .slice(0, 8)
    .map((p) => {
      const s = p.stats[format];
      return toLeader(
        p,
        `${s.highestScore}${s.highestNotOut ? '*' : ''}`,
        s.highestScore,
        `${s.innings} inns • ${s.hundreds}x100 / ${s.fifties}x50`
      );
    });

  const mostWickets = [...all]
    .filter((p) => p.stats[format].wickets > 0)
    .sort((a, b) => b.stats[format].wickets - a.stats[format].wickets)
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        `${p.stats[format].wickets}`,
        p.stats[format].wickets,
        `Econ ${p.stats[format].economy} • BBI ${p.stats[format].bestBowling}`
      )
    );

  const bestBowling = [...all]
    .filter((p) => p.stats[format].bestBowlingWickets > 0)
    .sort((a, b) => {
      const sa = a.stats[format];
      const sb = b.stats[format];
      if (sb.bestBowlingWickets !== sa.bestBowlingWickets) {
        return sb.bestBowlingWickets - sa.bestBowlingWickets;
      }
      return sa.bestBowlingRuns - sb.bestBowlingRuns;
    })
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        p.stats[format].bestBowling,
        p.stats[format].bestBowlingWickets * 1000 - p.stats[format].bestBowlingRuns,
        `${p.stats[format].wickets} wkts • ${p.stats[format].fiveWickets}x5W`
      )
    );

  const mostSixes = [...all]
    .sort((a, b) => b.stats[format].sixes - a.stats[format].sixes)
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        `${p.stats[format].sixes}`,
        p.stats[format].sixes,
        `${p.stats[format].fours} fours • ${p.stats[format].runs} runs`
      )
    );

  const mostFours = [...all]
    .sort((a, b) => b.stats[format].fours - a.stats[format].fours)
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        `${p.stats[format].fours}`,
        p.stats[format].fours,
        `${p.stats[format].sixes} sixes • ${p.stats[format].runs} runs`
      )
    );

  const bestAverage = [...all]
    .filter((p) => p.stats[format].innings >= 10)
    .sort((a, b) => b.stats[format].battingAvg - a.stats[format].battingAvg)
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        `${p.stats[format].battingAvg}`,
        p.stats[format].battingAvg,
        `${p.stats[format].runs} runs • HS ${p.stats[format].highestScore}`
      )
    );

  const mostFifties = [...all]
    .sort((a, b) => b.stats[format].fifties - a.stats[format].fifties)
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        `${p.stats[format].fifties}`,
        p.stats[format].fifties,
        `${p.stats[format].hundreds} hundreds • ${p.stats[format].runs} runs`
      )
    );

  const bestStrikeRate = [...all]
    .filter((p) => p.stats[format].ballsFaced >= 150)
    .sort((a, b) => b.stats[format].strikeRate - a.stats[format].strikeRate)
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        `${p.stats[format].strikeRate}`,
        p.stats[format].strikeRate,
        `${p.stats[format].runs} runs (${p.stats[format].ballsFaced} balls)`
      )
    );

  const bestEconomy = [...all]
    .filter((p) => p.stats[format].overs >= 25)
    .sort((a, b) => a.stats[format].economy - b.stats[format].economy)
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        `${p.stats[format].economy}`,
        p.stats[format].economy,
        `${p.stats[format].overs} ov • ${p.stats[format].wickets} wkts`
      )
    );

  const mostHundreds = [...all]
    .sort((a, b) => {
      const sa = a.stats[format];
      const sb = b.stats[format];
      if (sb.hundreds !== sa.hundreds) return sb.hundreds - sa.hundreds;
      return sb.fifties - sa.fifties;
    })
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        `${p.stats[format].hundreds}`,
        p.stats[format].hundreds,
        `${p.stats[format].fifties} fifties • HS ${p.stats[format].highestScore}`
      )
    );

  const mostCatches = [...all]
    .sort((a, b) => b.stats[format].catches - a.stats[format].catches)
    .slice(0, 8)
    .map((p) =>
      toLeader(
        p,
        `${p.stats[format].catches}`,
        p.stats[format].catches,
        `${p.stats[format].stumpings} stumpings • ${p.stats[format].matches} matches`
      )
    );

  return {
    format,
    mostRuns,
    highestScore,
    mostWickets,
    bestBowling,
    mostSixes,
    mostFours,
    bestStrikeRate,
    bestAverage,
    bestEconomy,
    mostHundreds,
    mostFifties,
    mostCatches,
  };
}
