import { Ball } from '../models/Ball';
import { Match } from '../models/Match';
import { MatchHistory } from '../models/MatchHistory';
import { callLLM } from './aiService';
import { calculateRequiredRunRate, calculateRunRate, formatOvers } from './cricketEngine';
import { computeMatchAwardsAndStats } from './matchAwardsService';
import { getAllPlayerProfiles, StatsFormat } from './playerStatsService';
import {
  DATA_SOURCE_REGISTRY,
  resolveTargetMatchFromContext,
  websiteQueryEngine,
  WebsiteQueryInput,
  WebsiteQueryResult,
} from './websiteQueryEngine';

export interface QuestionUnderstanding {
  isGeneralCricketKnowledge: boolean;
  isPlatformHelp: boolean;
  isMultiPart: boolean;
  format?: 'T20' | 'ODI' | 'TEST';
}

const CRICKET_GLOSSARY: Array<{ pattern: RegExp; answer: string }> = [
  {
    pattern: /\b(lbw|leg before wicket)\b/i,
    answer:
      'LBW (Leg Before Wicket) is a mode of dismissal where a batter is out if a legal delivery (not a no-ball) strikes their body—usually the pad—without hitting the bat first, and the ball would have gone on to hit the stumps under the applicable pitching and impact rules.',
  },
  {
    pattern: /\b(dls|duckworth[- ]lewis)\b/i,
    answer:
      'The DLS (Duckworth-Lewis-Stern) method calculates revised targets and par scores in rain-interrupted limited-overs cricket by comparing the remaining batting resources (overs left and wickets in hand) available to each team.',
  },
  {
    pattern: /\bmaiden\b/i,
    answer:
      'A maiden over is an over of six legal deliveries in which the batter scores zero runs off the bat (byes and leg-byes do not count against the bowler, while wides and no-balls prevent a maiden).',
  },
  {
    pattern: /\bsuper over\b/i,
    answer:
      'A Super Over is a one-over (6-ball) tie-breaker played in tied limited-overs matches where each team nominates three batters (two wickets end the innings) and one bowler to decide the winner.',
  },
  {
    pattern: /\b(wide|no[- ]ball)\b/i,
    answer:
      'A wide is an illegal delivery bowled too far from the batter to play a normal stroke (+1 extra run, re-bowled, does not count as a ball faced). A no-ball is an illegal delivery due to overstepping or height/fielding infringement (+1 extra run, re-bowled, counts as a ball faced by the batter, and triggers a free hit in white-ball cricket).',
  },
  {
    pattern: /\bpowerplay\b/i,
    answer:
      'The Powerplay is a phase of restricted fielding in limited-overs cricket (overs 1–6 in T20s, and overs 1–10 in ODIs) where only two fielders are allowed outside the 30-yard circle, encouraging aggressive batting.',
  },
  {
    pattern: /\bfollow[- ]on\b/i,
    answer:
      'In Test cricket, the follow-on allows the team batting first to ask the opponents to bat again immediately if their first-innings lead is at least 200 runs in a 5-day Test.',
  },
  {
    pattern: /\bgood strike rate\b.*\bt20\b|\bt20\b.*\bgood strike rate\b/i,
    answer:
      'In T20 cricket, a batting strike rate of 130–145 is considered solid, while 150+ is considered elite and game-changing.',
  },
  {
    pattern: /\bstrike rate\b/i,
    answer:
      'Batting strike rate is the average number of runs scored per 100 balls faced: (Runs Scored / Balls Faced) × 100. Bowling strike rate is the average number of balls bowled per wicket taken.',
  },
  {
    pattern: /\bdifference between odi and t20\b|\bodi vs t20\b|\bt20 vs odi\b/i,
    answer:
      'T20 matches are 20 overs per side (typically ~3 hours, 1st Powerplay overs 1–6, max 4 overs per bowler), whereas ODI matches are 50 overs per side (typically ~7–8 hours, 3 Powerplays, max 10 overs per bowler).',
  },
  {
    pattern: /\btest cricket\b/i,
    answer:
      'Test cricket is the longest format played over up to five days with two innings per side, red balls, unlimited overs per bowler, and outcomes of win, loss, draw, or tie.',
  },
];

