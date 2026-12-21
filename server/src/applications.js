import { transaction } from './db.js';
import { notFound } from './errors.js';

const SELECT = `
  SELECT a.id, a.status, a.position, a.notes, a.applied_at AS "appliedAt", a.created_at AS "createdAt",
         p.company, p.role, p.location, p.work_mode AS "workMode", p.duration, p.deadline,
         p.pay_type AS "payType", p.pay_text AS "payText", p.skills, p.questions, p.read_by AS "readBy"`;
const FROM = ' FROM applications a JOIN postings p ON p.id = a.posting_id';

const COLUMNS = {
  company: 'company', role: 'role', location: 'location', workMode: 'work_mode', duration: 'duration',
  deadline: 'deadline', payType: 'pay_type', payText: 'pay_text', skills: 'skills', questions: 'questions',
};
const toDb = (key, value) => (key === 'questions' ? JSON.stringify(value) : value);

export async function listApplications(db, userId) {
  return (await db.query(`${SELECT}${FROM} WHERE a.user_id = $1 ORDER BY a.position`, [userId])).rows;
}

export async function getApplication(db, userId, id) {
  const { rows } = await db.query(
    `${SELECT}, p.raw_text AS text, p.highlights${FROM} WHERE a.id = $1 AND a.user_id = $2`, [id, userId]);
  if (!rows[0]) throw notFound();
  return rows[0];
}

// Every change to column order takes this lock first, so two tabs can't produce duplicate positions.
const lockBoard = (db, userId) => db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);

export async function insertApplication(db, userId, data, status = 'saved') {
  await lockBoard(db, userId);
  const posting = await db.query(
    `INSERT INTO postings (user_id, raw_text, company, role, location, work_mode, duration, deadline,
                           pay_type, pay_text, skills, highlights, questions, read_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
    [userId, data.text, data.company, data.role, data.location, data.workMode, data.duration, data.deadline,
      data.payType, data.payText, data.skills, JSON.stringify(data.highlights), JSON.stringify(data.questions), data.readBy]);
  await db.query('UPDATE applications SET position = position + 1 WHERE user_id = $1 AND status = $2', [userId, status]);
  const { rows } = await db.query(
    `INSERT INTO applications (user_id, posting_id, status, position, applied_at)
     VALUES ($1, $2, $3, 0, CASE WHEN $3 = 'saved' THEN NULL ELSE now() END) RETURNING id`,
    [userId, posting.rows[0].id, status]);
  return rows[0].id;
}

export const createApplication = (pool, userId, data) =>
  transaction(pool, (db) => insertApplication(db, userId, data));

export async function updateApplication(pool, userId, id, patch) {
  await transaction(pool, async (db) => {
    const { rows } = await db.query(
      `UPDATE applications SET notes = COALESCE($3, notes), updated_at = now()
       WHERE id = $1 AND user_id = $2 RETURNING posting_id`, [id, userId, patch.notes ?? null]);
    if (!rows[0]) throw notFound();
    const keys = Object.keys(COLUMNS).filter((k) => patch[k] !== undefined);
    if (keys.length) {
      // Column names come from the fixed list above, never from the request.
      const set = keys.map((k, i) => `${COLUMNS[k]} = $${i + 3}`).join(', ');
      await db.query(`UPDATE postings SET ${set} WHERE id = $1 AND user_id = $2`,
        [rows[0].posting_id, userId, ...keys.map((k) => toDb(k, patch[k]))]);
    }
  });
}

export async function moveApplication(pool, userId, id, { status, index }) {
  await transaction(pool, async (db) => {
    await lockBoard(db, userId);
    const { rows } = await db.query('SELECT status FROM applications WHERE id = $1 AND user_id = $2', [id, userId]);
    if (!rows[0]) throw notFound();
    const others = await db.query(
      'SELECT id FROM applications WHERE user_id = $1 AND status = $2 AND id <> $3 ORDER BY position',
      [userId, status, id]);
    const order = others.rows.map((r) => r.id);
    order.splice(index, 0, id);
    await db.query(
      `UPDATE applications SET status = $3, updated_at = now(),
              applied_at = CASE WHEN $3 = 'saved' THEN NULL ELSE COALESCE(applied_at, now()) END
       WHERE id = $1 AND user_id = $2`, [id, userId, status]);
    await db.query(
      `UPDATE applications a SET position = o.n - 1
       FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, n) WHERE a.id = o.id AND a.user_id = $1`,
      [userId, order]);
  });
}

export async function deleteApplication(db, userId, id) {
  const { rowCount } = await db.query(
    `DELETE FROM postings WHERE user_id = $2 AND id = (SELECT posting_id FROM applications WHERE id = $1 AND user_id = $2)`,
    [id, userId]);
  if (!rowCount) throw notFound();
}
