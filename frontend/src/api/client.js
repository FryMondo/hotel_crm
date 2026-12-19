export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

const ERROR_MESSAGES = {
  NETWORK_ERROR:
    'Не вдалося з’єднатися із сервером. Перевірте підключення та спробуйте ще раз.',
  INVALID_CREDENTIALS: 'Невірний email або пароль.',
  USER_ALREADY_EXISTS: 'Користувач із таким email або логіном уже існує.',
  RATE_LIMIT_EXCEEDED: 'Забагато спроб. Зачекайте трохи та спробуйте ще раз.',
  UNAUTHORIZED: 'Потрібна авторизація. Увійдіть до облікового запису.',
  FORBIDDEN: 'Недостатньо прав для виконання цієї дії.',
  DEMO_MODE_RESTRICTED:
    'У демонстраційному режимі (DEMO_MODE) адміністративні зміни вимкнено.',
  RESERVATION_CONFLICT:
    'На жаль, обраний номер уже заброньовано на ці дати. Оберіть інші дати або інший номер.',
  CAPACITY_EXCEEDED: 'Кількість гостей перевищує місткість обраного номера.',
  DATE_IN_PAST: 'Дата заїзду не може бути в минулому.',
  INVALID_DATE_RANGE:
    'Дата виїзду повинна бути пізнішою за дату заїзду (мінімум 1 ніч).',
  INVALID_DATE: 'Некоректний формат дати. Використовуйте YYYY-MM-DD.',
  ROOM_ALREADY_EXISTS: 'Номер із таким номером уже існує.',
  ROOM_NOT_FOUND: 'Вказаний номер не знайдено.',
  ROOM_CAPACITY_CONFLICT:
    'Неможливо зменшити місткість номера менше кількості гостей в активних або майбутніх бронюваннях.',
  ROOM_HAS_ACTIVE_RESERVATIONS:
    'Неможливо видалити номер, для якого є активні або майбутні бронювання.',
  RESERVATION_NOT_FOUND: 'Бронювання не знайдено.',
  SELF_ROLE_CHANGE_FORBIDDEN: 'Ви не можете змінити власну роль.',
  SELF_DELETE_FORBIDDEN: 'Ви не можете видалити власний обліковий запис.',
  LAST_ADMIN_REQUIRED:
    'У системі має залишатися щонайменше один адміністратор.',
  USER_NOT_FOUND: 'Одного або кількох обраних користувачів не знайдено.',
  VALIDATION_ERROR: 'Перевірте коректність заповнених полів.',
};

function buildUrl(path, query) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const basePath = `/api${normalizedPath}`;

  if (!query || typeof query !== 'object') {
    return basePath;
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }

  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export async function apiRequest(
  path,
  { method = 'GET', body, query, headers = {}, signal } = {}
) {
  const url = buildUrl(path, query);
  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  let serializedBody;
  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
    serializedBody = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      credentials: 'include',
      headers: requestHeaders,
      body: serializedBody,
      signal,
    });
  } catch (error) {
    if (error && error.name === 'AbortError') {
      throw error;
    }
    throw new ApiError(0, 'NETWORK_ERROR', ERROR_MESSAGES.NETWORK_ERROR);
  }

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();
  let data = null;

  if (text && contentType.includes('application/json')) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  } else if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const apiErr = data && data.error ? data.error : null;
    const code = apiErr?.code || `HTTP_${response.status}`;
    const message =
      apiErr?.message ||
      ERROR_MESSAGES[code] ||
      `Помилка запиту (${response.status}).`;
    throw new ApiError(response.status, code, message, apiErr?.details);
  }

  return data;
}

export const api = {
  get(path, opts = {}) {
    return apiRequest(path, { ...opts, method: 'GET' });
  },
  post(path, body, opts = {}) {
    return apiRequest(path, { ...opts, method: 'POST', body });
  },
  put(path, body, opts = {}) {
    return apiRequest(path, { ...opts, method: 'PUT', body });
  },
  patch(path, body, opts = {}) {
    return apiRequest(path, { ...opts, method: 'PATCH', body });
  },
  delete(path, body, opts = {}) {
    return apiRequest(path, { ...opts, method: 'DELETE', body });
  },
};

let cachedMeta = null;
let metaPromise = null;

export async function getMeta({ force = false } = {}) {
  if (!force && cachedMeta) {
    return cachedMeta;
  }

  if (!force && metaPromise) {
    return metaPromise;
  }

  const requestPromise = (async () => {
    try {
      const data = await api.get('/meta');
      const resolved = {
        demoMode: Boolean(data?.demoMode),
      };
      cachedMeta = resolved;
      return resolved;
    } catch {
      return { demoMode: false };
    } finally {
      if (metaPromise === requestPromise) {
        metaPromise = null;
      }
    }
  })();

  metaPromise = requestPromise;
  return requestPromise;
}

export function getErrorMessage(
  error,
  fallback = 'Сталася помилка. Спробуйте ще раз.'
) {
  if (error instanceof ApiError) {
    if (error.code && ERROR_MESSAGES[error.code]) {
      return ERROR_MESSAGES[error.code];
    }
    if (error.message) {
      return error.message;
    }
  }
  if (error && typeof error.message === 'string' && error.message.trim()) {
    return error.message;
  }
  return fallback;
}
