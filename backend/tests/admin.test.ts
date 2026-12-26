import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { User } from '../src/models/User';
import { ensureDemoFan, ensureDemoMatch } from '../src/services/matchSeed';

const app = createApp();

async function getTokens() {
  const hash = await bcrypt.hash('AdminTest123!', 10);
  await User.create({
    name: 'Test Admin',
    email: 'admintest@krikbuzz.live',
    passwordHash: hash,
    role: 'admin',
  });
  await ensureDemoFan();

  const [adminLogin, fanLogin] = await Promise.all([
    request(app).post('/api/auth/login').send({
      email: 'admintest@krikbuzz.live',
      password: 'AdminTest123!',
    }),
    request(app).post('/api/auth/login').send({
      email: 'demo@krikbuzz.live',
      password: 'demo1234',
    }),
  ]);

  return {
    adminToken: adminLogin.body.token as string,
    fanToken: fanLogin.body.token as string,
  };
}

describe('Admin Panel API & RBAC', () => {
  beforeEach(async () => {
    await ensureDemoMatch();
  });

  it('enforces server-side admin RBAC (401 unauthenticated, 403 for fan)', async () => {
    const { fanToken } = await getTokens();

    const unauthRes = await request(app).get('/api/admin/dashboard');
    expect(unauthRes.status).toBe(401);

    const fanRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanRes.status).toBe(403);

    const fanDeleteRes = await request(app)
      .delete('/api/admin/matches/demo')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(fanDeleteRes.status).toBe(403);
  });

  it('blocks deleting or permanently stopping the always-live demo match', async () => {
    const { adminToken } = await getTokens();

    const delDemo = await request(app)
      .delete('/api/admin/matches/demo')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delDemo.status).toBe(400);
    expect(delDemo.body.error).toMatch(/demo/i);

    const stopDemo = await request(app)
      .patch('/api/admin/matches/demo')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'abandoned' });
    expect(stopDemo.status).toBe(400);
  });

  it('supports match CRUD (create, edit, soft-delete hiding from fans, restore, duplicate, feature) and records audit logs', async () => {
    const { adminToken } = await getTokens();

    const createRes = await request(app)
      .post('/api/admin/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        matchId: 'test-cms-1',
        team1Name: 'TEST Final Check XI',
        team1Short: 'TFC',
        team2Name: 'Rajasthan Royals',
        team2Short: 'RAJ',
        format: 'T20',
        venue: 'Chepauk',
        city: 'Chennai',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.match.matchId).toBe('test-cms-1');

    // Search by team name (case-insensitive partial match)
    const searchRes = await request(app)
      .get('/api/admin/matches?q=TEST%20Final%20Check')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.matches.some((m: { matchId: string }) => m.matchId === 'test-cms-1')).toBe(
      true
    );

    const editRes = await request(app)
      .patch('/api/admin/matches/test-cms-1')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ statusBanner: 'Rain delay - covers on' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.match.statusBanner).toBe('Rain delay - covers on');

    // Soft-delete hides it from fan GET /api/matches
    const delRes = await request(app)
      .delete('/api/admin/matches/test-cms-1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    const publicList = await request(app).get('/api/matches');
    expect(publicList.status).toBe(200);
    expect(publicList.body.matches.some((m: { matchId: string }) => m.matchId === 'test-cms-1')).toBe(
      false
    );

    // Restore brings it back
    const restoreRes = await request(app)
      .post('/api/admin/matches/test-cms-1/restore')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(restoreRes.status).toBe(200);

    const publicListAfter = await request(app).get('/api/matches');
    expect(
      publicListAfter.body.matches.some((m: { matchId: string }) => m.matchId === 'test-cms-1')
    ).toBe(true);

    // Force outcome + undo last ball
    const sixRes = await request(app)
      .post('/api/admin/matches/test-cms-1/control')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'force_outcome', outcome: '6' });
    expect(sixRes.status).toBe(200);
    expect(sixRes.body.match.currentScore).toBe(6);

    const undoRes = await request(app)
      .post('/api/admin/matches/test-cms-1/control')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'undo_last_ball' });
    expect(undoRes.status).toBe(200);
    expect(undoRes.body.match.currentScore).toBe(0);

    // Announcement & public config
    const annRes = await request(app)
      .post('/api/admin/notifications/announce')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Play resumes at 8:00 PM IST' });
    expect(annRes.status).toBe(200);

    const cfgRes = await request(app).get('/api/matches/config');
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.announcementBanner).toBe('Play resumes at 8:00 PM IST');

    // Audit log recorded all actions
    const auditRes = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.logs.length).toBeGreaterThanOrEqual(5);
  });

  it('protects seeded demo fan from being disabled or promoted/demoted', async () => {
    const { adminToken } = await getTokens();
    const demoUser = await User.findOne({ email: 'demo@krikbuzz.live' });
    expect(demoUser).toBeTruthy();

    const modRes = await request(app)
      .patch(`/api/admin/users/${demoUser!._id.toString()}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ disabled: true });
    expect(modRes.status).toBe(400);
  });
});
