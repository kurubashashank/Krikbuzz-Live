import { env } from '../config/env';
import { logger } from '../utils/logger';
import { Ball } from '../models/Ball';
import { IMatch, Match } from '../models/Match';
import { MatchHistory } from '../models/MatchHistory';
import { calculateRequiredRunRate, calculateRunRate, formatOvers } from './cricketEngine';
import { FRANCHISE_ROSTERS } from './teamRosters';

const AI_TIMEOUT_MS = 4500;
const commentaryCache = new Map<string, string>();
let groqCooldownUntil = 0;

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = AI_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGroq(systemPrompt: string, userPrompt: string, maxTokens = 160): Promise<string | null> {
  if (!env.GROQ_API_KEY) return null;
  if (Date.now() < groqCooldownUntil) return null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.GROQ_MODEL,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.3,
          max_tokens: maxTokens,
        }),
      });

      if (res.status === 429) {
        groqCooldownUntil = Date.now() + 60_000;
        logger.warn('Groq rate limited (429), entering 60s cooldown');
        return null;
      }

      if (!res.ok) {
        throw new Error(`Groq HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (text) return text;
    } catch (err) {
      logger.warn('Groq API call failed', {
        attempt,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return null;
}

async function callGemini(systemPrompt: string, userPrompt: string, maxTokens = 160): Promise<string | null> {
  if (!env.GEMINI_API_KEY) return null;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.GEMINI_MODEL
    )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: maxTokens,
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (text) return text;
  } catch (err) {
    logger.warn('Gemini API fallback failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
  return null;
}

export async function callLLM(systemPrompt: string, userPrompt: string, maxTokens = 160): Promise<string | null> {
  const groqResult = await callGroq(systemPrompt, userPrompt, maxTokens);
  if (groqResult) return groqResult;
  return callGemini(systemPrompt, userPrompt, maxTokens);
}

export interface BallCommentaryInput {
  innings: number;
  over: number;
  ball: number;
  runs: number;
  batRuns: number;
  extras: number;
  extraType: string | null;
  wicket: boolean;
  wicketType: string | null;
  batsman: string;
  bowler: string;
}

export function deterministicBallCommentary(ball: BallCommentaryInput): string {
  const overLabel = `${ball.over}.${ball.ball}`;
  if (ball.wicket) {
    const how = ball.wicketType ? ball.wicketType.replace('_', ' ') : 'out';
    return `${overLabel}: WICKET! ${ball.batsman} is ${how} off ${ball.bowler}!`;
  }
  if (ball.extraType === 'wide') {
    return `${overLabel}: Wide ball from ${ball.bowler}, ${ball.extras} extra${ball.extras > 1 ? 's' : ''} added.`;
  }
  if (ball.extraType === 'no_ball') {
    return `${overLabel}: No-ball by ${ball.bowler}! ${ball.runs} run${ball.runs === 1 ? '' : 's'} to the total.`;
  }
  if (ball.extraType === 'bye' || ball.extraType === 'leg_bye') {
    const label = ball.extraType === 'bye' ? 'bye' : 'leg-bye';
    return `${overLabel}: ${ball.extras} ${label}${ball.extras > 1 ? 's' : ''} taken against ${ball.bowler}.`;
  }
  if (ball.batRuns === 6) {
    return `${overLabel}: SIX! ${ball.batsman} launches ${ball.bowler} cleanly over the ropes!`;
  }
  if (ball.batRuns === 4) {
    return `${overLabel}: FOUR! ${ball.batsman} finds the boundary off ${ball.bowler}.`;
  }
  if (ball.batRuns === 0) {
    return `${overLabel}: Dot ball, ${ball.bowler} keeps ${ball.batsman} quiet.`;
  }
  return `${overLabel}: ${ball.batsman} takes ${ball.batRuns} run${ball.batRuns === 1 ? '' : 's'} off ${ball.bowler}.`;
}

export async function generateBallCommentary(ball: BallCommentaryInput): Promise<string> {
  const cacheKey = `${ball.batsman}|${ball.bowler}|${ball.batRuns}|${ball.extras}|${ball.extraType}|${ball.wicket}|${ball.wicketType}`;
  const cached = commentaryCache.get(cacheKey);
  if (cached && Math.random() < 0.35) {
    return cached;
  }

  const systemPrompt =
    'You are a concise cricket commentator. Write exactly ONE lively sentence of commentary based ONLY on the delivery data provided. Do NOT invent player stats, match scores, or events not in the input.';
  const userPrompt = JSON.stringify({
    delivery: `${ball.over}.${ball.ball}`,
    innings: ball.innings,
    batsman: ball.batsman,
    bowler: ball.bowler,
    totalRuns: ball.runs,
    batRuns: ball.batRuns,
    extras: ball.extras,
    extraType: ball.extraType,
    wicket: ball.wicket,
    wicketType: ball.wicketType,
  });

  const aiText = await callLLM(systemPrompt, userPrompt, 80);
  if (aiText) {
    const clean = aiText.replace(/^["']|["']$/g, '').split('\n')[0].trim();
    if (clean.length > 10 && clean.length <= 240) {
      if (commentaryCache.size > 200) {
        const firstKey = commentaryCache.keys().next().value;
        if (firstKey) commentaryCache.delete(firstKey);
      }
      commentaryCache.set(cacheKey, clean);
      return clean;
    }
  }

  return deterministicBallCommentary(ball);
}

// Deterministic fallback list for obvious abusive/hateful/threatening content
const PROHIBITED_PATTERNS: RegExp[] = [
  /\b(fuck|fucking|shit|bitch|asshole|bastard|dick|cunt|slut|whore|motherfucker)\b/i,
  /\b(kill\s+you|kill\s+yourself|kys|die\s+in|murder\s+you|bomb\s+threat)\b/i,
  /\b(nigger|nigga|faggot|retard|chink|kike|spic)\b/i,
];

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
}

export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  const normalized = text.trim();
  for (const pattern of PROHIBITED_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        allowed: false,
        reason: 'Message violates community guidelines (abusive or threatening language).',
      };
    }
  }

  const systemPrompt =
    'You are a strict chat moderator for a sports fan chat. Determine if the message contains abuse, hate speech, threats, harassment, or severe profanity. Reply ONLY with valid JSON: {"allowed": true} or {"allowed": false, "reason": "short reason"}.';
  const aiResponse = await callLLM(systemPrompt, `Message: ${normalized}`, 60);

  if (aiResponse) {
    try {
      const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as { allowed?: boolean; reason?: string };
        if (parsed.allowed === false) {
          return {
            allowed: false,
            reason: parsed.reason || 'Message rejected by moderation.',
          };
        }
        if (parsed.allowed === true) {
          return { allowed: true };
        }
      }
    } catch {
      logger.warn('Failed to parse AI moderation JSON');
    }
  }

  return { allowed: true };
}

const INSUFFICIENT_DATA_MSG = "I don't have enough match data to answer that question accurately.";

interface GroundedMatchFacts {
  matchTitle: string;
  venue: string;
  teams: Array<{
    name: string;
    shortName: string;
    players: string[];
    squad: Array<{ name: string; role: string }>;
    staff: {
      headCoach: string;
      mentor: string;
      battingCoach: string;
      bowlingCoach: string;
      physiotherapist: string;
      teamManager: string;
    } | null;
  }>;
  battingTeam: string;
  bowlingTeam: string;
  innings: number;
  status: string;
  score: number;
  wickets: number;
  overs: string;
  runRate: number;
  target: number | null;
  requiredRunRate: number | null;
  runsRequiredToWin: number | null;
  extras: { wides: number; noBalls: number; byes: number; legByes: number; total: number };
  striker: { name: string; runs: number; balls: number; fours: number; sixes: number } | null;
  nonStriker: { name: string; runs: number; balls: number; fours: number; sixes: number } | null;
  currentBowler: { name: string; overs: string; runs: number; wickets: number } | null;
  topScorer: { name: string; runs: number; balls: number } | null;
  topWicketTaker: { name: string; wickets: number; runs: number } | null;
  batsmanStats: Array<{ name: string; runs: number; balls: number; fours: number; sixes: number; out: boolean }>;
  bowlerStats: Array<{ name: string; overs: string; runs: number; wickets: number }>;
  fallOfWickets: Array<{ wicketNumber: number; runs: number; overs: string; batsman: string; bowler: string }>;
  partnership: { runs: number; balls: number; batsman1: string; batsman2: string };
  totalFours: number;
  totalSixes: number;
  lastOverSummary: string | null;
  innings1Summary: { teamName: string; score: number; wickets: number; overs: string } | null;
  upcomingMatches: Array<{ title: string; venue: string; resultText: string }>;
  completedMatches: Array<{ title: string; resultText: string }>;
  resultText: string | null;
}

async function gatherMatchFacts(match: IMatch): Promise<GroundedMatchFacts> {
  const battingTeam = match.teams[match.battingTeamIndex]?.name || 'Team A';
  const bowlingTeam = match.teams[match.bowlingTeamIndex]?.name || 'Team B';
  const overs = formatOvers(match.legalBalls);
  const runRate = calculateRunRate(match.currentScore, match.legalBalls);
  const requiredRunRate = calculateRequiredRunRate(
    match.target,
    match.currentScore,
    match.legalBalls,
    match.totalOvers
  );
  const runsRequiredToWin =
    match.innings === 2 && match.target !== null
      ? Math.max(0, match.target - match.currentScore)
      : null;

  const strikerStat = match.batsmanStats.find((b) => b.name === match.striker) || null;
  const nonStrikerStat = match.batsmanStats.find((b) => b.name === match.nonStriker) || null;
  const bowlerStat = match.bowlerStats.find((b) => b.name === match.bowler) || null;

  const sortedBatsmen = [...match.batsmanStats].sort((a, b) => b.runs - a.runs);
  const topScorer = sortedBatsmen.length > 0 ? sortedBatsmen[0] : null;

  const sortedBowlers = [...match.bowlerStats].sort(
    (a, b) => b.wickets - a.wickets || a.runs - b.runs
  );
  const topWicketTaker = sortedBowlers.length > 0 ? sortedBowlers[0] : null;

  const [foursCount, sixesCount, upcomingDocs, completedDocs] = await Promise.all([
    Ball.countDocuments({ matchId: match.matchId, innings: match.innings, batRuns: 4 }),
    Ball.countDocuments({ matchId: match.matchId, innings: match.innings, batRuns: 6 }),
    MatchHistory.find({ category: 'upcoming' }).sort({ scheduledAt: 1 }).limit(5).lean(),
    MatchHistory.find({ category: 'completed' }).sort({ scheduledAt: -1 }).limit(5).lean(),
  ]);

  let lastOverSummary: string | null = null;
  const targetOver = match.currentOver > 0 ? match.currentOver - 1 : 0;
  const lastOverBalls = await Ball.find({
    matchId: match.matchId,
    innings: match.innings,
    over: targetOver,
  })
    .sort({ seq: 1 })
    .lean();

  if (lastOverBalls.length > 0) {
    const overRuns = lastOverBalls.reduce((sum, b) => sum + b.runs, 0);
    const overWickets = lastOverBalls.filter((b) => b.wicket).length;
    lastOverSummary = `Over ${targetOver} (${lastOverBalls[0].bowler}): ${overRuns} runs, ${overWickets} wicket(s).`;
  }

  return {
    matchTitle: match.title,
    venue: 'M. Chinnaswamy Stadium, Bengaluru',
    teams: match.teams.map((t) => {
      const roster = FRANCHISE_ROSTERS[t.shortName];
      return {
        name: t.name,
        shortName: t.shortName,
        players: t.players,
        squad: roster ? roster.squad : t.players.map((p) => ({ name: p, role: 'Player' })),
        staff: roster ? roster.staff : null,
      };
    }),
    battingTeam,
    bowlingTeam,
    innings: match.innings,
    status: match.status,
    score: match.currentScore,
    wickets: match.currentWickets,
    overs,
    runRate,
    target: match.target,
    requiredRunRate,
    runsRequiredToWin,
    extras: match.extras,
    striker: strikerStat
      ? {
          name: strikerStat.name,
          runs: strikerStat.runs,
          balls: strikerStat.balls,
          fours: strikerStat.fours,
          sixes: strikerStat.sixes,
        }
      : null,
    nonStriker: nonStrikerStat
      ? {
          name: nonStrikerStat.name,
          runs: nonStrikerStat.runs,
          balls: nonStrikerStat.balls,
          fours: nonStrikerStat.fours,
          sixes: nonStrikerStat.sixes,
        }
      : null,
    currentBowler: bowlerStat
      ? {
          name: bowlerStat.name,
          overs: formatOvers(bowlerStat.legalBalls),
          runs: bowlerStat.runs,
          wickets: bowlerStat.wickets,
        }
      : null,
    topScorer: topScorer
      ? { name: topScorer.name, runs: topScorer.runs, balls: topScorer.balls }
      : null,
    topWicketTaker: topWicketTaker
      ? { name: topWicketTaker.name, wickets: topWicketTaker.wickets, runs: topWicketTaker.runs }
      : null,
    batsmanStats: match.batsmanStats.map((b) => ({
      name: b.name,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      out: b.out,
    })),
    bowlerStats: match.bowlerStats.map((b) => ({
      name: b.name,
      overs: formatOvers(b.legalBalls),
      runs: b.runs,
      wickets: b.wickets,
    })),
    fallOfWickets: match.fallOfWickets.map((f) => ({
      wicketNumber: f.wicketNumber,
      runs: f.runs,
      overs: f.overs,
      batsman: f.batsman,
      bowler: f.bowler,
    })),
    partnership: match.partnership,
    totalFours: foursCount,
    totalSixes: sixesCount,
    lastOverSummary,
    innings1Summary: match.innings1Summary
      ? {
          teamName: match.innings1Summary.teamName,
          score: match.innings1Summary.score,
          wickets: match.innings1Summary.wickets,
          overs: match.innings1Summary.overs,
        }
      : null,
    upcomingMatches: upcomingDocs.map((u) => ({
      title: u.title,
      venue: u.venue,
      resultText: u.resultText,
    })),
    completedMatches: completedDocs.map((c) => ({
      title: c.title,
      resultText: c.resultText,
    })),
    resultText: match.resultText,
  };
}

function filterTeamsByQuery(
  teams: GroundedMatchFacts['teams'],
  q: string
): GroundedMatchFacts['teams'] {
  const matched = teams.filter((t) => {
    const tokens = t.name
      .toLowerCase()
      .split(/\s+/)
      .concat(t.shortName.toLowerCase());
    return tokens.some((tok) => tok.length >= 3 && q.includes(tok));
  });
  return matched.length > 0 ? matched : teams;
}

function deterministicAnswer(question: string, facts: GroundedMatchFacts): string | null {
  const q = question.toLowerCase();

  // Out-of-scope / ungrounded questions
  if (
    /\b(who will win|predict|weather|pitch report|stadium|umpire|toss|career|ipl|world cup|kohli|rohit|dhoni|2019|2023)\b/i.test(
      q
    )
  ) {
    return INSUFFICIENT_DATA_MSG;
  }

  if (/top\s*scorer|most\s*runs|highest\s*scorer/.test(q)) {
    if (!facts.topScorer) return INSUFFICIENT_DATA_MSG;
    return `${facts.topScorer.name} is the top scorer in the current innings with ${facts.topScorer.runs} runs off ${facts.topScorer.balls} balls.`;
  }

  if (/non[\s-]*striker|other\s*bat/.test(q)) {
    if (!facts.nonStriker) return INSUFFICIENT_DATA_MSG;
    return `${facts.nonStriker.name} is at the non-striker's end with ${facts.nonStriker.runs} runs off ${facts.nonStriker.balls} balls.`;
  }

  if (/current\s*bat|striker|batting\s*now/.test(q)) {
    if (!facts.striker) return INSUFFICIENT_DATA_MSG;
    return `${facts.striker.name} is currently on strike with ${facts.striker.runs} runs off ${facts.striker.balls} balls (${facts.striker.fours} fours, ${facts.striker.sixes} sixes).`;
  }

  if (/wickets?\s*(have\s*)?(fallen|lost|down)|how\s*many\s*wickets/.test(q)) {
    return `${facts.battingTeam} have lost ${facts.wickets} wicket(s) at ${facts.score}/${facts.wickets} in ${facts.overs} overs.`;
  }

  if (/required\s*run\s*rate|rrr|runs\s*(are\s*)?(required|needed)\s*to\s*win|target/.test(q)) {
    if (facts.innings !== 2 || facts.target === null) {
      return `This is the 1st innings (${facts.battingTeam} are ${facts.score}/${facts.wickets}), so a target has not been set yet.`;
    }
    return `${facts.battingTeam} need ${facts.runsRequiredToWin} more runs to win (Target: ${facts.target}, Required Run Rate: ${facts.requiredRunRate ?? 'N/A'}).`;
  }

  if (/run\s*rate|crr/.test(q)) {
    return `The current run rate for ${facts.battingTeam} is ${facts.runRate} runs per over (${facts.score}/${facts.wickets} in ${facts.overs} overs).`;
  }

  if (/who\s*is\s*bowling|current\s*bowler/.test(q)) {
    if (!facts.currentBowler) return INSUFFICIENT_DATA_MSG;
    return `${facts.currentBowler.name} is currently bowling (${facts.currentBowler.overs} overs, ${facts.currentBowler.runs} runs, ${facts.currentBowler.wickets} wickets).`;
  }

  if (/most\s*wickets|top\s*bowler|best\s*bowler/.test(q)) {
    if (!facts.topWicketTaker) return INSUFFICIENT_DATA_MSG;
    return `${facts.topWicketTaker.name} has taken the most wickets in this innings with ${facts.topWicketTaker.wickets} wicket(s) for ${facts.topWicketTaker.runs} runs.`;
  }

  if (/partnership/.test(q)) {
    return `The current partnership between ${facts.partnership.batsman1} and ${facts.partnership.batsman2} is ${facts.partnership.runs} runs off ${facts.partnership.balls} balls.`;
  }

  if (/boundar|fours|sixes/.test(q)) {
    return `In this innings, ${facts.totalFours} four(s) and ${facts.totalSixes} six(es) have been scored (${facts.totalFours + facts.totalSixes} total boundaries).`;
  }

  if (/last\s*over|previous\s*over/.test(q)) {
    return facts.lastOverSummary || INSUFFICIENT_DATA_MSG;
  }

  if (/coach|mentor|staff|physio|physiotherapist|manager/.test(q)) {
    const list = filterTeamsByQuery(facts.teams, q);
    const parts = list
      .filter((t) => t.staff)
      .map((t) => {
        const s = t.staff!;
        if (/head\s*coach/.test(q) || (/coach/.test(q) && !/batting|bowling/.test(q))) {
          return `${t.name} Head Coach: ${s.headCoach} (Batting Coach: ${s.battingCoach}, Bowling Coach: ${s.bowlingCoach}, Mentor: ${s.mentor})`;
        }
        if (/mentor/.test(q)) {
          return `${t.name} Team Mentor: ${s.mentor}`;
        }
        if (/batting\s*coach/.test(q)) {
          return `${t.name} Batting Coach: ${s.battingCoach}`;
        }
        if (/bowling\s*coach/.test(q)) {
          return `${t.name} Bowling Coach: ${s.bowlingCoach}`;
        }
        if (/physio/.test(q)) {
          return `${t.name} Physiotherapist: ${s.physiotherapist}`;
        }
        if (/manager/.test(q)) {
          return `${t.name} Team Manager: ${s.teamManager}`;
        }
        return `${t.name} Staff — Head Coach: ${s.headCoach}, Mentor: ${s.mentor}, Batting Coach: ${s.battingCoach}, Bowling Coach: ${s.bowlingCoach}, Physio: ${s.physiotherapist}, Manager: ${s.teamManager}`;
      });
    return parts.length > 0 ? parts.join(' | ') : INSUFFICIENT_DATA_MSG;
  }

  if (/captain|skipper|wicketkeeper|keeper/.test(q)) {
    const list = filterTeamsByQuery(facts.teams, q);
    const roleFilter = /keeper/.test(q) ? 'Wicketkeeper' : '(C)';
    const label = /keeper/.test(q) ? 'Wicketkeeper' : 'Captain';
    return list
      .map((t) => {
        const found = t.squad.find((p) => p.role.includes(roleFilter));
        return found ? `${t.name} ${label}: ${found.name} (${found.role})` : `${t.name}: N/A`;
      })
      .join(' | ');
  }

  if (/team\s*members|squad|players|playing\s*xi|roster|lineup/.test(q)) {
    const list = filterTeamsByQuery(facts.teams, q);
    return list
      .map((t) => `${t.name} (${t.shortName}): ${t.players.join(', ')}`)
      .join(' | ');
  }

  if (/non[\s-]*striker|other\s*bat/.test(q)) {
    if (!facts.nonStriker) return INSUFFICIENT_DATA_MSG;
    return `${facts.nonStriker.name} is at the non-striker's end with ${facts.nonStriker.runs} runs off ${facts.nonStriker.balls} balls.`;
  }

  if (/extras|wides|no[\s-]*balls|byes|leg[\s-]*byes/.test(q)) {
    return `Extras conceded in this innings: ${facts.extras.total} (Wides: ${facts.extras.wides}, No-Balls: ${facts.extras.noBalls}, Byes: ${facts.extras.byes}, Leg-Byes: ${facts.extras.legByes}).`;
  }

  if (/fall\s*of\s*wickets|fow/.test(q)) {
    if (facts.fallOfWickets.length === 0) return 'No wickets have fallen yet in this innings.';
    return `Fall of wickets: ${facts.fallOfWickets
      .map((f) => `${f.runs}/${f.wicketNumber} (${f.batsman}, ${f.overs} ov)`)
      .join(', ')}.`;
  }

  if (/first\s*innings|1st\s*innings/.test(q)) {
    if (!facts.innings1Summary) {
      return `The 1st innings is currently in progress (${facts.battingTeam} ${facts.score}/${facts.wickets} in ${facts.overs} overs).`;
    }
    return `In the 1st innings, ${facts.innings1Summary.teamName} scored ${facts.innings1Summary.score}/${facts.innings1Summary.wickets} in ${facts.innings1Summary.overs} overs.`;
  }

  if (/venue|where\s*is|ground/.test(q)) {
    return `This match is being played at ${facts.venue}.`;
  }

  if (/upcoming|next\s*match|schedule/.test(q)) {
    if (facts.upcomingMatches.length === 0) return 'No upcoming matches scheduled right now.';
    return `Upcoming matches: ${facts.upcomingMatches
      .map((u) => `${u.title} (${u.resultText} at ${u.venue})`)
      .join(' | ')}`;
  }

  if (/previous|history|old\s*match|recent.*result|past\s*match/.test(q)) {
    if (facts.completedMatches.length === 0) return 'No completed match history available yet.';
    return `Recent results: ${facts.completedMatches
      .map((c) => `${c.title}: ${c.resultText}`)
      .join(' | ')}`;
  }

  // Check if question asks about a specific player's stats
  const matchedBat = facts.batsmanStats.find((b) => q.includes(b.name.toLowerCase()));
  const matchedBowl = facts.bowlerStats.find((b) => q.includes(b.name.toLowerCase()));
  if (matchedBat || matchedBowl) {
    const parts: string[] = [];
    if (matchedBat) {
      parts.push(
        `${matchedBat.name} batting: ${matchedBat.runs} runs off ${matchedBat.balls} balls (${matchedBat.fours} fours, ${matchedBat.sixes} sixes, ${matchedBat.out ? 'out' : 'not out'})`
      );
    }
    if (matchedBowl) {
      parts.push(
        `${matchedBowl.name} bowling: ${matchedBowl.overs} overs, ${matchedBowl.runs} runs, ${matchedBowl.wickets} wicket(s)`
      );
    }
    return parts.join('; ') + '.';
  }

  if (/score|status|match|who\s*is\s*playing|teams/.test(q)) {
    return `${facts.battingTeam} are ${facts.score}/${facts.wickets} in ${facts.overs} overs (Run Rate: ${facts.runRate}) against ${facts.bowlingTeam}.`;
  }

  return null;
}

