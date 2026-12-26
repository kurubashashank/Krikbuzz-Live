import { Ball, IBall } from '../models/Ball';
import { IMatch, Match } from '../models/Match';
import { formatOvers } from './cricketEngine';

export interface BallDerivedBatting {
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  dotBalls: number;
  dotBallPct: number | null;
  strikeRate: number | null;
  dismissals: number;
  battingAvg: number | null;
  out: boolean;
}

export interface BallDerivedBowling {
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  economy: number | null;
  bowlingAvg: number | null;
  bowlingStrikeRate: number | null;
  maidens: number;
  wides: number;
  noBalls: number;
}

export interface PlayerMatchComputation {
  name: string;
  batting: BallDerivedBatting;
  bowling: BallDerivedBowling;
}

function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Optimal string alignment (Damerau-Levenshtein) distance so transpositions
 * like "Hedge" vs "Hegde" cost 1 edit instead of 2.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[m][n];
}

export interface PlayerResolutionResult {
  matched: string[];
  ambiguous: string[];
  unmatchedMentionedName: boolean;
}

const STOP_WORDS = new Set([
  'what', 'is', 'the', 'of', 'for', 'in', 'how', 'many', 'has', 'have', 'had',
  'who', 'are', 'was', 'were', 'runs', 'run', 'balls', 'ball', 'faced', 'strike',
  'rate', 'sr', 'average', 'avg', 'fours', 'four', '4s', 'sixes', 'six', '6s',
  'wickets', 'wicket', 'wkts', 'economy', 'econ', 'overs', 'over', 'bowled',
  'maidens', 'maiden', 'dot', 'percentage', 'match', 'matches', 'this', 'current', 'innings',
  'today', 'live', 't20', 'odi', 'test', 'ipl', 'all', 'formats', 'format',
  'compare', 'and', 'with', 'or', 'his', 'he', 'him', 'her', 'she', 'their',
  'tell', 'me', 'about', 'stats', 'score', 'scored', 'hit', 'taken', 'took',
  'player', 'players', 'batter', 'batsman', 'bowler', 'best', 'highest', 'most',
  'top', 'last', 'year', 'career', 'overall', 'india', 'chennai', 'mumbai',
  'bengaluru', 'bangalore', 'australia', 'england', 'rajasthan', 'kolkata', 'delhi',
  'will', 'would', 'may', 'might', 'can', 'could', 'shall', 'should', 'do', 'does',
  'win', 'wins', 'won', 'winning', 'lose', 'lost', 'predict', 'prediction', 'chances',
  'chance', 'favourite', 'favorite', 'why', 'give', 'short', 'based', 'on', 'final',
  'required', 'needed', 'target', 'projected', 'capital', 'country', 'city', 'france',
  'paris', 'world', 'cup', 'good', 'bad', 'better', 'new', 'old', 'big', 'small',
  'high', 'low', 'long', 'next', 'prev', 'previous', 'first', 'second', 'third',
  'fourth', 'one', 'two', 'three', 'four', 'five', 'seven', 'eight', 'nine', 'ten',
  'more', 'less', 'than', 'from', 'into', 'onto', 'without', 'between', 'among',
  'explain', 'show', 'list', 'ask', 'super', 'kings', 'royals', 'indians', 'capitals',
  'knights', 'sunrisers', 'challengers', 'women', 'tigers', 'lions', 'sparks',
  'hyderabad', 'punjab', 'gujarat', 'lucknow', 'south', 'africa', 'karnataka', 'maharashtra',
  'team', 'teams', 'game', 'games', 'series', 'points', 'table', 'standings', 'leaderboard',
  'awards', 'award', 'chat', 'fans', 'fan', 'work', 'works', 'rule', 'rules', 'vs',
]);

/**
 * Dynamically resolves one or more player names from a natural-language question
 * against the supplied list of known players (exact, fuzzy Damerau-Levenshtein, or token match).
 */
