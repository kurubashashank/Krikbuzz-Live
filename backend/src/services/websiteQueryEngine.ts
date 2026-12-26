import mongoose from 'mongoose';
import { Ball } from '../models/Ball';
import { ChatMessage } from '../models/ChatMessage';
import { IMatch, Match } from '../models/Match';
import { IMatchHistory, MatchHistory } from '../models/MatchHistory';
import { Prediction } from '../models/Prediction';
import { answerMatchQuestion } from './aiService';
import { calculateRequiredRunRate, calculateRunRate, formatOvers } from './cricketEngine';
import { getMatchBallFactsForPlayer } from './cricketIntelligenceService';
import { computeMatchAwardsAndStats } from './matchAwardsService';
import { getAllPlayerProfiles, getFormatLeaders, StatsFormat } from './playerStatsService';
import { getMatchLeaderboard } from './predictionService';
import { getFormatStandingsData, getSeriesCatalogData, StandingEntry } from './standingsAndSeriesService';
import { FRANCHISE_ROSTERS } from './teamRosters';

export interface WebsiteQueryInput {
  matchId: string;
  question: string;
  previousQuestion?: string;
  previousAnswer?: string;
  userId?: string;
  userName?: string;
  timezoneOffsetMinutes?: number;
}

export interface WebsitePlayerChip {
  name: string;
  slug?: string;
  teamShortName: string;
  teamColor: string;
  subtitle?: string;
}

export interface WebsiteQueryResult {
  handled: boolean;
  answer: string;
  players?: WebsitePlayerChip[];
  showPlayersHub?: boolean;
  source?: string;
  totalCount?: number;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const READ_CACHE = new Map<string, CacheEntry<unknown>>();
const CACHE_TTL_MS = 4000;
const QUERY_TIMEOUT_MS = 5000;

async function cachedRead<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = READ_CACHE.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.value as T;
  }
  const value = await loader();
  READ_CACHE.set(key, { value, expiresAt: now + CACHE_TTL_MS });
  return value;
}

/**
 * Reusable Data Source Registry connecting WebsiteQueryEngine intents to
 * existing backend services and MongoDB models with bounded timeouts.
 */
export const DATA_SOURCE_REGISTRY = {
  liveMatches: async (filter: {
    format?: 'T20' | 'ODI' | 'TEST';
    matchCategory?: 'International' | 'League' | 'Domestic' | 'Women';
    teamNames?: string[];
  }) => {
    const query: Record<string, unknown> = {
      status: { $in: ['live', 'innings_break'] },
    };
    if (filter.format) query.format = filter.format;
    if (filter.matchCategory) query.matchCategory = filter.matchCategory;
    const matches = await Match.find(query).sort({ createdAt: 1 }).maxTimeMS(QUERY_TIMEOUT_MS).lean();
    if (!filter.teamNames || filter.teamNames.length === 0) return matches;
    const needles = filter.teamNames.map((t) => t.toLowerCase());
    return matches.filter((m) =>
      m.teams.some(
        (t) =>
          needles.includes(t.shortName.toLowerCase()) ||
          needles.some((n) => t.name.toLowerCase().includes(n))
      )
    );
  },

  fixtures: async (filter: {
    category?: 'upcoming' | 'completed';
    format?: 'T20' | 'ODI' | 'TEST';
    matchCategory?: 'International' | 'League' | 'Domestic' | 'Women';
    teamNames?: string[];
    limit?: number;
  }) => {
    const query: Record<string, unknown> = {};
    if (filter.category) query.category = filter.category;
    if (filter.format) query.format = filter.format;
    if (filter.matchCategory) query.matchCategory = filter.matchCategory;
    const sortDir = filter.category === 'completed' ? -1 : 1;
    const docs = await MatchHistory.find(query)
      .sort({ scheduledAt: sortDir })
      .limit(Math.min(filter.limit || 25, 50))
      .maxTimeMS(QUERY_TIMEOUT_MS)
      .lean();
    if (!filter.teamNames || filter.teamNames.length === 0) return docs;
    const needles = filter.teamNames.map((t) => t.toLowerCase());
    return docs.filter((d) =>
      [d.team1.shortName, d.team1.name, d.team2.shortName, d.team2.name].some(
        (val) =>
          needles.includes(val.toLowerCase()) ||
          needles.some((n) => val.toLowerCase().includes(n))
      )
    );
  },

  matchScorecard: async (targetMatchId: string) => {
    const [live, history] = await Promise.all([
      Match.findOne({ matchId: targetMatchId }).maxTimeMS(QUERY_TIMEOUT_MS).lean(),
      MatchHistory.findOne({ matchId: targetMatchId }).maxTimeMS(QUERY_TIMEOUT_MS).lean(),
    ]);
    return { live, history };
  },

  commentary: async (targetMatchId: string, limit = 50) => {
    return Ball.find({ matchId: targetMatchId })
      .sort({ seq: -1 })
      .limit(Math.min(limit, 120))
      .maxTimeMS(QUERY_TIMEOUT_MS)
      .lean();
  },

  playerStats: {
    getAll: getAllPlayerProfiles,
    getLeaders: getFormatLeaders,
  },

  teamStandings: () => cachedRead('standings', getFormatStandingsData),
  seriesFixtures: () => cachedRead('series', getSeriesCatalogData),
  leaderboard: (targetMatchId: string) => getMatchLeaderboard(targetMatchId),

  userPredictions: async (userId: string, targetMatchId?: string) => {
    const query: Record<string, unknown> = {
      userId: new mongoose.Types.ObjectId(userId),
    };
    if (targetMatchId) query.matchId = targetMatchId;
    return Prediction.find(query)
      .sort({ createdAt: -1 })
      .limit(20)
      .maxTimeMS(QUERY_TIMEOUT_MS)
      .lean();
  },

  fanChat: async (targetMatchId: string, limit = 10) => {
    return ChatMessage.find({ matchId: targetMatchId })
      .sort({ timestamp: -1 })
      .limit(Math.min(limit, 25))
      .maxTimeMS(QUERY_TIMEOUT_MS)
      .lean();
  },
};

