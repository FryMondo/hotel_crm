const { AppError } = require('../utils/errors');

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_TIME_ZONE = 'Europe/Kyiv';
const MAX_GUESTS_DEFAULT = 50;

function parseCalendarDate(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const match = ISO_DATE_RE.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (
    year < 1970 ||
    year > 9999 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const utcMs = Date.UTC(year, month - 1, day);
  const date = new Date(utcMs);

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return {
    iso: value,
    year,
    month,
    day,
    utcMs,
  };
}

function getHotelToday(timeZone = DEFAULT_TIME_ZONE, now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(now);
  const byType = {};
  for (const part of parts) {
    if (part.type === 'year' || part.type === 'month' || part.type === 'day') {
      byType[part.type] = part.value;
    }
  }

  if (!byType.year || !byType.month || !byType.day) {
    throw new Error(`Unable to determine hotel date in timezone: ${timeZone}`);
  }

  return `${byType.year}-${byType.month}-${byType.day}`;
}

function addDaysToIsoDate(isoDate, offsetDays) {
  const parsed = parseCalendarDate(isoDate);
  if (!parsed || !Number.isInteger(offsetDays)) {
    throw new Error('Invalid date or offsetDays');
  }
  const shifted = new Date(parsed.utcMs + offsetDays * MS_PER_DAY);
  return shifted.toISOString().slice(0, 10);
}

function validateStayRange({
  startDate,
  endDate,
  timeZone = DEFAULT_TIME_ZONE,
  now = new Date(),
} = {}) {
  const parsedStart = parseCalendarDate(startDate);
  if (!parsedStart) {
    throw new AppError(
      400,
      'INVALID_DATE',
      'startDate must be a valid calendar date in YYYY-MM-DD format.',
      { field: 'startDate' }
    );
  }

  const parsedEnd = parseCalendarDate(endDate);
  if (!parsedEnd) {
    throw new AppError(
      400,
      'INVALID_DATE',
      'endDate must be a valid calendar date in YYYY-MM-DD format.',
      { field: 'endDate' }
    );
  }

  const hotelToday = getHotelToday(timeZone, now);
  if (parsedStart.iso < hotelToday) {
    throw new AppError(
      400,
      'DATE_IN_PAST',
      `startDate cannot be earlier than ${hotelToday}.`,
      { field: 'startDate', hotelToday }
    );
  }

  if (parsedEnd.iso <= parsedStart.iso) {
    throw new AppError(
      400,
      'INVALID_DATE_RANGE',
      'endDate must be strictly after startDate (minimum 1 night stay).',
      { field: 'endDate' }
    );
  }

  const nights = Math.round((parsedEnd.utcMs - parsedStart.utcMs) / MS_PER_DAY);

  return {
    startDate: parsedStart.iso,
    endDate: parsedEnd.iso,
    nights,
    hotelToday,
  };
}

function parsePositiveInteger(
  value,
  {
    field = 'value',
    min = 1,
    max = Number.MAX_SAFE_INTEGER,
    allowNumericString = false,
  } = {}
) {
  let num;

  if (typeof value === 'number') {
    num = value;
  } else if (
    allowNumericString &&
    typeof value === 'string' &&
    /^\d+$/.test(value.trim())
  ) {
    num = Number(value.trim());
  } else {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${field} must be an integer between ${min} and ${max}.`,
      { field }
    );
  }

  if (!Number.isInteger(num) || num < min || num > max) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${field} must be an integer between ${min} and ${max}.`,
      { field }
    );
  }

  return num;
}

function validateGuests(
  value,
  {
    field = 'guests',
    min = 1,
    max = MAX_GUESTS_DEFAULT,
    allowNumericString = false,
  } = {}
) {
  return parsePositiveInteger(value, { field, min, max, allowNumericString });
}

function toDateString(value) {
  if (typeof value === 'string') {
    return value.slice(0, 10);
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return value;
}

module.exports = {
  DEFAULT_TIME_ZONE,
  parseCalendarDate,
  getHotelToday,
  addDaysToIsoDate,
  validateStayRange,
  parsePositiveInteger,
  validateGuests,
  toDateString,
};