export function resolvePlayersInQuestion(
  question: string,
  candidates: string[],
  contextText?: string
): PlayerResolutionResult {
  const normQ = normalizeName(question);
  const qTokens = normQ.split(' ').filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  const uniqueCandidates = Array.from(new Set(candidates));

  // 1. Exact full-name substring matches
  const exactMatches: string[] = [];
  for (const name of uniqueCandidates) {
    const normName = normalizeName(name);
    if (normName && normQ.includes(normName)) {
      exactMatches.push(name);
    }
  }
  if (exactMatches.length > 0) {
    return { matched: exactMatches, ambiguous: [], unmatchedMentionedName: false };
  }

  // 2. Fuzzy 2-word / full-name window matching (catches "arjun hedge" -> "Arjun Hegde")
  if (qTokens.length >= 2) {
    const fuzzyPairs: Array<{ name: string; dist: number }> = [];
    for (let i = 0; i < qTokens.length - 1; i++) {
      const pair = `${qTokens[i]} ${qTokens[i + 1]}`;
      for (const name of uniqueCandidates) {
        const normName = normalizeName(name);
        const dist = damerauLevenshtein(pair, normName);
        if (dist <= 2) {
          fuzzyPairs.push({ name, dist });
        }
      }
    }
    if (fuzzyPairs.length > 0) {
      fuzzyPairs.sort((a, b) => a.dist - b.dist);
      const bestDist = fuzzyPairs[0].dist;
      const bestNames = Array.from(
        new Set(fuzzyPairs.filter((f) => f.dist === bestDist).map((f) => f.name))
      );
      if (bestNames.length === 1) {
        return { matched: bestNames, ambiguous: [], unmatchedMentionedName: false };
      }
      return { matched: [], ambiguous: bestNames, unmatchedMentionedName: false };
    }
  }

  // 3. Single-token matching (exact non-stopword first name or surname, >= 4 chars)
  //    Never run fuzzy edit-distance on single words so common words never match unrelated players.
  if (qTokens.length > 0) {
    const tokenHits = new Set<string>();
    for (const qt of qTokens) {
      if (qt.length < 4) continue;
      for (const name of uniqueCandidates) {
        const parts = normalizeName(name).split(' ');
        for (const part of parts) {
          if (part === qt) {
            tokenHits.add(name);
          }
        }
      }
    }
    const hits = Array.from(tokenHits);
    if (hits.length === 1) {
      return { matched: hits, ambiguous: [], unmatchedMentionedName: false };
    }
    if (hits.length > 1) {
      return { matched: [], ambiguous: hits, unmatchedMentionedName: false };
    }
  }

  // 4. Pronoun / follow-up context resolution ("his strike rate", "he", "him")
  const usesPronounOrImplicit =
    /\b(his|he|him|her|she|their)\b/i.test(question) ||
    /^(what about|how many|what is the sr|what is the strike rate|what is the average|and)\b/i.test(
      question.trim()
    );
  if (usesPronounOrImplicit && contextText) {
    const normCtx = normalizeName(contextText);
    const ctxHits = uniqueCandidates.filter((n) => normCtx.includes(normalizeName(n)));
    if (ctxHits.length > 0) {
      return { matched: [ctxHits[ctxHits.length - 1]], ambiguous: [], unmatchedMentionedName: false };
    }
  }

  // 5. Detect if user likely named an unknown player (e.g. "SR of Virat Kohli" when not in DB)
  const hasUnknownToken = qTokens.some((t) => t.length >= 3);
  return { matched: [], ambiguous: [], unmatchedMentionedName: hasUnknownToken };
}

/**
 * Pure deterministic cricket statistics calculator directly from stored Ball documents.
 */
