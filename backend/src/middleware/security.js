const cors = require('cors');
const { AppError } = require('../utils/errors');

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function normalizeOrigin(origin) {
  const trimmed = String(origin || '').trim();
  if (!trimmed || trimmed === 'null') {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Non-URL origin string falls through to raw comparison.
  }

  return trimmed.replace(/\/+$/, '');
}

function parseAllowedOrigins(publicOrigin) {
  if (!publicOrigin) {
    return [];
  }

  return String(publicOrigin).split(',').map(normalizeOrigin).filter(Boolean);
}

function createCorsMiddleware(getConfig) {
  return cors((req, callback) => {
    const requestOrigin = req.headers.origin;
    if (!requestOrigin) {
      callback(null, { origin: false });
      return;
    }

    const allowedOrigins = parseAllowedOrigins(getConfig().publicOrigin);
    const normalizedRequestOrigin = normalizeOrigin(requestOrigin);

    if (allowedOrigins.includes(normalizedRequestOrigin)) {
      callback(null, {
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type'],
      });
      return;
    }

    callback(new AppError(403, 'CORS_ORIGIN_DENIED', 'Origin is not allowed.'));
  });
}

function createCsrfOriginMiddleware(getConfig) {
  return function csrfOriginGuard(req, _res, next) {
    if (!UNSAFE_METHODS.has(req.method)) {
      next();
      return;
    }

    const config = getConfig();
    const allowedOrigins = parseAllowedOrigins(config.publicOrigin);
    const originHeader = req.headers.origin;
    const refererHeader = req.headers.referer;
    const secFetchSite = req.headers['sec-fetch-site'];

    if (originHeader !== undefined) {
      if (!allowedOrigins.includes(normalizeOrigin(originHeader))) {
        next(
          new AppError(
            403,
            'CSRF_ORIGIN_DENIED',
            'Cross-origin state-changing request is not allowed.'
          )
        );
        return;
      }
      next();
      return;
    }

    if (refererHeader !== undefined) {
      let refererOrigin = '';
      try {
        refererOrigin = normalizeOrigin(new URL(refererHeader).origin);
      } catch {
        refererOrigin = '';
      }

      if (!refererOrigin || !allowedOrigins.includes(refererOrigin)) {
        next(
          new AppError(
            403,
            'CSRF_ORIGIN_DENIED',
            'Cross-origin state-changing request is not allowed.'
          )
        );
        return;
      }
      next();
      return;
    }

    if (secFetchSite === 'cross-site') {
      next(
        new AppError(
          403,
          'CSRF_ORIGIN_DENIED',
          'Cross-site state-changing request is not allowed.'
        )
      );
      return;
    }

    if (req.headers.cookie && config.nodeEnv === 'production') {
      next(
        new AppError(
          403,
          'CSRF_ORIGIN_REQUIRED',
          'Origin or Referer header is required for authenticated requests.'
        )
      );
      return;
    }

    next();
  };
}

function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
}

function noStoreCache(_req, res, next) {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  maxRequests = 20,
  keyPrefix = 'rl',
  maxEntries = 10000,
} = {}) {
  const buckets = new Map();

  function evictExpired(now) {
    if (buckets.size < 500) {
      return;
    }
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) {
        buckets.delete(key);
      }
    }
    while (buckets.size >= maxEntries) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      buckets.delete(oldestKey);
    }
  }

  function rateLimiter(req, res, next) {
    const now = Date.now();
    evictExpired(now);

    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${clientIp}`;
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    existing.count += 1;
    if (existing.count > maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSeconds));
      next(
        new AppError(
          429,
          'RATE_LIMIT_EXCEEDED',
          'Too many requests. Please try again later.'
        )
      );
      return;
    }

    next();
  }

  rateLimiter.reset = () => {
    buckets.clear();
  };

  return rateLimiter;
}

function createDemoModeGuard(getConfig) {
  return function requireNotDemoMode(_req, _res, next) {
    if (getConfig().demoMode) {
      next(
        new AppError(
          403,
          'DEMO_MODE_RESTRICTED',
          'This operation is disabled in demo mode.'
        )
      );
      return;
    }
    next();
  };
}

function notFoundHandler(_req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', 'Route not found.'));
}

function errorHandler(err, _req, res, _next) {
  if (res.headersSent) {
    return;
  }

  if (err instanceof AppError) {
    const payload = {
      error: {
        code: err.code,
        message: err.message,
      },
    };
    if (err.details !== undefined) {
      payload.error.details = err.details;
    }
    res.status(err.status).json(payload);
    return;
  }

  if (err && err.type === 'entity.parse.failed') {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Invalid JSON request body.',
      },
    });
    return;
  }

  if (err && err.type === 'entity.too.large') {
    res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload is too large.',
      },
    });
    return;
  }

  console.error('Unhandled server error:', err?.code || err?.name || 'Error');
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred.',
    },
  });
}

module.exports = {
  normalizeOrigin,
  parseAllowedOrigins,
  createCorsMiddleware,
  createCsrfOriginMiddleware,
  securityHeaders,
  noStoreCache,
  createRateLimiter,
  createDemoModeGuard,
  notFoundHandler,
  errorHandler,
};
