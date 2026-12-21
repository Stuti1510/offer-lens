import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { removeExpired } from '../src/auth.js';
import { add, makeApp, pool, POSTING, reset, signUp } from './helpers.js';

const app = makeApp();
beforeEach(reset);
afterAll(() => pool.end());

describe('accounts', () => {
  it('signs up, logs out and logs back in', async () => {
    const agent = await signUp(app);
    expect((await agent.get('/api/auth/me').expect(200)).body).toEqual({ email: 'asha@example.com', isGuest: false });
    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/auth/me').expect(401);
    await agent.post('/api/auth/login').send({ email: ' Asha@Example.com ', password: 'correct horse' }).expect(200);
    await agent.get('/api/auth/me').expect(200);
  });

  it('ends the session on the server, not only in the browser', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'a@example.com', password: 'correct horse' });
    const cookie = res.headers['set-cookie'][0].split(';')[0];
    await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(204);
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
  });

  it('sets a cookie that scripts cannot read, and stores neither password nor token in plain text', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'a@example.com', password: 'correct horse' });
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    const { rows: [user] } = await pool.query('SELECT password_hash FROM users');
    expect(user.password_hash).not.toContain('correct horse');
    const { rows: [session] } = await pool.query('SELECT token_hash FROM sessions');
    expect(session.token_hash.toString('base64url')).not.toBe(cookie.split(/[=;]/)[1]);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    await signUp(app);
    const wrong = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'nope nope nope' }).expect(401);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'who@example.com', password: 'nope nope nope' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('rejects a repeated email, a bad email and a short password', async () => {
    await signUp(app);
    const post = (body) => request(app).post('/api/auth/register').send(body);
    await post({ email: 'ASHA@example.com', password: 'correct horse' }).expect(409);
    await post({ email: 'nope', password: 'correct horse' }).expect(400);
    await post({ email: 'b@example.com', password: 'short' }).expect(400);
  });

  it('limits login attempts', async () => {
    const strict = makeApp({ limits: { auth: 2 } });
    const attempt = () => request(strict).post('/api/auth/login').send({ email: 'a@example.com', password: 'x' });
    await attempt().expect(401);
    await attempt().expect(401);
    await attempt().expect(429);
  });

  it('rejects changes sent from another site', async () => {
    const agent = await signUp(app);
    await agent.post('/api/auth/logout').set('Origin', 'https://evil.example').expect(403);
    await agent.get('/api/auth/me').expect(200);
  });
});

describe('guest demo', () => {
  it('starts with sample applications, separate for each guest', async () => {
    const [one, two] = [request.agent(app), request.agent(app)];
    await one.post('/api/auth/guest').expect(201);
    await two.post('/api/auth/guest').expect(201);
    const board = (await one.get('/api/applications')).body;
    expect(board).toHaveLength(5);
    await one.delete(`/api/applications/${board[0].id}`).expect(204);
    expect((await two.get('/api/applications')).body).toHaveLength(5);
  });

  it('removes guests after a day and keeps real accounts', async () => {
    await signUp(app);
    await request(app).post('/api/auth/guest').expect(201);
    await pool.query(`UPDATE users SET created_at = now() - interval '2 days'`);
    await removeExpired(pool);
    expect((await pool.query('SELECT email FROM users')).rows).toEqual([{ email: 'asha@example.com' }]);
    expect((await pool.query('SELECT * FROM postings')).rows).toHaveLength(0);
  });
});

