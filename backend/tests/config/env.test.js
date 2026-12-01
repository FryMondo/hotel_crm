const { validateEnv } = require('../../src/config/env');

describe('validateEnv', () => {
  const validEnv = {
    DB_HOST: 'localhost',
    DB_NAME: 'hotel_crm',
    DB_USER: 'hotel_crm_user',
    DB_PASSWORD: 'secret_password',
  };

  it('throws fail-fast error when DB_PASSWORD is missing', () => {
    const envWithoutPassword = {
      DB_HOST: 'localhost',
      DB_NAME: 'hotel_crm',
      DB_USER: 'hotel_crm_user',
    };

    expect(() => validateEnv(envWithoutPassword)).toThrow(/DB_PASSWORD/);
  });

  it('throws fail-fast error when all required DB variables are missing', () => {
    expect(() => validateEnv({})).toThrow(
      /DB_HOST.*DB_NAME.*DB_USER.*DB_PASSWORD/
    );
  });

  it('returns normalized config with defaults when required variables exist', () => {
    const config = validateEnv(validEnv);

    expect(config).toEqual({
      nodeEnv: 'development',
      port: 3000,
      db: {
        host: 'localhost',
        port: 3306,
        name: 'hotel_crm',
        user: 'hotel_crm_user',
        password: 'secret_password',
      },
      session: {
        cookieName: 'hotel_crm_sid',
        ttlHours: 24,
      },
      publicOrigin: 'http://localhost:8080',
      hotelTimeZone: 'Europe/Kyiv',
      demoMode: false,
    });
  });

  it('throws when PORT is not a valid port number', () => {
    expect(() => validateEnv({ ...validEnv, PORT: 'not-a-port' })).toThrow(
      /PORT/
    );
  });
});