export class UniversalKrikbuzzAI {
  /**
   * A. Question Understanding Engine
   */
  understandQuestion(question: string): QuestionUnderstanding {
    const q = question.toLowerCase().trim();
    const isPlatformHelp =
      /\bhow do(?:es)?\s+(?:predictions?|the points table|leaderboard|fan chat|krikbuzz)\s+work\b/i.test(q);
    const isGeneralCricketKnowledge =
      !isPlatformHelp &&
      (/\b(what is lbw|explain.*dls|duckworth[- ]lewis|maiden over|super over|follow[- ]on|powerplay|difference between.*wide.*no[- ]ball|difference between.*odi.*t20|good strike rate|what is strike rate|rules of test cricket|ipl auction)\b/i.test(
        q
      ) ||
        (/^(what is|explain|how does)\s+(?:a|an|the)?\s*(lbw|dls|yorker|bouncer|googly|doosra|free hit|drs|powerplay|maiden|super over|follow[- ]on|duckworth)\b/i.test(
          q
        ) &&
          !/\b(this match|today|live|score|virat|arjun|vikramaditya)\b/i.test(q)));

    return {
      isGeneralCricketKnowledge,
      isPlatformHelp,
      isMultiPart: /\band\b/i.test(q),
      format: /\bt20\b/i.test(q) ? 'T20' : /\bodi\b/i.test(q) ? 'ODI' : /\btest\b/i.test(q) ? 'TEST' : undefined,
    };
  }