export async function answerMatchQuestion(matchId: string, question: string): Promise<string> {
  const match = await Match.findOne({ matchId });
  if (!match || match.lastSeq === 0) {
    return INSUFFICIENT_DATA_MSG;
  }

  const facts = await gatherMatchFacts(match);
  const direct = deterministicAnswer(question, facts);
  if (direct === INSUFFICIENT_DATA_MSG) {
    return INSUFFICIENT_DATA_MSG;
  }

  // Try LLM phrasing grounded ONLY in verified facts; fall back to deterministic answer
  if (env.GROQ_API_KEY || env.GEMINI_API_KEY) {
    const systemPrompt = `You are Krikbuzz Live's match analyst. Answer the user's question using ONLY the verified JSON match facts provided below.
STRICT RULES:
1. NEVER invent or extrapolate runs, wickets, player names, records, or predictions.
2. If the verified facts do not contain enough information to answer the question accurately, reply with EXACTLY: "${INSUFFICIENT_DATA_MSG}"
3. Keep the answer concise (1-2 sentences).`;

    const userPrompt = `Verified Match Facts:\n${JSON.stringify(facts)}\n\nQuestion: ${question}`;
    const llmAnswer = await callLLM(systemPrompt, userPrompt, 350);
    if (llmAnswer && llmAnswer.trim() !== INSUFFICIENT_DATA_MSG) {
      return llmAnswer;
    }
  }

  return direct || INSUFFICIENT_DATA_MSG;
}

