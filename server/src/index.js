import { createApp } from './app.js';
import { removeExpired } from './auth.js';
import { createPool } from './db.js';
import { migrate } from './migrate.js';

const pool = createPool();
pool.on('error', (err) => console.error('Database connection lost:', err.message));
await migrate(pool);

const cleanUp = () => removeExpired(pool).catch((err) => console.error('Clean-up failed:', err.message));
await cleanUp();
setInterval(cleanUp, 60 * 60 * 1000).unref();

const port = Number(process.env.PORT ?? 3000);
const server = createApp(pool).listen(port, () => {
  console.log(`Offer Lens is on http://localhost:${port}`);
  console.log(process.env.ANTHROPIC_API_KEY ? 'Reading postings with Claude.' : 'No ANTHROPIC_API_KEY: reading postings with built-in rules.');
});

process.on('SIGTERM', () => server.close(() => pool.end()));