function detectFormat(text: string): 'T20' | 'ODI' | 'TEST' | undefined {
  if (/\b(t20s?|t20is?|ipl|wpl|premier league)\b/i.test(text)) return 'T20';
  if (/\b(odis?|one[- ]day)\b/i.test(text)) return 'ODI';
  if (/\b(tests?|test match|test matches|ranji|red[- ]ball)\b/i.test(text)) return 'TEST';
  return undefined;
}

function detectMatchCategory(
  text: string
): 'International' | 'League' | 'Domestic' | 'Women' | undefined {
  if (/\b(women|womens|women's|queens|sparks|wpl)\b/i.test(text)) return 'Women';
  if (/\b(domestic|ranji|karnataka|maharashtra)\b/i.test(text)) return 'Domestic';
  if (/\b(league|ipl|kpl|premier)\b/i.test(text)) return 'League';
  if (/\b(international)\b/i.test(text)) return 'International';
  return undefined;
}

function extractTeamMatches(text: string): Array<{ shortName: string; name: string; rosterKey: string }> {
  const lower = text.toLowerCase();
  const matched: Array<{ shortName: string; name: string; rosterKey: string }> = [];
  const seen = new Set<string>();

  const isWomenContext = /\b(women|womens|women's|queens|sparks|wpl|indw|ausw)\b/i.test(lower);
  for (const [rosterKey, roster] of Object.entries(FRANCHISE_ROSTERS)) {
    const code = roster.shortName;
    const isWomenTeam = code === 'INDW' || code === 'AUSW';
    const tokens = [
      code.toLowerCase(),
      roster.name.toLowerCase(),
    ];
    // Only match bare city/country prefix for Women's teams if women context is present
    if (!isWomenTeam || isWomenContext) {
      tokens.push(roster.name.split(' ')[0].toLowerCase());
    }
    // Add common synonyms
    if (code === 'BLR') tokens.push('bangalore');
    if (code === 'CHE') tokens.push('csk');
    if (code === 'MUM') tokens.push('mi');

    const hit = tokens.some((tok) => {
      const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
    });

    if (hit && !seen.has(rosterKey)) {
      seen.add(rosterKey);
      matched.push({ shortName: code, name: roster.name, rosterKey });
    }
  }
  return matched;
}

function extractRequestedLimit(text: string): number | undefined {
  const wordNums: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
  };
  const numMatch = text.match(/\b(?:top|latest|last|first|next|show)\s+(\d+)\b/i);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n > 0 && n <= 50) return n;
  }
  const wordMatch = text.match(
    /\b(?:top|latest|last|first|next|show)\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i
  );
  if (wordMatch) {
    return wordNums[wordMatch[1].toLowerCase()];
  }
  return undefined;
}

function getLocalDayBounds(dayOffset: number, timezoneOffsetMinutes?: number): { start: Date; end: Date } {
  const tzOffsetMs = (typeof timezoneOffsetMinutes === 'number' ? timezoneOffsetMinutes : -330) * 60_000;
  // Convert UTC now to local wall time by subtracting tzOffsetMs (JS getTimezoneOffset convention)
  const nowLocal = new Date(Date.now() - tzOffsetMs);
  const startLocal = new Date(
    Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate() + dayOffset, 0, 0, 0, 0)
  );
  const endLocal = new Date(
    Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate() + dayOffset, 23, 59, 59, 999)
  );
  return {
    start: new Date(startLocal.getTime() + tzOffsetMs),
    end: new Date(endLocal.getTime() + tzOffsetMs),
  };
}

function formatLiveMatchLine(
  m: Pick<
    IMatch,
    | 'matchId'
    | 'title'
    | 'format'
    | 'status'
    | 'innings'
    | 'currentScore'
    | 'currentWickets'
    | 'legalBalls'
    | 'totalOvers'
    | 'target'
    | 'teams'
    | 'battingTeamIndex'
    | 'bowlingTeamIndex'
    | 'innings1Summary'
    | 'venue'
  >,
  idx: number
): string {
  const overs = formatOvers(m.legalBalls);
  const rr = calculateRunRate(m.currentScore, m.legalBalls);
  const battingTeam = m.teams[m.battingTeamIndex]?.name || m.teams[0]?.name || 'Team 1';
  const bowlingTeam = m.teams[m.bowlingTeamIndex]?.name || m.teams[1]?.name || 'Team 2';
  const statusLabel = m.status === 'innings_break' ? 'Innings Break' : 'LIVE';
  const targetPart = m.target ? ` • Target ${m.target}` : '';
  const inn1Part =
    m.innings === 2 && m.innings1Summary
      ? ` (${m.innings1Summary.teamName}: ${m.innings1Summary.score}/${m.innings1Summary.wickets})`
      : '';
  return `${idx + 1}. ${battingTeam} vs ${bowlingTeam} [${m.matchId}] – ${m.format} (${statusLabel}) – ${m.currentScore}/${m.currentWickets} (${overs}/${m.totalOvers} ov, RR ${rr}, Inn ${m.innings}${targetPart})${inn1Part} • ${m.venue}`;
}