  /**
   * B & C. Query Execution Engine for Complex / Multi-Source / Platform Questions
   */
  async executeComplexOrWebsiteQuery(input: WebsiteQueryInput): Promise<WebsiteQueryResult> {
    const { question, matchId, previousQuestion, previousAnswer } = input;
    const rawLower = question.toLowerCase().trim();
    const understanding = this.understandQuestion(question);

    // 0. Live Match Prediction / Win Probability / Final Score Projection (runs BEFORE player matching)
    const isMatchPredictionQuery =
      /\b(who will win|who wins|win probability|chances|favourite|favorite|predict\b|prediction\b|final score|projected score)\b/i.test(
        rawLower
      ) &&
      !/\b(my predictions?|last prediction|how do(?:es)? predictions? work|most predictions)\b/i.test(
        rawLower
      );

    if (isMatchPredictionQuery) {
      const resolved = await resolveTargetMatchFromContext(
        matchId,
        question,
        previousQuestion,
        previousAnswer
      );
      const m = await Match.findOne({ matchId: resolved.matchId }).maxTimeMS(5000).lean();
      if (!m) {
        return {
          handled: true,
          answer: 'Match state is currently unavailable to make a live prediction.',
          source: 'livePrediction',
        };
      }

      const batTeam = m.teams[m.battingTeamIndex]?.name || m.teams[0]?.name || 'Batting Team';
      const bowlTeam = m.teams[m.bowlingTeamIndex]?.name || m.teams[1]?.name || 'Bowling Team';
      const oversStr = formatOvers(m.legalBalls);
      const oversDone = m.legalBalls / 6;
      const oversLeft = Math.max(0, Number((m.totalOvers - oversDone).toFixed(1)));
      const crr = calculateRunRate(m.currentScore, m.legalBalls);
      const wicketsInHand = Math.max(0, 10 - m.currentWickets);

      if (m.status === 'completed' && m.resultText) {
        return {
          handled: true,
          answer: `${m.title} is already completed: ${m.resultText}.`,
          source: 'livePrediction',
        };
      }

      if (m.innings === 2 && m.target) {
        const runsNeeded = Math.max(0, m.target - m.currentScore);
        const rrr = calculateRequiredRunRate(m.target, m.currentScore, m.legalBalls, m.totalOvers);
        const rrrNum = rrr ?? 0;

        let favourite = 'a balanced contest';
        let reason = '';
        if (runsNeeded === 0) {
          favourite = `${batTeam} have reached the target`;
          reason = `${batTeam} are ${m.currentScore}/${m.currentWickets} (${oversStr} ov) chasing ${m.target}.`;
        } else if (wicketsInHand === 0 || (oversLeft <= 0 && runsNeeded > 0)) {
          favourite = `${bowlTeam} are strongly favoured`;
          reason = `${batTeam} still need ${runsNeeded} runs with no resources left.`;
        } else if (wicketsInHand >= 5 && rrrNum <= (crr || 6) + 1.5) {
          favourite = `${batTeam} are favoured`;
          reason = `they need ${runsNeeded} off ${oversLeft} overs (RRR ${rrrNum} vs CRR ${crr}) with ${wicketsInHand} wickets in hand.`;
        } else if (wicketsInHand <= 3 || rrrNum > 11.5 || rrrNum > (crr || 6) + 3) {
          favourite = `${bowlTeam} hold the advantage`;
          reason = `${batTeam} need ${runsNeeded} off ${oversLeft} overs at a steep RRR of ${rrrNum} (CRR ${crr}) with only ${wicketsInHand} wickets left.`;
        } else {
          favourite = `${batTeam} hold a slight edge`;
          reason = `they need ${runsNeeded} off ${oversLeft} overs (RRR ${rrrNum}, CRR ${crr}) with ${wicketsInHand} wickets in hand.`;
        }

        return {
          handled: true,
          answer: `In ${m.title} (${m.format}), ${favourite} — ${batTeam} are ${m.currentScore}/${m.currentWickets} (${oversStr}/${m.totalOvers} ov) chasing ${m.target}; ${reason}`,
          source: 'livePrediction',
        };
      }

      // Innings 1 projection & win edge
      const effectiveRate = crr > 0 ? crr : m.format === 'T20' ? 8.0 : m.format === 'ODI' ? 5.8 : 3.5;
      const wicketFactor = Math.max(0.72, 1 - m.currentWickets * 0.035);
      const projected = Math.round(m.currentScore + effectiveRate * oversLeft * wicketFactor);

      if (/\b(final score|projected score)\b/i.test(rawLower)) {
        return {
          handled: true,
          answer: `Projected final score for ${batTeam} (${m.title}) is ~${projected} runs, based on ${m.currentScore}/${m.currentWickets} in ${oversStr}/${m.totalOvers} overs (CRR ${crr}, ${oversLeft} overs left, ${wicketsInHand} wickets in hand).`,
          source: 'livePrediction',
        };
      }

      const par = m.format === 'T20' ? 170 : m.format === 'ODI' ? 285 : 320;
      const edge =
        projected >= par + 15 && wicketsInHand >= 5
          ? `${batTeam} hold the upper hand, projecting ~${projected} runs`
          : m.currentWickets >= 5 && projected < par - 15
          ? `${bowlTeam} hold the advantage after taking ${m.currentWickets} wickets (projecting ~${projected})`
          : `it is evenly poised with ${batTeam} projecting ~${projected} runs`;

      return {
        handled: true,
        answer: `In ${m.title} (${m.format}, Inn ${m.innings}), ${edge} from ${m.currentScore}/${m.currentWickets} in ${oversStr}/${m.totalOvers} overs (CRR ${crr}, ${wicketsInHand} wickets in hand).`,
        source: 'livePrediction',
      };
    }

    // 1. Platform Feature Explanations (verified against actual Krikbuzz Live rules)
    if (understanding.isPlatformHelp) {
      if (/predictions?/i.test(rawLower)) {
        return {
          handled: true,
          answer:
            'Over-by-over predictions let you pick the run bucket (0–5, 6–10, or 11+ runs) before an over begins. Predictions lock when the over starts, and scoring awards 10 points for an exact bucket, 3 points for an adjacent bucket, and 0 points otherwise.',
          source: 'platformHelp',
        };
      }
      if (/points table|standings/i.test(rawLower)) {
        return {
          handled: true,
          answer:
            'The Points Table ranks teams separately by format (T20, ODI, and Test) based on total points earned from wins, draws, and completed match cycles, along with Net Run Rate (NRR) or Win Percentage.',
          source: 'platformHelp',
        };
      }
      if (/leaderboard/i.test(rawLower)) {
        return {
          handled: true,
          answer:
            'The Leaderboard ranks authenticated fans for each match by total prediction points earned, exact predictions count, and total predictions submitted.',
          source: 'platformHelp',
        };
      }
      if (/fan chat/i.test(rawLower)) {
        return {
          handled: true,
          answer:
            'Fan Chat provides real-time WebSocket chat rooms per match for authenticated users, with a 5-messages-per-10-seconds rate limit and AI moderation.',
          source: 'platformHelp',
        };
      }
    }

    // 2. Complex Multi-Part: "Compare the top two batsmen in this match"
    if (/\bcompare\b.*\btop\s+(?:two|2)\s+(?:batsmen|batters)\b/i.test(rawLower)) {
      const m = await Match.findOne({ matchId }).maxTimeMS(5000).lean();
      if (!m || m.batsmanStats.length < 2) {
        return {
          handled: true,
          answer: 'There are not enough batting records in this match yet to compare the top two batters.',
          source: 'matchScorecard',
        };
      }
      const top2 = [...m.batsmanStats].sort((a, b) => b.runs - a.runs || a.balls - b.balls).slice(0, 2);
      const fmtBat = (b: (typeof top2)[0]) => {
        const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
        return `${b.name}: ${b.runs}${b.out ? '' : '*'} (${b.balls}b, ${b.fours}x4, ${b.sixes}x6, SR ${sr})`;
      };
      return {
        handled: true,
        answer: `Top 2 batters in ${m.title}:\n1. ${fmtBat(top2[0])}\n2. ${fmtBat(top2[1])}`,
        source: 'matchScorecard',
      };
    }

    // 3. Complex Multi-Part: "Show [Team]'s next match and their recent performance"
    if (/\bnext match\b/i.test(rawLower) && /\brecent performance\b|\brecent form\b|\blast match\b/i.test(rawLower)) {
      const upcoming = await DATA_SOURCE_REGISTRY.fixtures({ category: 'upcoming', limit: 20 });
      const completed = await DATA_SOURCE_REGISTRY.fixtures({ category: 'completed', limit: 20 });
      const standings = await DATA_SOURCE_REGISTRY.teamStandings();

      // Match team name from question
      const allStandingTeams = [...standings.T20, ...standings.ODI, ...standings.TEST];
      const matchedTeam = allStandingTeams.find(
        (t) =>
          rawLower.includes(t.team.toLowerCase()) ||
          rawLower.includes(t.team.split(' ')[0].toLowerCase()) ||
          new RegExp(`\\b${t.shortName}\\b`, 'i').test(rawLower)
      );

      if (matchedTeam) {
        const nextFix = upcoming.find(
          (f) => f.team1.shortName === matchedTeam.shortName || f.team2.shortName === matchedTeam.shortName
        );
        const recentFix = completed.find(
          (f) => f.team1.shortName === matchedTeam.shortName || f.team2.shortName === matchedTeam.shortName
        );
        const nextText = nextFix
          ? `Next match: ${nextFix.title} (${nextFix.format}) on ${new Date(nextFix.scheduledAt).toLocaleDateString('en-IN')} at ${nextFix.venue}.`
          : `No upcoming match is currently scheduled for ${matchedTeam.team}.`;
        const recentText = recentFix
          ? `Recent result: ${recentFix.title} — ${recentFix.resultText}.`
          : `Standings form: ${matchedTeam.won}W-${matchedTeam.lost}L (${matchedTeam.points} pts, NRR ${matchedTeam.nrr}).`;
        return {
          handled: true,
          answer: `${matchedTeam.team} (${matchedTeam.shortName}):\n1. ${nextText}\n2. ${recentText}`,
          source: 'fixtures+standings',
        };
      }
    }

    // 4. Complex Multi-Part: "How many wickets fell in the last N overs, and who took them?"
    if (/\bwickets?\b.*\blast\s+(?:\d+|one|two|three|four|five|ten)\s+overs?\b.*\bwho took\b/i.test(rawLower)) {
      const numMatch = rawLower.match(/\blast\s+(\d+|one|two|three|four|five|ten)\s+overs?\b/i);
      const wordMap: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10 };
      const oversCount = numMatch
        ? Number(numMatch[1]) || wordMap[numMatch[1].toLowerCase()] || 5
        : 5;

      const balls = await Ball.find({ matchId }).sort({ seq: -1 }).limit(120).maxTimeMS(5000).lean();
      if (balls.length === 0) {
        return { handled: true, answer: 'No ball-by-ball records are available for this match yet.', source: 'commentary' };
      }
      const latestInn = balls[0].innings;
      const innBalls = balls.filter((b) => b.innings === latestInn);
      const maxOver = Math.max(...innBalls.map((b) => b.over));
      const minOver = Math.max(0, maxOver - oversCount + 1);
      const wicketBalls = innBalls
        .filter((b) => b.over >= minOver && b.over <= maxOver && b.wicket)
        .sort((a, b) => a.seq - b.seq);

      if (wicketBalls.length === 0) {
        return {
          handled: true,
          answer: `0 wickets fell in the last ${maxOver - minOver + 1} over(s) (overs ${minOver + 1}–${maxOver + 1}).`,
          source: 'commentary',
        };
      }

      const byBowler = new Map<string, string[]>();
      for (const wb of wicketBalls) {
        const list = byBowler.get(wb.bowler) || [];
        list.push(`${wb.batsman} (${wb.over}.${wb.ball})`);
        byBowler.set(wb.bowler, list);
      }
      const breakdown = [...byBowler.entries()]
        .map(([bowler, outs]) => `${bowler}: ${outs.length} (${outs.join(', ')})`)
        .join('; ');
      return {
        handled: true,
        answer: `${wicketBalls.length} wicket(s) fell in the last ${maxOver - minOver + 1} over(s): ${breakdown}.`,
        source: 'commentary',
      };
    }

