const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const REQUIRED_ENV_VARS = ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];

function parsePositiveInt(
  value,
  fallback,
  name,
  max = Number.MAX_SAFE_INTEGER
) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw new Error(
      `Invalid environment variable ${name}: expected integer between 1 and ${max}`
    );
  }

  return parsed;
}

function parseNonNegativeInt(
  value,
  fallback,
  name,
  max = Number.MAX_SAFE_INTEGER
) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > max) {
    throw new Error(
      `Invalid environment variable ${name}: expected integer between 0 and ${max}`
    );
  }

  return parsed;
}

function validateEnv(rawEnv = process.env) {
  const missing = REQUIRED_ENV_VARS.filter((key) => {
    const val = rawEnv[key];
    return val === undefined || val === null || String(val).trim().length === 0;
  });

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. Copy .env.example to .env and configure them.`
    );
  }

  return {
    nodeEnv: rawEnv.NODE_ENV || 'development',
    port: parsePositiveInt(rawEnv.PORT, 3000, 'PORT', 65535),
    db: {
      host: String(rawEnv.DB_HOST).trim(),
      port: parsePositiveInt(rawEnv.DB_PORT, 3306, 'DB_PORT', 65535),
      name: String(rawEnv.DB_NAME).trim(),
      user: String(rawEnv.DB_USER).trim(),
      password: String(rawEnv.DB_PASSWORD),
    },
    session: {
      cookieName: rawEnv.SESSION_COOKIE_NAME || 'hotel_crm_sid',
      ttlHours: parsePositiveInt(
        rawEnv.SESSION_TTL_HOURS,
        24,
        'SESSION_TTL_HOURS'
      ),
    },
    publicOrigin: rawEnv.PUBLIC_ORIGIN || 'http://localhost:8080',
    hotelTimeZone: rawEnv.HOTEL_TIME_ZONE || 'Europe/Kyiv',
    demoMode: rawEnv.DEMO_MODE === 'true',
    trustProxy: parseNonNegativeInt(rawEnv.TRUST_PROXY, 1, 'TRUST_PROXY'),
  };
}

function loadEnv({ loadDotenv = true, env = process.env } = {}) {
  if (loadDotenv) {
    const candidatePaths = [
      path.resolve(__dirname, '../../../.env'),
      path.resolve(__dirname, '../../.env'),
    ];

    for (const envPath of candidatePaths) {
      if (fs.existsSync(envPath)) {
        dotenv.config({ path: envPath });
      }
    }
  }

  return validateEnv(env);
}

module.exports = {
  REQUIRED_ENV_VARS,
  validateEnv,
  loadEnv,
};
