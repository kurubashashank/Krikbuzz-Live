import { Match } from '../models/Match';
import { MatchHistory } from '../models/MatchHistory';
import { formatOvers } from './cricketEngine';
import {
  getAllPlayerProfiles,
  getFormatLeaders,
  LeaderFilterOptions,
  LeaderItem,
  StatsFormat,
} from './playerStatsService';
import { FRANCHISE_ROSTERS } from './teamRosters';

export type StatIntent =
  | 'PLAYER_HIGHEST_INNINGS_SCORE'
  | 'PLAYER_MOST_CAREER_RUNS'
  | 'PLAYER_BEST_AVERAGE'
  | 'PLAYER_BEST_STRIKE_RATE'
  | 'PLAYER_MOST_CENTURIES'
  | 'PLAYER_MOST_FIFTIES'
  | 'PLAYER_MOST_SIXES'
  | 'PLAYER_MOST_FOURS'
  | 'PLAYER_MOST_WICKETS'
  | 'PLAYER_BEST_BOWLING_FIGURES'
  | 'PLAYER_BEST_BOWLING_AVERAGE'
  | 'PLAYER_BEST_ECONOMY'
  | 'PLAYER_BEST_BOWLING_STRIKE_RATE'
  | 'PLAYER_MOST_FIVE_WICKETS'
  | 'TEAM_HIGHEST_TOTAL'
  | 'TEAM_LOWEST_TOTAL'
  | 'LIVE_HIGHEST_TEAM_SCORE'
  | 'LIVE_TOP_RUN_SCORER'
  | 'LIVE_TOP_WICKET_TAKER'
  | 'FORMAT_RECORDS_ALL'
  | 'COMPARE_FORMAT_LEADERS';

export interface StatClassification {
  intent: StatIntent;
  category: 'batting' | 'bowling' | 'team' | 'live' | 'all_formats' | 'comparison';
  format: StatsFormat;
  secondaryFormat?: StatsFormat;
  asksList: boolean;
  filter: LeaderFilterOptions;
  scopeLabel: string;
}

export interface StatEngineResponse {
  handled: boolean;
  intent?: StatIntent;
  format?: StatsFormat;
  answer: string;
  players?: Array<{
    name: string;
    teamShortName: string;
    teamColor: string;
    subtitle: string;
  }>;
  showPlayersHub?: boolean;
}

function detectFormatsInText(text: string): StatsFormat[] {
  const found: StatsFormat[] = [];
  if (/\bt20i?s?\b|\bipl\b|\bwpl\b/i.test(text)) found.push('T20');
  if (/\bodis?\b|\bone[- ]day\b/i.test(text)) found.push('ODI');
  if (/\btests?\b/i.test(text)) found.push('TEST');
  if (/\ball[- ]formats?\b|\bacross all formats?\b/i.test(text)) found.push('ALL');
  return found;
}

function detectTeamFilter(text: string): { filter: LeaderFilterOptions; scopeLabel: string } {
  const lower = text.toLowerCase();
  const isWomen = /\b(women|womens|women's|wpl|queens|sparks)\b/i.test(lower);

  for (const [rosterKey, roster] of Object.entries(FRANCHISE_ROSTERS)) {
    const code = roster.shortName;
    if ((code === 'INDW' || code === 'AUSW') && !isWomen) continue;
    const tokens = [code.toLowerCase(), roster.name.toLowerCase(), roster.name.split(' ')[0].toLowerCase()];
    if (code === 'BLR') tokens.push('rcb', 'bangalore');
    if (code === 'MUM') tokens.push('mi');
    if (code === 'CHE') tokens.push('csk');
    if (code === 'DEL') tokens.push('dc');
    if (code === 'HYD') tokens.push('srh');
    if (code === 'KOL') tokens.push('kkr');

    if (tokens.some((tok) => new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower))) {
      return {
        filter: { teamShortNames: [rosterKey === 'IND_W' || rosterKey === 'AUS_W' ? code : rosterKey] },
        scopeLabel: roster.name,
      };
    }
  }

  if (/\b(in|for)\s+india\b/i.test(lower)) {
    return { filter: { nationality: 'India' }, scopeLabel: 'India Players' };
  }
  return { filter: {}, scopeLabel: 'All Teams' };
}