export async function answerGroundedPlayerFact(
  question: string,
  verifiedFacts: unknown,
  fallback: string
): Promise<string> {
  if (env.GROQ_API_KEY || env.GEMINI_API_KEY) {
    const systemPrompt = `You are Krikbuzz Live's cricket stats assistant. Answer ONLY what the user asked using ONLY the verified JSON facts below.
STRICT RULES:
1. Answer ONLY the specific stat, player, or format requested in 1 concise sentence.
2. Do NOT dump extra unrelated stats, bios, or other formats unless the user explicitly asked for them.
3. NEVER invent or change any number or name.`;
    const userPrompt = `Verified Facts:\n${JSON.stringify(verifiedFacts)}\n\nQuestion: ${question}`;
    const llmAnswer = await callLLM(systemPrompt, userPrompt, 160);
    if (llmAnswer && llmAnswer.trim().length > 0 && llmAnswer.trim() !== INSUFFICIENT_DATA_MSG) {
      return llmAnswer;
    }
  }
  return fallback;
}

export interface InningsHighlight {
  label: 'Top Scorer' | 'Best Bowler' | 'Turning Point';
  value: string;
}

export async function generateInningsSummary(params: {
  teamName: string;
  score: number;
  wickets: number;
  overs: string;
  isInningsComplete?: boolean;
  topScorer: { name: string; runs: number; balls: number } | null;
  bestBowler: { name: string; wickets: number; runs: number; overs: string } | null;
  turningPoint: string;
}): Promise<{
  summaryText: string;
  highlights: [InningsHighlight, InningsHighlight, InningsHighlight];
  source: 'ai' | 'deterministic';
}> {
  const highlights: [InningsHighlight, InningsHighlight, InningsHighlight] = [
    {
      label: 'Top Scorer',
      value: params.topScorer
        ? `${params.topScorer.name} — ${params.topScorer.runs} (${params.topScorer.balls}b)`
        : 'No batting records yet',
    },
    {
      label: 'Best Bowler',
      value: params.bestBowler
        ? `${params.bestBowler.name} — ${params.bestBowler.wickets}/${params.bestBowler.runs} (${params.bestBowler.overs} ov)`
        : 'No bowling figures yet',
    },
    {
      label: 'Turning Point',
      value: params.turningPoint,
    },
  ];

  const complete = Boolean(params.isInningsComplete);
  const deterministicText = complete
    ? `${params.teamName} finished at ${params.score}/${params.wickets} in ${params.overs} overs. ${highlights[0].value}; ${highlights[1].value}.`
    : `${params.teamName} are ${params.score}/${params.wickets} in ${params.overs} overs so far. ${highlights[0].value}; ${highlights[1].value}.`;

  if (env.GROQ_API_KEY || env.GEMINI_API_KEY) {
    const progressRule = complete
      ? 'The innings is complete.'
      : 'The innings is STILL IN PROGRESS — say "so far" and NEVER say "finished", "ended", or "completed".';
    const systemPrompt = `You are a cricket broadcast analyst. Write a crisp 1-sentence innings summary using ONLY the verified JSON facts below. ${progressRule} Never invent any stats or player names.`;
    const userPrompt = `Facts: ${JSON.stringify({
      teamName: params.teamName,
      score: `${params.score}/${params.wickets}`,
      overs: params.overs,
      isInningsComplete: complete,
      highlights,
    })}`;
    const llmText = await callLLM(systemPrompt, userPrompt, 120);
    if (llmText && llmText.trim().length > 10) {
      const cleaned = complete
        ? llmText.trim()
        : llmText.trim().replace(/\b(finished|completed|ended)\b/gi, 'stand');
      return { summaryText: cleaned, highlights, source: 'ai' };
    }
  }

  return { summaryText: deterministicText, highlights, source: 'deterministic' };
}
