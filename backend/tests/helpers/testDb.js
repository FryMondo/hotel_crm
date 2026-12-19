const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const { createDbPool } = require('../../src/db/pool');

const SCHEMA_PATH = path.resolve(__dirname, '../../../db/schema.sql');
const REQUIRED_TABLES = [
  'users',
  'roles',
  'userinfo',
  'roominformation',
  'rooms',
  'roomreservation',
  'sessions',
];

function assertTestDatabaseName(dbName) {
  if (!dbName || typeof dbName !== 'string' || !dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to run integration tests against non-test database "${dbName}". DB_NAME must end with "_test".`
    );
  }
}

function getTestConfig(overrides = {}) {
  const dbName = process.env.DB_NAME || 'hotel_crm_test';
  assertTestDatabaseName(dbName);

  const baseConfig = {
    nodeEnv: 'test',
    port: 0,
    db: {
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 3307),
      name: dbName,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || 'test_root_password',
    },
    session: {
      cookieName: process.env.SESSION_COOKIE_NAME || 'hotel_crm_sid',
      ttlHours: Number(process.env.SESSION_TTL_HOURS || 24),
    },
    publicOrigin: process.env.PUBLIC_ORIGIN || 'http://localhost:8080',
    hotelTimeZone: process.env.HOTEL_TIME_ZONE || 'Europe/Kyiv',
    demoMode: false,
    trustProxy: 1,
  };

  return {
    ...baseConfig,
    ...overrides,
    db: { ...baseConfig.db, ...(overrides.db || {}) },
    session: { ...baseConfig.session, ...(overrides.session || {}) },
  };
}

async function hasRequiredSchema(pool) {
  try {
    for (const table of REQUIRED_TABLES) {
      await pool.query(`SELECT 1 FROM ${table} LIMIT 1`);
    }
    return true;
  } catch (error) {
    if (error && error.code === 'ER_NO_SUCH_TABLE') {
      return false;
    }
    throw error;
  }
}

async function createTestPool(configOverrides = {}) {
  const config = getTestConfig(configOverrides);
  const pool = createDbPool(config);
  try {
    const schemaReady = await hasRequiredSchema(pool);
    if (!schemaReady) {
      await ensureSchema(pool);
    }
    return { pool, config };
  } catch (error) {
    await pool.end();
    throw error;
  }
}

async function ensureSchema(pool) {
  const rawSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  const statements = rawSql
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const statement of statements) {
    await pool.query(statement);
  }
}

async function resetDatabase(pool, dbName) {
  assertTestDatabaseName(dbName);
  await pool.query('DELETE FROM sessions');
  await pool.query('DELETE FROM roomreservation');
  await pool.query('DELETE FROM userinfo');
  await pool.query('DELETE FROM roles');
  await pool.query('DELETE FROM users');
  await pool.query('DELETE FROM rooms');
  await pool.query('DELETE FROM roominformation');
}

async function seedUser(pool, { username, email, password, role = 'BASE' }) {
  const hash = await bcrypt.hash(password, 10);
  await pool.execute(
    'INSERT INTO users (username, email, password) VALUES (?, ?, ?)',
    [username, email.toLowerCase(), hash]
  );
  await pool.execute('INSERT INTO roles (username, role) VALUES (?, ?)', [
    username,
    role,
  ]);
}

async function seedRoom(
  pool,
  {
    roomNumber,
    numberOfRooms = 1,
    roomArea = 30,
    placesInRoom = 2,
    roomType = 'Стандарт',
    roomCost = 1500,
    description = 'Тестовий номер',
  }
) {
  const [infoResult] = await pool.execute(
    'INSERT INTO roominformation (placesInRoom, roomType, roomCost) VALUES (?, ?, ?)',
    [placesInRoom, roomType, roomCost]
  );
  await pool.execute(
    'INSERT INTO rooms (roomNumber, numberOfRooms, roomArea, description, roomInformationID) VALUES (?, ?, ?, ?, ?)',
    [roomNumber, numberOfRooms, roomArea, description, infoResult.insertId]
  );
}

function extractCookiePair(res, cookieName = 'hotel_crm_sid') {
  const setCookie = res.headers['set-cookie'];
  if (!Array.isArray(setCookie)) {
    return null;
  }

  for (const header of setCookie) {
    if (header.startsWith(`${cookieName}=`)) {
      return header.split(';')[0];
    }
  }
  return null;
}

module.exports = {
  assertTestDatabaseName,
  getTestConfig,
  createTestPool,
  ensureSchema,
  resetDatabase,
  seedUser,
  seedRoom,
  extractCookiePair,
};
