const express = require('express');
const { getPool, pingDb } = require('./db/pool');
const {
  createCorsMiddleware,
  createCsrfOriginMiddleware,
  securityHeaders,
  noStoreCache,
  notFoundHandler,
  errorHandler,
} = require('./middleware/security');
const { createAttachSession } = require('./middleware/auth');
const { createAuthRouter } = require('./routes/auth');
const { createReservationsRouter } = require('./routes/reservations');
const { createProfileRouter } = require('./routes/profile');
const { createRoomsRouter } = require('./routes/rooms');
const { createAdminRouter } = require('./routes/admin');

function resolveRuntimeConfig() {
  const rawTtl = Number(process.env.SESSION_TTL_HOURS);
  const ttlHours = Number.isInteger(rawTtl) && rawTtl >= 1 ? rawTtl : 24;
  const rawTrustProxy = process.env.TRUST_PROXY;
  const parsedTrustProxy =
    rawTrustProxy !== undefined && String(rawTrustProxy).trim() !== ''
      ? Number(rawTrustProxy)
      : 1;
  const trustProxy =
    Number.isInteger(parsedTrustProxy) && parsedTrustProxy >= 0
      ? parsedTrustProxy
      : 1;

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    session: {
      cookieName: process.env.SESSION_COOKIE_NAME || 'hotel_crm_sid',
      ttlHours,
    },
    publicOrigin: process.env.PUBLIC_ORIGIN || 'http://localhost:8080',
    hotelTimeZone: process.env.HOTEL_TIME_ZONE || 'Europe/Kyiv',
    demoMode: process.env.DEMO_MODE === 'true',
    trustProxy,
  };
}

function createApp({
  config = null,
  pool = null,
  getNow = () => new Date(),
  rateLimitOptions = {},
} = {}) {
  const app = express();

  const getConfig = () => config || resolveRuntimeConfig();
  const getDb = () => pool || getPool();

  app.disable('x-powered-by');
  const initialConfig = getConfig();
  const trustProxy =
    Number.isInteger(initialConfig.trustProxy) && initialConfig.trustProxy >= 0
      ? initialConfig.trustProxy
      : 1;
  app.set('trust proxy', trustProxy);
  app.use(securityHeaders);

  app.get(['/health/live', '/api/health/live'], (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get(['/health/ready', '/api/health/ready'], async (_req, res) => {
    try {
      if (pool) {
        await pool.query('SELECT 1');
      } else {
        await pingDb();
      }
      res.status(200).json({ status: 'ready' });
    } catch (error) {
      console.error('Database readiness check failed:', error.message);
      res.status(503).json({ status: 'not_ready' });
    }
  });

  app.use(createCorsMiddleware(getConfig));
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));

  app.use('/api', createCsrfOriginMiddleware(getConfig));

  app.get('/api/meta', noStoreCache, (_req, res) => {
    res.status(200).json({ demoMode: Boolean(getConfig().demoMode) });
  });

  app.use('/api', createAttachSession({ getDb, getConfig }));

  app.use(
    '/api/auth',
    createAuthRouter({ getDb, getConfig, rateLimitOptions })
  );
  app.use('/api', createReservationsRouter({ getDb, getConfig, getNow }));
  app.use('/api', createProfileRouter({ getDb }));
  app.use('/api', createRoomsRouter({ getDb, getConfig, getNow }));
  app.use('/api/admin', createAdminRouter({ getDb, getConfig, getNow }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const defaultApp = createApp();
defaultApp.createApp = createApp;

module.exports = defaultApp;
