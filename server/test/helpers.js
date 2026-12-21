import request from 'supertest';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db.js';
import { createReader } from '../src/extract/index.js';
import { migrate } from '../src/migrate.js';

export const pool = createPool(process.env.TEST_DATABASE_URL ?? 'postgres://offerlens:offerlens@localhost:5432/offerlens_test');
const loose = { auth: 1000, guest: 1000, extract: 1000, guestExtract: 1000, api: 10_000 };
export const makeApp = (options = {}) =>
  createApp(pool, { readPosting: createReader({ claude: null }), ...options, limits: { ...loose, ...options.limits } });

export async function reset() {
  if (!/_test$/.test(pool.options.connectionString)) throw new Error('Tests erase data. The database name must end in _test.');
  await migrate(pool);
  await pool.query('TRUNCATE users CASCADE');
}

export async function signUp(app, email = 'asha@example.com') {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ email, password: 'correct horse' }).expect(201);
  return agent;
}

export const POSTING = `Backend Intern at Fernhill Systems

Work on REST APIs with Node.js and PostgreSQL.
Duration: 3 months
Location: Chennai, in-office
Stipend: up to ₹15,000 per month based on performance
Apply by 20 January 2027`;

export async function add(agent, text = POSTING) {
  const draft = (await agent.post('/api/extract').send({ text }).expect(200)).body;
  return (await agent.post('/api/applications').send({ ...draft, text }).expect(201)).body;
}