    // 5. Complex Filtered Aggregation: "Who has the highest strike rate among players who scored more than 50 runs?"
    const minRunsFilterMatch = rawLower.match(
      /highest\s+strike\s+rate.*?(?:more than|over|at least|>=|>)\s*(\d+)\s*runs/i
    );
    if (minRunsFilterMatch) {
      const minRuns = Number(minRunsFilterMatch[1]);
      if (/\bthis match\b/i.test(rawLower)) {
        const m = await Match.findOne({ matchId }).maxTimeMS(5000).lean();
        const eligible = (m?.batsmanStats || [])
          .filter((b) => b.runs > minRuns && b.balls > 0)
          .map((b) => ({
            ...b,
            sr: Number(((b.runs / b.balls) * 100).toFixed(2)),
          }))
          .sort((a, b) => b.sr - a.sr);
        if (eligible.length === 0) {
          return {
            handled: true,
            answer: `No batter in this match has scored more than ${minRuns} runs yet.`,
            source: 'matchScorecard',
          };
        }
        const top = eligible[0];
        return {
          handled: true,
          answer: `${top.name} has the highest strike rate among batters with more than ${minRuns} runs in this match: SR ${top.sr} (${top.runs} runs off ${top.balls} balls).`,
          source: 'matchScorecard',
        };
      }

      const fmt: StatsFormat = understanding.format || 'ALL';
      const profiles = await getAllPlayerProfiles();
      const eligible = profiles
        .map((p) => ({ p, st: p.stats[fmt] }))
        .filter((x) => x.st.runs > minRuns && x.st.ballsFaced > 0)
        .sort((a, b) => b.st.strikeRate - a.st.strikeRate);

      if (eligible.length === 0) {
        return {
          handled: true,
          answer: `No player has scored more than ${minRuns} runs in ${fmt === 'ALL' ? 'all formats' : fmt}.`,
          source: 'playerStats',
        };
      }
      const top = eligible[0];
      return {
        handled: true,
        answer: `${top.p.name} (${top.p.teamShortName}) has the highest strike rate among players with more than ${minRuns} runs${fmt !== 'ALL' ? ` in ${fmt}` : ''}: SR ${top.st.strikeRate} (${top.st.runs} runs).`,
        players: [
          {
            name: top.p.name,
            slug: top.p.slug,
            teamShortName: top.p.teamShortName,
            teamColor: top.p.teamColor,
            subtitle: `SR ${top.st.strikeRate}`,
          },
        ],
        source: 'playerStats',
      };
    }

