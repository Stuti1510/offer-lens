import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError } from './errors.js';

const scrypt = promisify(scryptCb);
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const COOKIE = 'offerlens_session';
const DAY = 24 * 60 * 60 * 1000;
export const GUEST_DAYS = 1;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 32, COST);
  return `${salt.toString('base64')}:${key.toString('base64')}`;
}

// Checked when the email is unknown, so both kinds of failed login take the same time.
const decoy = await hashPassword(randomBytes(16).toString('hex'));

export async function checkPassword(password, stored) {
  const [salt, key] = (stored ?? decoy).split(':').map((s) => Buffer.from(s, 'base64'));
  const ok = timingSafeEqual(await scrypt(password, salt, 32, COST), key);
  return ok && stored != null;
}

const hashToken = (token) => createHash('sha256').update(token).digest();

function readCookie(req) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE) return value;
  }
}

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
});

export async function startSession(db, res, user) {
  const token = randomBytes(32).toString('base64url');
  const maxAge = (user.is_guest ? GUEST_DAYS : 30) * DAY;
  await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    hashToken(token), user.id, new Date(Date.now() + maxAge),
  ]);
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge });
}

export async function endSession(db, req, res) {
  const token = readCookie(req);
  if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  res.clearCookie(COOKIE, cookieOptions());
}

export const requireUser = (db) => async (req, res, next) => {
  const token = readCookie(req);
  const { rows } = token
    ? await db.query(
        `SELECT u.id, u.email, u.is_guest FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [hashToken(token)],
      )
    : { rows: [] };
  if (!rows[0]) throw new HttpError(401, 'Log in to continue.');
  req.user = rows[0];
  next();
};

export async function removeExpired(db) {
  await db.query('DELETE FROM sessions WHERE expires_at < now()');
  await db.query(`DELETE FROM users WHERE is_guest AND created_at < now() - make_interval(days => $1)`, [GUEST_DAYS]);
}