export function computePlayerStatsFromBalls(
  playerName: string,
  balls: IBall[],
  match?: Pick<IMatch, 'batsmanStats' | 'innings1Summary'> | null
): PlayerMatchComputation {
  // Batting
  const batBalls = balls.filter((b) => b.batsman === playerName);
  let runs = 0;
  let ballsFaced = 0;
  let fours = 0;
  let sixes = 0;
  let dotBalls = 0;
  let dismissals = 0;

  for (const b of batBalls) {
    runs += b.batRuns;
    if (b.extraType !== 'wide') {
      ballsFaced += 1;
      if (b.batRuns === 0) dotBalls += 1;
    }
    if (b.batRuns === 4) fours += 1;
    if (b.batRuns === 6) sixes += 1;
    if (b.wicket) dismissals += 1;
  }

  // Fallback to match batsmanStats if balls array is empty or missing dismissal flag
  if (match) {
    const statCur = match.batsmanStats.find((s) => s.name === playerName);
    const statInn1 = match.innings1Summary?.batsmanStats?.find((s) => s.name === playerName);
    if (dismissals === 0 && (statCur?.out || statInn1?.out)) {
      dismissals = (statCur?.out ? 1 : 0) + (statInn1?.out ? 1 : 0);
    }
    if (ballsFaced === 0 && (statCur || statInn1)) {
      runs = (statCur?.runs || 0) + (statInn1?.runs || 0);
      ballsFaced = (statCur?.balls || 0) + (statInn1?.balls || 0);
      fours = (statCur?.fours || 0) + (statInn1?.fours || 0);
      sixes = (statCur?.sixes || 0) + (statInn1?.sixes || 0);
    }
  }

  const strikeRate = ballsFaced > 0 ? Number(((runs / ballsFaced) * 100).toFixed(2)) : null;
  const dotBallPct = ballsFaced > 0 ? Number(((dotBalls / ballsFaced) * 100).toFixed(1)) : null;
  const battingAvg = dismissals > 0 ? Number((runs / dismissals).toFixed(2)) : null;

  // Bowling
  const bowlBalls = balls.filter((b) => b.bowler === playerName);
  let legalBalls = 0;
  let runsConceded = 0;
  let wickets = 0;
  let wides = 0;
  let noBalls = 0;
  const overMap = new Map<string, { legal: number; runs: number }>();

  for (const b of bowlBalls) {
    const isLegal = b.extraType !== 'wide' && b.extraType !== 'no_ball';
    const conceded = b.extraType === 'bye' || b.extraType === 'leg_bye' ? 0 : b.runs;
    runsConceded += conceded;
    if (isLegal) legalBalls += 1;
    if (b.extraType === 'wide') wides += 1;
    if (b.extraType === 'no_ball') noBalls += 1;
    if (b.wicket && b.wicketType !== 'run_out') wickets += 1;

    const key = `${b.innings}-${b.over}`;
    const entry = overMap.get(key) || { legal: 0, runs: 0 };
    if (isLegal) entry.legal += 1;
    entry.runs += conceded;
    overMap.set(key, entry);
  }

  let maidens = 0;
  for (const entry of overMap.values()) {
    if (entry.legal >= 6 && entry.runs === 0) maidens += 1;
  }

  const overs = formatOvers(legalBalls);
  const economy = legalBalls > 0 ? Number((runsConceded / (legalBalls / 6)).toFixed(2)) : null;
  const bowlingAvg = wickets > 0 ? Number((runsConceded / wickets).toFixed(2)) : null;
  const bowlingStrikeRate = wickets > 0 ? Number((legalBalls / wickets).toFixed(2)) : null;

  return {
    name: playerName,
    batting: {
      runs,
      ballsFaced,
      fours,
      sixes,
      dotBalls,
      dotBallPct,
      strikeRate,
      dismissals,
      battingAvg,
      out: dismissals > 0,
    },
    bowling: {
      legalBalls,
      overs,
      runsConceded,
      wickets,
      economy,
      bowlingAvg,
      bowlingStrikeRate,
      maidens,
      wides,
      noBalls,
    },
  };
}

