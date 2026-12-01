const {
  assertSeedAllowed,
  getTodayDatePartsInTimeZone,
  formatDateOffset,
  buildDemoData,
} = require('../../src/db/seed-demo');

describe('seed-demo helpers', () => {
  describe('assertSeedAllowed', () => {
    it('throws when NODE_ENV is production without ALLOW_DEMO_SEED=true', () => {
      expect(() => assertSeedAllowed('production', {})).toThrow(
        /Refusing to run demo seed in production/
      );
      expect(() =>
        assertSeedAllowed('production', { ALLOW_DEMO_SEED: 'false' })
      ).toThrow(/ALLOW_DEMO_SEED=true/);
    });

    it('allows seeding in production when ALLOW_DEMO_SEED=true', () => {
      expect(() =>
        assertSeedAllowed('production', { ALLOW_DEMO_SEED: 'true' })
      ).not.toThrow();
    });

    it('allows seeding in development and test environments', () => {
      expect(() => assertSeedAllowed('development', {})).not.toThrow();
      expect(() => assertSeedAllowed('test', {})).not.toThrow();
    });
  });

  describe('timezone date calculations', () => {
    it('resolves local calendar date in Europe/Kyiv across UTC midnight boundary', () => {
      const utcInstant = new Date('2026-12-01T22:30:00.000Z');
      const kyivParts = getTodayDatePartsInTimeZone('Europe/Kyiv', utcInstant);

      expect(kyivParts).toEqual({ year: 2026, month: 12, day: 2 });
      expect(formatDateOffset(kyivParts, 0)).toBe('2026-12-02');
      expect(formatDateOffset(kyivParts, -10)).toBe('2026-11-22');
      expect(formatDateOffset(kyivParts, 30)).toBe('2027-01-01');
    });
  });

  describe('buildDemoData', () => {
    it('builds synthetic @hotel-demo.example.test users, rooms, and valid dynamic reservations', () => {
      const now = new Date('2026-12-01T10:00:00.000Z');
      const data = buildDemoData({
        timeZone: 'Europe/Kyiv',
        now,
        rawEnv: {},
      });

      expect(data.baseDate).toBe('2026-12-01');
      expect(data.users).toHaveLength(3);
      expect(data.users.map((u) => u.role)).toEqual(['BASE', 'BASE', 'ADMIN']);
      for (const user of data.users) {
        expect(user.email).toMatch(/@hotel-demo\.example\.test$/);
        expect(user.profile.phone).toMatch(/^\+38\(050\) 000-01-0\d$/);
        expect(user.profile.firstName).toBeTruthy();
        expect(user.profile.surname).toBeTruthy();
      }

      expect(data.rooms).toHaveLength(8);
      const roomByNumber = new Map();
      for (const room of data.rooms) {
        expect(room.roomArea).toBeGreaterThanOrEqual(25);
        expect(room.roomArea).toBeLessThanOrEqual(68);
        expect(room.placesInRoom).toBeGreaterThanOrEqual(1);
        expect(room.placesInRoom).toBeLessThanOrEqual(5);
        expect(room.roomCost).toBeGreaterThanOrEqual(1200);
        expect(room.roomCost).toBeLessThanOrEqual(4800);
        roomByNumber.set(room.roomNumber, room);
      }

      expect(data.reservations).toHaveLength(5);
      let pastCount = 0;
      let futureCount = 0;

      for (const reservation of data.reservations) {
        const room = roomByNumber.get(reservation.roomNumberID);
        expect(room).toBeDefined();
        expect(reservation.endDate > reservation.startDate).toBe(true);
        expect(reservation.numberOfPeople).toBeGreaterThan(0);
        expect(reservation.numberOfPeople).toBeLessThanOrEqual(
          room.placesInRoom
        );

        if (reservation.endDate < data.baseDate) {
          pastCount += 1;
        }
        if (reservation.startDate > data.baseDate) {
          futureCount += 1;
        }
      }

      expect(pastCount).toBeGreaterThanOrEqual(1);
      expect(futureCount).toBeGreaterThanOrEqual(3);
    });
  });
});
