import { readdir, readFile } from 'node:fs/promises';
import { createPool, transaction } from './db.js';

const dir = new URL('../migrations/', import.meta.url);

export async function migrate(pool) {
  await transaction(pool, async (db) => {
    // Two servers starting together must not run the same migration twice.
    await db.query('SELECT pg_advisory_xact_lock(7203911)');
    await db.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, ran_at timestamptz DEFAULT now())');
    const done = new Set((await db.query('SELECT name FROM migrations')).rows.map((r) => r.name));
    for (const name of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await db.query(await readFile(new URL(name, dir), 'utf8'));
      await db.query('INSERT INTO migrations (name) VALUES ($1)', [name]);
      console.log(`Ran ${name}`);
    }
  });
}

if (import.meta.filename === process.argv[1]) {
  const pool = createPool();
  await migrate(pool);
  await pool.end();
}
