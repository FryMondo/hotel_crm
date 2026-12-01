<template>
  <header class="site-header">
    <div class="container header-inner">
      <router-link to="/" class="site-brand" @click="closeMenu">
        Готель «Україна»
      </router-link>

      <button
        type="button"
        class="nav-toggle"
        :aria-expanded="String(menuOpen)"
        aria-controls="primary-nav"
        @click="menuOpen = !menuOpen"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        >
          <path v-if="!menuOpen" d="M4 7h16M4 12h16M4 17h16" />
          <path v-else d="M6 6l12 12M18 6l-12 12" />
        </svg>
        <span>Меню</span>
      </button>

      <nav
        id="primary-nav"
        class="site-nav"
        :class="{ 'is-open': menuOpen }"
        aria-label="Основна навігація"
      >
        <ul class="nav-list">
          <li>
            <router-link
              to="/rooms"
              class="nav-link"
              :aria-current="isRouteActive('/rooms') ? 'page' : undefined"
              @click="closeMenu"
            >
              Номери
            </router-link>
          </li>
          <li>
            <router-link
              to="/reservation"
              class="nav-link"
              :aria-current="isRouteActive('/reservation') ? 'page' : undefined"
              @click="closeMenu"
            >
              Бронювання
            </router-link>
          </li>
          <li v-if="isAuthenticated">
            <router-link
              to="/reserved"
              class="nav-link"
              :aria-current="isRouteActive('/reserved') ? 'page' : undefined"
              @click="closeMenu"
            >
              Мої бронювання
            </router-link>
          </li>
          <li v-if="isAuthenticated">
            <router-link
              to="/additional"
              class="nav-link"
              :aria-current="isRouteActive('/additional') ? 'page' : undefined"
              @click="closeMenu"
            >
              Профіль
            </router-link>
          </li>
          <li v-if="isAdmin">
            <router-link
              to="/allUsers"
              class="nav-link"
              :aria-current="isRouteActive('/allUsers') ? 'page' : undefined"
              @click="closeMenu"
            >
              Користувачі
            </router-link>
          </li>
          <li>
            <router-link
              to="/FAQ"
              class="nav-link"
              :aria-current="isRouteActive('/FAQ') ? 'page' : undefined"
              @click="closeMenu"
            >
              FAQ
            </router-link>
          </li>
        </ul>

        <div class="nav-auth">
          <template v-if="isAuthenticated">
            <span class="user-summary">
              <strong class="user-name">{{ user.username }}</strong>
              <span class="user-role">{{ roleLabel }}</span>
            </span>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="isLoggingOut"
              @click="handleLogout"
            >
              {{ isLoggingOut ? 'Вихід...' : 'Вийти' }}
            </button>
          </template>
          <template v-else>
            <router-link
              to="/login"
              class="btn btn-secondary btn-sm"
              :aria-current="isRouteActive('/login') ? 'page' : undefined"
              @click="closeMenu"
            >
              Увійти
            </router-link>
            <router-link
              to="/registration"
              class="btn btn-primary btn-sm"
              :aria-current="
                isRouteActive('/registration') ? 'page' : undefined
              "
              @click="closeMenu"
            >
              Реєстрація
            </router-link>
          </template>
        </div>
      </nav>
    </div>
  </header>
</template>

<script>
import { useSession } from '@/composables/useSession';

export default {
  name: 'AppHeader',
  setup() {
    const { user, isAuthenticated, isAdmin, logout } = useSession();
    return {
      user,
      isAuthenticated,
      isAdmin,
      logout,
    };
  },
  data() {
    return {
      menuOpen: false,
      isLoggingOut: false,
    };
  },
  computed: {
    roleLabel() {
      return this.isAdmin ? 'Адміністратор' : 'Гість';
    },
  },
  watch: {
    $route() {
      this.menuOpen = false;
    },
  },
  mounted() {
    window.addEventListener('keydown', this.handleKeydown);
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.handleKeydown);
  },
  methods: {
    isRouteActive(path) {
      return this.$route.path === path;
    },
    closeMenu() {
      this.menuOpen = false;
    },
    handleKeydown(event) {
      if (event.key === 'Escape' && this.menuOpen) {
        this.menuOpen = false;
      }
    },
    async handleLogout() {
      if (this.isLoggingOut) {
        return;
      }
      this.isLoggingOut = true;
      try {
        await this.logout();
        this.menuOpen = false;
        if (this.$route.path !== '/') {
          await this.$router.push('/');
        }
      } finally {
        this.isLoggingOut = false;
      }
    },
  },
};
</script>

<style scoped>
.site-header {
  position: sticky;
  inset-block-start: 0;
  z-index: 100;
  background-color: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}

.header-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.25rem;
  min-block-size: 4rem;
  padding-block: 0.5rem;
}

.site-brand {
  font-size: 1.1875rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--color-text);
  text-decoration: none;
  white-space: nowrap;
}

.site-brand:hover {
  color: var(--color-accent);
}

.nav-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-block-size: 2.5rem;
  padding: 0.375rem 0.75rem;
  font: inherit;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text);
  background-color: var(--color-surface);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.site-nav {
  display: none;
  inline-size: 100%;
  flex-direction: column;
  gap: 0.875rem;
  padding-block: 0.75rem 0.5rem;
  border-top: 1px solid var(--color-border);
}

.site-nav.is-open {
  display: flex;
}

.nav-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  min-block-size: 2.5rem;
  padding: 0.375rem 0.625rem;
  border-radius: 6px;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text);
  text-decoration: none;
  white-space: nowrap;
  border-bottom: 2px solid transparent;
  transition:
    background-color 150ms ease-out,
    color 150ms ease-out,
    border-color 150ms ease-out;
}

.nav-link:hover {
  background-color: var(--color-surface-subtle);
  color: var(--color-accent);
}

.nav-link[aria-current='page'] {
  color: var(--color-accent);
  background-color: var(--color-surface-subtle);
  border-bottom-color: var(--color-accent);
}

.nav-auth {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.625rem;
}

.user-summary {
  display: inline-flex;
  align-items: baseline;
  gap: 0.45rem;
  font-size: var(--text-sm);
}

.user-name {
  color: var(--color-text);
  font-weight: 700;
}

.user-role {
  color: var(--color-text-muted);
}

@media (min-width: 1080px) {
  .nav-toggle {
    display: none;
  }

  .header-inner {
    flex-wrap: nowrap;
    gap: 0.75rem 1rem;
  }

  .site-nav {
    display: flex;
    inline-size: auto;
    min-inline-size: 0;
    flex: 1;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding-block: 0;
    border-top: none;
  }

  .nav-list {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.125rem;
  }

  .nav-link {
    padding: 0.375rem 0.5rem;
  }

  .nav-auth {
    flex-wrap: nowrap;
    flex-shrink: 0;
  }
}
</style>
