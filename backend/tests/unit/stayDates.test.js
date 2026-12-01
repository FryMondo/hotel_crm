const {
  parseCalendarDate,
  getHotelToday,
  addDaysToIsoDate,
  validateStayRange,
  validateGuests,
} = require('../../src/services/stayDates');

describe('stayDates service', () => {
  describe('parseCalendarDate', () => {
    it('accepts valid YYYY-MM-DD calendar dates including leap-year Feb 29', () => {
      expect(parseCalendarDate('2026-12-01')).toMatchObject({
        iso: '2026-12-01',
        year: 2026,
        month: 12,
        day: 1,
      });
      expect(parseCalendarDate('2028-02-29')).toMatchObject({
        iso: '2028-02-29',
        year: 2028,
        month: 2,
        day: 29,
      });
    });

    it('rejects non-leap Feb 29, impossible calendar dates, and malformed strings', () => {
      expect(parseCalendarDate('2026-02-29')).toBeNull();
      expect(parseCalendarDate('2027-02-29')).toBeNull();
      expect(parseCalendarDate('2026-04-31')).toBeNull();
      expect(parseCalendarDate('2026-13-01')).toBeNull();
      expect(parseCalendarDate('2026-00-10')).toBeNull();
      expect(parseCalendarDate('2026-1-01')).toBeNull();
      expect(parseCalendarDate('2026-01-1')).toBeNull();
      expect(parseCalendarDate('2026-01-01T00:00:00Z')).toBeNull();
      expect(parseCalendarDate('not-a-date')).toBeNull();
      expect(parseCalendarDate('')).toBeNull();
      expect(parseCalendarDate(null)).toBeNull();
      expect(parseCalendarDate(undefined)).toBeNull();
      expect(parseCalendarDate(20260101)).toBeNull();
    });
  });

  describe('getHotelToday', () => {
    it('computes local date in Europe/Kyiv across UTC midnight boundary', () => {
      // 2026-12-01T22:30:00Z is 2026-12-02 00:30 in Europe/Kyiv (UTC+2 in winter)
      const instant = new Date('2026-12-01T22:30:00.000Z');
      expect(getHotelToday('Europe/Kyiv', instant)).toBe('2026-12-02');
      expect(getHotelToday('UTC', instant)).toBe('2026-12-01');
    });

    it('handles DST summer offset in Europe/Kyiv (UTC+3)', () => {
      // 2026-07-01T21:15:00Z is 2026-07-02 00:15 in Europe/Kyiv
      const summerInstant = new Date('2026-07-01T21:15:00.000Z');
      expect(getHotelToday('Europe/Kyiv', summerInstant)).toBe('2026-07-02');
    });
  });

  describe('validateStayRange', () => {
    const fixedNow = new Date('2026-12-01T10:00:00.000Z'); // 2026-12-01 in Europe/Kyiv

    it('accepts startDate equal to hotelToday with at least 1 night', () => {
      const result = validateStayRange({
        startDate: '2026-12-01',
        endDate: '2026-12-02',
        timeZone: 'Europe/Kyiv',
        now: fixedNow,
      });

      expect(result).toEqual({
        startDate: '2026-12-01',
        endDate: '2026-12-02',
        nights: 1,
        hotelToday: '2026-12-01',
      });
    });

    it('accepts multi-night stays including leap day transitions', () => {
      const result = validateStayRange({
        startDate: '2028-02-28',
        endDate: '2028-03-01',
        timeZone: 'Europe/Kyiv',
        now: fixedNow,
      });

      expect(result.nights).toBe(2);
    });

    it('rejects 0-night stay (startDate === endDate)', () => {
      expect(() =>
        validateStayRange({
          startDate: '2026-12-05',
          endDate: '2026-12-05',
          timeZone: 'Europe/Kyiv',
          now: fixedNow,
        })
      ).toThrow(/strictly after startDate/i);
    });

    it('rejects endDate before startDate', () => {
      expect(() =>
        validateStayRange({
          startDate: '2026-12-10',
          endDate: '2026-12-08',
          timeZone: 'Europe/Kyiv',
          now: fixedNow,
        })
      ).toThrow(/strictly after startDate/i);
    });

    it('rejects startDate earlier than hotelToday in HOTEL_TIME_ZONE', () => {
      expect(() =>
        validateStayRange({
          startDate: '2026-11-30',
          endDate: '2026-12-02',
          timeZone: 'Europe/Kyiv',
          now: fixedNow,
        })
      ).toThrow(/cannot be earlier than 2026-12-01/i);

      // Across UTC midnight: 22:30Z on Dec 1 is already Dec 2 in Europe/Kyiv
      const lateUtc = new Date('2026-12-01T22:30:00.000Z');
      expect(() =>
        validateStayRange({
          startDate: '2026-12-01',
          endDate: '2026-12-03',
          timeZone: 'Europe/Kyiv',
          now: lateUtc,
        })
      ).toThrow(/cannot be earlier than 2026-12-02/i);
    });

    it('rejects invalid calendar dates like 2026-02-29', () => {
      expect(() =>
        validateStayRange({
          startDate: '2026-02-29',
          endDate: '2026-03-02',
          timeZone: 'Europe/Kyiv',
          now: new Date('2026-02-01T10:00:00.000Z'),
        })
      ).toThrow(/valid calendar date/i);
    });
  });

  describe('validateGuests', () => {
    it('accepts valid integer guest counts within bounds', () => {
      expect(validateGuests(1)).toBe(1);
      expect(validateGuests(4)).toBe(4);
      expect(validateGuests(50)).toBe(50);
      expect(validateGuests('3', { allowNumericString: true })).toBe(3);
    });

    it('rejects zero, negative, non-integer, out-of-range, and invalid types', () => {
      for (const badValue of [
        0,
        -1,
        1.5,
        51,
        NaN,
        Infinity,
        '',
        '0',
        '-2',
        '2abc',
        null,
        undefined,
        true,
        {},
      ]) {
        expect(() => validateGuests(badValue)).toThrow(/integer/i);
        expect(() =>
          validateGuests(badValue, { allowNumericString: true })
        ).toThrow(/integer/i);
      }
    });

    it('rejects numeric strings when allowNumericString is false', () => {
      expect(() => validateGuests('2')).toThrow(/integer/i);
    });
  });

  describe('addDaysToIsoDate', () => {
    it('shifts dates accurately across month and leap-year boundaries', () => {
      expect(addDaysToIsoDate('2028-02-28', 1)).toBe('2028-02-29');
      expect(addDaysToIsoDate('2028-02-28', 2)).toBe('2028-03-01');
      expect(addDaysToIsoDate('2026-12-31', 1)).toBe('2027-01-01');
    });
  });
});
