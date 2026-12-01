const mysql = require('mysql2/promise');
const { loadEnv } = require('../config/env');

let pool = null;

function createDbPool(config) {
  return mysql.createPool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.name,
    dateStrings: ['DATE'],
    allowPublicKeyRetrieval: config.db.allowPublicKeyRetrieval ?? true,
    waitForConnections: true,
    connectionLimit: 10,
    maxIdle: 10,
    idleTimeout: 60000,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  });
}

function getPool() {
  if (!pool) {
    const config = loadEnv();
    pool = createDbPool(config);
  }
  return pool;
}

async function pingDb() {
  await getPool().query('SELECT 1');
}

async function closePool() {
  if (pool) {
    const activePool = pool;
    pool = null;
    await activePool.end();
  }
}

module.exports = {
  createDbPool,
  getPool,
  pingDb,
  closePool,
};