    // 6. "Which team has won the most matches in the available records?"
    if (/\bwhich team\b.*\bwon\b.*\bmost matches\b/i.test(rawLower)) {
      const standings = await DATA_SOURCE_REGISTRY.teamStandings();
      const fmt: 'T20' | 'ODI' | 'TEST' | 'ALL' = understanding.format || 'ALL';
      const entries =
        fmt === 'ALL'
          ? [...standings.T20, ...standings.ODI, ...standings.TEST]
          : standings[fmt];

      const winsByTeam = new Map<string, { name: string; shortName: string; wins: number }>();
      for (const e of entries) {
        const cur = winsByTeam.get(e.shortName) || { name: e.team, shortName: e.shortName, wins: 0 };
        cur.wins += e.won;
        winsByTeam.set(e.shortName, cur);
      }
      const sorted = [...winsByTeam.values()].sort((a, b) => b.wins - a.wins);
      const top = sorted[0];
      if (!top) {
        return { handled: true, answer: 'No team win records are available.', source: 'teamStandings' };
      }
      return {
        handled: true,
        answer: `${top.name} (${top.shortName}) has won the most matches in the available ${fmt === 'ALL' ? 'all-format' : fmt} records with ${top.wins} wins.`,
        source: 'teamStandings',
      };
    }

