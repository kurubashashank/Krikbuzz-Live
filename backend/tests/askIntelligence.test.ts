import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { Ball, IBall } from '../src/models/Ball';

const app = createApp();
import { Match } from '../src/models/Match';
import {
  computePlayerStatsFromBalls,
  resolvePlayersInQuestion,
} from '../src/services/cricketIntelligenceService';
import { getPlayerHighestScore, getPlayerProfileByName } from '../src/services/playerStatsService';
import { buildFreshMatchState } from '../src/services/matchSeed';

describe('Universal Cricket Intelligence Engine & Ask the Match API', () => {
  it('calculates exact batting SR, balls faced, extras, and bowling economy from Ball records', () => {
    const fakeBalls = [
      // Normal 4
      { innings: 1, over: 0, ball: 1, runs: 4, batRuns: 4, extras: 0, extraType: null, wicket: false, wicketType: null, batsman: 'Batter A', bowler: 'Bowler X' },
      // Wide (0 balls faced, 1 run conceded by bowler)
      { innings: 1, over: 0, ball: 1, runs: 1, batRuns: 0, extras: 1, extraType: 'wide', wicket: false, wicketType: null, batsman: 'Batter A', bowler: 'Bowler X' },
      // No-ball + 2 bat runs (1 ball faced, +2 batter runs, 3 runs conceded by bowler, 0 legal balls)
      { innings: 1, over: 0, ball: 1, runs: 3, batRuns: 2, extras: 1, extraType: 'no_ball', wicket: false, wicketType: null, batsman: 'Batter A', bowler: 'Bowler X' },
      // Leg bye 1 (1 ball faced, 0 batter runs, 0 bowler runs conceded)
      { innings: 1, over: 0, ball: 2, runs: 1, batRuns: 0, extras: 1, extraType: 'leg_bye', wicket: false, wicketType: null, batsman: 'Batter A', bowler: 'Bowler X' },
      // 4 more dot balls to complete the over
      { innings: 1, over: 0, ball: 3, runs: 0, batRuns: 0, extras: 0, extraType: null, wicket: false, wicketType: null, batsman: 'Batter A', bowler: 'Bowler X' },
      { innings: 1, over: 0, ball: 4, runs: 0, batRuns: 0, extras: 0, extraType: null, wicket: false, wicketType: null, batsman: 'Batter A', bowler: 'Bowler X' },
      { innings: 1, over: 0, ball: 5, runs: 0, batRuns: 0, extras: 0, extraType: null, wicket: false, wicketType: null, batsman: 'Batter A', bowler: 'Bowler X' },
      { innings: 1, over: 0, ball: 6, runs: 0, batRuns: 0, extras: 0, extraType: null, wicket: true, wicketType: 'bowled', batsman: 'Batter A', bowler: 'Bowler X' },
    ] as unknown as IBall[];

    const batComp = computePlayerStatsFromBalls('Batter A', fakeBalls);
    // Runs = 4 + 2 = 6; Balls faced = 7 (all except wide); SR = (6 / 7) * 100 = 85.71
    expect(batComp.batting.runs).toBe(6);
    expect(batComp.batting.ballsFaced).toBe(7);
    expect(batComp.batting.fours).toBe(1);
    expect(batComp.batting.strikeRate).toBe(85.71);
    expect(batComp.batting.dismissals).toBe(1);
    expect(batComp.batting.battingAvg).toBe(6);

    const bowlComp = computePlayerStatsFromBalls('Bowler X', fakeBalls);
    // Legal balls = 6 (1.0 ov), runs conceded = 4 + 1 + 3 = 8 (leg-bye excluded), wickets = 1, econ = 8.00
    expect(bowlComp.bowling.legalBalls).toBe(6);
    expect(bowlComp.bowling.overs).toBe('1.0');
    expect(bowlComp.bowling.runsConceded).toBe(8);
    expect(bowlComp.bowling.wickets).toBe(1);
    expect(bowlComp.bowling.economy).toBe(8);
  });

  it('resolves fuzzy typos like "Arjun Hedge" -> "Arjun Hegde", detects ambiguity, and resolves pronouns', () => {
    const players = ['Aarav Nair', 'Arjun Hegde', 'Vikramaditya Rao', 'Rohit Sharma', 'Keshav Sharma'];

    expect(resolvePlayersInQuestion('arjun hedge sr', players).matched).toEqual(['Arjun Hegde']);
    expect(resolvePlayersInQuestion('what is the SR of Arjun Hedge', players).matched).toEqual([
      'Arjun Hegde',
    ]);
    expect(resolvePlayersInQuestion('sharma runs', players).ambiguous).toEqual([
      'Rohit Sharma',
      'Keshav Sharma',
    ]);
    expect(
      resolvePlayersInQuestion('What is his strike rate?', players, 'Who is Arjun Hegde?').matched
    ).toEqual(['Arjun Hegde']);
  });

  it('answers ball-by-ball player stats, follow-ups, comparisons, and missing-data edge cases across formats', async () => {
    // Seed a T20 match with known Ball records for Arjun Hegde & Aarav Nair
    await Match.create({
      ...buildFreshMatchState('ask-test-t20', 0, 1),
      batsmanStats: [
        { name: 'Arjun Hegde', runs: 40, balls: 28, fours: 4, sixes: 2, out: false },
        { name: 'Aarav Nair', runs: 25, balls: 15, fours: 3, sixes: 1, out: true },
      ],
      bowlerStats: [{ name: 'Tejas Pawar', legalBalls: 18, runs: 24, wickets: 2 }],
      lastSeq: 4,
    });

    await Ball.insertMany([
      {
        matchId: 'ask-test-t20',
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
        commentary: 'Four!',
      },
      {
        matchId: 'ask-test-t20',
        innings: 1,
        seq: 2,
        over: 0,
        ball: 2,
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
      {
        matchId: 'ask-test-t20',
        innings: 1,
        seq: 3,
        over: 0,
        ball: 3,
        isLegal: true,
        runs: 0,
        batRuns: 0,
        extras: 0,
        extraType: null,
        wicket: false,
        wicketType: null,
        batsman: 'Arjun Hegde',
        bowler: 'Tejas Pawar',
        commentary: 'Dot.',
      },
      {
        matchId: 'ask-test-t20',
        innings: 1,
        seq: 4,
        over: 0,
        ball: 4,
        isLegal: true,
        runs: 4,
        batRuns: 4,
        extras: 0,
        extraType: null,
        wicket: true,
        wicketType: 'bowled',
        batsman: 'Aarav Nair',
        bowler: 'Tejas Pawar',
        commentary: 'Bowled!',
      },
    ]);

    // 10 runs off 3 balls for Arjun Hegde -> SR = 333.33
    const srRes = await request(app)
      .post('/api/matches/ask-test-t20/ask')
      .send({ question: 'what is the SR of Arjun Hedge' });
    expect(srRes.status).toBe(200);
    expect(srRes.body.answer).toContain('Arjun Hegde');
    expect(srRes.body.answer).toContain('333.33');
    // Must not dump unrelated stats
    expect(srRes.body.answer).not.toContain('sixes');

    // Follow-up pronoun
    const followRes = await request(app)
      .post('/api/matches/ask-test-t20/ask')
      .send({
        question: 'How many sixes has he hit?',
        previousQuestion: 'Who is Arjun Hegde?',
        previousAnswer: srRes.body.answer,
      });
    expect(followRes.status).toBe(200);
    expect(followRes.body.answer).toContain('1 six');

    // Comparison
    const cmpRes = await request(app)
      .post('/api/matches/ask-test-t20/ask')
      .send({ question: 'Compare Arjun Hegde and Aarav Nair' });
    expect(cmpRes.status).toBe(200);
    expect(cmpRes.body.answer).toContain('Arjun Hegde');
    expect(cmpRes.body.answer).toContain('Aarav Nair');

    // Zero balls faced (Phil Salt is in BLR squad, 0 balls faced)
    const zeroRes = await request(app)
      .post('/api/matches/ask-test-t20/ask')
      .send({ question: 'What is Phil Salt strike rate?' });
    expect(zeroRes.status).toBe(200);
    expect(zeroRes.body.answer).toContain('has not faced any balls');

    // Unknown player
    const unknownRes = await request(app)
      .post('/api/matches/ask-test-t20/ask')
      .send({ question: 'What is the SR of Zyxwvu Unknownplayer?' });
    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body.answer).toContain("couldn't find that player");
  });

  it('separates highest score from current match runs & total career runs across Test/ODI/T20 innings and extras', async () => {
    // Test match with 2 separate innings for a non-roster player (innings 1: 45 out, innings 2: 112* with 5 extras)
    await Match.create({
      ...buildFreshMatchState('hs-test-match', 0, 1),
      format: 'TEST',
      batsmanStats: [{ name: 'Custom Test Batter', runs: 112, balls: 150, fours: 12, sixes: 2, out: false }],
      lastSeq: 4,
    });

    await Ball.insertMany([
      {
        matchId: 'hs-test-match',
        innings: 1,
        seq: 1,
        over: 0,
        ball: 1,
        isLegal: true,
        runs: 45,
        batRuns: 45,
        extras: 0,
        extraType: null,
        wicket: true,
        wicketType: 'caught',
        batsman: 'Custom Test Batter',
        bowler: 'Test Bowler',
        commentary: 'Out after 45',
      },
      {
        matchId: 'hs-test-match',
        innings: 2,
        seq: 2,
        over: 0,
        ball: 1,
        isLegal: true,
        runs: 117,
        batRuns: 112,
        extras: 5,
        extraType: 'no_ball',
        wicket: false,
        wicketType: null,
        batsman: 'Custom Test Batter',
        bowler: 'Test Bowler',
        commentary: '112 not out',
      },
    ]);

    // Separate innings: max single innings is 112* (NOT 45+112=157, and extras 5 excluded)
    const testHs = await getPlayerHighestScore('Custom Test Batter', { matchId: 'hs-test-match' });
    expect(testHs).not.toBeNull();
    expect(testHs!.highestScore).toBe(112);
    expect(testHs!.notOut).toBe(true);

    const inn1Hs = await getPlayerHighestScore('Custom Test Batter', { matchId: 'hs-test-match', innings: 1 });
    expect(inn1Hs!.highestScore).toBe(45);
    expect(inn1Hs!.notOut).toBe(false);

    // Format separation: T20 should be null for this TEST-only custom batter, TEST should be 112*
    const t20Only = await getPlayerHighestScore('Custom Test Batter', { format: 'T20' });
    expect(t20Only).toBeNull();
    const testCareer = await getPlayerHighestScore('Custom Test Batter', { format: 'TEST' });
    expect(testCareer!.highestScore).toBe(112);
  });

  it('Virat Kohli regression: Ask the Match highest score matches Player Profile and differs from current match runs', async () => {
    await Match.create({
      ...buildFreshMatchState('vikram-hs-test', 0, 1),
      batsmanStats: [{ name: 'Virat Kohli', runs: 77, balls: 42, fours: 8, sixes: 3, out: false }],
      lastSeq: 1,
    });
    await Ball.create({
      matchId: 'vikram-hs-test',
      innings: 1,
      seq: 1,
      over: 0,
      ball: 1,
      isLegal: true,
      runs: 77,
      batRuns: 77,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
      batsman: 'Virat Kohli',
      bowler: 'Jasprit Bumrah',
      commentary: '77 runs in active match',
    });

    const profile = await getPlayerProfileByName('Virat Kohli');
    expect(profile).not.toBeNull();
    const expectedHs = profile!.stats.ALL.highestScore;
    const expectedStar = profile!.stats.ALL.highestNotOut ? '*' : '';
    expect(expectedHs).toBeGreaterThan(77);

    // 1. Direct highest score question
    const hsRes = await request(app)
      .post('/api/matches/vikram-hs-test/ask')
      .send({ question: 'What is the highest score of Virat Kohli?' });
    expect(hsRes.status).toBe(200);
    expect(hsRes.body.answer).toBe(`Virat Kohli's highest score is ${expectedHs}${expectedStar}.`);

    // 2. Follow-up pronoun highest score
    const followHs = await request(app)
      .post('/api/matches/vikram-hs-test/ask')
      .send({
        question: 'What is his career-best score?',
        previousQuestion: 'How many runs has Virat Kohli scored in this match?',
        previousAnswer: 'Virat Kohli has scored 77 runs.',
      });
    expect(followHs.status).toBe(200);
    expect(followHs.body.answer).toBe(`Virat Kohli's highest score is ${expectedHs}${expectedStar}.`);

    // 3. Current match runs question still returns 77
    const curRunsRes = await request(app)
      .post('/api/matches/vikram-hs-test/ask')
      .send({ question: 'How many runs has Virat Kohli scored in this match?' });
    expect(curRunsRes.status).toBe(200);
    expect(curRunsRes.body.answer).toBe('Virat Kohli has scored 77 runs.');
  });
});
