const crypto = require('crypto');

const TOKEN_BYTES = 32;
const TOKEN_HEX_RE = /^[0-9a-f]{64}$/i;
const DEFAULT_CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

let lastCleanupAt = 0;

function generateSessionToken() {
  return crypto.randomBytes(TOKEN_BYTES).toString('hex');
}

function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function isValidTokenFormat(rawToken) {
  return typeof rawToken === 'string' && TOKEN_HEX_RE.test(rawToken);
}

async function createSession(db, username, ttlHours = 24) {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const ttlSeconds = Math.max(1, Math.floor(Number(ttlHours) * 3600));

  await db.execute(
    `INSERT INTO sessions (tokenHash, username, createdAt, lastActivityAt, expiresAt)
     VALUES (?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))`,
    [tokenHash, username, ttlSeconds]
  );

  return { token, tokenHash };
}

async function findActiveSession(db, rawToken) {
  if (!isValidTokenFormat(rawToken)) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const [rows] = await db.execute(
    `SELECT
       s.tokenHash,
       s.username,
       s.createdAt,
       s.lastActivityAt,
       s.expiresAt,
       u.email,
       r.role
     FROM sessions s
     INNER JOIN users u ON u.username = s.username
     INNER JOIN roles r ON r.username = s.username
     WHERE s.tokenHash = ?
       AND s.expiresAt > UTC_TIMESTAMP()
     LIMIT 1`,
    [tokenHash]
  );

  if (rows.length === 0) {
    return null;
  }

  const session = rows[0];

  await db.execute(
    `UPDATE sessions
     SET lastActivityAt = UTC_TIMESTAMP()
     WHERE tokenHash = ?
       AND (lastActivityAt IS NULL OR lastActivityAt < UTC_TIMESTAMP() - INTERVAL 5 MINUTE)`,
    [tokenHash]
  );

  return {
    tokenHash: session.tokenHash,
    username: session.username,
    email: session.email,
    role: session.role,
    createdAt: session.createdAt,
    lastActivityAt: session.lastActivityAt,
    expiresAt: session.expiresAt,
  };
}

async function revokeSession(db, rawToken) {
  if (!isValidTokenFormat(rawToken)) {
    return false;
  }

  const tokenHash = hashSessionToken(rawToken);
  const [result] = await db.execute(
    'DELETE FROM sessions WHERE tokenHash = ?',
    [tokenHash]
  );

  return result.affectedRows > 0;
}

async function cleanupExpiredSessions(db) {
  const [result] = await db.execute(
    'DELETE FROM sessions WHERE expiresAt <= UTC_TIMESTAMP()'
  );
  lastCleanupAt = Date.now();
  return result.affectedRows;
}

async function maybeCleanupExpiredSessions(
  db,
  minIntervalMs = DEFAULT_CLEANUP_INTERVAL_MS
) {
  const now = Date.now();
  if (now - lastCleanupAt < minIntervalMs) {
    return 0;
  }

  lastCleanupAt = now;
  try {
    return await cleanupExpiredSessions(db);
  } catch (error) {
    console.error('Expired session cleanup failed:', error.message);
    return 0;
  }
}

module.exports = {
  generateSessionToken,
  hashSessionToken,
  isValidTokenFormat,
  createSession,
  findActiveSession,
  revokeSession,
  cleanupExpiredSessions,
  maybeCleanupExpiredSessions,
};
