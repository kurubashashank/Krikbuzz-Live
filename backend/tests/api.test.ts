import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { clearChatRateLimits } from '../src/controllers/chatController';
import { User } from '../src/models/User';
import { ensureDemoFan, ensureDemoMatch } from '../src/services/matchSeed';
import { simulatorService } from '../src/services/simulatorService';

const app = createApp();

describe('Krikbuzz Live REST API', () => {
  beforeEach(async () => {
    clearChatRateLimits();
    await ensureDemoMatch();
  });

  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('handles signup, duplicate prevention, login, and invalid credentials', async () => {
    const signupRes = await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'Password123!',
      name: 'Cricket Fan',
    });
    expect(signupRes.status).toBe(201);
    expect(signupRes.body.token).toBeTruthy();
    expect(signupRes.body.user.role).toBe('fan');
    expect(signupRes.body.user.email).toBe('fan@example.com');

    // Duplicate email -> 409
    const dupRes = await request(app).post('/api/auth/signup').send({
      email: 'fan@example.com',
      password: 'Password123!',
      name: 'Duplicate Fan',
    });
    expect(dupRes.status).toBe(409);

    // Invalid password -> 401
    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'fan@example.com',
      password: 'WrongPassword',
    });
    expect(badLogin.status).toBe(401);

    // Valid login -> 200
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'fan@example.com',
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeTruthy();
  });

  it('enforces admin-only role on POST /api/matches/:id/simulate', async () => {
    const fanRes = await request(app).post('/api/auth/signup').send({
      email: 'ordinary@example.com',
      password: 'Password123!',
      name: 'Ordinary Fan',
    });
    const fanToken = fanRes.body.token;

    // Unauthenticated -> 401
    const unauth = await request(app).post('/api/matches/demo/simulate').send({});
    expect(unauth.status).toBe(401);

    // Fan -> 403
    const forbidden = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({});
    expect(forbidden.status).toBe(403);

    // Admin -> 200
    const passwordHash = await bcrypt.hash('AdminPass123!', 10);
    await User.create({
      name: 'Admin User',
      email: 'admin@krikbuzz.live',
      passwordHash,
      role: 'admin',
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@krikbuzz.live',
      password: 'AdminPass123!',
    });
    const adminRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminLogin.body.token}`)
      .send({ action: 'tick' });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.ball.seq).toBe(1);
  });

  it('generates unique increasing sequences and supports GET /api/matches/:id/balls?since=', async () => {
    await simulatorService.tick('demo', {
      batRuns: 4,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
    });
    await simulatorService.tick('demo', {
      batRuns: 0,
      extras: 1,
      extraType: 'wide',
      wicket: false,
      wicketType: null,
    });
    await simulatorService.tick('demo', {
      batRuns: 6,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
    });

    const matchesRes = await request(app).get('/api/matches');
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.matches[0].currentScore).toBe(11);
    expect(matchesRes.body.matches[0].legalBalls).toBe(2); // Wide did NOT increment legalBalls
    expect(matchesRes.body.matches[0].overs).toBe('0.2');

    const ballsRes = await request(app).get('/api/matches/demo/balls?since=1');
    expect(ballsRes.status).toBe(200);
    expect(ballsRes.body.balls).toHaveLength(2);
    expect(ballsRes.body.balls[0].seq).toBe(2);
    expect(ballsRes.body.balls[1].seq).toBe(3);
  });

  it('locks predictions, prevents duplicates, scores completed overs, and updates leaderboard', async () => {
    const fanRes = await request(app).post('/api/auth/signup').send({
      email: 'predictor@example.com',
      password: 'Password123!',
      name: 'Predictor Fan',
    });
    const token = fanRes.body.token;

    // Over 0 is already active -> locked (400)
    const lockedRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    expect(lockedRes.status).toBe(400);

    // Over 1 is upcoming -> allowed (201)
    const predRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(predRes.status).toBe(201);

    // Duplicate prediction for same over -> 409
    const dupPred = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(dupPred.status).toBe(409);

    // Simulate 6 legal balls of over 0 (1 run each) -> completes over 0
    for (let i = 0; i < 6; i++) {
      await simulatorService.tick('demo', {
        batRuns: 1,
        extras: 0,
        extraType: null,
        wicket: false,
        wicketType: null,
      });
    }
    // Simulate 6 legal balls of over 1 (1+1+2+2+1+1 = 8 runs -> bucket 6-10!)
    const over1Runs = [1, 1, 2, 2, 1, 1];
    for (const r of over1Runs) {
      await simulatorService.tick('demo', {
        batRuns: r,
        extras: 0,
        extraType: null,
        wicket: false,
        wicketType: null,
      });
    }

    const lbRes = await request(app).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard).toHaveLength(1);
    expect(lbRes.body.leaderboard[0]).toMatchObject({
      rank: 1,
      name: 'Predictor Fan',
      totalPoints: 10,
      correctPredictions: 1,
      totalPredictions: 1,
    });
  });

  it('enforces chat moderation (422) and rate limiting (429)', async () => {
    const fanRes = await request(app).post('/api/auth/signup').send({
      email: 'chatter@example.com',
      password: 'Password123!',
      name: 'Chatter Fan',
    });
    const token = fanRes.body.token;

    // Abusive message -> 422
    const badChat = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'You are a fucking idiot' });
    expect(badChat.status).toBe(422);

    clearChatRateLimits();

    // 5 allowed messages within 10s
    for (let i = 1; i <= 5; i++) {
      const ok = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: `Great shot #${i}!` });
      expect(ok.status).toBe(201);
    }

    // 6th message within 10s -> 429
    const limited = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Message 6' });
    expect(limited.status).toBe(429);
  });

  it('answers grounded Ask the Match questions and refuses ungrounded ones', async () => {
    await simulatorService.tick('demo', {
      batRuns: 4,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
    });
    await simulatorService.tick('demo', {
      batRuns: 6,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
    });

    const topScorerRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' });
    expect(topScorerRes.status).toBe(200);
    expect(topScorerRes.body.answer).toContain('Virat Kohli');
    expect(topScorerRes.body.answer).toContain('10 runs');

    const refusedRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the weather forecast at the stadium?' });
    expect(refusedRes.status).toBe(200);
    expect(refusedRes.body.answer).toBe(
      "I don't have enough match data to answer that question accurately."
    );
  });

  it('seeds demo fan account idempotently, allows predictions and chat, and denies admin actions', async () => {
    await ensureDemoFan();
    await ensureDemoFan();

    const demoUsers = await User.find({ email: 'demo@krikbuzz.live' });
    expect(demoUsers).toHaveLength(1);
    expect(demoUsers[0].role).toBe('fan');

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'demo@krikbuzz.live',
      password: 'demo1234',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe('fan');
    const demoToken = loginRes.body.token as string;

    const predRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(predRes.status).toBe(201);

    const chatRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ text: 'Great bowling!' });
    expect(chatRes.status).toBe(201);

    const simRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ action: 'tick' });
    expect(simRes.status).toBe(403);
  });

  it('returns AI innings summary with 3 highlights and supports push subscription', async () => {
    await simulatorService.tick('demo', {
      batRuns: 4,
      extras: 0,
      extraType: null,
      wicket: false,
      wicketType: null,
    });
    const sumRes = await request(app).get('/api/matches/demo/innings-summary');
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.inningsSummary.highlights).toHaveLength(3);
    expect(sumRes.body.inningsSummary.highlights.map((h: { label: string }) => h.label)).toEqual([
      'Top Scorer',
      'Best Bowler',
      'Turning Point',
    ]);

    const keyRes = await request(app).get('/api/push/vapid-public-key');
    expect(keyRes.status).toBe(200);
    expect(typeof keyRes.body.enabled).toBe('boolean');

    const subRes = await request(app)
      .post('/api/push/subscribe')
      .send({
        subscription: {
          endpoint: 'https://fcm.googleapis.com/fcm/send/test-sub-1',
          keys: { p256dh: 'test-p256dh', auth: 'test-auth' },
        },
        matchId: 'demo',
      });
    expect(subRes.status).toBe(201);
    expect(subRes.body.subscribed).toBe(true);
  });
});