export function formatPlayerMatchStatAnswer(
  comp: PlayerMatchComputation,
  question: string
): { answer: string; chipSubtitle: string } | null {
  const q = question.toLowerCase();
  const { name, batting, bowling } = comp;

  if (/\b(strike rate|sr)\b/.test(q) && !/\bbowling strike rate\b/.test(q)) {
    if (batting.ballsFaced === 0 || batting.strikeRate === null) {
      return {
        answer: `Strike rate is unavailable because ${name} has not faced any balls in this match.`,
        chipSubtitle: '0 balls',
      };
    }
    return {
      answer: `${name}'s strike rate is ${batting.strikeRate}.`,
      chipSubtitle: `SR ${batting.strikeRate}`,
    };
  }

  if (/\b(balls faced|balls|deliveries)\b/.test(q)) {
    return {
      answer: `${name} has faced ${batting.ballsFaced} ball${batting.ballsFaced === 1 ? '' : 's'}.`,
      chipSubtitle: `${batting.ballsFaced} balls`,
    };
  }

  if (/\b(fours|four|4s)\b/.test(q) && !/\b(sixes|six|6s)\b/.test(q)) {
    return {
      answer: `${name} has hit ${batting.fours} four${batting.fours === 1 ? '' : 's'}.`,
      chipSubtitle: `${batting.fours} fours`,
    };
  }

  if (/\b(sixes|six|6s)\b/.test(q) && !/\b(fours|four|4s)\b/.test(q)) {
    return {
      answer: `${name} has hit ${batting.sixes} six${batting.sixes === 1 ? '' : 'es'}.`,
      chipSubtitle: `${batting.sixes} sixes`,
    };
  }

  if (/\b(boundaries|boundary)\b/.test(q) || (/\bfours\b/.test(q) && /\bsixes\b/.test(q))) {
    return {
      answer: `${name} has hit ${batting.fours} four(s) and ${batting.sixes} six(es).`,
      chipSubtitle: `${batting.fours}x4 • ${batting.sixes}x6`,
    };
  }

  if (/\b(average|avg)\b/.test(q)) {
    if (batting.battingAvg === null) {
      return {
        answer: `Batting average in this match is unavailable because ${name} is not out (${batting.runs} runs).`,
        chipSubtitle: `${batting.runs}*`,
      };
    }
    return {
      answer: `${name}'s batting average in this match is ${batting.battingAvg}.`,
      chipSubtitle: `Avg ${batting.battingAvg}`,
    };
  }

  if (/\b(dot ball|dots)\b/.test(q)) {
    if (batting.dotBallPct === null) {
      return {
        answer: `Dot-ball percentage is unavailable because ${name} has not faced any balls.`,
        chipSubtitle: '0 balls',
      };
    }
    return {
      answer: `${name}'s dot-ball percentage is ${batting.dotBallPct}% (${batting.dotBalls} dot balls).`,
      chipSubtitle: `${batting.dotBallPct}% dots`,
    };
  }

  if (/\b(economy|econ)\b/.test(q)) {
    if (bowling.economy === null) {
      return {
        answer: `Economy rate is unavailable because ${name} has not bowled any legal deliveries in this match.`,
        chipSubtitle: '0.0 ov',
      };
    }
    return {
      answer: `${name}'s economy rate is ${bowling.economy}.`,
      chipSubtitle: `Econ ${bowling.economy}`,
    };
  }

  if (/\b(wickets|wicket|wkts)\b/.test(q)) {
    return {
      answer: `${name} has taken ${bowling.wickets} wicket${bowling.wickets === 1 ? '' : 's'}.`,
      chipSubtitle: `${bowling.wickets} wkts`,
    };
  }

  if (/\b(overs|over)\b/.test(q)) {
    return {
      answer: `${name} has bowled ${bowling.overs} overs.`,
      chipSubtitle: `${bowling.overs} ov`,
    };
  }

  if (/\b(maidens|maiden)\b/.test(q)) {
    return {
      answer: `${name} has bowled ${bowling.maidens} maiden over${bowling.maidens === 1 ? '' : 's'}.`,
      chipSubtitle: `${bowling.maidens}M`,
    };
  }

  // Do not confuse highest score / personal best / career-best / total career runs with current match runs
  if (
    /(highest\s*(individual\s*)?score|highest\s*number\s*of\s*runs|career[- ]?best|personal\s*best|best\s*score|\bhs\b|scored\s*(the\s*)?highest|total\s*(career\s*)?runs|career\s*runs)/i.test(
      q
    )
  ) {
    return null;
  }

  if (/\b(runs|run|score|scored)\b/.test(q)) {
    return {
      answer: `${name} has scored ${batting.runs} run${batting.runs === 1 ? '' : 's'}.`,
      chipSubtitle: `${batting.runs} runs`,
    };
  }

  return null;
}

export async function getMatchBallFactsForPlayer(
  matchId: string,
  playerName: string,
  inningsFilter?: number
): Promise<{ match: IMatch | null; comp: PlayerMatchComputation }> {
  const match = await Match.findOne({ matchId });
  const ballQuery: Record<string, unknown> = { matchId };
  if (inningsFilter) ballQuery.innings = inningsFilter;
  const balls = await Ball.find(ballQuery).sort({ seq: 1 }).lean();
  const comp = computePlayerStatsFromBalls(playerName, balls as unknown as IBall[], match);
  return { match, comp };
}
