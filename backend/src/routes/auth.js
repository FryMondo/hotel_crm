const express = require('express');
const bcrypt = require('bcrypt');
const { AppError } = require('../utils/errors');
const {
  createSession,
  revokeSession,
  maybeCleanupExpiredSessions,
} = require('../services/sessionService');
const { requireAuth, getSessionCookieOptions } = require('../middleware/auth');
const { createRateLimiter, noStoreCache } = require('../middleware/security');

const BCRYPT_SALT_ROUNDS = 10;
const MAX_BCRYPT_BYTES = 72;
const MIN_PASSWORD_LENGTH = 8;
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Precomputed valid bcrypt hash used for constant-time comparison when user does not exist.
const DUMMY_PASSWORD_HASH =
  '$2b$10$CwTycUXWue0Thq9StjUM0uJ8l4n/sG/K6V9m9M9t9W5b5y7G5w2Ke';

function validateRegistrationInput(body) {
  const { username, email, password } = body || {};

  if (typeof username !== 'string' || !USERNAME_RE.test(username.trim())) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Username must be 3-64 characters and contain only letters, digits, ".", "_" or "-".',
      { field: 'username' }
    );
  }

  if (typeof email !== 'string') {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Valid email address is required.',
      { field: 'email' }
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (
    normalizedEmail.length === 0 ||
    normalizedEmail.length > 255 ||
    !EMAIL_RE.test(normalizedEmail)
  ) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Valid email address is required.',
      { field: 'email' }
    );
  }

  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
      { field: 'password' }
    );
  }

  if (Buffer.byteLength(password, 'utf8') > MAX_BCRYPT_BYTES) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Password must not exceed ${MAX_BCRYPT_BYTES} bytes.`,
      { field: 'password' }
    );
  }

  return {
    username: username.trim(),
    email: normalizedEmail,
    password,
  };
}

function validateLoginInput(body) {
  const { email, password } = body || {};

  if (typeof email !== 'string' || email.trim().length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Email is required.', {
      field: 'email',
    });
  }

  if (typeof password !== 'string' || password.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Password is required.', {
      field: 'password',
    });
  }

  return {
    email: email.trim().toLowerCase(),
    password,
  };
}

function createAuthRouter({ getDb, getConfig, rateLimitOptions = {} }) {
  const router = express.Router();

  const loginLimiter = createRateLimiter({
    windowMs: rateLimitOptions.login?.windowMs ?? 15 * 60 * 1000,
    maxRequests: rateLimitOptions.login?.maxRequests ?? 20,
    keyPrefix: 'auth-login',
  });

  const registerLimiter = createRateLimiter({
    windowMs: rateLimitOptions.register?.windowMs ?? 15 * 60 * 1000,
    maxRequests: rateLimitOptions.register?.maxRequests ?? 10,
    keyPrefix: 'auth-register',
  });

  router.use(noStoreCache);

  router.post('/register', registerLimiter, async (req, res, next) => {
    try {
      const { username, email, password } = validateRegistrationInput(req.body);
      const config = getConfig();
      const db = getDb();

      const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

      const connection = await db.getConnection();
      let sessionToken;
      try {
        await connection.beginTransaction();

        await connection.execute(
          'INSERT INTO users (username, email, password) VALUES (?, ?, ?)',
          [username, email, passwordHash]
        );

        await connection.execute(
          "INSERT INTO roles (username, role) VALUES (?, 'BASE')",
          [username]
        );

        if (req.sessionToken) {
          await revokeSession(connection, req.sessionToken);
        }

        const created = await createSession(
          connection,
          username,
          config.session.ttlHours
        );
        sessionToken = created.token;

        await connection.commit();
      } catch (error) {
        await connection.rollback();
        if (error && error.code === 'ER_DUP_ENTRY') {
          throw new AppError(
            409,
            'USER_ALREADY_EXISTS',
            'Username or email is already registered.'
          );
        }
        throw error;
      } finally {
        connection.release();
      }

      await maybeCleanupExpiredSessions(db);

      res.cookie(
        config.session.cookieName,
        sessionToken,
        getSessionCookieOptions(req, config)
      );

      res.status(201).json({
        user: {
          username,
          email,
          role: 'BASE',
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/login', loginLimiter, async (req, res, next) => {
    try {
      const { email, password } = validateLoginInput(req.body);
      const config = getConfig();
      const db = getDb();

      const [rows] = await db.execute(
        `SELECT u.username, u.email, u.password, r.role
         FROM users u
         INNER JOIN roles r ON r.username = u.username
         WHERE u.email = ?
         LIMIT 1`,
        [email]
      );

      const user = rows[0] || null;
      const passwordWithinLimit =
        Buffer.byteLength(password, 'utf8') <= MAX_BCRYPT_BYTES;

      const hashToCheck = user ? user.password : DUMMY_PASSWORD_HASH;
      const passwordMatches = passwordWithinLimit
        ? await bcrypt.compare(password, hashToCheck)
        : false;

      if (!user || !passwordMatches) {
        throw new AppError(
          401,
          'INVALID_CREDENTIALS',
          'Invalid email or password.'
        );
      }

      const connection = await db.getConnection();
      let sessionToken;
      try {
        await connection.beginTransaction();

        if (req.sessionToken) {
          await revokeSession(connection, req.sessionToken);
        }

        const created = await createSession(
          connection,
          user.username,
          config.session.ttlHours
        );
        sessionToken = created.token;

        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }

      await maybeCleanupExpiredSessions(db);

      res.cookie(
        config.session.cookieName,
        sessionToken,
        getSessionCookieOptions(req, config)
      );

      res.status(200).json({
        user: {
          username: user.username,
          email: user.email,
          role: user.role,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.status(200).json({
      user: {
        username: req.auth.username,
        email: req.auth.email,
        role: req.auth.role,
      },
    });
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const config = getConfig();
      const db = getDb();

      if (req.sessionToken) {
        await revokeSession(db, req.sessionToken);
      }

      await maybeCleanupExpiredSessions(db);

      res.clearCookie(
        config.session.cookieName,
        getSessionCookieOptions(req, config, { includeMaxAge: false })
      );

      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = {
  createAuthRouter,
  validateRegistrationInput,
};
