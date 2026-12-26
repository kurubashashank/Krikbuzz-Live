import { NextFunction, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middleware/auth';
import { Ball } from '../models/Ball';
import { Match } from '../models/Match';
import { answerGroundedPlayerFact, answerMatchQuestion } from '../services/aiService';
import {
  formatPlayerMatchStatAnswer,
  getMatchBallFactsForPlayer,
  resolvePlayersInQuestion,
} from '../services/cricketIntelligenceService';
import {
  FormatStatLine,
  getAllPlayerProfiles,
  getFormatLeaders,
  getPlayerHighestScore,
  LeaderFilterOptions,
  PlayerProfile,
  StatsFormat,
} from '../services/playerStatsService';
import { FRANCHISE_ROSTERS } from '../services/teamRosters';
import {
  isPureEllipticalStatFollowUp,
  statisticsIntentEngine,
} from '../services/statisticsIntentEngine';
import { universalKrikbuzzAI } from '../services/universalKrikbuzzAI';
import { NotFoundError } from '../utils/errors';

export const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters')
    .max(300, 'Question cannot exceed 300 characters'),
  previousQuestion: z.string().trim().max(300).optional(),
  previousAnswer: z.string().trim().max(4000).optional(),
  timezoneOffsetMinutes: z.number().int().min(-840).max(840).optional(),
});

function detectFormatFromQuestion(q: string): StatsFormat {
  const lower = q.toLowerCase();
  if (/\bt20s?\b|\bt20i\b|\bipl\b|\bwpl\b/.test(lower)) return 'T20';
  if (/\bodis?\b/.test(lower)) return 'ODI';
  if (/\btests?\b/.test(lower)) return 'TEST';
  return 'ALL';
}

interface ScopeAlias {
  patterns: RegExp;
  shortName?: string;
  teamShortNames?: string[];
  nationality?: string;
  label: string;
}

