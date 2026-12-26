import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { Match } from '../src/models/Match';
import { MatchHistory } from '../src/models/MatchHistory';
import { buildFreshMatchState } from '../src/services/matchSeed';
import { getFormatLeaders } from '../src/services/playerStatsService';
import { statisticsIntentEngine } from '../src/services/statisticsIntentEngine';

const app = createApp();

describe('StatisticsIntentEngine – Strict Intent Classification & Format Records', () => {
  it('classifies batting, bowling, team, live, and all-formats intents without mixing categories', () => {
    expect(statisticsIntentEngine.classify('Who has the highest score in T20?')?.intent).toBe(
      'PLAYER_HIGHEST_INNINGS_SCORE'
    );
    expect(statisticsIntentEngine.classify('Who has the highest score in T20?')?.format).toBe('T20');

    expect(
      statisticsIntentEngine.classify('Who has the most wickets in ODI?', 'Who has the highest score in T20?')?.intent
    ).toBe('PLAYER_MOST_WICKETS');
    expect(
      statisticsIntentEngine.classify('Who has the most wickets in ODI?', 'Who has the highest score in T20?')?.format
    ).toBe('ODI');

    expect(statisticsIntentEngine.classify('Which team has the highest T20 total?')?.intent).toBe(
      'TEAM_HIGHEST_TOTAL'
    );
    expect(statisticsIntentEngine.classify('Which live team has the highest current score?')?.intent).toBe(
      'LIVE_HIGHEST_TEAM_SCORE'
    );
    expect(
      statisticsIntentEngine.classify('Show all formats player records', 'Who has the most wickets in ODI?')?.intent
    ).toBe('FORMAT_RECORDS_ALL');
    expect(statisticsIntentEngine.classify('Compare the top ODI and T20 wicket takers')?.intent).toBe(
      'COMPARE_FORMAT_LEADERS'
    );
  });

  it('verifies all 13 mandatory statistics queries and sequential conversation isolation against actual DB/service data', async () => {
    await Match.create([
      {
        ...buildFreshMatchState('demo', 0, 1),
        format: 'T20',
        currentScore: 158,
        currentWickets: 4,
        legalBalls: 84,
      },
      {
        ...buildFreshMatchState('odi-live-1', 0, 1),
        format: 'ODI',
        currentScore: 242,
        currentWickets: 5,
        legalBalls: 210,
      },
    ]);

    await MatchHistory.create({
      matchId: 't20-team-total-1',
      title: 'Royal Challengers Bengaluru vs Mumbai Indians',
      category: 'completed',
      format: 'T20',
      matchCategory: 'League',
      venue: 'Chinnaswamy',
      team1: { name: 'Royal Challengers Bengaluru', shortName: 'BLR', color: '#EF4444', score: '224/3 (20.0 ov)', squad: [], staff: {} },
      team2: { name: 'Mumbai Indians', shortName: 'MUM', color: '#3B82F6', score: '210/7 (20.0 ov)', squad: [], staff: {} },
      groundUpdates: [],
      scorecard: {
        innings1: {
          teamName: 'Royal Challengers Bengaluru',
          shortName: 'BLR',
          score: 224,
          wickets: 3,
          overs: '20.0',
          extras: { wides: 4, noBalls: 0, byes: 0, legByes: 2, total: 6 },
          batsmanStats: [],
          bowlerStats: [],
          fallOfWickets: [],
        },
        innings2: {
          teamName: 'Mumbai Indians',
          shortName: 'MUM',
          score: 210,
          wickets: 7,
          overs: '20.0',
          extras: { wides: 3, noBalls: 1, byes: 0, legByes: 1, total: 5 },
          batsmanStats: [],
          bowlerStats: [],
          fallOfWickets: [],
        },
      },
      resultText: 'Royal Challengers Bengaluru won by 14 runs',
      scheduledAt: new Date(),
    });

    const [t20Leaders, odiLeaders, testLeaders, allLeaders] = await Promise.all([
      getFormatLeaders('T20'),
      getFormatLeaders('ODI'),
      getFormatLeaders('TEST'),
      getFormatLeaders('ALL'),
    ]);

    // 1. Who has the highest score in T20? (even with live top-scorer previousQuestion!)
    const q1 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Who has the highest score in T20?',
      previousQuestion: 'Who is the top scorer?',
      previousAnswer: 'Virat Kohli is the top scorer with 12 runs.',
    });
    expect(q1.status).toBe(200);
    expect(q1.body.answer).toContain(t20Leaders.highestScore[0].name);
    expect(q1.body.answer).toContain('Highest Individual Scores (T20');

    // 2. Who has the highest individual score in ODI?
    const q2 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Who has the highest individual score in ODI?',
    });
    expect(q2.status).toBe(200);
    expect(q2.body.answer).toContain(odiLeaders.highestScore[0].name);
    expect(q2.body.answer).toContain('Highest Individual Scores (ODI');

    // 3. Who has the highest score in Test?
    const q3 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Who has the highest score in Test?',
    });
    expect(q3.status).toBe(200);
    expect(q3.body.answer).toContain(testLeaders.highestScore[0].name);
    expect(q3.body.answer).toContain('Highest Individual Scores (TEST');

    // 4. Who has the most wickets in T20?
    const q4 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Who has the most wickets in T20?',
    });
    expect(q4.status).toBe(200);
    expect(q4.body.answer).toContain(t20Leaders.mostWickets[0].name);
    expect(q4.body.answer).toContain('Most Wickets (T20');

    // 5. Who has the most wickets in ODI? (even after "Who has the highest score in T20?")
    const q5 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Who has the most wickets in ODI?',
      previousQuestion: 'Who has the highest score in T20?',
      previousAnswer: q1.body.answer,
    });
    expect(q5.status).toBe(200);
    expect(q5.body.answer).toContain(odiLeaders.mostWickets[0].name);
    expect(q5.body.answer).toContain('Most Wickets (ODI');

    // 6. Who has the most wickets in Test?
    const q6 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Who has the most wickets in Test?',
    });
    expect(q6.status).toBe(200);
    expect(q6.body.answer).toContain(testLeaders.mostWickets[0].name);
    expect(q6.body.answer).toContain('Most Wickets (TEST');

    // 7. Who has scored the most runs in ODI?
    const q7 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Who has scored the most runs in ODI?',
    });
    expect(q7.status).toBe(200);
    expect(q7.body.answer).toContain(odiLeaders.mostRuns[0].name);
    expect(q7.body.answer).toContain('Most Runs (ODI');

    // 8. Who has the best bowling figures in T20?
    const q8 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Who has the best bowling figures in T20?',
    });
    expect(q8.status).toBe(200);
    expect(q8.body.answer).toContain(t20Leaders.bestBowling[0].name);
    expect(q8.body.answer).toContain('Best Bowling Figures (T20');

    // 9. Which team has the highest T20 total?
    const q9 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Which team has the highest T20 total?',
    });
    expect(q9.status).toBe(200);
    expect(q9.body.answer).toContain('Royal Challengers Bengaluru');
    expect(q9.body.answer).toContain('224/3');

    // 10. Which live team has the highest current score?
    const q10 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Which live team has the highest current score?',
    });
    expect(q10.status).toBe(200);
    expect(q10.body.answer).toContain('242/5');

    // 11. Show all formats player records (even after "Who has the most wickets in ODI?")
    const q11 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Show all formats player records.',
      previousQuestion: 'Who has the most wickets in ODI?',
      previousAnswer: q5.body.answer,
    });
    expect(q11.status).toBe(200);
    expect(q11.body.answer).toContain('T20:');
    expect(q11.body.answer).toContain('ODI:');
    expect(q11.body.answer).toContain('Test:');
    expect(q11.body.answer).toContain('All Formats (Combined):');
    expect(q11.body.answer).toContain(t20Leaders.highestScore[0].name);
    expect(q11.body.answer).toContain(odiLeaders.mostWickets[0].name);
    expect(q11.body.answer).toContain(testLeaders.mostRuns[0].name);

    // 12. Compare the top ODI and T20 wicket takers
    const q12 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Compare the top ODI and T20 wicket takers.',
    });
    expect(q12.status).toBe(200);
    expect(q12.body.answer).toContain(odiLeaders.mostWickets[0].name);
    expect(q12.body.answer).toContain(t20Leaders.mostWickets[0].name);

    // 13. Who has the highest score across all formats?
    const q13 = await request(app).post('/api/matches/demo/ask').send({
      question: 'Who has the highest score across all formats?',
    });
    expect(q13.status).toBe(200);
    expect(q13.body.answer).toContain(allLeaders.highestScore[0].name);
    expect(q13.body.answer).toContain('Highest Individual Scores (All Formats');
  });
});