    // 7. "Explain why a team lost" (from completed MatchHistory scorecard + stats)
    if (/\bwhy\b.*\blost\b/i.test(rawLower)) {
      const completed = await DATA_SOURCE_REGISTRY.fixtures({ category: 'completed', limit: 15 });
      const targetHist =
        completed.find((h) => rawLower.includes(h.matchId.toLowerCase())) ||
        completed.find(
          (h) =>
            rawLower.includes(h.team1.name.toLowerCase()) ||
            rawLower.includes(h.team2.name.toLowerCase()) ||
            rawLower.includes(h.team1.shortName.toLowerCase()) ||
            rawLower.includes(h.team2.shortName.toLowerCase())
        ) ||
        completed[0];

      if (!targetHist) {
        return { handled: true, answer: 'No completed match scorecard is available to analyze the loss.', source: 'matchScorecard' };
      }
      const { awards, matchStats } = computeMatchAwardsAndStats(targetHist.scorecard, targetHist.playerOfTheMatch);
      const parts = [
        `${targetHist.title}: ${targetHist.resultText}.`,
      ];
      if (awards) {
        parts.push(
          `Key difference makers: ${awards.bestBatter.name} (${awards.bestBatter.runs} off ${awards.bestBatter.balls}b) and ${awards.bestBowler.name} (${awards.bestBowler.wickets}/${awards.bestBowler.runs}).`
        );
      }
      if (matchStats) {
        parts.push(
          `Run rates: Innings 1 (${matchStats.innings1RunRate}) vs Innings 2 (${matchStats.innings2RunRate}).`
        );
      }
      return { handled: true, answer: parts.join(' '), source: 'matchScorecard' };
    }