describe('applications', () => {
  it('reads a posting, saves it and returns it unchanged', async () => {
    const agent = await signUp(app);
    const saved = await add(agent);
    expect(saved).toMatchObject({
      status: 'saved', company: 'Fernhill Systems', role: 'Backend Intern', deadline: '2027-01-20',
      payType: 'incentive', workMode: 'onsite', text: POSTING, readBy: 'rules',
    });
    expect(saved.questions[0]).toMatchObject({ topic: 'pay', level: 'warning' });
  });

  it('does not save anything when only reading', async () => {
    const agent = await signUp(app);
    await agent.post('/api/extract').send({ text: POSTING }).expect(200);
    expect((await agent.get('/api/applications')).body).toEqual([]);
  });

  it('saves corrections, answers and notes', async () => {
    const agent = await signUp(app);
    const { id, questions } = await add(agent);
    questions[0].answer = '₹5,000 is guaranteed';
    const res = await agent.patch(`/api/applications/${id}`)
      .send({ payType: 'mixed', deadline: null, notes: 'Spoke to Ravi', questions, skills: ['Go'] }).expect(200);
    expect(res.body).toMatchObject({ payType: 'mixed', deadline: null, notes: 'Spoke to Ravi', skills: ['Go'], questions, role: 'Backend Intern' });
  });

  it('keeps every column in order when cards move', async () => {
    const agent = await signUp(app);
    const [c, b, a] = [await add(agent), await add(agent), await add(agent)];
    const move = async (id, status, index) => {
      const { body } = await agent.post(`/api/applications/${id}/move`).send({ status, index }).expect(200);
      return (s) => body.filter((x) => x.status === s).map((x) => x.id);
    };
    expect((await move(a.id, 'saved', 2))('saved')).toEqual([b.id, c.id, a.id]);
    await move(b.id, 'applied', 0);
    const column = await move(c.id, 'applied', 0);
    expect(column('applied')).toEqual([c.id, b.id]);
    expect(column('saved')).toEqual([a.id]);
  });

  it('survives moves arriving at the same time', async () => {
    const agent = await signUp(app);
    const cards = [];
    for (let i = 0; i < 5; i++) cards.push(await add(agent));
    await Promise.all(cards.map((c) => agent.post(`/api/applications/${c.id}/move`).send({ status: 'applied', index: 0 }).expect(200)));
    const board = (await agent.get('/api/applications')).body;
    expect(board.map((c) => c.position)).toEqual([0, 1, 2, 3, 4]);
  });

  it('records when an application was sent, and clears it if moved back', async () => {
    const agent = await signUp(app);
    const { id } = await add(agent);
    const appliedAt = async (status) =>
      (await agent.post(`/api/applications/${id}/move`).send({ status, index: 0 })).body[0].appliedAt;
    const sent = await appliedAt('applied');
    expect(sent).toBeTruthy();
    expect(await appliedAt('interview')).toBe(sent);
    expect(await appliedAt('saved')).toBeNull();
  });

  it.each([
    ['a short posting', '/api/extract', { text: 'hi' }],
    ['a posting over the limit', '/api/extract', { text: 'a '.repeat(10_001) }],
    ['a missing body', '/api/extract', undefined],
    ['an incomplete application', '/api/applications', { text: POSTING }],
  ])('rejects %s', async (_, path, body) => {
    const agent = await signUp(app);
    const res = await agent.post(path).send(body).expect(400);
    expect(res.body.error).toBeTruthy();
  });

  it('rejects unknown statuses, impossible dates and malformed ids', async () => {
    const agent = await signUp(app);
    const { id } = await add(agent);
    await agent.post(`/api/applications/${id}/move`).send({ status: 'hired', index: 0 }).expect(400);
    await agent.patch(`/api/applications/${id}`).send({ deadline: '2027-02-30' }).expect(400);
    await agent.get('/api/applications/not-an-id').expect(404);
  });

  it('limits how many postings a guest can read', async () => {
    const strict = makeApp({ limits: { guestExtract: 1 } });
    const agent = request.agent(strict);
    await agent.post('/api/auth/guest').expect(201);
    await agent.post('/api/extract').send({ text: POSTING }).expect(200);
    await agent.post('/api/extract').send({ text: POSTING }).expect(429);
  });
});

describe('reminders', () => {
  it('adds, completes and deletes a reminder', async () => {
    const agent = await signUp(app);
    const { id } = await add(agent);
    const { body } = await agent.post(`/api/applications/${id}/reminders`).send({ title: 'Follow up', dueOn: '2027-01-05' }).expect(201);
    expect(body).toMatchObject({ applicationId: id, title: 'Follow up', dueOn: '2027-01-05', done: false });
    expect((await agent.patch(`/api/reminders/${body.id}`).send({ done: true }).expect(200)).body.done).toBe(true);
    await agent.delete(`/api/reminders/${body.id}`).expect(204);
    expect((await agent.get('/api/reminders')).body).toEqual([]);
  });
});

describe('private data', () => {
  it('blocks every tracker endpoint without a login', async () => {
    for (const path of ['/api/applications', '/api/reminders']) await request(app).get(path).expect(401);
    await request(app).post('/api/extract').send({ text: POSTING }).expect(401);
  });

  it('hides one person\'s data from another', async () => {
    const asha = await signUp(app);
    const { id } = await add(asha);
    const reminder = (await asha.post(`/api/applications/${id}/reminders`).send({ title: 'Mine', dueOn: '2027-01-05' })).body;

    const ben = await signUp(app, 'ben@example.com');
    expect((await ben.get('/api/applications')).body).toEqual([]);
    expect((await ben.get('/api/reminders')).body).toEqual([]);
    await ben.get(`/api/applications/${id}`).expect(404);
    await ben.patch(`/api/applications/${id}`).send({ notes: 'x' }).expect(404);
    await ben.post(`/api/applications/${id}/move`).send({ status: 'offer', index: 0 }).expect(404);
    await ben.post(`/api/applications/${id}/reminders`).send({ title: 'x', dueOn: '2027-01-05' }).expect(404);
    await ben.patch(`/api/reminders/${reminder.id}`).send({ done: true }).expect(404);
    await ben.delete(`/api/reminders/${reminder.id}`).expect(404);
    await ben.delete(`/api/applications/${id}`).expect(404);

    expect((await asha.get(`/api/applications/${id}`).expect(200)).body).toMatchObject({ status: 'saved', notes: '' });
  });
});
