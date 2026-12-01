const { AppError } = require('../utils/errors');
const { findActiveSession } = require('../services/sessionService');
const { parseAllowedOrigins } = require('./security');

function parseCookies(cookieHeader) {
  const cookies = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return cookies;
  }

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }

    const key = pair.slice(0, eqIndex).trim();
    if (!key || cookies[key] !== undefined) {
      continue;
    }

    let value = pair.slice(eqIndex + 1).trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }

    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }

  return cookies;
}

function getSessionCookieOptions(req, config, { includeMaxAge = true } = {}) {
  const allowedOrigins = parseAllowedOrigins(config.publicOrigin);
  const allOriginsHttps =
    allowedOrigins.length > 0 &&
    allowedOrigins.every((origin) => origin.startsWith('https://'));
  const isSecure =
    config.nodeEnv === 'production' || allOriginsHttps || Boolean(req.secure);

  const options = {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isSecure,
  };

  if (includeMaxAge) {
    options.maxAge = config.session.ttlHours * 60 * 60 * 1000;
  }

  return options;
}

function createAttachSession({ getDb, getConfig }) {
  return async function attachSession(req, _res, next) {
    req.auth = null;
    req.sessionToken = null;

    const config = getConfig();
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[config.session.cookieName];

    if (!rawToken) {
      next();
      return;
    }

    req.sessionToken = rawToken;

    try {
      const session = await findActiveSession(getDb(), rawToken);
      if (session) {
        req.auth = {
          username: session.username,
          email: session.email,
          role: session.role,
        };
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

function requireAuth(req, _res, next) {
  if (!req.auth) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
    return;
  }
  next();
}

function requireAdmin(req, _res, next) {
  if (!req.auth) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
    return;
  }

  if (req.auth.role !== 'ADMIN') {
    next(new AppError(403, 'FORBIDDEN', 'Administrator access is required.'));
    return;
  }

  next();
}

module.exports = {
  parseCookies,
  getSessionCookieOptions,
  createAttachSession,
  requireAuth,
  requireAdmin,
};