/**
 * Pure elliptical follow-up detector: only merges previousQuestion when the new
 * message is short and lacks its own metric (e.g. "And in ODI?", "What about Test?").
 */
export function isPureEllipticalStatFollowUp(question: string): boolean {
  const q = question.trim().toLowerCase();
  const hasOwnMetric =
    /\b(highest|most|best|wickets?|runs?|score|average|avg|strike rate|sr|economy|econ|figures|bbi|sixes|fours|centuries|hundreds|fifties|records)\b/i.test(
      q
    );
  if (hasOwnMetric) return false;
  return /^(and|what about|how about|in|for|only)\b/i.test(q);
}

export class StatisticsIntentEngine {
  classify(question: string, previousQuestion?: string): StatClassification | null {
    const raw = question.trim();
    const useFollowUp = Boolean(previousQuestion) && isPureEllipticalStatFollowUp(raw);
    const effective = useFollowUp ? `${previousQuestion} ${raw}` : raw;
    const lower = effective.toLowerCase();

    const formats = detectFormatsInText(raw);
    const fallbackFormats = formats.length > 0 ? formats : detectFormatsInText(effective);
    const format: StatsFormat = fallbackFormats[0] || 'ALL';
    const { filter, scopeLabel } = detectTeamFilter(effective);
    const asksList = /\b(top\s*\d+|list|all players|show all|leaders|leaderboard)\b/i.test(lower);

    // 1. "Show all formats player records"
    if (
      /\ball[- ]formats?\b/i.test(lower) &&
      /\b(records?|stats?|summary|leaders?|player)\b/i.test(lower) &&
      !/\b(highest|most|best|wickets?|runs?|sixes|fours|average|strike rate|economy)\b/i.test(lower)
    ) {
      return {
        intent: 'FORMAT_RECORDS_ALL',
        category: 'all_formats',
        format: 'ALL',
        asksList: true,
        filter,
        scopeLabel,
      };
    }

    // 2. Cross-format leader comparison ("Compare the top ODI and T20 wicket takers")
    if (/\bcompare\b/i.test(lower) && fallbackFormats.length >= 2) {
      return {
        intent: 'COMPARE_FORMAT_LEADERS',
        category: 'comparison',
        format: fallbackFormats[0],
        secondaryFormat: fallbackFormats[1],
        asksList: false,
        filter,
        scopeLabel,
      };
    }

    // 3. Live match specific leader queries (ONLY when explicitly live/this match/current)
    const isExplicitLive = /\b(live|current|currently|this match|this innings|right now)\b/i.test(lower);
    if (isExplicitLive && /\b(team|match)\b/i.test(lower) && /\b(highest|top|best).*(score|total|runs)\b/i.test(lower)) {
      return {
        intent: 'LIVE_HIGHEST_TEAM_SCORE',
        category: 'live',
        format,
        asksList: false,
        filter,
        scopeLabel,
      };
    }
    if (isExplicitLive && /\b(top|highest|most|leading).*(run|scorer|runs)\b/i.test(lower)) {
      return {
        intent: 'LIVE_TOP_RUN_SCORER',
        category: 'live',
        format,
        asksList: false,
        filter,
        scopeLabel,
      };
    }
    if (isExplicitLive && /\b(top|most|leading).*(wicket|wickets)\b/i.test(lower)) {
      return {
        intent: 'LIVE_TOP_WICKET_TAKER',
        category: 'live',
        format,
        asksList: false,
        filter,
        scopeLabel,
      };
    }

    // 4. Team total records ("Which team has the highest T20 total?" / "highest team total")
    if (
      (/\b(which team|team total|team score|highest team|lowest team)\b/i.test(lower) ||
        (/\bteam\b/i.test(lower) && /\btotal\b/i.test(lower))) &&
      /\b(highest|most|best|lowest)\b/i.test(lower) &&
      !/\b(live|current|currently)\b/i.test(lower)
    ) {
      return {
        intent: /\blowest\b/i.test(lower) ? 'TEAM_LOWEST_TOTAL' : 'TEAM_HIGHEST_TOTAL',
        category: 'team',
        format,
        asksList,
        filter,
        scopeLabel,
      };
    }

    // 5. Player career/format statistical leader queries
    const hasLeaderWord =
      /\b(who|which player|highest|most|top|best|leader|leaders|max|maximum|orange cap|purple cap)\b/i.test(lower);
    if (!hasLeaderWord) return null;

    // Bowling intents (strictly separated from batting!)
    if (/\b(five[- ]wicket|5[- ]?wicket|5w|fifers?)\b/i.test(lower)) {
      return { intent: 'PLAYER_MOST_FIVE_WICKETS', category: 'bowling', format, asksList, filter, scopeLabel };
    }
    if (/\b(best bowling|bowling figures|bbi)\b/i.test(lower)) {
      return { intent: 'PLAYER_BEST_BOWLING_FIGURES', category: 'bowling', format, asksList, filter, scopeLabel };
    }
    if (/\bbowling average\b/i.test(lower)) {
      return { intent: 'PLAYER_BEST_BOWLING_AVERAGE', category: 'bowling', format, asksList, filter, scopeLabel };
    }
    if (/\bbowling strike rate\b/i.test(lower)) {
      return { intent: 'PLAYER_BEST_BOWLING_STRIKE_RATE', category: 'bowling', format, asksList, filter, scopeLabel };
    }
    if (/\b(economy|econ)\b/i.test(lower)) {
      return { intent: 'PLAYER_BEST_ECONOMY', category: 'bowling', format, asksList, filter, scopeLabel };
    }
    if (/\b(wickets?|wicket[- ]?takers?|purple cap)\b/i.test(lower)) {
      return { intent: 'PLAYER_MOST_WICKETS', category: 'bowling', format, asksList, filter, scopeLabel };
    }

    // Batting intents (strictly separated: highest innings score != most career runs!)
    if (
      /\b(highest\s*(?:individual\s*)?(?:innings\s*)?score|best\s*individual\s*innings|scored\s*(?:the\s*)?highest)\b/i.test(
        lower
      )
    ) {
      return { intent: 'PLAYER_HIGHEST_INNINGS_SCORE', category: 'batting', format, asksList, filter, scopeLabel };
    }
    if (/\b(six|sixes|6s)\b/i.test(lower)) {
      return { intent: 'PLAYER_MOST_SIXES', category: 'batting', format, asksList, filter, scopeLabel };
    }
    if (/\b(four|fours|4s)\b/i.test(lower)) {
      return { intent: 'PLAYER_MOST_FOURS', category: 'batting', format, asksList, filter, scopeLabel };
    }
    if (/\b(centuries|century|hundreds|hundred|100s)\b/i.test(lower)) {
      return { intent: 'PLAYER_MOST_CENTURIES', category: 'batting', format, asksList, filter, scopeLabel };
    }
    if (/\b(fifties|fifty|half[- ]centuries|50s)\b/i.test(lower)) {
      return { intent: 'PLAYER_MOST_FIFTIES', category: 'batting', format, asksList, filter, scopeLabel };
    }
    if (/\b(strike rate|\bsr\b)\b/i.test(lower)) {
      return { intent: 'PLAYER_BEST_STRIKE_RATE', category: 'batting', format, asksList, filter, scopeLabel };
    }
    if (/\b(average|\bavg\b)\b/i.test(lower)) {
      return { intent: 'PLAYER_BEST_AVERAGE', category: 'batting', format, asksList, filter, scopeLabel };
    }
    if (
      /\b(most\s+runs|most\s+career\s+runs|highest\s+runs|orange cap|scored\s+the\s+most\s+runs)\b/i.test(lower) ||
      (/\btop\s+scorer\b/i.test(lower) && (format !== 'ALL' || /\b(career|all[- ]formats?|overall)\b/i.test(lower)))
    ) {
      return { intent: 'PLAYER_MOST_CAREER_RUNS', category: 'batting', format, asksList, filter, scopeLabel };
    }

    return null;
  }

