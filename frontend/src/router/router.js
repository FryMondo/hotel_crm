import { createRouter, createWebHistory } from 'vue-router';
import HomePage from '@/pages/HomePage.vue';
import LoginPage from '@/pages/LoginPage.vue';
import RegistrationPage from '@/pages/RegistrationPage.vue';
import FAQ from '@/pages/FAQ.vue';
import ReservationPage from '@/pages/ReservationPage.vue';
import RoomsPage from '@/pages/RoomsPage.vue';
import AdditionalInfo from '@/pages/AdditionalInfo.vue';
import ReservedRooms from '@/pages/ReservedRooms.vue';
import AllUsers from '@/pages/AllUsers.vue';
import { initSession, sessionState } from '@/composables/useSession';

const DEFAULT_TITLE = 'Готель «Україна» | Hotel CRM';

const routes = [
  {
    path: '/',
    name: 'home',
    component: HomePage,
    meta: { title: 'Головна | Готель «Україна»' },
  },
  {
    path: '/login',
    name: 'login',
    component: LoginPage,
    meta: { title: 'Вхід | Готель «Україна»' },
  },
  {
    path: '/registration',
    name: 'registration',
    component: RegistrationPage,
    meta: { title: 'Реєстрація | Готель «Україна»' },
  },
  {
    path: '/FAQ',
    name: 'faq',
    component: FAQ,
    meta: { title: 'Часті запитання | Готель «Україна»' },
  },
  {
    path: '/rooms',
    name: 'rooms',
    component: RoomsPage,
    meta: { title: 'Номери | Готель «Україна»' },
  },
  {
    path: '/reservation',
    name: 'reservation',
    component: ReservationPage,
    meta: {
      requiresAuth: true,
      title: 'Бронювання номера | Готель «Україна»',
    },
  },
  {
    path: '/reserved',
    name: 'reserved',
    component: ReservedRooms,
    meta: {
      requiresAuth: true,
      title: 'Мої бронювання | Готель «Україна»',
    },
  },
  {
    path: '/additional',
    name: 'additional',
    component: AdditionalInfo,
    meta: {
      requiresAuth: true,
      title: 'Профіль гостя | Готель «Україна»',
    },
  },
  {
    path: '/allUsers',
    name: 'allUsers',
    component: AllUsers,
    meta: {
      requiresAuth: true,
      requiresAdmin: true,
      title: 'Керування користувачами | Готель «Україна»',
    },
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
