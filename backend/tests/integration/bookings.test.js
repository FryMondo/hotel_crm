const request = require('supertest');
const { createApp } = require('../../src/app');
const {
  createTestPool,
  resetDatabase,
  seedUser,
  seedRoom,
  extractCookiePair,
} = require('../helpers/testDb');

describe('Bookings, Availability, Ownership & Concurrency Integration', () => {
  // Fixed clock: 2026-12-01 in Europe/Kyiv
  const fixedNow = () => new Date('2026-12-01T10:00:00.000Z');
  let pool;
  let config;
  let app;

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
  });

  beforeEach(async () => {
    await resetDatabase(pool, config.db.name);
    await seedUser(pool, {
      username: 'guest_a',
      email: 'guesta@example.test',
      password: 'Password123!',
      role: 'BASE',
    });
    await seedUser(pool, {
      username: 'guest_b',
      email: 'guestb@example.test',
      password: 'Password123!',
      role: 'BASE',
    });
    await seedUser(pool, {
      username: 'admin_u',
      email: 'admin@example.test',
      password: 'Password123!',
      role: 'ADMIN',
    });

    await seedRoom(pool, {
      roomNumber: 101,
      placesInRoom: 2,
      roomType: 'Стандарт',
      roomCost: 1500,
    });
    await seedRoom(pool, {
      roomNumber: 102,
      placesInRoom: 4,
      roomType: 'Сімейний',
      roomCost: 3200,
    });
  });

  afterAll(async () => {
    if (pool) {
      await pool.end();
    }
  });

  async function loginAs(email, password = 'Password123!') {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password });
    expect(res.status).toBe(200);
    return extractCookiePair(res, config.session.cookieName);
  }

  describe('Interval overlap logic and availability consistency', () => {
    it('enforces all half-open [startDate, endDate) overlap cases consistently across GET /api/rooms/available and POST /api/reservations', async () => {
      const cookieA = await loginAs('guesta@example.test');
      const cookieB = await loginAs('guestb@example.test');

      // Seed base booking on room 101: [2026-12-10, 2026-12-20)
      const baseRes = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieA)
        .send({
          roomNumber: 101,
          startDate: '2026-12-10',
          endDate: '2026-12-20',
          numberOfPeople: 2,
        });
      expect(baseRes.status).toBe(201);
      expect(baseRes.body.reservation.id).toBeGreaterThan(0);

      // Overlapping cases against [10, 20): room 101 must be absent from available & return 409 on POST
      const overlappingIntervals = [
        ['2026-12-12', '2026-12-15'], // inner subset
        ['2026-12-09', '2026-12-21'], // full encompassing
        ['2026-12-10', '2026-12-20'], // exact match
        ['2026-12-08', '2026-12-12'], // left partial overlap
        ['2026-12-18', '2026-12-22'], // right partial overlap
      ];

      for (const [startDate, endDate] of overlappingIntervals) {
        const availRes = await request(app).get('/api/rooms/available').query({
          startDate,
          endDate,
          guests: 2,
        });
        expect(availRes.status).toBe(200);
        const roomNumbers = availRes.body.rooms.map((r) => r.roomNumber);
        expect(roomNumbers).not.toContain(101);
        expect(roomNumbers).toContain(102);

        const bookRes = await request(app)
          .post('/api/reservations')
          .set('Cookie', cookieB)
          .send({
            roomNumber: 101,
            startDate,
            endDate,
            numberOfPeople: 1,
          });
        expect(bookRes.status).toBe(409);
        expect(bookRes.body.error.code).toBe('RESERVATION_CONFLICT');
      }

      // Gap/disjoint interval [21, 24): available & 201
      const availGap = await request(app).get('/api/rooms/available').query({
        startDate: '2026-12-21',
        endDate: '2026-12-24',
        guests: 2,
      });
      expect(availGap.status).toBe(200);
      expect(availGap.body.rooms.map((r) => r.roomNumber)).toContain(101);

      const gapBook = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieB)
        .send({
          roomNumber: 101,
          startDate: '2026-12-21',
          endDate: '2026-12-24',
          numberOfPeople: 1,
        });
      expect(gapBook.status).toBe(201);

      // Adjacent before [07, 10): available & 201
      const availBefore = await request(app).get('/api/rooms/available').query({
        startDate: '2026-12-07',
        endDate: '2026-12-10',
        guests: 2,
      });
      expect(availBefore.status).toBe(200);
      expect(availBefore.body.rooms.map((r) => r.roomNumber)).toContain(101);

      const beforeBook = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieB)
        .send({
          roomNumber: 101,
          startDate: '2026-12-07',
          endDate: '2026-12-10',
          numberOfPeople: 2,
        });
      expect(beforeBook.status).toBe(201);

      // Adjacent after [20, 21) fits exactly between [10, 20) and [21, 24)!
      const availExactSlot = await request(app)
        .get('/api/rooms/available')
        .query({
          startDate: '2026-12-20',
          endDate: '2026-12-21',
          guests: 1,
        });
      expect(availExactSlot.status).toBe(200);
      expect(availExactSlot.body.rooms.map((r) => r.roomNumber)).toContain(101);

      const exactSlotBook = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieA)
        .send({
          roomNumber: 101,
          startDate: '2026-12-20',
          endDate: '2026-12-21',
          numberOfPeople: 1,
        });
      expect(exactSlotBook.status).toBe(201);

      // Adjacent after [24, 27) right after [21, 24): available & 201
      const afterBook = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieA)
        .send({
          roomNumber: 101,
          startDate: '2026-12-24',
          endDate: '2026-12-27',
          numberOfPeople: 2,
        });
      expect(afterBook.status).toBe(201);
    });

    it('checks adjacent [20, 23) directly after [10, 20) as 201 and enforces capacity & 404 on unknown room', async () => {
      const cookieA = await loginAs('guesta@example.test');

      const first = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieA)
        .send({
          roomNumber: 101,
          startDate: '2026-12-10',
          endDate: '2026-12-20',
          numberOfPeople: 2,
        });
      expect(first.status).toBe(201);

      const adjacent = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieA)
        .send({
          roomNumber: 101,
          startDate: '2026-12-20',
          endDate: '2026-12-23',
          numberOfPeople: 2,
        });
      expect(adjacent.status).toBe(201);

      // Capacity exceeded (room 101 has 2 places, asking for 3)
      const overCap = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieA)
        .send({
          roomNumber: 101,
          startDate: '2026-12-25',
          endDate: '2026-12-27',
          numberOfPeople: 3,
        });
      expect(overCap.status).toBe(400);
      expect(overCap.body.error.code).toBe('CAPACITY_EXCEEDED');

      // Non-existent room
      const missingRoom = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieA)
        .send({
          roomNumber: 999,
          startDate: '2026-12-25',
          endDate: '2026-12-27',
          numberOfPeople: 1,
        });
      expect(missingRoom.status).toBe(404);
      expect(missingRoom.body.error.code).toBe('ROOM_NOT_FOUND');

      // Availability filters out room 101 when guests=3 (only room 102 fits 4)
      const avail3 = await request(app).get('/api/rooms/available').query({
        startDate: '2026-12-25',
        endDate: '2026-12-27',
        guests: 3,
      });
      expect(avail3.status).toBe(200);
      expect(avail3.body.rooms.map((r) => r.roomNumber)).toEqual([102]);
    });
  });

  describe('Reservation listing, ID-scoped editing & strict owner policy', () => {
    it('edits one of two reservations on the same room by ID without touching the other and blocks non-owners (including ADMIN) with 404', async () => {
      const cookieA = await loginAs('guesta@example.test');
      const cookieB = await loginAs('guestb@example.test');
      const adminCookie = await loginAs('admin@example.test');

      // Create two reservations for guest_a on room 101 (also verify forged usernameID is ignored)
      const res1 = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieA)
        .send({
          usernameID: 'guest_b',
          roomNumber: 101,
          startDate: '2026-12-05',
          endDate: '2026-12-08',
          numberOfPeople: 1,
        });
      expect(res1.status).toBe(201);
      const id1 = res1.body.reservation.id;

      const res2 = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieA)
        .send({
          roomNumber: 101,
          startDate: '2026-12-15',
          endDate: '2026-12-18',
          numberOfPeople: 2,
        });
      expect(res2.status).toBe(201);
      const id2 = res2.body.reservation.id;

      // List guest_a reservations: sorted startDate DESC
      const listA = await request(app)
        .get('/api/me/reservations')
        .set('Cookie', cookieA);
      expect(listA.status).toBe(200);
      expect(listA.body.reservations).toHaveLength(2);
      expect(listA.body.reservations.map((r) => r.id)).toEqual([id2, id1]);
      expect(listA.body.reservations[0]).toEqual({
        id: id2,
        roomNumberID: 101,
        startDate: '2026-12-15',
        endDate: '2026-12-18',
        numberOfPeople: 2,
        placesInRoom: 2,
        roomType: 'Стандарт',
        roomCost: 1500,
      });

      // guest_b sees 0 reservations
      const listB = await request(app)
        .get('/api/me/reservations')
        .set('Cookie', cookieB);
      expect(listB.status).toBe(200);
      expect(listB.body.reservations).toEqual([]);

      // Update reservation id1 overlapping with its own previous range -> 200 (ID <> ?)
      const patchSelfOk = await request(app)
        .patch(`/api/reservations/${id1}`)
        .set('Cookie', cookieA)
        .send({
          startDate: '2026-12-06',
          endDate: '2026-12-10',
          numberOfPeople: 2,
        });
      expect(patchSelfOk.status).toBe(200);
      expect(patchSelfOk.body.reservation).toMatchObject({
        id: id1,
        roomNumberID: 101,
        startDate: '2026-12-06',
        endDate: '2026-12-10',
        numberOfPeople: 2,
      });

      // Verify id2 was NOT modified at all
      const [row2After] = await pool.execute(
        'SELECT startDate, endDate, numberOfPeople FROM roomreservation WHERE ID = ?',
        [id2]
      );
      expect(row2After[0]).toEqual({
        startDate: '2026-12-15',
        endDate: '2026-12-18',
        numberOfPeople: 2,
      });

      // Trying to shift id1 so it collides with id2 ([15, 18)) -> 409
      const patchConflict = await request(app)
        .patch(`/api/reservations/${id1}`)
        .set('Cookie', cookieA)
        .send({
          startDate: '2026-12-14',
          endDate: '2026-12-16',
          numberOfPeople: 1,
        });
      expect(patchConflict.status).toBe(409);
      expect(patchConflict.body.error.code).toBe('RESERVATION_CONFLICT');

      // Another BASE user trying to edit guest_a's reservation -> 404
      const otherEdit = await request(app)
        .patch(`/api/reservations/${id1}`)
        .set('Cookie', cookieB)
        .send({
          startDate: '2026-12-20',
          endDate: '2026-12-22',
          numberOfPeople: 1,
        });
      expect(otherEdit.status).toBe(404);
      expect(otherEdit.body.error.code).toBe('RESERVATION_NOT_FOUND');

      // Even ADMIN trying to edit guest_a's reservation -> 404 (strict owner policy)
      const adminEdit = await request(app)
        .patch(`/api/reservations/${id1}`)
        .set('Cookie', adminCookie)
        .send({
          startDate: '2026-12-20',
          endDate: '2026-12-22',
          numberOfPeople: 1,
        });
      expect(adminEdit.status).toBe(404);
      expect(adminEdit.body.error.code).toBe('RESERVATION_NOT_FOUND');

      // Overflowing reservation ID (> MySQL signed INT32 max) returns 400 VALIDATION_ERROR
      const overflowId = await request(app)
        .patch('/api/reservations/9007199254740991')
        .set('Cookie', cookieA)
        .send({
          startDate: '2026-12-20',
          endDate: '2026-12-22',
          numberOfPeople: 1,
        });
      expect(overflowId.status).toBe(400);
      expect(overflowId.body.error.code).toBe('VALIDATION_ERROR');

      // Confirm id1 remained at [06, 10)
      const [row1Final] = await pool.execute(
        'SELECT startDate, endDate, numberOfPeople FROM roomreservation WHERE ID = ?',
        [id1]
      );
      expect(row1Final[0]).toEqual({
        startDate: '2026-12-06',
        endDate: '2026-12-10',
        numberOfPeople: 2,
      });
    });
  });

  describe('Real MySQL concurrency protection against double booking', () => {
    it('allows exactly one 201 and one 409 for two simultaneous overlapping bookings on the same room', async () => {
      const cookieA = await loginAs('guesta@example.test');
      const cookieB = await loginAs('guestb@example.test');

      const [resA, resB] = await Promise.all([
        request(app).post('/api/reservations').set('Cookie', cookieA).send({
          roomNumber: 101,
          startDate: '2026-12-10',
          endDate: '2026-12-15',
          numberOfPeople: 2,
        }),
        request(app).post('/api/reservations').set('Cookie', cookieB).send({
          roomNumber: 101,
          startDate: '2026-12-12',
          endDate: '2026-12-17',
          numberOfPeople: 1,
        }),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);

      const conflictResponse = resA.status === 409 ? resA : resB;
      expect(conflictResponse.body.error.code).toBe('RESERVATION_CONFLICT');

      // Direct SQL verification: zero overlapping reservations exist for room 101
      const [countRows] = await pool.execute(
        'SELECT COUNT(*) AS cnt FROM roomreservation WHERE roomNumberID = ?',
        [101]
      );
      expect(countRows[0].cnt).toBe(1);

      const [overlapRows] = await pool.execute(
        `SELECT r1.ID AS id1, r2.ID AS id2
         FROM roomreservation r1
         INNER JOIN roomreservation r2
           ON r1.roomNumberID = r2.roomNumberID
          AND r1.ID < r2.ID
          AND r1.startDate < r2.endDate
          AND r1.endDate > r2.startDate`
      );
      expect(overlapRows).toHaveLength(0);
    });

    it('serializes a 5-way concurrent booking burst on the same room into exactly one 201 and four 409s', async () => {
      const cookieA = await loginAs('guesta@example.test');
      const cookieB = await loginAs('guestb@example.test');

      const burst = await Promise.all([
        request(app).post('/api/reservations').set('Cookie', cookieA).send({
          roomNumber: 102,
          startDate: '2026-12-10',
          endDate: '2026-12-14',
          numberOfPeople: 2,
        }),
        request(app).post('/api/reservations').set('Cookie', cookieB).send({
          roomNumber: 102,
          startDate: '2026-12-11',
          endDate: '2026-12-15',
          numberOfPeople: 3,
        }),
        request(app).post('/api/reservations').set('Cookie', cookieA).send({
          roomNumber: 102,
          startDate: '2026-12-09',
          endDate: '2026-12-12',
          numberOfPeople: 1,
        }),
        request(app).post('/api/reservations').set('Cookie', cookieB).send({
          roomNumber: 102,
          startDate: '2026-12-10',
          endDate: '2026-12-14',
          numberOfPeople: 4,
        }),
        request(app).post('/api/reservations').set('Cookie', cookieA).send({
          roomNumber: 102,
          startDate: '2026-12-13',
          endDate: '2026-12-16',
          numberOfPeople: 2,
        }),
      ]);

      const statuses = burst.map((r) => r.status).sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409, 409, 409, 409]);

      const [overlapRows] = await pool.execute(
        `SELECT r1.ID AS id1, r2.ID AS id2
         FROM roomreservation r1
         INNER JOIN roomreservation r2
           ON r1.roomNumberID = r2.roomNumberID
          AND r1.ID < r2.ID
          AND r1.startDate < r2.endDate
          AND r1.endDate > r2.startDate`
      );
      expect(overlapRows).toHaveLength(0);
    });

    it('serializes mixed concurrency: PATCH reservation vs POST reservation and PATCH room capacity shrink vs POST reservation', async () => {
      const cookieA = await loginAs('guesta@example.test');
      const cookieB = await loginAs('guestb@example.test');
      const adminCookie = await loginAs('admin@example.test');

      // Create base booking on room 101 at [05, 08)
      const base = await request(app)
        .post('/api/reservations')
        .set('Cookie', cookieA)
        .send({
          roomNumber: 101,
          startDate: '2026-12-05',
          endDate: '2026-12-08',
          numberOfPeople: 2,
        });
      expect(base.status).toBe(201);
      const baseId = base.body.reservation.id;

      // Race PATCH moving baseId to [15, 18) against POST booking [16, 19)
      const [patchRes, postRes] = await Promise.all([
        request(app)
          .patch(`/api/reservations/${baseId}`)
          .set('Cookie', cookieA)
          .send({
            startDate: '2026-12-15',
            endDate: '2026-12-18',
            numberOfPeople: 2,
          }),
        request(app).post('/api/reservations').set('Cookie', cookieB).send({
          roomNumber: 101,
          startDate: '2026-12-16',
          endDate: '2026-12-19',
          numberOfPeople: 1,
        }),
      ]);
      expect(
        (patchRes.status === 200 && postRes.status === 409) ||
          (patchRes.status === 409 && postRes.status === 201)
      ).toBe(true);

      const [overlapRows] = await pool.execute(
        `SELECT r1.ID AS id1, r2.ID AS id2
         FROM roomreservation r1
         INNER JOIN roomreservation r2
           ON r1.roomNumberID = r2.roomNumberID
          AND r1.ID < r2.ID
          AND r1.startDate < r2.endDate
          AND r1.endDate > r2.startDate`
      );
      expect(overlapRows).toHaveLength(0);

      // Race PATCH shrinking room 102 capacity (4 -> 2) against POST booking for 4 guests
      const [shrinkRes, book4Res] = await Promise.all([
        request(app)
          .patch('/api/rooms/102')
          .set('Cookie', adminCookie)
          .send({ placesInRoom: 2 }),
        request(app).post('/api/reservations').set('Cookie', cookieB).send({
          roomNumber: 102,
          startDate: '2026-12-20',
          endDate: '2026-12-22',
          numberOfPeople: 4,
        }),
      ]);
      expect(
        (shrinkRes.status === 200 && book4Res.status === 400) ||
          (shrinkRes.status === 409 && book4Res.status === 201)
      ).toBe(true);

      const [capacityViolations] = await pool.execute(
        `SELECT rr.ID
         FROM roomreservation rr
         INNER JOIN rooms r ON rr.roomNumberID = r.roomNumber
         INNER JOIN roominformation ri ON r.roomInformationID = ri.ID
         WHERE rr.numberOfPeople > ri.placesInRoom`
      );
      expect(capacityViolations).toHaveLength(0);
    });
  });
});
