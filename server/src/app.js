import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { requireUser } from './auth.js';
import { HttpError } from './errors.js';
import { createReader } from './extract/index.js';
import { authRoutes } from './routes/auth.js';
import { trackerRoutes } from './routes/tracker.js';

const HOUR = 60 * 60 * 1000;
const clientDir = fileURLToPath(new URL('../../client/dist', import.meta.url));

const limiter = (options) => rateLimit({
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  ...options,
  handler: (req, res) => res.status(429).json({ error: options.message }),
});

export function createApp(pool, { readPosting = createReader(), limits: l = {} } = {}) {
  const limits = {
    auth: limiter({ windowMs: HOUR / 4, limit: l.auth ?? 20, message: 'Too many attempts. Wait 15 minutes and try again.' }),
    guest: limiter({ windowMs: HOUR, limit: l.guest ?? 10, message: 'Too many demos started from this network. Try again in an hour.' }),
    extract: limiter({
      windowMs: HOUR,
      limit: (req) => (req.user.is_guest ? l.guestExtract ?? 5 : l.extract ?? 30),
      keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip),
      message: 'You have read a lot of postings this hour. Try again later.',
    }),
  };

  const app = express();
  app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 0));
  app.use(helmet({
    contentSecurityPolicy: {
      directives: process.env.NODE_ENV === 'production' ? {} : { upgradeInsecureRequests: null },
    },
  }));

  const api = express.Router();
  api.use(limiter({ windowMs: 60_000, limit: l.api ?? 300, message: 'Too many requests. Wait a minute and try again.' }));

  // Block changes sent from other sites. SameSite cookies are the first defence, this is the second.
  api.use((req, res, next) => {
    const { origin, host } = req.headers;
    if (!['GET', 'HEAD'].includes(req.method) && origin && URL.parse(origin)?.host !== host) {
      throw new HttpError(403, 'This request came from another site.');
    }
    next();
  });
  api.use(express.json({ limit: '200kb' }));
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  api.get('/health', async (req, res) => { await pool.query('SELECT 1'); res.json({ ok: true }); });
  api.use('/auth', authRoutes(pool, limits));
  api.use(requireUser(pool), trackerRoutes(pool, limits, readPosting));
  api.use(() => { throw new HttpError(404, 'No such endpoint.'); });
  app.use('/api', api);

  if (existsSync(clientDir)) {
    app.use(express.static(clientDir));
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: clientDir }));
  }

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    const message = err instanceof HttpError ? err.message
      : err.type === 'entity.too.large' ? 'That is too much text.'
      : status < 500 ? 'The request could not be read.' : 'Something failed on the server. Try again.';
    res.status(status).json({ error: message });
  });
  return app;
}
