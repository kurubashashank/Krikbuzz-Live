import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { Ball } from '../src/models/Ball';
import { ChatMessage } from '../src/models/ChatMessage';
import { Match } from '../src/models/Match';
import { MatchHistory } from '../src/models/MatchHistory';
import { Prediction } from '../src/models/Prediction';
import { User } from '../src/models/User';
import { signAuthToken } from '../src/middleware/auth';
import { buildFreshMatchState } from '../src/services/matchSeed';

const app = createApp();

describe('WebsiteQueryEngine – Complete Website-Wide AI Intelligence', () => {
  it('REGRESSION: "What are the live matches today?" returns ALL matching live matches, format filters, and empty state', async () => {
    await Match.create([
      {
        ...buildFreshMatchState('demo', 0, 1),
        title: 'Bengaluru Blasters vs Mumbai Mavericks',
        format: 'T20',
        matchCategory: 'League',
        currentScore: 146,
        currentWickets: 2,
        legalBalls: 90,
        status: 'live',
      },
      {
        ...buildFreshMatchState('odi-live-1', 0, 1),
        title: 'India Royals vs Australia Titans',
        format: 'ODI',
        matchCategory: 'International',
        totalOvers: 50,
        currentScore: 254,
        currentWickets: 8,
        legalBalls: 182,
        status: 'live',
        teams: [
          { name: 'India Royals', shortName: 'IND', color: '#38BDF8', players: ['Vikramaditya Rao'] },
          { name: 'Australia Titans', shortName: 'AUS', color: '#FACC15', players: ['Alex Carey'] },
        ],
      },
      {
        ...buildFreshMatchState('test-live-1', 0, 1),
        title: 'England Lions vs South Africa Proteas',
        format: 'TEST',
        matchCategory: 'International',
        totalOvers: 90,
        currentScore: 312,
        currentWickets: 5,
        legalBalls: 420,
        status: 'live',
        teams: [
          { name: 'England Lions', shortName: 'ENG', color: '#E2E8F0', players: ['Joe Root'] },
          { name: 'South Africa Proteas', shortName: 'RSA', color: '#CBD5E1', players: ['Tony de Zorzi'] },
        ],
      },
    ]);

    const res = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What are the live matches today?' });

    expect(res.status).toBe(200);
    expect(res.body.answer).not.toContain('[demo]');
    expect(res.body.answer).not.toContain('[odi-live-1]');
    expect(res.body.answer).not.toContain('[test-live-1]');
    expect(res.body.answer).toContain('India Royals vs Australia Titans');
    expect(res.body.answer).toContain('England Lions vs South Africa Proteas');
    expect(res.body.answer).toContain('3 live matches');
    expect(res.body.answer).toContain('146/2');
    expect(res.body.answer).toContain('254/8');
    expect(res.body.answer).toContain('312/5');

    // Format filter: ODI only
    const odiRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Are there any live ODI matches?' });
    expect(odiRes.status).toBe(200);
    expect(odiRes.body.answer).toContain('India Royals vs Australia Titans');
    expect(odiRes.body.answer).not.toContain('[odi-live-1]');
    expect(odiRes.body.answer).not.toContain('[demo]');
    expect(odiRes.body.answer).toContain('1 live match.');

    // Format filter: TEST only
    const testRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: "Show today's live Test matches" });
    expect(testRes.status).toBe(200);
    expect(testRes.body.answer).toContain('England Lions vs South Africa Proteas');
    expect(testRes.body.answer).not.toContain('[test-live-1]');
    expect(testRes.body.answer).toContain('1 live match.');

    // Empty category filter: Women (none seeded)
    const emptyRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Show all live Women matches' });
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.answer).toContain('no live matches available');

    // Follow-up 1: Which one has the highest score?
    const followHigh = await request(app)
      .post('/api/matches/demo/ask')
      .send({
        question: 'Which one has the highest score?',
        previousQuestion: 'What are the live matches today?',
        previousAnswer: res.body.answer,
      });
    expect(followHigh.status).toBe(200);
    expect(followHigh.body.answer).toContain('England Lions vs South Africa Proteas');
    expect(followHigh.body.answer).not.toContain('[test-live-1]');
    expect(followHigh.body.answer).toContain('312/5');
  });

  it('retrieves upcoming/completed fixtures with date filters and pagination limits', async () => {
    await Match.create(buildFreshMatchState('demo', 0, 1));

    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    await MatchHistory.create([
      {
        matchId: 'upcoming-today-1',
        title: 'Chennai Challengers vs Delhi Dynamos',
        category: 'upcoming',
        format: 'T20',
        matchCategory: 'League',
        venue: 'Chepauk',
        team1: { name: 'Chennai Challengers', shortName: 'CHE', color: '#FACC15', squad: [], staff: {} },
        team2: { name: 'Delhi Dynamos', shortName: 'DEL', color: '#06B6D4', squad: [], staff: {} },
        groundUpdates: [],
        resultText: 'Starts Today',
        scheduledAt: now,
      },
      {
        matchId: 'upcoming-tomorrow-1',
        title: 'India Royals vs Australia Titans',
        category: 'upcoming',
        format: 'ODI',
        matchCategory: 'International',
        venue: 'MCG',
        team1: { name: 'India Royals', shortName: 'IND', color: '#38BDF8', squad: [], staff: {} },
        team2: { name: 'Australia Titans', shortName: 'AUS', color: '#FACC15', squad: [], staff: {} },
        groundUpdates: [],
        resultText: 'Tomorrow',
        scheduledAt: tomorrow,
      },
      {
        matchId: 'completed-hist-1',
        title: 'Mumbai Mavericks vs Bengaluru Blasters',
        category: 'completed',
        format: 'T20',
        matchCategory: 'League',
        venue: 'Wankhede',
        team1: { name: 'Mumbai Mavericks', shortName: 'MUM', color: '#3B82F6', squad: [], staff: {} },
        team2: { name: 'Bengaluru Blasters', shortName: 'BLR', color: '#EF4444', squad: [], staff: {} },
        groundUpdates: [],
        resultText: 'Mumbai Mavericks won by 14 runs',
        scheduledAt: new Date(now.getTime() - 3600_000),
      },
      {
        matchId: 'completed-hist-2',
        title: 'England Lions vs South Africa Proteas',
        category: 'completed',
        format: 'TEST',
        matchCategory: 'International',
        venue: 'Lords',
        team1: { name: 'England Lions', shortName: 'ENG', color: '#E2E8F0', squad: [], staff: {} },
        team2: { name: 'South Africa Proteas', shortName: 'RSA', color: '#CBD5E1', squad: [], staff: {} },
        groundUpdates: [],
        resultText: 'England Lions won by 4 wickets',
        scheduledAt: new Date(now.getTime() - 7200_000),
      },
    ]);

    const todayUpc = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What matches are coming up today?', timezoneOffsetMinutes: -330 });
    expect(todayUpc.status).toBe(200);
    expect(todayUpc.body.answer).toContain('Chennai Challengers vs Delhi Dynamos');
    expect(todayUpc.body.answer).not.toContain('India Royals vs Australia Titans');
    expect(todayUpc.body.answer).not.toContain('[upcoming-');

    const tmrwUpc = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: "Show tomorrow's fixtures", timezoneOffsetMinutes: -330 });
    expect(tmrwUpc.status).toBe(200);
    expect(tmrwUpc.body.answer).toContain('India Royals vs Australia Titans');
    expect(tmrwUpc.body.answer).not.toContain('Chennai Challengers vs Delhi Dynamos');
    expect(tmrwUpc.body.answer).not.toContain('[upcoming-');

    const latestTwo = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Show the latest 2 completed matches' });
    expect(latestTwo.status).toBe(200);
    expect(latestTwo.body.answer).toContain('Mumbai Mavericks vs Bengaluru Blasters');
    expect(latestTwo.body.answer).toContain('England Lions vs South Africa Proteas');
    expect(latestTwo.body.answer).not.toContain('[completed-');
    expect(latestTwo.body.answer).toContain('2 matches');
  });

  it('answers standings, team comparisons, squads, series, scorecards, commentary, chat, and user-isolated predictions', async () => {
    await Match.create({
      ...buildFreshMatchState('demo', 0, 1),
      batsmanStats: [{ name: 'Arjun Hegde', runs: 42, balls: 25, fours: 4, sixes: 2, out: false }],
      bowlerStats: [{ name: 'Tejas Pawar', legalBalls: 12, runs: 18, wickets: 1 }],
      lastSeq: 2,
    });

    await Ball.insertMany([
      {
        matchId: 'demo',
        innings: 1,
        seq: 1,
        over: 0,
        ball: 1,
        isLegal: true,
        runs: 4,
        batRuns: 4,
        extras: 0,
        extraType: null,
        wicket: false,
        wicketType: null,
        batsman: 'Arjun Hegde',
        bowler: 'Tejas Pawar',
        commentary: 'Crisp cover drive for four!',
      },
      {
        matchId: 'demo',
        innings: 1,
        seq: 2,
        over: 1,
        ball: 3,
        isLegal: true,
        runs: 0,
        batRuns: 0,
        extras: 0,
        extraType: null,
        wicket: true,
        wicketType: 'bowled',
        batsman: 'Aarav Nair',
        bowler: 'Tejas Pawar',
        commentary: 'Clean bowled!',
      },
    ]);

    const user = await User.create({
      name: 'Fan One',
      email: 'fan1@krikbuzz.test',
      passwordHash: 'hashed',
      role: 'fan',
    });
    const token = signAuthToken({
      _id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    });

    await Prediction.create({
      userId: user._id,
      matchId: 'demo',
      innings: 1,
      over: 3,
      bucket: '6-10',
      actualRuns: 8,
      points: 10,
      status: 'scored',
    });

    await ChatMessage.create({
      userId: user._id,
      userName: 'Fan One',
      matchId: 'demo',
      text: 'What a match!',
    });

    // 1. Points table & multi-service query
    const multi = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Which team is leading today and who is their highest scorer?' });
    expect(multi.status).toBe(200);
    expect(multi.body.answer).toContain('Royal Challengers Bengaluru');
    expect(multi.body.answer).toContain('highest scorer');

    // 2. Team comparison & squad & series
    const teamCmp = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Compare India and Australia in ODI' });
    expect(teamCmp.status).toBe(200);
    expect(teamCmp.body.answer).toContain('India (IND)');
    expect(teamCmp.body.answer).toContain('Australia (AUS)');

    const squadRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: "Show India's squad" });
    expect(squadRes.status).toBe(200);
    expect(squadRes.body.answer).toContain('India (IND) Squad');

    const seriesRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Show all ODI series' });
    expect(seriesRes.status).toBe(200);
    expect(seriesRes.body.answer).toContain('India vs Australia ODI Series 2026');

    // 3. Scorecard & commentary
    const batSc = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Show batting scorecard' });
    expect(batSc.status).toBe(200);
    expect(batSc.body.answer).toContain('Arjun Hegde: 42*');

    const comm = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What happened in the last 5 overs?' });
    expect(comm.status).toBe(200);
    expect(comm.body.answer).toContain('4 runs, 1 wicket(s), 1 four(s)');

    // 4. Leaderboard & privacy protection for user predictions
    const lbRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Show the top 10 fans' });
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.answer).toContain('Fan One');
    expect(lbRes.body.answer).toContain('10 pts');

    const unauthPred = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'How many points do I have?' });
    expect(unauthPred.status).toBe(200);
    expect(unauthPred.body.answer).toContain('Please log in');

    const authPred = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'How many points do I have?' });
    expect(authPred.status).toBe(200);
    expect(authPred.body.answer).toContain('10 total prediction points');

    // 5. Fan chat
    const chatRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What are fans saying in chat?' });
    expect(chatRes.status).toBe(200);
    expect(chatRes.body.answer).toContain('Fan One: "What a match!"');

    // 6. Previous match history with scorecard, stats & awards
    await MatchHistory.create({
      matchId: 'completed-awards-1',
      title: 'India Royals vs Australia Titans',
      category: 'completed',
      format: 'ODI',
      matchCategory: 'International',
      venue: 'Adelaide Oval',
      playerOfTheMatch: 'Shubman Gill',
      team1: { name: 'India Royals', shortName: 'IND', color: '#38BDF8', score: '312/6 (50.0 ov)', squad: [], staff: {} },
      team2: { name: 'Australia Titans', shortName: 'AUS', color: '#FACC15', score: '288/9 (50.0 ov)', squad: [], staff: {} },
      groundUpdates: [],
      scorecard: {
        innings1: {
          teamName: 'India Royals',
          shortName: 'IND',
          score: 312,
          wickets: 6,
          overs: '50.0',
          extras: { wides: 6, noBalls: 1, byes: 2, legByes: 3, total: 12 },
          batsmanStats: [{ name: 'Shubman Gill', runs: 108, balls: 96, fours: 11, sixes: 3, out: true }],
          bowlerStats: [{ name: 'Pat Cummins', legalBalls: 60, runs: 58, wickets: 2 }],
          fallOfWickets: [],
        },
        innings2: {
          teamName: 'Australia Titans',
          shortName: 'AUS',
          score: 288,
          wickets: 9,
          overs: '50.0',
          extras: { wides: 5, noBalls: 0, byes: 1, legByes: 2, total: 8 },
          batsmanStats: [{ name: 'Travis Head', runs: 79, balls: 68, fours: 9, sixes: 2, out: true }],
          bowlerStats: [{ name: 'Jasprit Bumrah', legalBalls: 60, runs: 44, wickets: 3 }],
          fallOfWickets: [],
        },
      },
      resultText: 'India Royals won by 24 runs',
      scheduledAt: new Date(),
    });

    const histList = await request(app).get('/api/matches/history');
    expect(histList.status).toBe(200);
    expect(histList.body.completed[0].awards.playerOfTheMatch.name).toBe('Shubman Gill');
    expect(histList.body.completed[0].awards.bestBowler.name).toBe('Jasprit Bumrah');
    expect(histList.body.completed[0].matchStats.totalRuns).toBe(600);

    const awardsAsk = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What were the awards in completed-awards-1?' });
    expect(awardsAsk.status).toBe(200);
    expect(awardsAsk.body.answer).toContain('Player of the Match: Shubman Gill');
    expect(awardsAsk.body.answer).toContain('Best Bowler: Jasprit Bumrah');
  });

  it('UniversalKrikbuzzAI handles general cricket knowledge, platform help, and complex multi-part/filtered queries', async () => {
    await Match.create({
      ...buildFreshMatchState('demo', 0, 1),
      batsmanStats: [
        { name: 'Arjun Hegde', runs: 64, balls: 32, fours: 6, sixes: 4, out: false },
        { name: 'Aarav Nair', runs: 52, balls: 40, fours: 5, sixes: 1, out: true },
      ],
      bowlerStats: [{ name: 'Tejas Pawar', legalBalls: 24, runs: 28, wickets: 2 }],
      lastSeq: 2,
    });

    await Ball.insertMany([
      {
        matchId: 'demo',
        innings: 1,
        seq: 1,
        over: 15,
        ball: 2,
        isLegal: true,
        runs: 0,
        batRuns: 0,
        extras: 0,
        extraType: null,
        wicket: true,
        wicketType: 'bowled',
        batsman: 'Aarav Nair',
        bowler: 'Tejas Pawar',
        commentary: 'Bowled!',
      },
      {
        matchId: 'demo',
        innings: 1,
        seq: 2,
        over: 16,
        ball: 4,
        isLegal: true,
        runs: 6,
        batRuns: 6,
        extras: 0,
        extraType: null,
        wicket: false,
        wicketType: null,
        batsman: 'Arjun Hegde',
        bowler: 'Tejas Pawar',
        commentary: 'Six!',
      },
    ]);

    // 1. General cricket knowledge
    const lbwRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is LBW?' });
    expect(lbwRes.status).toBe(200);
    expect(lbwRes.body.answer.toLowerCase()).toContain('leg before wicket');

    const dlsRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Explain the DLS method.' });
    expect(dlsRes.status).toBe(200);
    expect(dlsRes.body.answer.toLowerCase()).toMatch(/duckworth|dls|rain|resources/);

    // 2. Platform help
    const predHelp = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'How do predictions work?' });
    expect(predHelp.status).toBe(200);
    expect(predHelp.body.answer).toContain('10 points');

    // 3. Complex multi-part: Compare top two batsmen in this match
    const top2Res = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Compare the top two batsmen in this match.' });
    expect(top2Res.status).toBe(200);
    expect(top2Res.body.answer).toContain('Arjun Hegde: 64*');
    expect(top2Res.body.answer).toContain('Aarav Nair: 52');

    // 4. Complex multi-part: How many wickets fell in the last 5 overs, and who took them?
    const wktLast5 = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'How many wickets fell in the last 5 overs, and who took them?' });
    expect(wktLast5.status).toBe(200);
    expect(wktLast5.body.answer).toContain('1 wicket(s)');
    expect(wktLast5.body.answer).toContain('Tejas Pawar');

    // 5. Filtered aggregation: highest SR among players who scored more than 50 runs in this match
    const sr50 = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who has the highest strike rate among players who scored more than 50 runs in this match?' });
    expect(sr50.status).toBe(200);
    expect(sr50.body.answer).toContain('Arjun Hegde');
    expect(sr50.body.answer).toContain('200');

    // 6. Most wins across available records
    const mostWins = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Which team has won the most matches in the available records?' });
    expect(mostWins.status).toBe(200);
    expect(mostWins.body.answer).toContain('wins');
  });

  it('answers win predictions from live match state without matching "will" to players, and refuses non-cricket questions', async () => {
    await Match.create([
      {
        ...buildFreshMatchState('demo', 0, 1),
        title: 'Bengaluru Blasters vs Mumbai Mavericks',
        format: 'T20',
        currentScore: 152,
        currentWickets: 3,
        legalBalls: 96,
        totalOvers: 20,
        status: 'live',
      },
      {
        ...buildFreshMatchState('t20-live-2', 0, 1),
        title: 'Chennai Super Kings vs Rajasthan Royals',
        format: 'T20',
        innings: 2,
        target: 185,
        currentScore: 142,
        currentWickets: 3,
        legalBalls: 90,
        totalOvers: 20,
        status: 'live',
        teams: [
          { name: 'Chennai Super Kings', shortName: 'CSK', color: '#FACC15', players: ['Ruturaj Gaikwad'] },
          { name: 'Rajasthan Royals', shortName: 'RR', color: '#EC4899', players: ['Sanju Samson'] },
        ],
      },
    ]);

    const winRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({
        question: 'Who will win the Chennai vs Rajasthan match and why? Give a short prediction based on the current score.',
      });
    expect(winRes.status).toBe(200);
    expect(winRes.body.answer).not.toMatch(/Which player do you mean|Will Jacks|Shubman Gill|Shubham Gill/i);
    expect(winRes.body.answer).not.toMatch(/\[demo\]|\[t20-live-2\]/i);
    expect(winRes.body.answer).toMatch(/142\/3|185|favoured|edge|chasing/i);

    const projRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Predict the final score' });
    expect(projRes.status).toBe(200);
    expect(projRes.body.answer).not.toContain('[demo]');
    expect(projRes.body.answer).toMatch(/Projected|152\/3|runs/i);

    const offTopicRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the capital of France?' });
    expect(offTopicRes.status).toBe(200);
    expect(offTopicRes.body.answer).toMatch(/cricket assistant|only answer questions about cricket/i);
    expect(offTopicRes.body.answer).not.toMatch(/Paris/i);
  });
});