async function resolveTargetMatchFromContext(
  defaultMatchId: string,
  question: string,
  previousQuestion?: string,
  previousAnswer?: string
): Promise<{ matchId: string; fromContext: boolean }> {
  // 1. Explicit matchId token in question or previousAnswer (e.g. [demo] or [odi-live-1])
  const idInQ = question.match(/\[(demo|[a-z0-9-]+)\]/i);
  if (idInQ) return { matchId: idInQ[1], fromContext: true };

  // 2. Team names explicitly mentioned in question -> find matching live or history match
  const teamsInQ = extractTeamMatches(question);
  if (teamsInQ.length > 0) {
    const live = await DATA_SOURCE_REGISTRY.liveMatches({
      teamNames: teamsInQ.map((t) => t.shortName),
    });
    if (live.length === 1) return { matchId: live[0].matchId, fromContext: true };
    if (live.length > 1 && teamsInQ.length >= 2) {
      const both = live.find((m) =>
        teamsInQ.every((tq) => m.teams.some((mt) => mt.shortName === tq.shortName))
      );
      if (both) return { matchId: both.matchId, fromContext: true };
    }
    if (live.length > 0) return { matchId: live[0].matchId, fromContext: true };

    const hist = await DATA_SOURCE_REGISTRY.fixtures({
      teamNames: teamsInQ.map((t) => t.shortName),
      limit: 5,
    });
    if (hist.length > 0) return { matchId: hist[0].matchId, fromContext: true };
  }

  // 3. Pronoun / "that match" / "in that" referring to previousAnswer
  if (
    previousAnswer &&
    /\b(that match|this match|that game|which one|first one|second one|it|its|there)\b/i.test(question)
  ) {
    const bracketIds = [...previousAnswer.matchAll(/\[([a-z0-9-]+)\]/gi)].map((m) => m[1]);
    if (bracketIds.length === 1) {
      return { matchId: bracketIds[0], fromContext: true };
    }
    // Check ordinal ("first match", "second match")
    if (/\bsecond\b/i.test(question) && bracketIds[1]) {
      return { matchId: bracketIds[1], fromContext: true };
    }
    if (/\bfirst\b/i.test(question) && bracketIds[0]) {
      return { matchId: bracketIds[0], fromContext: true };
    }
    const prevTeams = extractTeamMatches(`${previousQuestion || ''} ${previousAnswer}`);
    if (prevTeams.length > 0) {
      const live = await DATA_SOURCE_REGISTRY.liveMatches({
        teamNames: prevTeams.map((t) => t.shortName),
      });
      if (live.length > 0) return { matchId: live[0].matchId, fromContext: true };
    }
  }

  return { matchId: defaultMatchId, fromContext: false };
}