const TEAM_ALIASES: ScopeAlias[] = [
  { patterns: /\b(chennai|csk|che)\b/i, shortName: 'CHE', label: 'Chennai Challengers' },
  { patterns: /\b(mumbai|mavericks|mum|mi)\b/i, shortName: 'MUM', label: 'Mumbai Mavericks' },
  { patterns: /\b(bengaluru|bangalore|blasters|blr|rcb)\b/i, shortName: 'BLR', label: 'Bengaluru Blasters' },
  { patterns: /\b(rajasthan|royals|raj|rr)\b/i, shortName: 'RAJ', label: 'Rajasthan Royals' },
  { patterns: /\b(kolkata|knights|kol|kkr)\b/i, shortName: 'KOL', label: 'Kolkata Knights' },
  { patterns: /\b(delhi|dynamos|del|dc)\b/i, shortName: 'DEL', label: 'Delhi Dynamos' },
  { patterns: /\b(india queens|ind_w|indw)\b/i, shortName: 'IND_W', label: 'India Queens' },
  { patterns: /\b(australia sparks|aus_w|ausw)\b/i, shortName: 'AUS_W', label: 'Australia Sparks' },
  {
    patterns: /\b(ipl|league|orange cap|purple cap)\b/i,
    teamShortNames: ['BLR', 'MUM', 'CHE', 'RAJ', 'KOL', 'DEL'],
    label: 'IPL / League',
  },
  {
    patterns: /\b(women|womens|women's|wpl)\b/i,
    teamShortNames: ['IND_W', 'AUS_W'],
    label: "Women's Cricket",
  },
  {
    patterns: /\b(domestic|ranji)\b/i,
    teamShortNames: ['KAR', 'MAH', 'HYD'],
    label: 'Domestic Cricket',
  },
  {
    patterns: /\b(international)\b/i,
    teamShortNames: ['IND', 'AUS', 'ENG', 'RSA', 'PAK'],
    label: 'International',
  },
  { patterns: /\b(india|ind)\b/i, nationality: 'India', label: 'India Players' },
  { patterns: /\b(australia|aus)\b/i, nationality: 'Australia', label: 'Australia Players' },
  { patterns: /\b(england|eng)\b/i, nationality: 'England', label: 'England Players' },
  { patterns: /\b(south africa|rsa|proteas)\b/i, nationality: 'South Africa', label: 'South Africa Players' },
  { patterns: /\b(pakistan|pak)\b/i, nationality: 'Pakistan', label: 'Pakistan Players' },
  { patterns: /\b(karnataka|kar)\b/i, shortName: 'KAR', label: 'Karnataka Tigers' },
  { patterns: /\b(maharashtra|mah)\b/i, shortName: 'MAH', label: 'Maharashtra Lions' },
  { patterns: /\b(hyderabad|hyd)\b/i, shortName: 'HYD', label: 'Hyderabad Hawks' },
];

function extractSpecificPlayerAnswer(
  p: PlayerProfile,
  lower: string,
  fmtLabel: string,
  st: FormatStatLine
): { answer: string; chipSubtitle: string } | null {
  if (/\b(strike rate|sr)\b/.test(lower)) {
    return {
      answer: `${p.name}'s ${fmtLabel} Strike Rate is ${st.strikeRate}.`,
      chipSubtitle: `SR ${st.strikeRate}`,
    };
  }
  if (/\b(batting average|average|avg)\b/.test(lower)) {
    return {
      answer: `${p.name}'s ${fmtLabel} Batting Average is ${st.battingAvg}.`,
      chipSubtitle: `Avg ${st.battingAvg}`,
    };
  }
  if (/highest\s*(individual\s*)?score|\bhs\b|best score/.test(lower)) {
    const hs = `${st.highestScore}${st.highestNotOut ? '*' : ''}`;
    return {
      answer: `${p.name}'s highest score in ${fmtLabel} is ${hs}.`,
      chipSubtitle: `HS ${hs}`,
    };
  }
  if (/\b(sixes|six|6s)\b/.test(lower)) {
    return {
      answer: `${p.name} has hit ${st.sixes} sixes in ${fmtLabel}.`,
      chipSubtitle: `${st.sixes} sixes`,
    };
  }
  if (/\b(fours|four|4s)\b/.test(lower)) {
    return {
      answer: `${p.name} has hit ${st.fours} fours in ${fmtLabel}.`,
      chipSubtitle: `${st.fours} fours`,
    };
  }
  if (/\b(centuries|century|hundreds|hundred|100s)\b/.test(lower)) {
    return {
      answer: `${p.name} has scored ${st.hundreds} centuries in ${fmtLabel}.`,
      chipSubtitle: `${st.hundreds}x100`,
    };
  }
  if (/\b(fifties|fifty|50s)\b/.test(lower)) {
    return {
      answer: `${p.name} has scored ${st.fifties} fifties in ${fmtLabel}.`,
      chipSubtitle: `${st.fifties}x50`,
    };
  }
  if (/\b(best bowling|bbi|best figures)\b/.test(lower)) {
    return {
      answer: `${p.name}'s best bowling figures in ${fmtLabel} are ${st.bestBowling}.`,
      chipSubtitle: `BBI ${st.bestBowling}`,
    };
  }
  if (/\b(economy|econ)\b/.test(lower)) {
    const econ = st.economy > 0 ? String(st.economy) : 'N/A';
    return {
      answer: `${p.name}'s ${fmtLabel} Economy Rate is ${econ}.`,
      chipSubtitle: `Econ ${econ}`,
    };
  }
  if (/\b(wickets|wicket|wkts)\b/.test(lower)) {
    return {
      answer: `${p.name} has taken ${st.wickets} wickets in ${fmtLabel}.`,
      chipSubtitle: `${st.wickets} wkts`,
    };
  }
  if (/\b(runs|run)\b/.test(lower)) {
    return {
      answer: `${p.name} has scored ${st.runs} runs in ${fmtLabel}.`,
      chipSubtitle: `${st.runs} runs`,
    };
  }
  if (/\b(catches|catch)\b/.test(lower)) {
    return {
      answer: `${p.name} has taken ${st.catches} catches in ${fmtLabel}.`,
      chipSubtitle: `${st.catches} ct`,
    };
  }
  if (/\b(stumpings|stumping)\b/.test(lower)) {
    return {
      answer: `${p.name} has ${st.stumpings} stumpings in ${fmtLabel}.`,
      chipSubtitle: `${st.stumpings} st`,
    };
  }
  if (/\b(matches|innings)\b/.test(lower)) {
    return {
      answer: `${p.name} has played ${st.matches} matches (${st.innings} innings) in ${fmtLabel}.`,
      chipSubtitle: `${st.matches} mat`,
    };
  }
  if (/\b(age)\b|how old/.test(lower)) {
    return {
      answer: `${p.name} is ${p.age} years old.`,
      chipSubtitle: `${p.age} yrs`,
    };
  }
  if (/\b(country|nationality|from)\b/.test(lower)) {
    return {
      answer: `${p.name} represents ${p.nationality} (${p.teamName}).`,
      chipSubtitle: p.nationality,
    };
  }
  if (/\b(batting style)\b/.test(lower)) {
    return {
      answer: `${p.name}'s batting style is ${p.battingStyle}.`,
      chipSubtitle: p.battingStyle,
    };
  }
  if (/\b(bowling style)\b/.test(lower)) {
    return {
      answer: `${p.name}'s bowling style is ${p.bowlingStyle}.`,
      chipSubtitle: p.bowlingStyle,
    };
  }
  if (/\b(jersey|number)\b/.test(lower)) {
    return {
      answer: `${p.name} wears jersey #${p.jerseyNumber} for ${p.teamName}.`,
      chipSubtitle: `#${p.jerseyNumber}`,
    };
  }
  if (/\b(role|position)\b/.test(lower)) {
    return {
      answer: `${p.name} is a ${p.role} for ${p.teamName}.`,
      chipSubtitle: p.role,
    };
  }
  return null;
}

function sanitizeAnswerText(text: string): string {
  return text
    .replace(
      /\s*\[(?:demo|t20-live-\d+|odi-live-\d+|test-live-\d+|women-live-\d+|domestic-live-\d+|completed-[a-z0-9-]+|upcoming-[a-z0-9-]+|sim-\d+)\]/gi,
      ''
    )
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export async function askMatch(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (body && typeof body === 'object' && 'answer' in body && typeof (body as { answer?: unknown }).answer === 'string') {
        const typedBody = body as { answer: string };
        return originalJson({ ...typedBody, answer: sanitizeAnswerText(typedBody.answer) });
      }
      return originalJson(body);
    }) as Response['json'];

    const matchId = String(req.params.id);
    const activeMatch = await Match.findOne({ matchId }).lean();
    if (!activeMatch) {
      throw new NotFoundError('Match not found');
    }

    const { question, previousQuestion, previousAnswer, timezoneOffsetMinutes } =
      req.body as z.infer<typeof askSchema>;
    const rawLower = question.toLowerCase();
    const contextText = `${previousQuestion || ''} ${previousAnswer || ''}`.trim();

    // 0a. UniversalKrikbuzzAI (complex multi-part queries, platform help, general cricket knowledge,
    //     live matches list, fixtures, series, standings, scorecards, commentary, awards, leaderboard, predictions, fan chat)
    const websiteRes = await universalKrikbuzzAI.executeComplexOrWebsiteQuery({
      matchId,
      question,
      previousQuestion,
      previousAnswer,
      userId: req.user?._id,
      userName: req.user?.name,
      timezoneOffsetMinutes,
    });
    if (websiteRes.handled) {
      res.status(200).json({
        answer: websiteRes.answer,
        players: websiteRes.players,
        showPlayersHub: websiteRes.showPlayersHub,
      });
      return;
    }

    // 0. Resolve players first (using only question + pronoun context, never overwriting self-contained stat queries)
    const allPlayers = await getAllPlayerProfiles();
    const matchPlayers = Array.from(
      new Set([
        ...(activeMatch.teams[0]?.players || []),
        ...(activeMatch.teams[1]?.players || []),
        ...activeMatch.batsmanStats.map((b) => b.name),
        ...activeMatch.bowlerStats.map((b) => b.name),
      ])
    );

    const matchRes = resolvePlayersInQuestion(question, matchPlayers, contextText);
    const globalRes =
      matchRes.matched.length > 0 || matchRes.ambiguous.length > 0
        ? matchRes
        : resolvePlayersInQuestion(question, allPlayers.map((p) => p.name), contextText);

    // 0b. Strict Statistics Intent Engine (for leaderboards, format records, team totals, and all-format summaries
    //     when no specific individual player is the subject of the question)
    const directNamedInQuestion = resolvePlayersInQuestion(
      question,
      allPlayers.map((p) => p.name),
      ''
    );
    if (directNamedInQuestion.matched.length === 0 && directNamedInQuestion.ambiguous.length === 0) {
      const statRes = await statisticsIntentEngine.execute(matchId, question, previousQuestion);
      if (statRes.handled) {
        res.status(200).json({
          answer: statRes.answer,
          players: statRes.players,
          showPlayersHub: statRes.showPlayersHub,
        });
        return;
      }
    }

    const isFollowUp = Boolean(previousQuestion) && isPureEllipticalStatFollowUp(question);
    const effectiveQuestion = isFollowUp ? `${previousQuestion} ${question}` : question;
    const lower = effectiveQuestion.toLowerCase();

    if (globalRes.ambiguous.length > 1) {
      res.status(200).json({
        answer: `Which player do you mean: ${globalRes.ambiguous.slice(0, 4).join(' or ')}?`,
      });
      return;
    }

    // 1. Comparison between 2 players
    if (globalRes.matched.length >= 2) {
      const [p1Name, p2Name] = globalRes.matched;
      const explicitFmt = detectFormatFromQuestion(rawLower);
      const inMatchBoth = matchPlayers.includes(p1Name) && matchPlayers.includes(p2Name);

      if (inMatchBoth && explicitFmt === 'ALL' && !/\b(career|all[- ]formats?)\b/i.test(lower)) {
        const [{ comp: c1 }, { comp: c2 }] = await Promise.all([
          getMatchBallFactsForPlayer(matchId, p1Name),
          getMatchBallFactsForPlayer(matchId, p2Name),
        ]);
        const answer =
          `${p1Name}: ${c1.batting.runs} runs (${c1.batting.ballsFaced} balls, SR ${c1.batting.strikeRate ?? 'N/A'}), ${c1.bowling.wickets} wkts | ` +
          `${p2Name}: ${c2.batting.runs} runs (${c2.batting.ballsFaced} balls, SR ${c2.batting.strikeRate ?? 'N/A'}), ${c2.bowling.wickets} wkts.`;
        res.status(200).json({ answer });
        return;
      }

      const p1 = allPlayers.find((p) => p.name === p1Name);
      const p2 = allPlayers.find((p) => p.name === p2Name);
      if (p1 && p2) {
        const fmt = explicitFmt;
        const s1 = p1.stats[fmt];
        const s2 = p2.stats[fmt];
        const fmtLabel = fmt === 'ALL' ? 'All Formats' : fmt;
        const answer =
          `${fmtLabel} — ${p1.name}: ${s1.runs} runs (Avg ${s1.battingAvg}, SR ${s1.strikeRate}), ${s1.wickets} wkts | ` +
          `${p2.name}: ${s2.runs} runs (Avg ${s2.battingAvg}, SR ${s2.strikeRate}), ${s2.wickets} wkts.`;
        res.status(200).json({ answer });
        return;
      }
    }

    // 2. Single player resolved
    if (globalRes.matched.length === 1) {
      const playerName = globalRes.matched[0];
      const profile = allPlayers.find((p) => p.name === playerName);
      const isInActiveMatch = matchPlayers.includes(playerName);

      const isHighestScoreQuery =
        /(highest\s*(individual\s*)?score|highest\s*number\s*of\s*runs|career[- ]?best|personal\s*best|best\s*score|\bhs\b|scored\s*(the\s*)?highest)/i.test(
          rawLower
        );
      const isTotalCareerRunsQuery =
        /(total\s*(career\s*)?runs|runs\s*(scored\s*)?in\s*total|career\s*runs)/i.test(rawLower);
      const asksMatchScope =
        /\b(this match|this innings|current match|current innings|today|live|(?:1st|first|2nd|second|3rd|third|4th|fourth)\s+innings)\b/i.test(
          rawLower
        );

      if (isHighestScoreQuery) {
        const inningsMatch = rawLower.match(/\b(1st|first|2nd|second|3rd|third|4th|fourth)\s+innings\b/);
        const inningsNum = inningsMatch
          ? inningsMatch[1].startsWith('1') || inningsMatch[1] === 'first'
            ? 1
            : inningsMatch[1].startsWith('2') || inningsMatch[1] === 'second'
              ? 2
              : inningsMatch[1].startsWith('3') || inningsMatch[1] === 'third'
                ? 3
                : 4
          : undefined;
        const requestedFmt = detectFormatFromQuestion(rawLower);
        const hsResult = await getPlayerHighestScore(
          playerName,
          asksMatchScope ? { matchId, innings: inningsNum } : { format: requestedFmt }
        );

        if (!hsResult) {
          res.status(200).json({
            answer: `I don't have enough innings data to determine ${playerName}'s highest score.`,
          });
          return;
        }

        const scoreLabel = `${hsResult.highestScore}${hsResult.notOut ? '*' : ''}`;
        const scopeLabel = asksMatchScope
          ? inningsNum
            ? ` in innings ${inningsNum} of this match`
            : ' in this match'
          : requestedFmt !== 'ALL'
            ? ` in ${requestedFmt}`
            : '';

        res.status(200).json({
          answer: `${hsResult.playerName}'s highest score${scopeLabel} is ${scoreLabel}.`,
          players: profile
            ? [
                {
                  name: profile.name,
                  slug: profile.slug,
                  teamShortName: profile.teamShortName,
                  teamColor: profile.teamColor,
                  subtitle: `HS ${scoreLabel}`,
                },
              ]
            : undefined,
        });
        return;
      }

      const asksCareerOrOtherFormat =
        (isTotalCareerRunsQuery ||
          /\b(career|all[- ]formats?|overall|last year|odi|odis|test|tests)\b/i.test(rawLower)) &&
        !(/\b(this match|this innings|current|today|live)\b/i.test(rawLower));
      const sameFormatAsActive =
        detectFormatFromQuestion(rawLower) === (activeMatch.format || 'T20');

      // Use real MongoDB Ball-by-Ball match stats whenever player is in active match and not explicitly asking career/other format
      if (isInActiveMatch && (!asksCareerOrOtherFormat || sameFormatAsActive)) {
        const inningsMatch = rawLower.match(/\b(1st|first|2nd|second)\s+innings\b/);
        const inningsNum = inningsMatch
          ? inningsMatch[1].startsWith('1') || inningsMatch[1] === 'first'
            ? 1
            : 2
          : undefined;

        const { comp } = await getMatchBallFactsForPlayer(matchId, playerName, inningsNum);
        const directMatchStat = formatPlayerMatchStatAnswer(comp, question);
        if (directMatchStat) {
          res.status(200).json({
            answer: directMatchStat.answer,
            players: profile
              ? [
                  {
                    name: profile.name,
                    teamShortName: profile.teamShortName,
                    teamColor: profile.teamColor,
                    subtitle: directMatchStat.chipSubtitle,
                  },
                ]
              : undefined,
            showPlayersHub: false,
          });
          return;
        }
      }

      if (profile) {
        const explicitFmt = detectFormatFromQuestion(rawLower);
        const format = explicitFmt !== 'ALL' ? explicitFmt : detectFormatFromQuestion(lower);
        const fmtLabel = format === 'ALL' ? 'All Formats' : format;
        const st = profile.stats[format];

        const specific = extractSpecificPlayerAnswer(profile, lower, fmtLabel, st);
        if (specific) {
          res.status(200).json({
            answer: specific.answer,
            players: [
              {
                name: profile.name,
                teamShortName: profile.teamShortName,
                teamColor: profile.teamColor,
                subtitle: specific.chipSubtitle,
              },
            ],
            showPlayersHub: false,
          });
          return;
        }

        const fallbackSummary =
          `${profile.name} (${profile.teamShortName} • ${profile.role}) in ${fmtLabel}: ` +
          `${st.runs} runs (HS ${st.highestScore}${st.highestNotOut ? '*' : ''}, Avg ${st.battingAvg}, SR ${st.strikeRate}) and ${st.wickets} wickets (BBI ${st.bestBowling}).`;

        const answer = await answerGroundedPlayerFact(
          question,
          {
            player: profile.name,
            team: profile.teamName,
            role: profile.role,
            nationality: profile.nationality,
            age: profile.age,
            battingStyle: profile.battingStyle,
            bowlingStyle: profile.bowlingStyle,
            requestedFormat: fmtLabel,
            stats: st,
          },
          fallbackSummary
        );

        res.status(200).json({
          answer,
          players: [
            {
              name: profile.name,
              teamShortName: profile.teamShortName,
              teamColor: profile.teamColor,
              subtitle: `${st.runs} runs • ${st.wickets} wkts`,
            },
          ],
          showPlayersHub: false,
        });
        return;
      }
    }

    // 3. Format/Team/League Records Queries (returns ONLY the #1 player unless list requested)
    const hasStatLeaderIntent =
      /(highest|most|top|best|leader|leaders|max|maximum).*(six|sixes|6s|four|fours|4s|run|runs|scorer|scored|score|wicket|wickets|bowler|bowling|economy|strike rate|average|avg|century|centuries|hundred|hundreds|fifty|fifties|50s|100s|catch|catches)|scored\s*(the\s*)?(highest|most|top)|who\s*(is|are|has|have)\s*(the\s*)?(highest|most|top)|orange cap|purple cap/i.test(
        lower
      );
    const hasFormatOrCareerScope =
      /(t20|odi|test|ipl|wpl|league|domestic|ranji|women|international|all[- ]formats?|career|last year|last yeat|season|format record|player stats|players stats|records|overall|all teams)/i.test(
        lower
      );
    const explicitAlias =
      TEAM_ALIASES.find((a) => a.patterns.test(rawLower)) ||
      TEAM_ALIASES.find((a) => a.patterns.test(lower));
    const isLiveInningsScoped = /\b(this match|this innings|current|today|live)\b/i.test(rawLower);

    const isUnscopedRecordPhrase =
      /(highest|most|best|max|maximum)\s+(six|sixes|6s|four|fours|4s|wicket|wickets|wicket\s*taker|bowling|economy|strike rate|average|avg|centuries|hundreds|fifties|50s|100s|catches|individual\s*score|score\b)|orange cap|purple cap/i.test(
        lower
      );

    const isRecordsQuery =
      !isLiveInningsScoped &&
      (isUnscopedRecordPhrase ||
        (hasStatLeaderIntent && (hasFormatOrCareerScope || Boolean(explicitAlias))) ||
        /(highest individual|most wickets|highest wicket taker|best bowling|most sixes|most fours|best strike rate|best economy|best average|format record|player stats|players stats|all[- ]formats?)/i.test(
          lower
        ));

    if (isRecordsQuery) {
      const explicitFmt = detectFormatFromQuestion(rawLower);
      const format = explicitFmt !== 'ALL' ? explicitFmt : detectFormatFromQuestion(lower);

      const filter: LeaderFilterOptions = {};
      let scopeLabel = '';

      if (explicitAlias) {
        if (explicitAlias.teamShortNames) {
          filter.teamShortNames = explicitAlias.teamShortNames;
        } else if (explicitAlias.shortName && FRANCHISE_ROSTERS[explicitAlias.shortName]) {
          filter.teamShortNames = [explicitAlias.shortName];
        } else if (explicitAlias.nationality) {
          filter.nationality = explicitAlias.nationality;
        }
        scopeLabel = explicitAlias.label;
      } else if (/\b(both teams|these teams|active match)\b/i.test(lower)) {
        const t0 = activeMatch.teams[0]?.shortName;
        const t1 = activeMatch.teams[1]?.shortName;
        filter.teamShortNames = [t0, t1].filter(Boolean);
        scopeLabel = `${t0} & ${t1}`;
      } else {
        scopeLabel = 'All Teams';
      }

      const leaders = await getFormatLeaders(format, filter);
      const formatLabel = format === 'ALL' ? 'All Formats' : format;

      let chosen = leaders.mostRuns;
      let title = `Most Runs (${formatLabel} • ${scopeLabel})`;

      if (/\b(six|sixes|6s)\b/.test(lower)) {
        chosen = leaders.mostSixes;
        title = `Most Sixes (${formatLabel} • ${scopeLabel})`;
      } else if (/\b(four|fours|4s)\b/.test(lower)) {
        chosen = leaders.mostFours;
        title = `Most Fours (${formatLabel} • ${scopeLabel})`;
      } else if (/highest\s*(individual\s*)?score|scored\s*(the\s*)?highest/.test(lower)) {
        chosen = leaders.highestScore;
        title = `Highest Individual Scores (${formatLabel} • ${scopeLabel})`;
      } else if (/wicket|purple cap/.test(lower)) {
        chosen = leaders.mostWickets;
        title = `Most Wickets (${formatLabel} • ${scopeLabel})`;
      } else if (/best bowling|bbi/.test(lower)) {
        chosen = leaders.bestBowling;
        title = `Best Bowling Figures (${formatLabel} • ${scopeLabel})`;
      } else if (/strike rate|\bsr\b/.test(lower)) {
        chosen = leaders.bestStrikeRate;
        title = `Best Strike Rates (${formatLabel} • ${scopeLabel})`;
      } else if (/average|\bavg\b/.test(lower)) {
        chosen = leaders.bestAverage;
        title = `Best Batting Average (${formatLabel} • ${scopeLabel})`;
      } else if (/economy|\becon\b/.test(lower)) {
        chosen = leaders.bestEconomy;
        title = `Best Economy Rates (${formatLabel} • ${scopeLabel})`;
      } else if (/hundred|centur|100/.test(lower)) {
        chosen = leaders.mostHundreds;
        title = `Most Centuries (${formatLabel} • ${scopeLabel})`;
      } else if (/fift|50/.test(lower)) {
        chosen = leaders.mostFifties;
        title = `Most Fifties (${formatLabel} • ${scopeLabel})`;
      } else if (/catch/.test(lower)) {
        chosen = leaders.mostCatches;
        title = `Most Catches (${formatLabel} • ${scopeLabel})`;
      }

      const top = chosen[0];
      const asksList = /\b(top\s*\d+|list|all players|show all|leaders|leaderboard)\b/i.test(lower);

      let answer = `No player records found for ${scopeLabel}.`;
      if (top) {
        if (asksList) {
          const top3 = chosen
            .slice(0, 3)
            .map(
              (item, idx) =>
                `#${idx + 1} ${item.name} (${item.teamShortName}) — ${item.value} (${item.subLabel})`
            )
            .join(' | ');
          answer = `${title}: ${top3}`;
        } else {
          answer = `${top.name} (${top.teamShortName}) leads ${title} with ${top.value} (${top.subLabel}).`;
        }
      }

      res.status(200).json({
        answer,
        players: top
          ? (asksList ? chosen.slice(0, 4) : [top]).map((item) => ({
              name: item.name,
              teamShortName: item.teamShortName,
              teamColor: item.teamColor,
              subtitle: item.value,
            }))
          : [],
        showPlayersHub: asksList,
      });
      return;
    }

    // 4. Live match / innings questions grounded in Ball + Match records
    const matchAnswer = await answerMatchQuestion(matchId, question);
    if (matchAnswer === "I don't have enough match data to answer that question accurately.") {
      if (
        globalRes.unmatchedMentionedName &&
        /\b(sr|strike rate|runs|wickets|average|avg|economy|balls|sixes|fours)\b/i.test(rawLower) &&
        !/\bworld cup\b/i.test(rawLower)
      ) {
        res.status(200).json({ answer: "I couldn't find that player in this match." });
        return;
      }

      if (!/\bworld cup\b/i.test(rawLower)) {
        const dynamicAns = await universalKrikbuzzAI.answerUnmatchedWithWebsiteContext(
          matchId,
          question
        );
        if (dynamicAns) {
          res.status(200).json({ answer: dynamicAns });
          return;
        }
      }
    }

    res.status(200).json({ answer: matchAnswer });
  } catch (err) {
    next(err);
  }
}
