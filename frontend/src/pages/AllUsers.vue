<template>
  <main id="main-content" tabindex="-1" class="page">
    <div class="container stack">
      <div class="page-header">
        <div>
          <h1 class="page-title">Керування користувачами</h1>
          <p class="page-subtitle">
            Перегляд зареєстрованих користувачів, зміна ролей та видалення
            облікових записів.
          </p>
        </div>

        <div class="actions-row">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="
              selectedUsers.length === 0 || isMutating || isDemoModeRestricted
            "
            @click="changeRoles"
          >
            {{
              isMutating
                ? 'Оновлення...'
                : `Змінити роль (${selectedUsers.length})`
            }}
          </button>
          <button
            type="button"
            class="btn btn-danger btn-sm"
            :disabled="
              selectedUsers.length === 0 || isMutating || isDemoModeRestricted
            "
            @click="deleteUsers"
          >
            {{
              isMutating
                ? 'Видалення...'
                : `Видалити обраних (${selectedUsers.length})`
            }}
          </button>
        </div>
      </div>

      <div
        v-if="isDemoModeRestricted"
        class="banner banner-warning"
        role="status"
      >
        <p>
          Увімкнено демонстраційний режим (DEMO_MODE): зміна ролей і видалення
          користувачів заблоковані на сервері.
        </p>
      </div>

      <div
        v-if="statusMessage"
        class="banner banner-success"
        role="status"
        aria-live="polite"
      >
        <p>{{ statusMessage }}</p>
      </div>

      <div v-if="errorMessage" class="banner banner-error" role="alert">
        <p>{{ errorMessage }}</p>
      </div>

      <div v-if="isLoading" class="card">
        <p class="empty-text">Завантаження списку користувачів...</p>
      </div>

      <div v-else-if="users.length === 0" class="card">
        <p class="empty-text">Користувачів не знайдено.</p>
      </div>

      <div
        v-else
        class="table-wrapper"
        tabindex="0"
        role="region"
        aria-labelledby="users-table-caption"
      >
        <table class="data-table">
          <caption id="users-table-caption">
            Список користувачів системи
          </caption>
          <thead>
            <tr>
              <th scope="col" class="checkbox-cell">Вибір</th>
              <th scope="col">Username</th>
              <th scope="col">Email</th>
              <th scope="col">Роль</th>
              <th scope="col">Телефон</th>
              <th scope="col">Прізвище</th>
              <th scope="col">Ім’я</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in users"
              :key="item.username"
              :class="{ 'is-selected': selectedUsers.includes(item.username) }"
            >
              <td class="checkbox-cell">
                <input
                  v-model="selectedUsers"
                  type="checkbox"
                  class="checkbox-control"
                  :value="item.username"
                  :disabled="
                    item.username === currentUsername || isDemoModeRestricted
                  "
                  :aria-label="`Обрати користувача ${item.username}`"
                />
              </td>
              <td>
                <strong>{{ item.username }}</strong>
                <span
                  v-if="item.username === currentUsername"
                  class="self-note"
                >
                  (ви)
                </span>
              </td>
              <td>{{ item.email }}</td>
              <td>{{ item.role }}</td>
              <td class="tabular-nums">{{ item.phone || 'Не вказано' }}</td>
              <td>{{ item.surname || 'Не вказано' }}</td>
              <td>{{ item.firstName || 'Не вказано' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</template>

<script>
import { api, ApiError, getErrorMessage, getMeta } from '@/api/client';
import { useSession } from '@/composables/useSession';

export default {
  name: 'AllUsers',
  setup() {
    const { user } = useSession();
    return { currentUser: user };
  },
  data() {
    return {
      users: [],
      selectedUsers: [],
      isLoading: false,
      isMutating: false,
      isDemoModeRestricted: false,
      statusMessage: '',
      errorMessage: '',
    };
  },
  computed: {
    currentUsername() {
      return this.currentUser?.username || '';
    },
  },
  mounted() {
    this.fetchAllUsers();
    this.loadMeta();
  },
  methods: {
    async loadMeta() {
      const meta = await getMeta();
      if (meta.demoMode) {
        this.isDemoModeRestricted = true;
      }
    },
    async fetchAllUsers() {
      this.isLoading = true;
      this.errorMessage = '';
      try {
        const data = await api.get('/admin/users');
        this.users = Array.isArray(data?.users) ? data.users : [];
        const existingSet = new Set(this.users.map((u) => u.username));
        this.selectedUsers = this.selectedUsers.filter(
          (username) =>
            existingSet.has(username) && username !== this.currentUsername
        );
      } catch (error) {
        this.errorMessage = getErrorMessage(
          error,
          'Не вдалося завантажити список користувачів.'
        );
      } finally {
        this.isLoading = false;
      }
    },
    async changeRoles() {
      if (this.selectedUsers.length === 0 || this.isMutating) {
        return;
      }

      this.statusMessage = '';
      this.errorMessage = '';
      this.isMutating = true;

      try {
        const userByUsername = new Map(
          this.users.map((item) => [item.username, item])
        );
        const updates = this.selectedUsers.map((username) => {
          const current = userByUsername.get(username);
          const nextRole = current?.role === 'ADMIN' ? 'BASE' : 'ADMIN';
          return { username, role: nextRole };
        });

        await api.post('/admin/roles', { updates });
        this.selectedUsers = [];
        await this.fetchAllUsers();
        this.statusMessage = 'Ролі обраних користувачів оновлено.';
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.code === 'DEMO_MODE_RESTRICTED'
        ) {
          this.isDemoModeRestricted = true;
        }
        this.errorMessage = getErrorMessage(
          error,
          'Не вдалося змінити ролі користувачів.'
        );
      } finally {
        this.isMutating = false;
      }
    },
    async deleteUsers() {
      if (this.selectedUsers.length === 0 || this.isMutating) {
        return;
      }

      const confirmed = window.confirm(
        `Ви впевнені, що хочете видалити обраних користувачів (${this.selectedUsers.join(', ')})?`
      );
      if (!confirmed) {
        return;
      }

      this.statusMessage = '';
      this.errorMessage = '';
      this.isMutating = true;

      try {
        const usernames = [...this.selectedUsers];
        await api.delete('/admin/users', { usernames });
        this.selectedUsers = [];
        await this.fetchAllUsers();
        this.statusMessage = `Видалено користувачів: ${usernames.join(', ')}.`;
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.code === 'DEMO_MODE_RESTRICTED'
        ) {
          this.isDemoModeRestricted = true;
        }
        this.errorMessage = getErrorMessage(
          error,
          'Не вдалося видалити обраних користувачів.'
        );
      } finally {
        this.isMutating = false;
      }
    },
  },
};
</script>

<style scoped src="./styles/AllUsersStyles.css"></style>