  async execute(
    matchId: string,
    question: string,
    previousQuestion?: string
  ): Promise<StatEngineResponse> {
    const cls = this.classify(question, previousQuestion);
    if (!cls) return { handled: false, answer: '' };

    const fmtLabel = cls.format === 'ALL' ? 'All Formats' : cls.format;

    // A. FORMAT_RECORDS_ALL ("Show all formats player records")
    if (cls.intent === 'FORMAT_RECORDS_ALL') {
      const [t20, odi, test, all] = await Promise.all([
        getFormatLeaders('T20', cls.filter),
        getFormatLeaders('ODI', cls.filter),
        getFormatLeaders('TEST', cls.filter),
        getFormatLeaders('ALL', cls.filter),
      ]);

      const fmtSec = (label: string, d: typeof t20) => {
        const hs = d.highestScore[0];
        const mr = d.mostRuns[0];
        const mw = d.mostWickets[0];
        const bbi = d.bestBowling[0];
        return (
          `${label}:\n` +
          `• Highest Individual Score: ${hs ? `${hs.name} (${hs.teamShortName}) — ${hs.value}` : 'Unavailable'}\n` +
          `• Most Runs: ${mr ? `${mr.name} (${mr.teamShortName}) — ${mr.value}` : 'Unavailable'}\n` +
          `• Most Wickets: ${mw ? `${mw.name} (${mw.teamShortName}) — ${mw.value}` : 'Unavailable'}\n` +
          `• Best Bowling Figures: ${bbi ? `${bbi.name} (${bbi.teamShortName}) — ${bbi.value}` : 'Unavailable'}`
        );
      };

      const allHs = all.highestScore[0];
      const allMr = all.mostRuns[0];
      const allMw = all.mostWickets[0];
      const allSec =
        `All Formats (Combined):\n` +
        `• Combined Career Runs Leader: ${allMr ? `${allMr.name} (${allMr.teamShortName}) — ${allMr.value}` : 'Unavailable'}\n` +
        `• Combined Career Wickets Leader: ${allMw ? `${allMw.name} (${allMw.teamShortName}) — ${allMw.value}` : 'Unavailable'}\n` +
        `• Highest Individual Score Across Formats: ${allHs ? `${allHs.name} (${allHs.teamShortName}) — ${allHs.value}` : 'Unavailable'}`;

      const rawChips = [t20.highestScore[0], odi.mostRuns[0], test.mostWickets[0], allMr]
        .filter((x): x is LeaderItem => Boolean(x));
      const seenChipNames = new Set<string>();
      const chips = rawChips
        .filter((item) => {
          if (seenChipNames.has(item.name)) return false;
          seenChipNames.add(item.name);
          return true;
        })
        .slice(0, 4)
        .map((item) => ({
          name: item.name,
          teamShortName: item.teamShortName,
          teamColor: item.teamColor,
          subtitle: item.value,
        }));

      return {
        handled: true,
        intent: cls.intent,
        format: 'ALL',
        answer: `${fmtSec('T20', t20)}\n\n${fmtSec('ODI', odi)}\n\n${fmtSec('Test', test)}\n\n${allSec}`,
        players: chips,
        showPlayersHub: true,
      };
    }

    // B. COMPARE_FORMAT_LEADERS ("Compare the top ODI and T20 wicket takers")
    if (cls.intent === 'COMPARE_FORMAT_LEADERS' && cls.secondaryFormat) {
      const f1 = cls.format;
      const f2 = cls.secondaryFormat;
      const [l1, l2] = await Promise.all([
        getFormatLeaders(f1, cls.filter),
        getFormatLeaders(f2, cls.filter),
      ]);
      const lower = question.toLowerCase();
      const pick = (l: typeof l1) => {
        if (/wicket/i.test(lower)) return { metric: 'Most Wickets', top: l.mostWickets[0] };
        if (/highest\s*score/i.test(lower)) return { metric: 'Highest Score', top: l.highestScore[0] };
        if (/strike rate/i.test(lower)) return { metric: 'Best Strike Rate', top: l.bestStrikeRate[0] };
        return { metric: 'Most Runs', top: l.mostRuns[0] };
      };
      const p1 = pick(l1);
      const p2 = pick(l2);
      const chips = [p1.top, p2.top]
        .filter((x): x is LeaderItem => Boolean(x))
        .map((item) => ({
          name: item.name,
          teamShortName: item.teamShortName,
          teamColor: item.teamColor,
          subtitle: item.value,
        }));
      return {
        handled: true,
        intent: cls.intent,
        format: f1,
        answer:
          `${p1.metric} Comparison (${f1} vs ${f2}):\n` +
          `1. ${f1}: ${p1.top ? `${p1.top.name} (${p1.top.teamShortName}) — ${p1.top.value} (${p1.top.subLabel})` : 'Unavailable'}\n` +
          `2. ${f2}: ${p2.top ? `${p2.top.name} (${p2.top.teamShortName}) — ${p2.top.value} (${p2.top.subLabel})` : 'Unavailable'}`,
        players: chips,
      };
    }

    // C. LIVE_HIGHEST_TEAM_SCORE
    if (cls.intent === 'LIVE_HIGHEST_TEAM_SCORE') {
      const query: Record<string, unknown> = { status: { $in: ['live', 'innings_break'] } };
      if (cls.format !== 'ALL') query.format = cls.format;
      const live = await Match.find(query).maxTimeMS(5000).lean();
      if (live.length === 0) {
        return { handled: true, intent: cls.intent, format: cls.format, answer: 'There are currently no live matches available.' };
      }
      const top = [...live].sort((a, b) => b.currentScore - a.currentScore)[0];
      const batTeam = top.teams[top.battingTeamIndex]?.name || top.title;
      return {
        handled: true,
        intent: cls.intent,
        format: cls.format,
        answer: `${batTeam} (${top.title} [${top.matchId}]) has the highest current live score with ${top.currentScore}/${top.currentWickets} in ${formatOvers(top.legalBalls)} overs (${top.format}).`,
      };
    }

    // D. LIVE_TOP_RUN_SCORER / LIVE_TOP_WICKET_TAKER
    if (cls.intent === 'LIVE_TOP_RUN_SCORER' || cls.intent === 'LIVE_TOP_WICKET_TAKER') {
      const m = await Match.findOne({ matchId }).maxTimeMS(5000).lean();
      if (!m) {
        return { handled: true, intent: cls.intent, format: cls.format, answer: 'Match data is unavailable.' };
      }
      if (cls.intent === 'LIVE_TOP_RUN_SCORER') {
        const top = [...m.batsmanStats].sort((a, b) => b.runs - a.runs)[0];
        return {
          handled: true,
          intent: cls.intent,
          format: m.format,
          answer: top
            ? `${top.name} is the top scorer in the current innings with ${top.runs} runs off ${top.balls} balls.`
            : 'No batting records exist in the current innings yet.',
        };
      }
      const topBowl = [...m.bowlerStats].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
      return {
        handled: true,
        intent: cls.intent,
        format: m.format,
        answer: topBowl && topBowl.wickets > 0
          ? `${topBowl.name} is the leading wicket taker in the current innings with ${topBowl.wickets} wicket(s) for ${topBowl.runs} runs.`
          : 'No wickets have been taken by bowlers in the current innings yet.',
      };
    }

    // E. TEAM_HIGHEST_TOTAL / TEAM_LOWEST_TOTAL
    if (cls.intent === 'TEAM_HIGHEST_TOTAL' || cls.intent === 'TEAM_LOWEST_TOTAL') {
      const histQuery: Record<string, unknown> = { category: 'completed' };
      const liveQuery: Record<string, unknown> = {};
      if (cls.format !== 'ALL') {
        histQuery.format = cls.format;
        liveQuery.format = cls.format;
      }
      const [completed, live] = await Promise.all([
        MatchHistory.find(histQuery).maxTimeMS(5000).lean(),
        Match.find(liveQuery).maxTimeMS(5000).lean(),
      ]);

      const totals: Array<{ team: string; shortName: string; score: number; wickets: number; overs: string; format: string }> = [];
      for (const h of completed) {
        if (h.scorecard?.innings1) {
          totals.push({
            team: h.scorecard.innings1.teamName,
            shortName: h.scorecard.innings1.shortName,
            score: h.scorecard.innings1.score,
            wickets: h.scorecard.innings1.wickets,
            overs: h.scorecard.innings1.overs,
            format: h.format,
          });
        }
        if (h.scorecard?.innings2) {
          totals.push({
            team: h.scorecard.innings2.teamName,
            shortName: h.scorecard.innings2.shortName,
            score: h.scorecard.innings2.score,
            wickets: h.scorecard.innings2.wickets,
            overs: h.scorecard.innings2.overs,
            format: h.format,
          });
        }
      }
      for (const m of live) {
        if (m.innings1Summary) {
          totals.push({
            team: m.innings1Summary.teamName,
            shortName: m.innings1Summary.shortName,
            score: m.innings1Summary.score,
            wickets: m.innings1Summary.wickets,
            overs: m.innings1Summary.overs,
            format: m.format,
          });
        }
        if (m.legalBalls > 0) {
          const bt = m.teams[m.battingTeamIndex];
          totals.push({
            team: bt?.name || m.title,
            shortName: bt?.shortName || '',
            score: m.currentScore,
            wickets: m.currentWickets,
            overs: formatOvers(m.legalBalls),
            format: m.format,
          });
        }
      }

      if (totals.length === 0) {
        return { handled: true, intent: cls.intent, format: cls.format, answer: `No team total records are available for ${fmtLabel}.` };
      }

      totals.sort((a, b) =>
        cls.intent === 'TEAM_HIGHEST_TOTAL' ? b.score - a.score : a.score - b.score
      );
      const top = totals[0];
      const label = cls.intent === 'TEAM_HIGHEST_TOTAL' ? 'highest' : 'lowest';
      return {
        handled: true,
        intent: cls.intent,
        format: cls.format,
        answer: `${top.team} (${top.shortName}) has the ${label} ${fmtLabel} team total in the available records: ${top.score}/${top.wickets} (${top.overs} ov).`,
      };
    }

    // F. Extra bowling/batting leader metrics computed directly from PlayerProfile
    if (
      cls.intent === 'PLAYER_BEST_BOWLING_AVERAGE' ||
      cls.intent === 'PLAYER_BEST_BOWLING_STRIKE_RATE' ||
      cls.intent === 'PLAYER_MOST_FIVE_WICKETS'
    ) {
      let profiles = await getAllPlayerProfiles();
      if (cls.filter.teamShortNames?.length) {
        const allowed = new Set(cls.filter.teamShortNames.map((t) => t.toUpperCase()));
        profiles = profiles.filter((p) => allowed.has(p.teamShortName.toUpperCase()));
      }
      if (cls.filter.nationality) {
        const nat = cls.filter.nationality.toLowerCase();
        profiles = profiles.filter((p) => p.nationality.toLowerCase() === nat);
      }

      if (cls.intent === 'PLAYER_MOST_FIVE_WICKETS') {
        const sorted = [...profiles]
          .filter((p) => p.stats[cls.format].fiveWickets > 0)
          .sort((a, b) => b.stats[cls.format].fiveWickets - a.stats[cls.format].fiveWickets);
        const top = sorted[0];
        return {
          handled: true,
          intent: cls.intent,
          format: cls.format,
          answer: top
            ? `${top.name} (${top.teamShortName}) leads Most 5-Wicket Hauls (${fmtLabel} • ${cls.scopeLabel}) with ${top.stats[cls.format].fiveWickets}.`
            : `No 5-wicket hauls found in ${fmtLabel} for ${cls.scopeLabel}.`,
          players: top
            ? [{ name: top.name, teamShortName: top.teamShortName, teamColor: top.teamColor, subtitle: `${top.stats[cls.format].fiveWickets}x5w` }]
            : [],
        };
      }

      if (cls.intent === 'PLAYER_BEST_BOWLING_AVERAGE') {
        const sorted = [...profiles]
          .filter((p) => p.stats[cls.format].wickets >= 25 && p.stats[cls.format].bowlingAvg > 0)
          .sort((a, b) => a.stats[cls.format].bowlingAvg - b.stats[cls.format].bowlingAvg);
        const top = sorted[0];
        return {
          handled: true,
          intent: cls.intent,
          format: cls.format,
          answer: top
            ? `${top.name} (${top.teamShortName}) has the best bowling average in ${fmtLabel} (${cls.scopeLabel}) at ${top.stats[cls.format].bowlingAvg} (${top.stats[cls.format].wickets} wkts).`
            : `No qualifying bowling average records found in ${fmtLabel}.`,
          players: top
            ? [{ name: top.name, teamShortName: top.teamShortName, teamColor: top.teamColor, subtitle: `Avg ${top.stats[cls.format].bowlingAvg}` }]
            : [],
        };
      }

      // PLAYER_BEST_BOWLING_STRIKE_RATE
      const sorted = [...profiles]
        .filter((p) => p.stats[cls.format].wickets >= 25 && p.stats[cls.format].overs > 0)
        .map((p) => {
          const st = p.stats[cls.format];
          const bsr = Number(((st.overs * 6) / st.wickets).toFixed(2));
          return { p, bsr, wkts: st.wickets };
        })
        .sort((a, b) => a.bsr - b.bsr);
      const top = sorted[0];
      return {
        handled: true,
        intent: cls.intent,
        format: cls.format,
        answer: top
          ? `${top.p.name} (${top.p.teamShortName}) has the best bowling strike rate in ${fmtLabel} (${cls.scopeLabel}) at ${top.bsr} (${top.wkts} wkts).`
          : `No qualifying bowling strike rate records found in ${fmtLabel}.`,
        players: top
          ? [{ name: top.p.name, teamShortName: top.p.teamShortName, teamColor: top.p.teamColor, subtitle: `BSR ${top.bsr}` }]
          : [],
      };
    }

    // G. Standard Format Leaders via shared PlayerStatsService
    const leaders = await getFormatLeaders(cls.format, cls.filter);
    let chosen: LeaderItem[] = leaders.mostRuns;
    let title = `Most Runs (${fmtLabel} • ${cls.scopeLabel})`;

    switch (cls.intent) {
      case 'PLAYER_HIGHEST_INNINGS_SCORE':
        chosen = leaders.highestScore;
        title = `Highest Individual Scores (${fmtLabel} • ${cls.scopeLabel})`;
        break;
      case 'PLAYER_MOST_WICKETS':
        chosen = leaders.mostWickets;
        title = `Most Wickets (${fmtLabel} • ${cls.scopeLabel})`;
        break;
      case 'PLAYER_BEST_BOWLING_FIGURES':
        chosen = leaders.bestBowling;
        title = `Best Bowling Figures (${fmtLabel} • ${cls.scopeLabel})`;
        break;
      case 'PLAYER_BEST_ECONOMY':
        chosen = leaders.bestEconomy;
        title = `Best Economy Rates (${fmtLabel} • ${cls.scopeLabel})`;
        break;
      case 'PLAYER_BEST_STRIKE_RATE':
        chosen = leaders.bestStrikeRate;
        title = `Best Strike Rates (${fmtLabel} • ${cls.scopeLabel})`;
        break;
      case 'PLAYER_BEST_AVERAGE':
        chosen = leaders.bestAverage;
        title = `Best Batting Average (${fmtLabel} • ${cls.scopeLabel})`;
        break;
      case 'PLAYER_MOST_SIXES':
        chosen = leaders.mostSixes;
        title = `Most Sixes (${fmtLabel} • ${cls.scopeLabel})`;
        break;
      case 'PLAYER_MOST_FOURS':
        chosen = leaders.mostFours;
        title = `Most Fours (${fmtLabel} • ${cls.scopeLabel})`;
        break;
      case 'PLAYER_MOST_CENTURIES':
        chosen = leaders.mostHundreds;
        title = `Most Centuries (${fmtLabel} • ${cls.scopeLabel})`;
        break;
      case 'PLAYER_MOST_FIFTIES':
        chosen = leaders.mostFifties;
        title = `Most Fifties (${fmtLabel} • ${cls.scopeLabel})`;
        break;
      case 'PLAYER_MOST_CAREER_RUNS':
      default:
        chosen = leaders.mostRuns;
        title = `Most Runs (${fmtLabel} • ${cls.scopeLabel})`;
        break;
    }

    // Answer validation: confirm #1 ranking & non-empty dataset
    const top = chosen[0];
    if (!top) {
      return {
        handled: true,
        intent: cls.intent,
        format: cls.format,
        answer: `No ${fmtLabel} player records found for ${cls.scopeLabel}.`,
        players: [],
        showPlayersHub: cls.asksList,
      };
    }

    let answer: string;
    if (cls.asksList) {
      const top3 = chosen
        .slice(0, 3)
        .map((item, idx) => `#${idx + 1} ${item.name} (${item.teamShortName}) — ${item.value} (${item.subLabel})`)
        .join(' | ');
      answer = `${title}: ${top3}`;
    } else {
      answer = `${top.name} (${top.teamShortName}) leads ${title} with ${top.value} (${top.subLabel}).`;
    }

    return {
      handled: true,
      intent: cls.intent,
      format: cls.format,
      answer,
      players: (cls.asksList ? chosen.slice(0, 4) : [top]).map((item) => ({
        name: item.name,
        teamShortName: item.teamShortName,
        teamColor: item.teamColor,
        subtitle: item.value,
      })),
      showPlayersHub: cls.asksList,
    };
  }
}

export const statisticsIntentEngine = new StatisticsIntentEngine();