    // 8. Delegate to WebsiteQueryEngine (live matches list, fixtures, series, standings,
    //    scorecards, commentary, awards, leaderboard, predictions, fan chat)
    const wqRes = await websiteQueryEngine.execute(input);
    if (wqRes.handled) return wqRes;

    // 9. General Cricket Knowledge (uses configured LLM: Groq primary -> Gemini fallback,
    //    with deterministic glossary fallback if LLM is unavailable)
    if (understanding.isGeneralCricketKnowledge) {
      const llmAns = await callLLM(
        'You are Krikbuzz AI, a concise cricket expert. Answer the general cricket rule or concept directly in 1–3 clear sentences. Do not include greetings, filler, or invented live match scores.',
        question,
        180
      );
      if (llmAns) {
        return { handled: true, answer: llmAns, source: 'generalKnowledgeLLM' };
      }
      const glossaryHit = CRICKET_GLOSSARY.find((g) => g.pattern.test(question));
      if (glossaryHit) {
        return { handled: true, answer: glossaryHit.answer, source: 'generalKnowledgeGlossary' };
      }
    }

    // Keep unused imports referenced safely if needed
    void previousQuestion;
    void previousAnswer;
    void formatOvers;

    return { handled: false, answer: '' };
  }

  /**
   * D. Controlled Dynamic Fallback when no player/match deterministic rule matched
   */
  async answerUnmatchedWithWebsiteContext(
    matchId: string,
    question: string
  ): Promise<string | null> {
    const qLower = question.toLowerCase();
    const hasCricketDomainSignal =
      /\b(cricket|match|matches|score|runs?|wickets?|overs?|bowler|batter|batsman|innings|pitch|stadium|t20|odi|test|ipl|wpl|lbw|dls|powerplay|maiden|super over|follow[- ]on|wide|no[- ]ball|bye|leg[- ]bye|yorker|bouncer|crease|stumps|umpire|squad|series|points table|standings|leaderboard|prediction|chat|krikbuzz)\b/i.test(
        qLower
      );

    if (!hasCricketDomainSignal) {
      return "I'm Krikbuzz AI, a cricket assistant. I can only answer questions about cricket matches, players, stats, predictions, and cricket rules.";
    }

    const [liveMatches, upcoming, completed] = await Promise.all([
      DATA_SOURCE_REGISTRY.liveMatches({}),
      DATA_SOURCE_REGISTRY.fixtures({ category: 'upcoming', limit: 5 }),
      DATA_SOURCE_REGISTRY.fixtures({ category: 'completed', limit: 5 }),
    ]);

    const contextSummary = {
      activeMatchId: matchId,
      liveMatches: liveMatches.map((m) => ({
        title: m.title,
        format: m.format,
        score: `${m.currentScore}/${m.currentWickets}`,
        overs: formatOvers(m.legalBalls),
      })),
      upcomingCount: upcoming.length,
      completedCount: completed.length,
    };

    const ans = await callLLM(
      `You are Krikbuzz AI, strictly a cricket assistant. If the question is not about cricket or Krikbuzz Live, reply politely: "I'm Krikbuzz AI, a cricket assistant. I can only answer questions about cricket matches, players, stats, predictions, and cricket rules." Otherwise answer concisely using ONLY general cricket knowledge or the verified Krikbuzz Live context JSON below. Never invent scores or player stats. Never output internal IDs like [demo]. No greetings or filler.`,
      `Verified Context:\n${JSON.stringify(contextSummary)}\n\nQuestion: ${question}`,
      180
    );

    if (ans) return ans;

    // Deterministic glossary fallback if LLM is offline
    const glossaryHit = CRICKET_GLOSSARY.find((g) => g.pattern.test(question));
    return glossaryHit ? glossaryHit.answer : null;
  }
}

export const universalKrikbuzzAI = new UniversalKrikbuzzAI();
