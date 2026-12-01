export const HOTEL_TIME_ZONE = 'Europe/Kyiv';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NAME_RE = /^[\p{L}\s'’-]+$/u;
const PHONE_RE = /^[+\d()\-\s]{5,32}$/;

export function getHotelTodayIso(now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: HOTEL_TIME_ZONE,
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

  return `${byType.year}-${byType.month}-${byType.day}`;
}

export function parseIsoDate(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const match = ISO_DATE_RE.exec(value.trim());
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
    iso: `${match[1]}-${match[2]}-${match[3]}`,
    year,
    month,
    day,
    utcMs,
  };
}

export function addDaysIso(isoDate, days) {
  const parsed = parseIsoDate(isoDate);
  if (!parsed || !Number.isInteger(days)) {
    return '';
  }
  const shifted = new Date(parsed.utcMs + days * MS_PER_DAY);
  return shifted.toISOString().slice(0, 10);
}

export function formatDisplayDate(isoDate) {
  const parsed = parseIsoDate(String(isoDate || '').slice(0, 10));
  if (!parsed) {
    return String(isoDate || '');
  }
  const dd = String(parsed.day).padStart(2, '0');
  const mm = String(parsed.month).padStart(2, '0');
  return `${dd}.${mm}.${parsed.year}`;
}

export function calculateNights(startDate, endDate) {
  const parsedStart = parseIsoDate(startDate);
  const parsedEnd = parseIsoDate(endDate);
  if (!parsedStart || !parsedEnd || parsedEnd.utcMs <= parsedStart.utcMs) {
    return 0;
  }
  return Math.round((parsedEnd.utcMs - parsedStart.utcMs) / MS_PER_DAY);
}

export function validateStartDate(startDate, _endDate, errors) {
  if (!startDate) {
    errors.startDate = 'Оберіть дату заїзду';
    return false;
  }

  const parsed = parseIsoDate(startDate);
  if (!parsed) {
    errors.startDate = 'Некоректний формат дати (РРРР-ММ-ДД)';
    return false;
  }

  const today = getHotelTodayIso();
  if (parsed.iso < today) {
    errors.startDate = 'Дата заїзду не може бути в минулому';
    return false;
  }

  delete errors.startDate;
  return true;
}

export function validateEndDate(startDate, endDate, errors) {
  if (!endDate) {
    errors.endDate = 'Оберіть дату виїзду';
    return false;
  }

  const parsedEnd = parseIsoDate(endDate);
  if (!parsedEnd) {
    errors.endDate = 'Некоректний формат дати (РРРР-ММ-ДД)';
    return false;
  }

  const today = getHotelTodayIso();
  if (parsedEnd.iso <= today) {
    errors.endDate = 'Дата виїзду повинна бути пізнішою за сьогоднішній день';
    return false;
  }

  const parsedStart = parseIsoDate(startDate);
  if (parsedStart && parsedEnd.iso <= parsedStart.iso) {
    errors.endDate =
      'Дата виїзду повинна бути пізнішою за дату заїзду (мінімум 1 ніч)';
    return false;
  }

  delete errors.endDate;
  return true;
}

export function validateSelectedRoom(selectedRoom, errors) {
  const num = Number(selectedRoom);
  if (!selectedRoom || !Number.isInteger(num) || num < 1) {
    errors.selectedRoom = 'Оберіть номер зі списку';
    return false;
  }
  delete errors.selectedRoom;
  return true;
}

export function validateNumberOfPeople(numberOfPeople, errors, maxPlaces = 50) {
  const num = Number(numberOfPeople);
  if (!numberOfPeople || !Number.isInteger(num) || num < 1) {
    errors.numberOfPeople = 'Оберіть кількість гостей';
    return false;
  }
  if (num > maxPlaces) {
    errors.numberOfPeople = `Максимум гостей для цього номера: ${maxPlaces}`;
    return false;
  }
  delete errors.numberOfPeople;
  return true;
}

export function validateSurname(surname, errors) {
  const trimmed = typeof surname === 'string' ? surname.trim() : '';
  if (!trimmed) {
    errors.surname = 'Заповніть поле «Прізвище»';
    return false;
  }
  if (trimmed.length > 100) {
    errors.surname = 'Прізвище не може перевищувати 100 символів';
    return false;
  }
  if (!NAME_RE.test(trimmed)) {
    errors.surname =
      'Прізвище може містити лише літери, пробіли, дефіс або апостроф';
    return false;
  }
  delete errors.surname;
  return true;
}

export function validateFirstName(firstName, errors) {
  const trimmed = typeof firstName === 'string' ? firstName.trim() : '';
  if (!trimmed) {
    errors.firstName = 'Заповніть поле «Ім’я»';
    return false;
  }
  if (trimmed.length > 100) {
    errors.firstName = 'Ім’я не може перевищувати 100 символів';
    return false;
  }
  if (!NAME_RE.test(trimmed)) {
    errors.firstName =
      'Ім’я може містити лише літери, пробіли, дефіс або апостроф';
    return false;
  }
  delete errors.firstName;
  return true;
}

export function validatePhone(phone, errors) {
  const trimmed = typeof phone === 'string' ? phone.trim() : '';
  const digits = trimmed.replace(/\D/g, '').length;
  if (!trimmed) {
    errors.phone = 'Введіть номер телефону';
    return false;
  }
  if (!PHONE_RE.test(trimmed) || digits < 5) {
    errors.phone =
      'Введіть коректний номер телефону (від 5 до 32 символів, наприклад +38(050) 000-01-01)';
    return false;
  }
  delete errors.phone;
  return true;
}

