const request = require('supertest');
const { createApp } = require('../../src/app');
const {
  hashSessionToken,
  cleanupExpiredSessions,
} = require('../../src/services/sessionService');
const {
  assertTestDatabaseName,
  createTestPool,
  resetDatabase,
  seedUser,
  seedRoom,
  extractCookiePair,
} = require('../helpers/testDb');

describe('Authentication, Sessions, Security & RBAC Integration', () => {
  const fixedNow = () => new Date('2026-12-01T10:00:00.000Z');
  let pool;
  let config;
  let app;
  let demoApp;

  beforeAll(async () => {
    ({ pool, config } = await createTestPool());
    app = createApp({
      config: { ...config, demoMode: false },
      pool,
      getNow: fixedNow,
      rateLimitOptions: {
        login: { windowMs: 60_000, maxRequests: 500 },
        register: { windowMs: 60_000, maxRequests: 500 },
      },
    });
    demoApp = createApp({
      config: { ...config, demoMode: true },
      pool,
      getNow: fixedNow,
      rateLimitOptions: {
        login: { windowMs: 60_000, maxRequests: 500 },
        register: { windowMs: 60_000, maxRequests: 500 },
      },
    });
  });

  beforeEach(async () => {
    await resetDatabase(pool, config.db.name);
  });

  afterAll(async () => {
    if (pool) {
      await pool.end();
    }
  });

  async function loginAs(targetApp, email, password) {
    const res = await request(targetApp)
      .post('/api/auth/login')
      .send({ email, password });
    expect(res.status).toBe(200);
    const cookie = extractCookiePair(res, config.session.cookieName);
    expect(cookie).toBeTruthy();
    return { cookie, res };
  }

  describe('Registration, Login, Cookie Session, Logout & Expiry', () => {
    it('registers user, normalizes email, stores SHA-256 session hash, sets HttpOnly cookie, and supports /me and /logout', async () => {
      const registerRes = await request(app).post('/api/auth/register').send({
        username: 'alice_guest',
        email: '  Alice.Guest@Example.TEST  ',
        password: 'StrongPassword123!',
      });

      expect(registerRes.status).toBe(201);
      expect(registerRes.body).toEqual({
        user: {
          username: 'alice_guest',
          email: 'alice.guest@example.test',
          role: 'BASE',
        },
      });

      const setCookieHeaders = registerRes.headers['set-cookie'];
      expect(Array.isArray(setCookieHeaders)).toBe(true);
      const sessionHeader = setCookieHeaders.find((h) =>
        h.startsWith(`${config.session.cookieName}=`)
      );
      expect(sessionHeader).toBeDefined();
      expect(sessionHeader).toMatch(/HttpOnly/i);
      expect(sessionHeader).toMatch(/SameSite=Lax/i);

      const cookiePair = extractCookiePair(
        registerRes,
        config.session.cookieName
      );
      const rawToken = cookiePair.split('=')[1];
      expect(rawToken).toMatch(/^[0-9a-f]{64}$/);

      // Verify DB stores SHA-256 hash, NOT raw token
      const [sessionRows] = await pool.execute(
        'SELECT tokenHash, username FROM sessions WHERE username = ?',
        ['alice_guest']
      );
      expect(sessionRows).toHaveLength(1);
      expect(sessionRows[0].tokenHash).toBe(hashSessionToken(rawToken));
      expect(sessionRows[0].tokenHash).not.toBe(rawToken);

      // GET /api/auth/me returns user
      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Cookie', cookiePair);
      expect(meRes.status).toBe(200);
      expect(meRes.body).toEqual({
        user: {
          username: 'alice_guest',
          email: 'alice.guest@example.test',
          role: 'BASE',
        },
      });

      // Logout revokes session and clears cookie
      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', cookiePair);
      expect(logoutRes.status).toBe(204);

      // Reusing revoked cookie fails with 401
      const afterLogoutMe = await request(app)
        .get('/api/auth/me')
        .set('Cookie', cookiePair);
      expect(afterLogoutMe.status).toBe(401);
      expect(afterLogoutMe.body.error.code).toBe('UNAUTHORIZED');
    });

    it('rejects duplicate email (case-insensitive) and duplicate username with 409', async () => {
      await seedUser(pool, {
        username: 'existing_user',
        email: 'existing@example.test',
        password: 'Password123!',
      });

      const dupEmailRes = await request(app).post('/api/auth/register').send({
        username: 'brand_new_user',
        email: 'EXISTING@example.test',
        password: 'Password123!',
      });
      expect(dupEmailRes.status).toBe(409);
      expect(dupEmailRes.body.error.code).toBe('USER_ALREADY_EXISTS');

      const dupUserRes = await request(app).post('/api/auth/register').send({
        username: 'existing_user',
        email: 'brandnew@example.test',
        password: 'Password123!',
      });
      expect(dupUserRes.status).toBe(409);
      expect(dupUserRes.body.error.code).toBe('USER_ALREADY_EXISTS');
    });

    it('rejects passwords exceeding 72 UTF-8 bytes on registration (bcrypt safety)', async () => {
      const ascii73 = 'a'.repeat(73);
      const resAscii = await request(app).post('/api/auth/register').send({
        username: 'longpass_user',
        email: 'longpass@example.test',
        password: ascii73,
      });
      expect(resAscii.status).toBe(400);
      expect(resAscii.body.error.code).toBe('VALIDATION_ERROR');

      // 37 Cyrillic chars = 74 UTF-8 bytes (> 72 bytes even though .length === 37)
      const multibyte74 = 'а'.repeat(37);
      const resUtf8 = await request(app).post('/api/auth/register').send({
        username: 'utf8pass_user',
        email: 'utf8pass@example.test',
        password: multibyte74,
      });
      expect(resUtf8.status).toBe(400);
      expect(resUtf8.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns unified 401 on wrong email or wrong password and rotates session on login', async () => {
      await seedUser(pool, {
        username: 'bob',
        email: 'bob@example.test',
        password: 'CorrectPassword123!',
      });

      const wrongEmail = await request(app).post('/api/auth/login').send({
        email: 'nobody@example.test',
        password: 'CorrectPassword123!',
      });
      const wrongPass = await request(app).post('/api/auth/login').send({
        email: 'bob@example.test',
        password: 'WrongPassword123!',
      });

      expect(wrongEmail.status).toBe(401);
      expect(wrongPass.status).toBe(401);
      expect(wrongEmail.body).toEqual(wrongPass.body);
      expect(wrongEmail.body.error.code).toBe('INVALID_CREDENTIALS');

      // First login
      const { cookie: firstCookie } = await loginAs(
        app,
        'bob@example.test',
        'CorrectPassword123!'
      );

      // Second login presenting old cookie rotates session
      const rotateRes = await request(app)
        .post('/api/auth/login')
        .set('Cookie', firstCookie)
        .send({
          email: 'bob@example.test',
          password: 'CorrectPassword123!',
        });
      expect(rotateRes.status).toBe(200);
      const secondCookie = extractCookiePair(
        rotateRes,
        config.session.cookieName
      );
      expect(secondCookie).not.toBe(firstCookie);

      // Old cookie must be invalidated
      const oldMe = await request(app)
        .get('/api/auth/me')
        .set('Cookie', firstCookie);
      expect(oldMe.status).toBe(401);

      // New cookie works
      const newMe = await request(app)
        .get('/api/auth/me')
        .set('Cookie', secondCookie);
      expect(newMe.status).toBe(200);
    });

    it('reads live role from DB (not stale cached role) and rejects expired sessions', async () => {
      await seedUser(pool, {
        username: 'dynamic_user',
        email: 'dynamic@example.test',
        password: 'Password123!',
        role: 'BASE',
      });

      const { cookie } = await loginAs(
        app,
        'dynamic@example.test',
        'Password123!'
      );

      // Initially BASE -> 403 on admin endpoint
      const beforePromote = await request(app)
        .get('/api/admin/users')
        .set('Cookie', cookie);
      expect(beforePromote.status).toBe(403);

      // Promote directly in DB without re-logging in
      await pool.execute("UPDATE roles SET role = 'ADMIN' WHERE username = ?", [
        'dynamic_user',
      ]);

      const meAfterPromote = await request(app)
        .get('/api/auth/me')
        .set('Cookie', cookie);
      expect(meAfterPromote.status).toBe(200);
      expect(meAfterPromote.body.user.role).toBe('ADMIN');

      const adminAfterPromote = await request(app)
        .get('/api/admin/users')
        .set('Cookie', cookie);
      expect(adminAfterPromote.status).toBe(200);

      // Force session expiry in DB
      await pool.execute(
        'UPDATE sessions SET createdAt = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 2 HOUR), expiresAt = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 HOUR) WHERE username = ?',
        ['dynamic_user']
      );

      const expiredMe = await request(app)
        .get('/api/auth/me')
        .set('Cookie', cookie);
      expect(expiredMe.status).toBe(401);

      const cleaned = await cleanupExpiredSessions(pool);
      expect(cleaned).toBe(1);
    });

    it('throttles session lastActivityAt updates to a 5-minute window without breaking auth', async () => {
      await seedUser(pool, {
        username: 'throttle_user',
        email: 'throttle@example.test',
        password: 'Password123!',
        role: 'BASE',
      });

      const { cookie } = await loginAs(
        app,
        'throttle@example.test',
        'Password123!'
      );

      // Within 5-minute window: auth succeeds and lastActivityAt is not rewritten
      await pool.execute(
        'UPDATE sessions SET lastActivityAt = UTC_TIMESTAMP() - INTERVAL 2 MINUTE WHERE username = ?',
        ['throttle_user']
      );
      const recentMe = await request(app)
        .get('/api/auth/me')
        .set('Cookie', cookie);
      expect(recentMe.status).toBe(200);
      expect(recentMe.body.user.username).toBe('throttle_user');

      const [afterRecentRows] = await pool.execute(
        'SELECT TIMESTAMPDIFF(SECOND, lastActivityAt, UTC_TIMESTAMP()) AS ageSec FROM sessions WHERE username = ?',
        ['throttle_user']
      );
      expect(afterRecentRows[0].ageSec).toBeGreaterThanOrEqual(90);

      // Older than 5 minutes: auth succeeds and lastActivityAt is refreshed
      await pool.execute(
        'UPDATE sessions SET lastActivityAt = UTC_TIMESTAMP() - INTERVAL 10 MINUTE WHERE username = ?',
        ['throttle_user']
      );
      const staleMe = await request(app)
        .get('/api/auth/me')
        .set('Cookie', cookie);
      expect(staleMe.status).toBe(200);
      expect(staleMe.body.user.username).toBe('throttle_user');

      const [afterStaleRows] = await pool.execute(
        'SELECT TIMESTAMPDIFF(SECOND, lastActivityAt, UTC_TIMESTAMP()) AS ageSec FROM sessions WHERE username = ?',
        ['throttle_user']
      );
      expect(afterStaleRows[0].ageSec).toBeLessThan(30);
    });
  });

  describe('Security Middleware (CORS, CSRF Origin, Rate Limit, Error Format)', () => {
    it('enforces CORS allowlist with credentials and rejects disallowed Origin', async () => {
      const allowedRes = await request(app)
        .get('/api/rooms')
        .set('Origin', config.publicOrigin);
      expect(allowedRes.status).toBe(200);
      expect(allowedRes.headers['access-control-allow-origin']).toBe(
        config.publicOrigin
      );
      expect(allowedRes.headers['access-control-allow-credentials']).toBe(
        'true'
      );

      const blockedRes = await request(app)
        .get('/api/rooms')
        .set('Origin', 'https://evil.example');
      expect(blockedRes.status).toBe(403);
      expect(blockedRes.body.error.code).toBe('CORS_ORIGIN_DENIED');
    });

    it('blocks cross-origin state-changing requests via CSRF Origin/Referer check', async () => {
      await seedUser(pool, {
        username: 'csrf_user',
        email: 'csrf@example.test',
        password: 'Password123!',
      });
      const { cookie } = await loginAs(
        app,
        'csrf@example.test',
        'Password123!'
      );

      const badReferer = await request(app)
        .put('/api/me/profile')
        .set('Cookie', cookie)
        .set('Referer', 'https://attacker.example/form')
        .send({ firstName: 'Evil', surname: 'Actor', phone: '+380501112233' });
      expect(badReferer.status).toBe(403);
      expect(badReferer.body.error.code).toBe('CSRF_ORIGIN_DENIED');

      const goodOrigin = await request(app)
        .put('/api/me/profile')
        .set('Cookie', cookie)
        .set('Origin', config.publicOrigin)
        .send({ firstName: 'Safe', surname: 'User', phone: '+380501112233' });
      expect(goodOrigin.status).toBe(200);
    });

    it('rate limits /api/auth/login and /api/auth/register with 429', async () => {
      const strictApp = createApp({
        config,
        pool,
        getNow: fixedNow,
        rateLimitOptions: {
          login: { windowMs: 60_000, maxRequests: 2 },
          register: { windowMs: 60_000, maxRequests: 2 },
        },
      });

      const r1 = await request(strictApp)
        .post('/api/auth/login')
        .send({ email: 'a@b.test', password: 'wrong' });
      const r2 = await request(strictApp)
        .post('/api/auth/login')
        .send({ email: 'a@b.test', password: 'wrong' });
      const r3 = await request(strictApp)
        .post('/api/auth/login')
        .send({ email: 'a@b.test', password: 'wrong' });

      expect(r1.status).toBe(401);
      expect(r2.status).toBe(401);
      expect(r3.status).toBe(429);
      expect(r3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
      expect(r3.headers['retry-after']).toBeDefined();

      const reg1 = await request(strictApp).post('/api/auth/register').send({
        username: 'rl_user_1',
        email: 'rl1@example.test',
        password: 'Password123!',
      });
      const reg2 = await request(strictApp).post('/api/auth/register').send({
        username: 'rl_user_2',
        email: 'rl2@example.test',
        password: 'Password123!',
      });
      const reg3 = await request(strictApp).post('/api/auth/register').send({
        username: 'rl_user_3',
        email: 'rl3@example.test',
        password: 'Password123!',
      });

      expect(reg1.status).toBe(201);
      expect(reg2.status).toBe(201);
      expect(reg3.status).toBe(429);
      expect(reg3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
      expect(reg3.headers['retry-after']).toBeDefined();
    });

    it('enforces Secure cookies and CSRF_ORIGIN_REQUIRED in production, normalizes Origin casing, and honors first duplicate cookie', async () => {
      const prodApp = createApp({
        config: {
          ...config,
          nodeEnv: 'production',
          publicOrigin: 'https://hotel.example.com/',
        },
        pool,
        getNow: fixedNow,
        rateLimitOptions: {
          login: { windowMs: 60_000, maxRequests: 500 },
          register: { windowMs: 60_000, maxRequests: 500 },
        },
      });

      const regRes = await request(prodApp)
        .post('/api/auth/register')
        .set('Origin', 'HTTPS://HOTEL.EXAMPLE.COM:443')
        .send({
          username: 'prod_user',
          email: 'prod@example.test',
          password: 'Password123!',
        });
      expect(regRes.status).toBe(201);

      const sessionHeader = regRes.headers['set-cookie'].find((h) =>
        h.startsWith(`${config.session.cookieName}=`)
      );
      expect(sessionHeader).toMatch(/HttpOnly/i);
      expect(sessionHeader).toMatch(/Secure/i);
      expect(sessionHeader).toMatch(/SameSite=Lax/i);

      const cookiePair = extractCookiePair(regRes, config.session.cookieName);

      // Missing Origin/Referer on cookie-bearing mutation in production -> 403 CSRF_ORIGIN_REQUIRED
      const missingOrigin = await request(prodApp)
        .put('/api/me/profile')
        .set('Cookie', cookiePair)
        .send({ firstName: 'Prod', surname: 'User', phone: '+380501112233' });
      expect(missingOrigin.status).toBe(403);
      expect(missingOrigin.body.error.code).toBe('CSRF_ORIGIN_REQUIRED');

      // Duplicate cookie header honors the first cookie per RFC 6265
      const shadowMe = await request(prodApp)
        .get('/api/auth/me')
        .set('Cookie', `${cookiePair}; ${config.session.cookieName}=invalid`);
      expect(shadowMe.status).toBe(200);
      expect(shadowMe.body.user.username).toBe('prod_user');
    });

    it('returns sanitized JSON errors on malformed JSON without leaking internals', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{"email": broken');

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: {
          code: 'INVALID_JSON',
          message: 'Invalid JSON request body.',
        },
      });
      expect(JSON.stringify(res.body)).not.toMatch(/stack|syntaxerror/i);
    });

    it('enforces _test database safety guard and returns 200 on /health/ready', async () => {
      expect(() => assertTestDatabaseName('hotel_crm')).toThrow(/_test/);
      expect(() => assertTestDatabaseName('')).toThrow(/_test/);
      expect(() => assertTestDatabaseName('hotel_crm_test')).not.toThrow();

      const readyRes = await request(app).get('/health/ready');
      expect(readyRes.status).toBe(200);
      expect(readyRes.body).toEqual({ status: 'ready' });
    });
  });

  describe('Full RBAC Matrix, Profile Isolation & Room Admin Controls', () => {
    beforeEach(async () => {
      await seedUser(pool, {
        username: 'guest_one',
        email: 'guest1@example.test',
        password: 'Password123!',
        role: 'BASE',
      });
      await seedUser(pool, {
        username: 'guest_two',
        email: 'guest2@example.test',
        password: 'Password123!',
        role: 'BASE',
      });
      await seedUser(pool, {
        username: 'admin_one',
        email: 'admin1@example.test',
        password: 'Password123!',
        role: 'ADMIN',
      });
      await seedRoom(pool, {
        roomNumber: 101,
        placesInRoom: 3,
        roomType: 'Напівлюкс',
        roomCost: 2400,
      });
    });

    it('blocks unauthenticated guests with 401 on protected endpoints while keeping public room catalog clean', async () => {
      const publicRooms = await request(app).get('/api/rooms');
      expect(publicRooms.status).toBe(200);
      expect(publicRooms.body.rooms).toHaveLength(1);
      expect(publicRooms.body.rooms[0]).not.toHaveProperty('roomInformationID');
      expect(publicRooms.body.rooms[0]).not.toHaveProperty('ID');

      const protectedCalls = [
        request(app).get('/api/auth/me'),
        request(app).get('/api/me/profile'),
        request(app)
          .put('/api/me/profile')
          .send({ firstName: 'A', surname: 'B', phone: '+380501112233' }),
        request(app).get('/api/me/reservations'),
        request(app).post('/api/reservations').send({
          roomNumber: 101,
          startDate: '2026-12-05',
          endDate: '2026-12-07',
          numberOfPeople: 1,
        }),
        request(app).patch('/api/reservations/1').send({
          startDate: '2026-12-05',
          endDate: '2026-12-07',
          numberOfPeople: 1,
        }),
        request(app).post('/api/rooms').send({}),
        request(app).patch('/api/rooms/101').send({ roomCost: 2000 }),
        request(app).get('/api/admin/users'),
        request(app)
          .post('/api/admin/roles')
          .send({ username: 'guest_one', role: 'ADMIN' }),
        request(app)
          .delete('/api/admin/users')
          .send({ usernames: ['guest_one'] }),
        request(app)
          .delete('/api/admin/rooms')
          .send({ roomNumbers: [101] }),
      ];

      const responses = await Promise.all(protectedCalls);
      for (const res of responses) {
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe('UNAUTHORIZED');
      }
    });

    it('blocks BASE users with 403 on all admin and room-mutation endpoints and enforces profile ownership', async () => {
      const { cookie: guest1Cookie } = await loginAs(
        app,
        'guest1@example.test',
        'Password123!'
      );
      const { cookie: guest2Cookie } = await loginAs(
        app,
        'guest2@example.test',
        'Password123!'
      );

      // Profile upsert ignores forged username in payload
      const putProfile = await request(app)
        .put('/api/me/profile')
        .set('Cookie', guest1Cookie)
        .send({
          username: 'guest_two',
          firstName: 'Олена',
          surname: 'Коваленко',
          phone: '+38(050) 000-01-01',
        });
      expect(putProfile.status).toBe(200);
      expect(putProfile.body.profile).toEqual({
        firstName: 'Олена',
        surname: 'Коваленко',
        phone: '+38(050) 000-01-01',
      });

      const guest2Profile = await request(app)
        .get('/api/me/profile')
        .set('Cookie', guest2Cookie);
      expect(guest2Profile.status).toBe(200);
      expect(guest2Profile.body.profile).toEqual({
        firstName: null,
        surname: null,
        phone: null,
      });

      // All admin endpoints return 403 FORBIDDEN for BASE user
      const forbiddenCalls = [
        request(app).post('/api/rooms').set('Cookie', guest1Cookie).send({
          roomNumber: 202,
          numberOfRooms: 1,
          roomArea: 25,
          placesInRoom: 2,
          roomType: 'Стандарт',
          roomCost: 1500,
          description: 'Room 202',
        }),
        request(app)
          .patch('/api/rooms/101')
          .set('Cookie', guest1Cookie)
          .send({ roomCost: 1999 }),
        request(app).get('/api/admin/users').set('Cookie', guest1Cookie),
        request(app)
          .post('/api/admin/roles')
          .set('Cookie', guest1Cookie)
          .send({ username: 'guest_two', role: 'ADMIN' }),
        request(app)
          .delete('/api/admin/users')
          .set('Cookie', guest1Cookie)
          .send({ usernames: ['guest_two'] }),
        request(app)
          .delete('/api/admin/rooms')
          .set('Cookie', guest1Cookie)
          .send({ roomNumbers: [101] }),
      ];

      const responses = await Promise.all(forbiddenCalls);
      for (const res of responses) {
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('FORBIDDEN');
      }
    });

    it('allows ADMIN to list users without password hashes, create rooms, and prevents unsafe room capacity reduction', async () => {
      const { cookie: adminCookie } = await loginAs(
        app,
        'admin1@example.test',
        'Password123!'
      );

      const usersRes = await request(app)
        .get('/api/admin/users')
        .set('Cookie', adminCookie);
      expect(usersRes.status).toBe(200);
      expect(usersRes.body.users).toHaveLength(3);
      for (const u of usersRes.body.users) {
        expect(u).not.toHaveProperty('password');
      }

      const createRoomRes = await request(app)
        .post('/api/rooms')
        .set('Cookie', adminCookie)
        .send({
          roomNumber: 205,
          numberOfRooms: 2,
          roomArea: 45,
          placesInRoom: 4,
          roomType: 'Сімейний',
          roomCost: 3500,
          description: 'Просторий сімейний номер',
        });
      expect(createRoomRes.status).toBe(201);
      expect(createRoomRes.body.room.roomNumber).toBe(205);

      // Add an upcoming reservation with 3 guests for room 101 (capacity 3)
      await pool.execute(
        'INSERT INTO roomreservation (usernameID, roomNumberID, startDate, endDate, numberOfPeople) VALUES (?, ?, ?, ?, ?)',
        ['guest_one', 101, '2026-12-10', '2026-12-15', 3]
      );

      // Trying to reduce placesInRoom from 3 to 2 must fail with 409
      const reduceFail = await request(app)
        .patch('/api/rooms/101')
        .set('Cookie', adminCookie)
        .send({ placesInRoom: 2 });
      expect(reduceFail.status).toBe(409);
      expect(reduceFail.body.error.code).toBe('ROOM_CAPACITY_CONFLICT');

      // Updating cost without violating capacity succeeds
      const patchOk = await request(app)
        .patch('/api/rooms/101')
        .set('Cookie', adminCookie)
        .send({ roomCost: 2600 });
      expect(patchOk.status).toBe(200);
      expect(patchOk.body.room.roomCost).toBe(2600);
      expect(patchOk.body.room.placesInRoom).toBe(3);
    });
  });

  describe('DEMO_MODE=true Protection & DEMO_MODE=false Safeguards', () => {
    beforeEach(async () => {
      await seedUser(pool, {
        username: 'admin_main',
        email: 'admin@example.test',
        password: 'Password123!',
        role: 'ADMIN',
      });
      await seedUser(pool, {
        username: 'guest_target',
        email: 'target@example.test',
        password: 'Password123!',
        role: 'BASE',
      });
      await seedRoom(pool, {
        roomNumber: 301,
        placesInRoom: 2,
      });
      await seedRoom(pool, {
        roomNumber: 302,
        placesInRoom: 2,
      });
    });

    it('blocks role changes, user deletion, and room create/edit/delete with 403 DEMO_MODE_RESTRICTED, exposes /api/meta, and leaves DB untouched', async () => {
      const demoMeta = await request(demoApp).get('/api/meta');
      expect(demoMeta.status).toBe(200);
      expect(demoMeta.body).toEqual({ demoMode: true });
      expect(demoMeta.headers['cache-control']).toBe('no-store');

      const regularMeta = await request(app).get('/api/meta');
      expect(regularMeta.status).toBe(200);
      expect(regularMeta.body).toEqual({ demoMode: false });
      expect(regularMeta.headers['cache-control']).toBe('no-store');

      const { cookie: adminCookie } = await loginAs(
        demoApp,
        'admin@example.test',
        'Password123!'
      );

      const createRoomRes = await request(demoApp)
        .post('/api/rooms')
        .set('Cookie', adminCookie)
        .send({
          roomNumber: 399,
          numberOfRooms: 1,
          roomArea: 28,
          placesInRoom: 2,
          roomType: 'Стандарт',
          roomCost: 1900,
          description: 'Blocked demo room',
        });
      expect(createRoomRes.status).toBe(403);
      expect(createRoomRes.body.error.code).toBe('DEMO_MODE_RESTRICTED');

      const patchRoomRes = await request(demoApp)
        .patch('/api/rooms/301')
        .set('Cookie', adminCookie)
        .send({ roomCost: 9999 });
      expect(patchRoomRes.status).toBe(403);
      expect(patchRoomRes.body.error.code).toBe('DEMO_MODE_RESTRICTED');

      const roleRes = await request(demoApp)
        .post('/api/admin/roles')
        .set('Cookie', adminCookie)
        .send({ username: 'guest_target', role: 'ADMIN' });
      expect(roleRes.status).toBe(403);
      expect(roleRes.body.error.code).toBe('DEMO_MODE_RESTRICTED');

      const delUsersRes = await request(demoApp)
        .delete('/api/admin/users')
        .set('Cookie', adminCookie)
        .send({ usernames: ['guest_target'] });
      expect(delUsersRes.status).toBe(403);
      expect(delUsersRes.body.error.code).toBe('DEMO_MODE_RESTRICTED');

      const delRoomsRes = await request(demoApp)
        .delete('/api/admin/rooms')
        .set('Cookie', adminCookie)
        .send({ roomNumbers: [301] });
      expect(delRoomsRes.status).toBe(403);
      expect(delRoomsRes.body.error.code).toBe('DEMO_MODE_RESTRICTED');

      // Verify DB is completely unchanged
      const [rolesRows] = await pool.execute(
        'SELECT role FROM roles WHERE username = ?',
        ['guest_target']
      );
      expect(rolesRows).toEqual([{ role: 'BASE' }]);

      const [usersRows] = await pool.execute(
        'SELECT COUNT(*) AS cnt FROM users'
      );
      expect(usersRows[0].cnt).toBe(2);

      const [roomsRows] = await pool.execute(
        'SELECT COUNT(*) AS cnt FROM rooms'
      );
      expect(roomsRows[0].cnt).toBe(2);

      const [room301Info] = await pool.execute(
        `SELECT ri.roomCost
         FROM rooms r
         INNER JOIN roominformation ri ON r.roomInformationID = ri.ID
         WHERE r.roomNumber = ?`,
        [301]
      );
      expect(room301Info).toEqual([{ roomCost: 1500 }]);
    });

    it('enforces self-protection, last-admin protection, active-reservation room block, and clean FK deletion in DEMO_MODE=false', async () => {
      const { cookie: adminCookie } = await loginAs(
        app,
        'admin@example.test',
        'Password123!'
      );

      // Cannot change own role
      const selfRoleRes = await request(app)
        .post('/api/admin/roles')
        .set('Cookie', adminCookie)
        .send({ username: 'admin_main', role: 'BASE' });
      expect(selfRoleRes.status).toBe(409);
      expect(selfRoleRes.body.error.code).toBe('SELF_ROLE_CHANGE_FORBIDDEN');

      // Cannot delete self
      const selfDelRes = await request(app)
        .delete('/api/admin/users')
        .set('Cookie', adminCookie)
        .send({ usernames: ['admin_main'] });
      expect(selfDelRes.status).toBe(409);
      expect(selfDelRes.body.error.code).toBe('SELF_DELETE_FORBIDDEN');

      // Promote guest_target -> ADMIN succeeds
      const promoteRes = await request(app)
        .post('/api/admin/roles')
        .set('Cookie', adminCookie)
        .send({ username: 'guest_target', role: 'ADMIN' });
      expect(promoteRes.status).toBe(200);

      // Demote guest_target -> BASE succeeds (admin_main still remains ADMIN)
      const demoteRes = await request(app)
        .post('/api/admin/roles')
        .set('Cookie', adminCookie)
        .send({ username: 'guest_target', role: 'BASE' });
      expect(demoteRes.status).toBe(200);

      // Add future reservation on room 301 and past reservation on room 302
      await pool.execute(
        'INSERT INTO roomreservation (usernameID, roomNumberID, startDate, endDate, numberOfPeople) VALUES (?, ?, ?, ?, ?)',
        ['guest_target', 301, '2026-12-10', '2026-12-12', 2]
      );
      await pool.execute(
        'INSERT INTO roomreservation (usernameID, roomNumberID, startDate, endDate, numberOfPeople) VALUES (?, ?, ?, ?, ?)',
        ['guest_target', 302, '2026-11-10', '2026-11-12', 1]
      );

      // Deleting room 301 (future reservation) must fail with 409
      const delActiveRoomRes = await request(app)
        .delete('/api/admin/rooms')
        .set('Cookie', adminCookie)
        .send({ roomNumbers: [301] });
      expect(delActiveRoomRes.status).toBe(409);
      expect(delActiveRoomRes.body.error.code).toBe(
        'ROOM_HAS_ACTIVE_RESERVATIONS'
      );

      // Deleting room 302 (only past reservation) must succeed with clean FK order
      const delPastRoomRes = await request(app)
        .delete('/api/admin/rooms')
        .set('Cookie', adminCookie)
        .send({ roomNumbers: [302] });
      expect(delPastRoomRes.status).toBe(200);
      expect(delPastRoomRes.body.deletedRoomNumbers).toEqual([302]);

      const [remainingInfo] = await pool.execute(
        'SELECT COUNT(*) AS cnt FROM roominformation'
      );
      expect(remainingInfo[0].cnt).toBe(1);

      // Deleting guest_target deletes child reservations/userinfo/roles/users cleanly
      await pool.execute(
        'INSERT INTO userinfo (username, firstName, surname, phone) VALUES (?, ?, ?, ?)',
        ['guest_target', 'Test', 'User', '+380501112233']
      );

      const delUserRes = await request(app)
        .delete('/api/admin/users')
        .set('Cookie', adminCookie)
        .send({ usernames: ['guest_target'] });
      expect(delUserRes.status).toBe(200);
      expect(delUserRes.body.deletedUsernames).toEqual(['guest_target']);

      const [userCheck] = await pool.execute(
        'SELECT username FROM users WHERE username = ?',
        ['guest_target']
      );
      expect(userCheck).toHaveLength(0);
    });

    it('handles concurrent registrations, concurrent room creations, case-insensitive self-protection, and concurrent admin demotions without deadlocks', async () => {
      // 1. Concurrent distinct registrations must all return 201 (no gap-lock deadlock)
      const distinctRegs = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          request(app)
            .post('/api/auth/register')
            .send({
              username: `conc_user_${i}`,
              email: `conc_user_${i}@example.test`,
              password: 'Password123!',
            })
        )
      );
      expect(distinctRegs.map((r) => r.status)).toEqual([
        201, 201, 201, 201, 201, 201,
      ]);

      // 2. Concurrent identical registrations: exactly one 201 and rest 409
      const dupRegs = await Promise.all(
        Array.from({ length: 4 }, () =>
          request(app).post('/api/auth/register').send({
            username: 'same_user_race',
            email: 'same_user_race@example.test',
            password: 'Password123!',
          })
        )
      );
      expect(dupRegs.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        201, 409, 409, 409,
      ]);

      // 3. Concurrent distinct room creations must all return 201 (no gap-lock deadlock)
      const { cookie: adminCookie } = await loginAs(
        app,
        'admin@example.test',
        'Password123!'
      );
      const distinctRooms = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          request(app)
            .post('/api/rooms')
            .set('Cookie', adminCookie)
            .send({
              roomNumber: 500 + i,
              numberOfRooms: 1,
              roomArea: 30,
              placesInRoom: 2,
              roomType: 'Стандарт',
              roomCost: 1800,
              description: `Concurrent room ${500 + i}`,
            })
        )
      );
      expect(distinctRooms.map((r) => r.status)).toEqual([
        201, 201, 201, 201, 201, 201,
      ]);

      // 4. Concurrent duplicate room creations: 1x 201, 3x 409, no orphaned roominformation rows
      const dupRooms = await Promise.all(
        Array.from({ length: 4 }, () =>
          request(app).post('/api/rooms').set('Cookie', adminCookie).send({
            roomNumber: 600,
            numberOfRooms: 1,
            roomArea: 30,
            placesInRoom: 2,
            roomType: 'Стандарт',
            roomCost: 1800,
            description: 'Duplicate race room',
          })
        )
      );
      expect(dupRooms.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        201, 409, 409, 409,
      ]);
      const [orphanInfo] = await pool.execute(
        `SELECT ri.ID
         FROM roominformation ri
         LEFT JOIN rooms r ON r.roomInformationID = ri.ID
         WHERE r.roomNumber IS NULL`
      );
      expect(orphanInfo).toHaveLength(0);

      // 5. Case-insensitive self-protection under utf8mb4_unicode_ci
      const caseSelfRole = await request(app)
        .post('/api/admin/roles')
        .set('Cookie', adminCookie)
        .send({ username: 'ADMIN_MAIN', role: 'BASE' });
      expect(caseSelfRole.status).toBe(409);
      expect(caseSelfRole.body.error.code).toBe('SELF_ROLE_CHANGE_FORBIDDEN');

      const caseSelfDel = await request(app)
        .delete('/api/admin/users')
        .set('Cookie', adminCookie)
        .send({ usernames: ['ADMIN_MAIN'] });
      expect(caseSelfDel.status).toBe(409);
      expect(caseSelfDel.body.error.code).toBe('SELF_DELETE_FORBIDDEN');

      // 6. Two-admin concurrent mutual demotion preserves at least one ADMIN
      await seedUser(pool, {
        username: 'admin_second',
        email: 'admin2@example.test',
        password: 'Password123!',
        role: 'ADMIN',
      });
      const { cookie: admin2Cookie } = await loginAs(
        app,
        'admin2@example.test',
        'Password123!'
      );

      const [demote1, demote2] = await Promise.all([
        request(app)
          .post('/api/admin/roles')
          .set('Cookie', adminCookie)
          .send({ username: 'admin_second', role: 'BASE' }),
        request(app)
          .post('/api/admin/roles')
          .set('Cookie', admin2Cookie)
          .send({ username: 'admin_main', role: 'BASE' }),
      ]);
      const demoteStatuses = [demote1.status, demote2.status].sort(
        (a, b) => a - b
      );
      expect(demoteStatuses).toEqual([200, 403]);

      const [remainingAdmins] = await pool.execute(
        "SELECT username FROM roles WHERE role = 'ADMIN'"
      );
      expect(remainingAdmins).toHaveLength(1);
    });
  });
});
