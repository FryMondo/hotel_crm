import { computed, reactive } from 'vue';
import { api } from '@/api/client';

export const sessionState = reactive({
  status: 'idle', // 'idle' | 'loading' | 'authenticated' | 'guest'
  user: null,
});

let initPromise = null;

function clearLegacyUsername() {
  try {
    localStorage.removeItem('username');
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}

export function clearSession() {
  sessionState.user = null;
  sessionState.status = 'guest';
  clearLegacyUsername();
}

export async function initSession({ force = false } = {}) {
  if (
    !force &&
    (sessionState.status === 'authenticated' || sessionState.status === 'guest')
  ) {
    return sessionState.user;
  }

  if (initPromise && !force) {
    return initPromise;
  }

  sessionState.status = 'loading';
  clearLegacyUsername();

  const requestPromise = (async () => {
    try {
      const data = await api.get('/auth/me');
      if (data && data.user) {
        sessionState.user = data.user;
        sessionState.status = 'authenticated';
        return sessionState.user;
      }
      sessionState.user = null;
      sessionState.status = 'guest';
      return null;
    } catch {
      sessionState.user = null;
      sessionState.status = 'guest';
      return null;
    } finally {
      if (initPromise === requestPromise) {
        initPromise = null;
      }
    }
  })();

  initPromise = requestPromise;
  return requestPromise;
}

export async function login({ email, password }) {
  const data = await api.post('/auth/login', { email, password });
  sessionState.user = data?.user || null;
  sessionState.status = sessionState.user ? 'authenticated' : 'guest';
  clearLegacyUsername();
  return sessionState.user;
}

export async function register({ username, email, password }) {
  const data = await api.post('/auth/register', { username, email, password });
  sessionState.user = data?.user || null;
  sessionState.status = sessionState.user ? 'authenticated' : 'guest';
  clearLegacyUsername();
  return sessionState.user;
}

export async function logout() {
  try {
    await api.post('/auth/logout');
  } finally {
    clearSession();
  }
}

export function useSession() {
  const user = computed(() => sessionState.user);
  const status = computed(() => sessionState.status);
  const isLoading = computed(
    () => sessionState.status === 'idle' || sessionState.status === 'loading'
  );
  const isAuthenticated = computed(
    () => sessionState.status === 'authenticated' && Boolean(sessionState.user)
  );
  const isAdmin = computed(
    () => isAuthenticated.value && sessionState.user?.role === 'ADMIN'
  );

  return {
    state: sessionState,
    user,
    status,
    isLoading,
    isAuthenticated,
    isAdmin,
    initSession,
    login,
    register,
    logout,
    clearSession,
  };
}