export function validateEmail(email, errors) {
  const trimmed = typeof email === 'string' ? email.trim() : '';
  if (!trimmed) {
    errors.email = 'Введіть електронну пошту';
    return false;
  }
  if (trimmed.length > 255 || !EMAIL_RE.test(trimmed)) {
    errors.email = 'Некоректний формат електронної пошти';
    return false;
  }
  delete errors.email;
  return true;
}

export function validatePassword(password, errors, { isLogin = false } = {}) {
  const value = typeof password === 'string' ? password : '';
  if (!value) {
    errors.password = 'Введіть пароль';
    return false;
  }

  if (isLogin) {
    delete errors.password;
    return true;
  }

  if (value.length < 8) {
    errors.password = 'Пароль повинен містити щонайменше 8 символів';
    return false;
  }
  if (/\s/.test(value)) {
    errors.password = 'Пароль не повинен містити пробілів';
    return false;
  }
  if (new TextEncoder().encode(value).length > 72) {
    errors.password = 'Пароль не повинен перевищувати 72 байти';
    return false;
  }
  if (!/[a-zа-яёіїєґ]/u.test(value)) {
    errors.password = 'Пароль повинен містити хоча б одну малу літеру';
    return false;
  }
  if (!/[A-ZА-ЯЁІЇЄҐ]/u.test(value)) {
    errors.password = 'Пароль повинен містити хоча б одну велику літеру';
    return false;
  }

  delete errors.password;
  return true;
}

export function validateUsername(username, errors) {
  const trimmed = typeof username === 'string' ? username.trim() : '';
  if (!trimmed) {
    errors.username = 'Введіть ім’я користувача';
    return false;
  }
  if (!USERNAME_RE.test(trimmed)) {
    errors.username =
      'Логін має містити 3-64 символи: латинські літери, цифри, «.», «_» або «-»';
    return false;
  }
  delete errors.username;
  return true;
}

function parseIntInRange(value, min, max) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < min || num > max) {
    return NaN;
  }
  return num;
}

export function validateRoomNumber(
  rooms,
  roomNumber,
  errors,
  { isUpdate = false } = {}
) {
  const minNumber = 1;
  const maxNumber = 99999;
  const parsed = parseIntInRange(roomNumber, minNumber, maxNumber);

  if (parsed === null) {
    errors.roomNumber = 'Вкажіть номер кімнати';
    return false;
  }
  if (Number.isNaN(parsed)) {
    errors.roomNumber = `Номер кімнати має бути цілим числом від ${minNumber} до ${maxNumber}`;
    return false;
  }

  if (
    !isUpdate &&
    Array.isArray(rooms) &&
    rooms.some((room) => Number(room.roomNumber) === parsed)
  ) {
    errors.roomNumber = 'Такий номер уже існує';
    return false;
  }

  delete errors.roomNumber;
  return true;
}

export function validateNumberOfRooms(numberOfRooms, errors) {
  const minRooms = 1;
  const maxRooms = 20;
  const parsed = parseIntInRange(numberOfRooms, minRooms, maxRooms);

  if (parsed === null) {
    errors.numberOfRooms = 'Вкажіть кількість кімнат';
    return false;
  }
  if (Number.isNaN(parsed)) {
    errors.numberOfRooms = `Кількість кімнат: ціле число від ${minRooms} до ${maxRooms}`;
    return false;
  }

  delete errors.numberOfRooms;
  return true;
}

export function validateRoomArea(roomArea, errors) {
  const minArea = 1;
  const maxArea = 1000;
  const parsed = parseIntInRange(roomArea, minArea, maxArea);

  if (parsed === null) {
    errors.roomArea = 'Вкажіть площу номера (м²)';
    return false;
  }
  if (Number.isNaN(parsed)) {
    errors.roomArea = `Площа має бути цілим числом від ${minArea} до ${maxArea} м²`;
    return false;
  }

  delete errors.roomArea;
  return true;
}

export function validatePlacesInRoom(placesInRoom, errors) {
  const minPlaces = 1;
  const maxPlaces = 50;
  const parsed = parseIntInRange(placesInRoom, minPlaces, maxPlaces);

  if (parsed === null) {
    errors.placesInRoom = 'Вкажіть кількість спальних місць';
    return false;
  }
  if (Number.isNaN(parsed)) {
    errors.placesInRoom = `Кількість місць: ціле число від ${minPlaces} до ${maxPlaces}`;
    return false;
  }

  delete errors.placesInRoom;
  return true;
}

export function validateRoomType(roomType, errors) {
  const trimmed = typeof roomType === 'string' ? roomType.trim() : '';
  if (!trimmed) {
    errors.roomType = 'Вкажіть категорію (тип) номера';
    return false;
  }
  if (trimmed.length > 64) {
    errors.roomType = 'Тип номера не може перевищувати 64 символи';
    return false;
  }
  if (!NAME_RE.test(trimmed)) {
    errors.roomType = 'Тип номера не повинен містити цифр';
    return false;
  }

  delete errors.roomType;
  return true;
}

export function validateRoomCost(roomCost, errors) {
  const minPrice = 1;
  const maxPrice = 10000000;
  const parsed = parseIntInRange(roomCost, minPrice, maxPrice);

  if (parsed === null) {
    errors.roomCost = 'Вкажіть вартість за ніч (грн)';
    return false;
  }
  if (Number.isNaN(parsed)) {
    errors.roomCost = `Вартість має бути цілим числом від ${minPrice} до ${maxPrice} грн`;
    return false;
  }

  delete errors.roomCost;
  return true;
}

export function validateDescription(description, errors) {
  const trimmed = typeof description === 'string' ? description.trim() : '';
  if (!trimmed) {
    errors.description = 'Додайте опис номера';
    return false;
  }
  if (trimmed.length > 500) {
    errors.description = 'Опис не може перевищувати 500 символів';
    return false;
  }

  delete errors.description;
  return true;
}