export class WebsiteQueryEngine {
  /**
   * Central website-wide query router.
   * Returns `{ handled: true, ... }` when a website domain intent matches,
   * or `{ handled: false }` to let player-specific / single-match fallback handle it.
   */
  async execute(input: WebsiteQueryInput): Promise<WebsiteQueryResult> {
    const { question, previousQuestion, previousAnswer, matchId, userId, timezoneOffsetMinutes } = input;
    const rawLower = question.toLowerCase().trim();
    const combinedLower = `${previousQuestion || ''} ${question}`.toLowerCase();
    const formatFilter = detectFormat(rawLower);
    const categoryFilter = detectMatchCategory(rawLower);
    const teamFilter = extractTeamMatches(rawLower);
    const limit = extractRequestedLimit(rawLower);

    // ------------------------------------------------------------------
    // 1. MULTI-SERVICE COMBINED QUERY: "Which team is leading today and who is their highest scorer?"
    // ------------------------------------------------------------------
    if (
      /(leading|top of the table|points table|first in standings)/i.test(rawLower) &&
      /(highest scorer|top scorer|most runs|leading run)/i.test(rawLower)
    ) {
      const standings = await DATA_SOURCE_REGISTRY.teamStandings();
      const fmt: 'T20' | 'ODI' | 'TEST' = formatFilter || 'T20';
      const table = standings[fmt];
      const leaderTeam = table[0];
      if (!leaderTeam) {
        return { handled: true, answer: 'Team standings data is currently unavailable.', source: 'standings+players' };
      }
      const leaders = await DATA_SOURCE_REGISTRY.playerStats.getLeaders(fmt, {
        teamShortNames: [leaderTeam.shortName],
      });
      const topBatter = leaders.mostRuns[0];
      const answer = topBatter
        ? `${leaderTeam.team} (${leaderTeam.shortName}) leads the ${fmt} standings with ${leaderTeam.points} points (${leaderTeam.won}W-${leaderTeam.lost}L, NRR ${leaderTeam.nrr}), and their highest scorer is ${topBatter.name} with ${topBatter.value}.`
        : `${leaderTeam.team} (${leaderTeam.shortName}) leads the ${fmt} standings with ${leaderTeam.points} points.`;
      return {
        handled: true,
        answer,
        players: topBatter
          ? [
              {
                name: topBatter.name,
                slug: encodeURIComponent(topBatter.name),
                teamShortName: topBatter.teamShortName,
                teamColor: topBatter.teamColor,
                subtitle: topBatter.value,
              },
            ]
          : undefined,
        source: 'standings+players',
      };
    }

    // ------------------------------------------------------------------
    // 2. FOLLOW-UP COMPARISON ACROSS LISTED LIVE MATCHES
    //    ("Which one has the highest score?" / "Which has the best run rate?")
    // ------------------------------------------------------------------
    if (
      previousAnswer &&
      /live match/i.test(previousAnswer) &&
      /\b(which one|which match|highest score|highest run rate|best run rate|most wickets|lowest score)\b/i.test(
        rawLower
      )
    ) {
      const liveMatches = await DATA_SOURCE_REGISTRY.liveMatches({
        format: formatFilter,
        matchCategory: categoryFilter,
      });
      if (liveMatches.length === 0) {
        return { handled: true, answer: 'There are currently no live matches available.', source: 'liveMatches' };
      }
      if (/run rate|\brr\b/i.test(rawLower)) {
        const sorted = [...liveMatches].sort(
          (a, b) =>
            calculateRunRate(b.currentScore, b.legalBalls) -
            calculateRunRate(a.currentScore, a.legalBalls)
        );
        const top = sorted[0];
        const rr = calculateRunRate(top.currentScore, top.legalBalls);
        return {
          handled: true,
          answer: `${top.title} [${top.matchId}] has the highest current run rate at ${rr} (${top.currentScore}/${top.currentWickets} in ${formatOvers(top.legalBalls)} ov).`,
          source: 'liveMatches',
        };
      }
      if (/wicket/i.test(rawLower)) {
        const sorted = [...liveMatches].sort((a, b) => b.currentWickets - a.currentWickets);
        const top = sorted[0];
        return {
          handled: true,
          answer: `${top.title} [${top.matchId}] has the most wickets fallen in the current innings with ${top.currentWickets} wickets (${top.currentScore}/${top.currentWickets} in ${formatOvers(top.legalBalls)} ov).`,
          source: 'liveMatches',
        };
      }
      const sorted = [...liveMatches].sort((a, b) => b.currentScore - a.currentScore);
      const top = sorted[0];
      return {
        handled: true,
        answer: `${top.title} [${top.matchId}] has the highest current score with ${top.currentScore}/${top.currentWickets} in ${formatOvers(top.legalBalls)} overs (${top.format}).`,
        source: 'liveMatches',
      };
    }

    // ------------------------------------------------------------------
    // 3. FOLLOW-UP FROM PREVIOUS MATCH LIST ("Who is the top scorer in that match?")
    // ------------------------------------------------------------------
    if (
      previousAnswer &&
      /\b(top scorer|highest scorer|current bowler|current batsmen|scorecard)\b/i.test(rawLower) &&
      /\b(that match|this match|that game|first match|second match|there)\b/i.test(rawLower)
    ) {
      const resolved = await resolveTargetMatchFromContext(
        matchId,
        question,
        previousQuestion,
        previousAnswer
      );
      if (resolved.fromContext) {
        const ans = await answerMatchQuestion(resolved.matchId, question);
        return { handled: true, answer: ans, source: 'matchContext' };
      }
    }

    // ------------------------------------------------------------------
    // 4. ALL LIVE MATCHES LIST QUERIES (never just demo!)
    // ------------------------------------------------------------------
    const isAllLiveMatchesQuery =
      /\b(all|list|show|what are|which|give me|any|today'?s?|currently|right now|happening|running|going on)\b.*\b(live\s+(?:[a-z]+\s+)?match(?:es)?|matches\s+(?:are\s+)?(?:live|running|happening|going on)|(?:t20|odi|test|women|league|domestic|international)\s+live\s+match(?:es)?)\b/i.test(
        rawLower
      ) ||
      /^(?:live matches|all live matches|matches today|today'?s? matches|live games)$/i.test(rawLower);

    if (isAllLiveMatchesQuery && !/\b(upcoming|scheduled|completed|finished|past|yesterday|tomorrow)\b/i.test(rawLower)) {
      // If user explicitly asks about yesterday/tomorrow live matches, note live matches are real-time
      if (/\b(yesterday|tomorrow)\b/i.test(rawLower)) {
        return {
          handled: true,
          answer: 'Live matches reflect currently active games today; ask for upcoming or completed fixtures for other dates.',
          source: 'liveMatches',
        };
      }

      const matches = await DATA_SOURCE_REGISTRY.liveMatches({
        format: formatFilter,
        matchCategory: categoryFilter,
        teamNames: teamFilter.map((t) => t.shortName),
      });

      if (matches.length === 0) {
        const fmtNote = formatFilter ? ` ${formatFilter}` : '';
        return {
          handled: true,
          answer: `There are currently no live${fmtNote} matches available.`,
          source: 'liveMatches',
          totalCount: 0,
        };
      }

      const pageLimit = limit || 25;
      const sliced = matches.slice(0, pageLimit);
      const lines = sliced.map((m, idx) => formatLiveMatchLine(m, idx));
      const remaining = matches.length - sliced.length;
      const headerFmt = formatFilter ? ` (${formatFilter})` : '';
      const headerCat = categoryFilter ? ` [${categoryFilter}]` : '';
      const footer =
        remaining > 0
          ? `\n\nShowing ${sliced.length} of ${matches.length} live matches (+${remaining} more).`
          : `\n\n${matches.length} live match${matches.length === 1 ? '' : 'es'}.`;

      return {
        handled: true,
        answer: `Today's live matches${headerFmt}${headerCat}:\n\n${lines.join('\n')}${footer}`,
        source: 'liveMatches',
        totalCount: matches.length,
      };
    }

    // ------------------------------------------------------------------
    // 5. UPCOMING / SCHEDULE / FIXTURES & COMPLETED MATCHES
    // ------------------------------------------------------------------
    const isUpcomingQuery =
      /\b(upcoming|schedule|scheduled|fixtures?|next match|coming up|tomorrow'?s?\s+match|tomorrow'?s?\s+fixtures?)\b/i.test(
        rawLower
      ) && !/\b(score|prediction|over)\b/i.test(rawLower);
    const isCompletedQuery =
      /\b(completed|finished|past|previous|recent|latest)\s+(?:(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?match(?:es| results?)?\b|\bmatch results?\b/i.test(
        rawLower
      );

    if (isUpcomingQuery || isCompletedQuery) {
      const category = isUpcomingQuery ? 'upcoming' : 'completed';
      let items = await DATA_SOURCE_REGISTRY.fixtures({
        category,
        format: formatFilter,
        matchCategory: categoryFilter,
        teamNames: teamFilter.map((t) => t.shortName),
        limit: limit || 25,
      });

      // Date filter for today / tomorrow / yesterday
      if (/\btoday\b/i.test(rawLower)) {
        const { start, end } = getLocalDayBounds(0, timezoneOffsetMinutes);
        items = items.filter((it) => {
          const dt = new Date(it.scheduledAt);
          return dt >= start && dt <= end;
        });
      } else if (/\btomorrow\b/i.test(rawLower)) {
        const { start, end } = getLocalDayBounds(1, timezoneOffsetMinutes);
        items = items.filter((it) => {
          const dt = new Date(it.scheduledAt);
          return dt >= start && dt <= end;
        });
      } else if (/\byesterday\b/i.test(rawLower)) {
        const { start, end } = getLocalDayBounds(-1, timezoneOffsetMinutes);
        items = items.filter((it) => {
          const dt = new Date(it.scheduledAt);
          return dt >= start && dt <= end;
        });
      }

      if (items.length === 0) {
        return {
          handled: true,
          answer: `There are currently no ${category} matches matching your filter.`,
          source: 'fixtures',
          totalCount: 0,
        };
      }

      const lines = items.map((m, idx) => {
        const dateStr = new Date(m.scheduledAt).toLocaleString('en-IN', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        if (category === 'completed') {
          return `${idx + 1}. ${m.title} [${m.matchId}] – ${m.format} – ${m.resultText} (${m.venue})`;
        }
        return `${idx + 1}. ${m.title} [${m.matchId}] – ${m.format} – ${dateStr} (${m.venue})`;
      });

      return {
        handled: true,
        answer: `${category === 'upcoming' ? 'Upcoming' : 'Completed'} matches:\n\n${lines.join('\n')}\n\n${items.length} match${items.length === 1 ? '' : 'es'}.`,
        source: 'fixtures',
        totalCount: items.length,
      };
    }

    // ------------------------------------------------------------------
    // 6. SERIES & FIXTURES CATALOG
    // ------------------------------------------------------------------
    if (/\b(series|tournament|tournaments|trophy)\b/i.test(rawLower) && !/\b(player|highest|most)\b/i.test(rawLower)) {
      let seriesList = await DATA_SOURCE_REGISTRY.seriesFixtures();
      if (formatFilter) seriesList = seriesList.filter((s) => s.format === formatFilter);
      if (categoryFilter) seriesList = seriesList.filter((s) => s.matchCategory === categoryFilter);
      if (teamFilter.length > 0) {
        const needles = teamFilter.map((t) => t.shortName.toLowerCase());
        seriesList = seriesList.filter((s) =>
          s.fixtures.some((f) => needles.some((n) => f.title.toLowerCase().includes(n))) ||
          s.standings.some((st) => needles.includes(st.shortName.toLowerCase()))
        );
      }
      if (seriesList.length === 0) {
        return { handled: true, answer: 'No matching cricket series found.', source: 'seriesFixtures', totalCount: 0 };
      }
      const lines = seriesList.map(
        (s, idx) => `${idx + 1}. ${s.name} (${s.format} • ${s.matchCategory}) – ${s.seriesScore}`
      );
      return {
        handled: true,
        answer: `Active series:\n\n${lines.join('\n')}\n\n${seriesList.length} series.`,
        source: 'seriesFixtures',
        totalCount: seriesList.length,
      };
    }

    // ------------------------------------------------------------------
    // 7. TEAM STANDINGS / POINTS TABLE / RANKINGS / NRR / TEAM COMPARISON / TEAM SQUAD
    // ------------------------------------------------------------------
    if (
      /\b(points table|standings|net run rate|\bnrr\b|team rankings?|wins and losses|team performance)\b/i.test(
        rawLower
      ) ||
      (/\b(compare)\b/i.test(rawLower) && teamFilter.length >= 2)
    ) {
      const standings = await DATA_SOURCE_REGISTRY.teamStandings();
      const fmt: 'T20' | 'ODI' | 'TEST' = formatFilter || 'T20';
      let table: StandingEntry[] = standings[fmt];

      if (categoryFilter) {
        table = table.filter((t) => t.matchCategory === categoryFilter);
      }

      if (teamFilter.length >= 2) {
        const t1 = table.find((t) => t.shortName === teamFilter[0].shortName) ||
          [...standings.T20, ...standings.ODI, ...standings.TEST].find((t) => t.shortName === teamFilter[0].shortName);
        const t2 = table.find((t) => t.shortName === teamFilter[1].shortName) ||
          [...standings.T20, ...standings.ODI, ...standings.TEST].find((t) => t.shortName === teamFilter[1].shortName);
        if (t1 && t2) {
          return {
            handled: true,
            answer: `${fmt} Team Comparison:\n1. ${t1.team} (${t1.shortName}): ${t1.played}P, ${t1.won}W-${t1.lost}L, ${t1.points} pts, NRR ${t1.nrr}\n2. ${t2.team} (${t2.shortName}): ${t2.played}P, ${t2.won}W-${t2.lost}L, ${t2.points} pts, NRR ${t2.nrr}`,
            source: 'teamStandings',
          };
        }
      }

      if (teamFilter.length === 1) {
        const entry = table.find((t) => t.shortName === teamFilter[0].shortName);
        if (entry) {
          const rank = table.findIndex((t) => t.shortName === entry.shortName) + 1;
          return {
            handled: true,
            answer: `${entry.team} (${entry.shortName}) in ${fmt} standings: Rank #${rank}, ${entry.played} played, ${entry.won} won, ${entry.lost} lost, ${entry.points} points, NRR ${entry.nrr}.`,
            source: 'teamStandings',
          };
        }
      }

      const sliced = table.slice(0, limit || table.length);
      const lines = sliced.map(
        (t, idx) =>
          `${idx + 1}. ${t.team} (${t.shortName}) – ${t.played}P ${t.won}W-${t.lost}L – ${t.points} pts (NRR ${t.nrr})`
      );
      return {
        handled: true,
        answer: `${fmt} Points Table${categoryFilter ? ` (${categoryFilter})` : ''}:\n\n${lines.join('\n')}`,
        source: 'teamStandings',
        totalCount: table.length,
      };
    }

    // Team squad / player list query (e.g. "Show India's squad" or "Who plays for Mumbai Mavericks?")
    if (
      teamFilter.length === 1 &&
      /\b(squad|roster|team players|player list|playing xi|who plays for)\b/i.test(rawLower)
    ) {
      const roster = FRANCHISE_ROSTERS[teamFilter[0].rosterKey];
      if (roster) {
        const lines = roster.squad.map((p, i) => `${i + 1}. ${p.name} (${p.role})`);
        return {
          handled: true,
          answer: `${roster.name} (${teamFilter[0].shortName}) Squad:\n\n${lines.join('\n')}`,
          source: 'teamRosters',
          totalCount: roster.squad.length,
        };
      }
    }

    // ------------------------------------------------------------------
    // 8. PREDICTIONS & LEADERBOARD (with strict user auth isolation!)
    // ------------------------------------------------------------------
    if (
      /\b(how many points do i have|my points|my rank|my predictions?|my last prediction)\b/i.test(rawLower)
    ) {
      if (!userId) {
        return {
          handled: true,
          answer: 'Please log in to view your personal predictions, rank, and points.',
          source: 'userPredictions',
        };
      }
      const [preds, lb] = await Promise.all([
        DATA_SOURCE_REGISTRY.userPredictions(userId),
        DATA_SOURCE_REGISTRY.leaderboard(matchId),
      ]);
      const myEntry = lb.find((e) => e.userId === userId);
      const totalPts = preds.reduce((s, p) => s + (p.points || 0), 0);

      if (/last prediction/i.test(rawLower)) {
        const last = preds[0];
        if (!last) {
          return { handled: true, answer: 'You have not submitted any predictions yet.', source: 'userPredictions' };
        }
        return {
          handled: true,
          answer: `Your last prediction was bucket "${last.bucket}" for over ${last.over + 1} (innings ${last.innings}, match ${last.matchId}) — status: ${last.status}, points earned: ${last.points}.`,
          source: 'userPredictions',
        };
      }

      if (/rank/i.test(rawLower)) {
        return {
          handled: true,
          answer: myEntry
            ? `Your rank on the ${matchId} leaderboard is #${myEntry.rank} with ${myEntry.totalPoints} points (${myEntry.correctPredictions}/${myEntry.totalPredictions} exact).`
            : `You are not ranked on the ${matchId} leaderboard yet (0 predictions).`,
          source: 'leaderboard',
        };
      }

      return {
        handled: true,
        answer: `You have ${totalPts} total prediction points across ${preds.length} prediction${preds.length === 1 ? '' : 's'}.`,
        source: 'userPredictions',
      };
    }

    if (/\b(most predictions|popular over)\b/i.test(rawLower)) {
      const agg = await Prediction.aggregate<{ _id: { innings: number; over: number }; count: number }>([
        { $match: { matchId } },
        { $group: { _id: { innings: '$innings', over: '$over' }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 1 },
      ]).option({ maxTimeMS: QUERY_TIMEOUT_MS });
      if (agg.length === 0) {
        return { handled: true, answer: 'No predictions have been submitted for this match yet.', source: 'predictions' };
      }
      const top = agg[0];
      return {
        handled: true,
        answer: `Over ${top._id.over + 1} (innings ${top._id.innings}) has the most predictions with ${top.count} prediction${top.count === 1 ? '' : 's'}.`,
        source: 'predictions',
      };
    }

    if (/\b(leaderboard|top\s*\d*\s*fans?|ranked first|leading the leaderboard|top fan)\b/i.test(rawLower)) {
      const lb = await DATA_SOURCE_REGISTRY.leaderboard(matchId);
      if (lb.length === 0) {
        return { handled: true, answer: 'No fans have scored on the leaderboard for this match yet.', source: 'leaderboard', totalCount: 0 };
      }
      if (/\b(ranked first|who is leading|top fan|leader\b)\b/i.test(rawLower) && !limit) {
        const top = lb[0];
        return {
          handled: true,
          answer: `${top.name} is ranked #1 on the leaderboard with ${top.totalPoints} points (${top.correctPredictions}/${top.totalPredictions} correct predictions).`,
          source: 'leaderboard',
          totalCount: lb.length,
        };
      }
      const count = limit || 10;
      const sliced = lb.slice(0, count);
      const lines = sliced.map(
        (e) => `${e.rank}. ${e.name} – ${e.totalPoints} pts (${e.correctPredictions}/${e.totalPredictions} correct)`
      );
      return {
        handled: true,
        answer: `Fan Leaderboard (Top ${sliced.length}):\n\n${lines.join('\n')}`,
        source: 'leaderboard',
        totalCount: lb.length,
      };
    }

    // ------------------------------------------------------------------
    // 9. FAN CHAT QUERIES (public messages only, no PII)
    // ------------------------------------------------------------------
    if (/\b(fan chat|chat messages?|fans saying|recent chat)\b/i.test(rawLower)) {
      const msgs = await DATA_SOURCE_REGISTRY.fanChat(matchId, limit || 5);
      if (msgs.length === 0) {
        return { handled: true, answer: 'There are no fan chat messages for this match yet.', source: 'fanChat', totalCount: 0 };
      }
      if (/how many/i.test(rawLower)) {
        const total = await ChatMessage.countDocuments({ matchId }).maxTimeMS(QUERY_TIMEOUT_MS);
        return {
          handled: true,
          answer: `There are ${total} fan chat message${total === 1 ? '' : 's'} in this match.`,
          source: 'fanChat',
          totalCount: total,
        };
      }
      const lines = msgs.map((m, i) => `${i + 1}. ${m.userName}: "${m.text}"`);
      return {
        handled: true,
        answer: `Latest Fan Chat:\n\n${lines.join('\n')}`,
        source: 'fanChat',
        totalCount: msgs.length,
      };
    }

    // ------------------------------------------------------------------
    // 9b. MATCH AWARDS & PREVIOUS MATCH STATS
    // ------------------------------------------------------------------
    if (/\b(awards?|player of the match|man of the match|potm|motm|super striker|best batter|best bowler)\b/i.test(rawLower)) {
      const explicitIdMatch = rawLower.match(/\b(completed-\d+|sim-\d+)\b/i);
      let targetHist = explicitIdMatch
        ? await MatchHistory.findOne({ matchId: explicitIdMatch[1] }).maxTimeMS(QUERY_TIMEOUT_MS).lean()
        : null;
      if (!targetHist && teamFilter.length > 0) {
        const list = await DATA_SOURCE_REGISTRY.fixtures({
          category: 'completed',
          teamNames: teamFilter.map((t) => t.shortName),
          limit: 1,
        });
        targetHist = list[0] || null;
      }
      if (!targetHist) {
        const latest = await DATA_SOURCE_REGISTRY.fixtures({ category: 'completed', limit: 1 });
        targetHist = latest[0] || null;
      }
      if (!targetHist) {
        return { handled: true, answer: 'No completed match awards data is available yet.', source: 'awards' };
      }
      const { awards, matchStats } = computeMatchAwardsAndStats(targetHist.scorecard, targetHist.playerOfTheMatch);
      if (!awards) {
        return {
          handled: true,
          answer: `${targetHist.title} (${targetHist.resultText}) — Player of the Match: ${targetHist.playerOfTheMatch || 'TBD'}.`,
          source: 'awards',
        };
      }
      return {
        handled: true,
        answer:
          `Awards for ${targetHist.title} [${targetHist.matchId}] (${targetHist.resultText}):\n` +
          `1. Player of the Match: ${awards.playerOfTheMatch.name} (${awards.playerOfTheMatch.teamShortName}) — ${awards.playerOfTheMatch.reason}\n` +
          `2. Best Batter: ${awards.bestBatter.name} (${awards.bestBatter.runs} runs off ${awards.bestBatter.balls}b, SR ${awards.bestBatter.strikeRate})\n` +
          `3. Best Bowler: ${awards.bestBowler.name} (${awards.bestBowler.wickets}/${awards.bestBowler.runs} in ${awards.bestBowler.overs} ov, Econ ${awards.bestBowler.economy})\n` +
          `4. Most Sixes: ${awards.mostSixes.name} (${awards.mostSixes.sixes} sixes)\n` +
          `5. Super Striker: ${awards.superStriker.name} (SR ${awards.superStriker.strikeRate})` +
          (matchStats ? `\nMatch Totals: ${matchStats.totalRuns} runs, ${matchStats.totalWickets} wickets, ${matchStats.totalFours} fours, ${matchStats.totalSixes} sixes.` : ''),
        source: 'awards',
      };
    }

    // ------------------------------------------------------------------
    // 10. MATCH SCORECARD (batting, bowling, fall of wickets) & COMMENTARY
    // ------------------------------------------------------------------
    const isScorecardQuery =
      /\b(full scorecard|batting scorecard|bowling scorecard|scorecard|fall of wickets|fow)\b/i.test(rawLower);
    const isMultiOverCommentary =
      /\b(last\s+(?:\d+|two|three|four|five|ten)\s+overs?|ball[- ]by[- ]ball commentary|recent commentary|recent balls|last wicket fall)\b/i.test(
        rawLower
      );

    if (isScorecardQuery || isMultiOverCommentary) {
      const resolved = await resolveTargetMatchFromContext(
        matchId,
        question,
        previousQuestion,
        previousAnswer
      );
      const targetId = resolved.matchId;

      if (isMultiOverCommentary) {
        const oversCount = extractRequestedLimit(rawLower) || 5;
        const balls = await DATA_SOURCE_REGISTRY.commentary(targetId, 120);
        if (balls.length === 0) {
          return { handled: true, answer: 'No ball-by-ball commentary is available for this match yet.', source: 'commentary' };
        }
        if (/last wicket/i.test(rawLower)) {
          const lastW = balls.find((b) => b.wicket);
          if (!lastW) {
            return { handled: true, answer: 'No wickets have fallen in the recorded balls for this match.', source: 'commentary' };
          }
          return {
            handled: true,
            answer: `Last wicket fell at ${lastW.over}.${lastW.ball} overs (innings ${lastW.innings}): ${lastW.batsman} ${lastW.wicketType || 'out'} b ${lastW.bowler} — "${lastW.commentary}".`,
            source: 'commentary',
          };
        }

        const latestInn = balls[0].innings;
        const innBalls = balls.filter((b) => b.innings === latestInn);
        const maxOver = Math.max(...innBalls.map((b) => b.over));
        const minOver = Math.max(0, maxOver - oversCount + 1);
        const windowBalls = innBalls
          .filter((b) => b.over >= minOver && b.over <= maxOver)
          .sort((a, b) => a.seq - b.seq);

        const totalRuns = windowBalls.reduce((s, b) => s + b.runs, 0);
        const totalWkts = windowBalls.filter((b) => b.wicket).length;
        const fours = windowBalls.filter((b) => b.batRuns === 4).length;
        const sixes = windowBalls.filter((b) => b.batRuns === 6).length;

        if (/ball[- ]by[- ]ball|recent commentary|recent balls/i.test(rawLower)) {
          const last6 = windowBalls.slice(-6).map(
            (b) => `${b.over}.${b.ball} ${b.bowler} to ${b.batsman}: ${b.runs} run(s)${b.wicket ? ' (WICKET)' : ''} — ${b.commentary}`
          );
          return {
            handled: true,
            answer: `Recent commentary (${targetId}):\n\n${last6.join('\n')}`,
            source: 'commentary',
          };
        }

        return {
          handled: true,
          answer: `In the last ${maxOver - minOver + 1} over(s) (overs ${minOver + 1}–${maxOver + 1}, innings ${latestInn}) of ${targetId}: ${totalRuns} runs, ${totalWkts} wicket(s), ${fours} four(s), and ${sixes} six(es).`,
          source: 'commentary',
        };
      }

      const { live, history } = await DATA_SOURCE_REGISTRY.matchScorecard(targetId);
      if (live) {
        if (/fall of wickets|fow/i.test(rawLower)) {
          if (live.fallOfWickets.length === 0) {
            return { handled: true, answer: `No wickets have fallen yet in ${live.title}.`, source: 'matchScorecard' };
          }
          const fow = live.fallOfWickets.map((f) => `${f.runs}/${f.wicketNumber} (${f.batsman}, ${f.overs} ov)`).join(', ');
          return { handled: true, answer: `Fall of wickets (${live.title}): ${fow}.`, source: 'matchScorecard' };
        }
        if (/bowling scorecard/i.test(rawLower)) {
          const bowlLines = live.bowlerStats.map(
            (b, i) => `${i + 1}. ${b.name}: ${formatOvers(b.legalBalls)} ov, ${b.runs} runs, ${b.wickets} wkts`
          );
          return {
            handled: true,
            answer: `Bowling Scorecard (${live.title}):\n\n${bowlLines.join('\n') || 'No bowling figures yet.'}`,
            source: 'matchScorecard',
          };
        }
        const batLines = live.batsmanStats.map(
          (b, i) => `${i + 1}. ${b.name}: ${b.runs}${b.out ? '' : '*'} (${b.balls}b, ${b.fours}x4, ${b.sixes}x6)`
        );
        if (/batting scorecard/i.test(rawLower)) {
          return {
            handled: true,
            answer: `Batting Scorecard (${live.title} – ${live.currentScore}/${live.currentWickets} in ${formatOvers(live.legalBalls)} ov):\n\n${batLines.join('\n') || 'No batting records yet.'}`,
            source: 'matchScorecard',
          };
        }
        const bowlLines = live.bowlerStats.map(
          (b) => `${b.name} ${formatOvers(b.legalBalls)}-${b.runs}-${b.wickets}`
        );
        return {
          handled: true,
          answer: `Scorecard (${live.title} – ${live.currentScore}/${live.currentWickets} in ${formatOvers(live.legalBalls)} ov):\nBatting: ${batLines.join(' | ')}\nBowling: ${bowlLines.join(' | ')}`,
          source: 'matchScorecard',
        };
      }
      if (history?.scorecard) {
        const i1 = history.scorecard.innings1;
        const i2 = history.scorecard.innings2;
        return {
          handled: true,
          answer: `${history.title} (${history.resultText}):\n${i1.shortName}: ${i1.score}/${i1.wickets} (${i1.overs} ov)\n${i2.shortName}: ${i2.score}/${i2.wickets} (${i2.overs} ov)`,
          source: 'matchScorecard',
        };
      }
    }

    // Check if teamFilter matched a single specific live match when asking for score/RR/status
    if (
      teamFilter.length >= 1 &&
      /\b(score|run rate|target|overs|status|wickets|required)\b/i.test(rawLower) &&
      !/\b(highest score|career|average|strike rate|sr)\b/i.test(combinedLower)
    ) {
      const resolved = await resolveTargetMatchFromContext(
        matchId,
        question,
        previousQuestion,
        previousAnswer
      );
      if (resolved.fromContext && resolved.matchId !== matchId) {
        const ans = await answerMatchQuestion(resolved.matchId, question);
        return { handled: true, answer: ans, source: 'liveMatches' };
      }
    }

    return { handled: false, answer: '' };
  }
}

export const websiteQueryEngine = new WebsiteQueryEngine();
