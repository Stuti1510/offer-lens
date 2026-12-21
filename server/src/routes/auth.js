import { Router } from 'express';
import { checkPassword, endSession, hashPassword, requireUser, startSession } from '../auth.js';
import { transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { seedGuest } from '../seed.js';
import { credentials, parse } from '../validation.js';

const publicUser = (u) => ({ email: u.email, isGuest: u.is_guest });

export function authRoutes(pool, limits) {
  const router = Router();

  router.post('/register', limits.auth, async (req, res) => {
    const { email, password } = parse(credentials, req.body);
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash) VALUES ($1, $2)
       ON CONFLICT (email) DO NOTHING RETURNING id, email, is_guest`,
      [email, await hashPassword(password)]);
    if (!rows[0]) throw new HttpError(409, 'An account with this email already exists. Log in instead.');
    await startSession(pool, res, rows[0]);
    res.status(201).json(publicUser(rows[0]));
  });

  router.post('/login', limits.auth, async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254);
    const password = String(req.body?.password ?? '').slice(0, 200);
    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email.replaceAll('\0', '')]);
    if (!(await checkPassword(password, rows[0]?.password_hash))) {
      throw new HttpError(401, 'That email and password do not match.');
    }
    await startSession(pool, res, rows[0]);
    res.json(publicUser(rows[0]));
  });

  router.post('/guest', limits.guest, async (req, res) => {
    const user = await transaction(pool, async (db) => {
      const { rows } = await db.query('INSERT INTO users (is_guest) VALUES (true) RETURNING id, email, is_guest');
      await seedGuest(db, rows[0].id);
      return rows[0];
    });
    await startSession(pool, res, user);
    res.status(201).json(publicUser(user));
  });

  router.post('/logout', async (req, res) => {
    await endSession(pool, req, res);
    res.status(204).end();
  });

  router.get('/me', requireUser(pool), (req, res) => res.json(publicUser(req.user)));
  return router;
}
