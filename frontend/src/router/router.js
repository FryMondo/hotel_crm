import { createRouter, createWebHistory } from 'vue-router';
import { initSession, sessionState } from '@/composables/useSession';

const DEFAULT_TITLE = 'Готель «Україна» | Hotel CRM';

const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/pages/HomePage.vue'),
    meta: { title: 'Головна | Готель «Україна»' },
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/pages/LoginPage.vue'),
    meta: { title: 'Вхід | Готель «Україна»' },
  },
  {
    path: '/registration',
    name: 'registration',
    component: () => import('@/pages/RegistrationPage.vue'),
    meta: { title: 'Реєстрація | Готель «Україна»' },
  },
  {
    path: '/FAQ',
    name: 'faq',
    component: () => import('@/pages/FAQ.vue'),
    meta: { title: 'Часті запитання | Готель «Україна»' },
  },
  {
    path: '/rooms',
    name: 'rooms',
    component: () => import('@/pages/RoomsPage.vue'),
    meta: { title: 'Номери | Готель «Україна»' },
  },
  {
    path: '/reservation',
    name: 'reservation',
    component: () => import('@/pages/ReservationPage.vue'),
    meta: {
      requiresAuth: true,
      title: 'Бронювання номера | Готель «Україна»',
    },
  },
  {
    path: '/reserved',
    name: 'reserved',
    component: () => import('@/pages/ReservedRooms.vue'),
    meta: {
      requiresAuth: true,
      title: 'Мої бронювання | Готель «Україна»',
    },
  },
  {
    path: '/additional',
    name: 'additional',
    component: () => import('@/pages/AdditionalInfo.vue'),
    meta: {
      requiresAuth: true,
      title: 'Профіль гостя | Готель «Україна»',
    },
  },
  {
    path: '/allUsers',
    name: 'allUsers',
    component: () => import('@/pages/AllUsers.vue'),
    meta: {
      requiresAuth: true,
      requiresAdmin: true,
      title: 'Керування користувачами | Готель «Україна»',
    },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
];

const router = createRouter({
  routes,
  history: createWebHistory(process.env.BASE_URL),
});

router.beforeEach(async (to) => {
  if (sessionState.status === 'idle' || sessionState.status === 'loading') {
    await initSession();
  }

  const isAuthenticated =
    sessionState.status === 'authenticated' && Boolean(sessionState.user);

  if (to.meta?.requiresAuth && !isAuthenticated) {
    return {
      path: '/login',
      query: { redirect: to.fullPath },
    };
  }

  if (to.meta?.requiresAdmin && sessionState.user?.role !== 'ADMIN') {
    return { path: '/' };
  }

  return true;
});

router.afterEach((to) => {
  document.title = to.meta?.title || DEFAULT_TITLE;
});

export default router;
