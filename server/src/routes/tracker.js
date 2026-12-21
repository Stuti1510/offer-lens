import { Router } from 'express';
import * as apps from '../applications.js';
import { notFound } from '../errors.js';
import {
  applicationPatch, move, newApplication, newReminder, parse, parseId, postingText, reminderPatch,
} from '../validation.js';

const REMINDER = `r.id, r.application_id AS "applicationId", r.title, r.due_on AS "dueOn", r.done`;

export function trackerRoutes(pool, limits, readPosting) {
  const router = Router();

  // Reads a posting and returns a draft. Nothing is saved until the person has checked it.
  router.post('/extract', limits.extract, async (req, res) => {
    res.json(await readPosting(parse(postingText, req.body?.text)));
  });

  router.get('/applications', async (req, res) => res.json(await apps.listApplications(pool, req.user.id)));

  router.post('/applications', async (req, res) => {
    const id = await apps.createApplication(pool, req.user.id, parse(newApplication, req.body));
    res.status(201).json(await apps.getApplication(pool, req.user.id, id));
  });

  router.get('/applications/:id', async (req, res) =>
    res.json(await apps.getApplication(pool, req.user.id, parseId(req.params.id))));

  router.patch('/applications/:id', async (req, res) => {
    const id = parseId(req.params.id);
    await apps.updateApplication(pool, req.user.id, id, parse(applicationPatch, req.body));
    res.json(await apps.getApplication(pool, req.user.id, id));
  });

  router.post('/applications/:id/move', async (req, res) => {
    await apps.moveApplication(pool, req.user.id, parseId(req.params.id), parse(move, req.body));
    res.json(await apps.listApplications(pool, req.user.id));
  });

  router.delete('/applications/:id', async (req, res) => {
    await apps.deleteApplication(pool, req.user.id, parseId(req.params.id));
    res.status(204).end();
  });

  router.get('/reminders', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ${REMINDER} FROM reminders r WHERE r.user_id = $1 ORDER BY r.done, r.due_on, r.created_at`, [req.user.id]);
    res.json(rows);
  });

  router.post('/applications/:id/reminders', async (req, res) => {
    const id = parseId(req.params.id);
    const { title, dueOn } = parse(newReminder, req.body);
    // Selecting from applications means a reminder can only be added to the person's own row.
    const { rows } = await pool.query(
      `INSERT INTO reminders AS r (user_id, application_id, title, due_on)
       SELECT user_id, id, $3, $4 FROM applications WHERE id = $1 AND user_id = $2 RETURNING ${REMINDER}`,
      [id, req.user.id, title, dueOn]);
    if (!rows[0]) throw notFound();
    res.status(201).json(rows[0]);
  });

  router.patch('/reminders/:id', async (req, res) => {
    const { done } = parse(reminderPatch, req.body);
    const { rows } = await pool.query(
      `UPDATE reminders r SET done = $3 WHERE r.id = $1 AND r.user_id = $2 RETURNING ${REMINDER}`,
      [parseId(req.params.id), req.user.id, done]);
    if (!rows[0]) throw notFound();
    res.json(rows[0]);
  });

  router.delete('/reminders/:id', async (req, res) => {
    const { rowCount } = await pool.query('DELETE FROM reminders WHERE id = $1 AND user_id = $2',
      [parseId(req.params.id), req.user.id]);
    if (!rowCount) throw notFound();
    res.status(204).end();
  });

  return router;
}
