<template>
  <main id="main-content" tabindex="-1" class="page">
    <div class="container">
      <div class="card auth-card stack">
        <div>
          <h1 class="page-title">Реєстрація</h1>
          <p class="page-subtitle">
            Створіть обліковий запис гостя для онлайн-бронювання.
          </p>
        </div>

        <div v-if="formError" class="banner banner-error" role="alert">
          <p>{{ formError }}</p>
        </div>

        <form class="form-grid" novalidate @submit.prevent="registerUser">
          <div class="field">
            <label for="reg-email" class="field-label">Електронна пошта</label>
            <input
              id="reg-email"
              ref="emailInput"
              v-model="email"
              type="email"
              name="email"
              autocomplete="email"
              spellcheck="false"
              required
              class="input"
              :aria-invalid="errors.email ? 'true' : 'false'"
              :aria-describedby="errors.email ? 'reg-email-error' : undefined"
              @input="clearError('email')"
            />
            <p v-if="errors.email" id="reg-email-error" class="field-error">
              {{ errors.email }}
            </p>
          </div>

          <div class="field">
            <label for="reg-username" class="field-label">
              Логін (Username)
            </label>
            <input
              id="reg-username"
              ref="usernameInput"
              v-model="username"
              type="text"
              name="username"
              autocomplete="username"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              required
              class="input"
              :aria-invalid="errors.username ? 'true' : 'false'"
              :aria-describedby="usernameDescribedBy"
              @input="clearError('username')"
            />
            <p id="reg-username-hint" class="field-hint">
              3-64 символи: латинські літери, цифри, «.», «_» або «-».
            </p>
            <p
              v-if="errors.username"
              id="reg-username-error"
              class="field-error"
            >
              {{ errors.username }}
            </p>
          </div>

          <div class="field">
            <label for="reg-password" class="field-label">Пароль</label>
            <div class="password-wrapper">
              <input
                id="reg-password"
                ref="passwordInput"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                name="password"
                autocomplete="new-password"
                required
                class="input"
                :aria-invalid="errors.password ? 'true' : 'false'"
                :aria-describedby="passwordDescribedBy"
                @input="clearError('password')"
              />
              <button
                type="button"
                class="password-toggle"
                :aria-pressed="String(showPassword)"
                @click="showPassword = !showPassword"
              >
                {{ showPassword ? 'Сховати' : 'Показати' }}
              </button>
            </div>
            <p id="reg-password-hint" class="field-hint">
              Щонайменше 8 символів, без пробілів, велика та мала літери.
            </p>
            <p
              v-if="errors.password"
              id="reg-password-error"
              class="field-error"
            >
              {{ errors.password }}
            </p>
          </div>

          <button
            type="submit"
            class="btn btn-primary"
            :disabled="isSubmitting"
          >
            {{ isSubmitting ? 'Реєстрація...' : 'Зареєструватися' }}
          </button>
        </form>

        <p class="auth-footer">
          Уже маєте акаунт?
          <router-link to="/login">Увійти</router-link>
        </p>
      </div>
    </div>
  </main>
</template>

<script>
import { getErrorMessage } from '@/api/client';
import { useSession } from '@/composables/useSession';
import {
  validateEmail,
  validatePassword,
  validateUsername,
} from '@/pages/validation/allValidation';

export default {
  name: 'RegistrationPage',
  setup() {
    const { register } = useSession();
    return { register };
  },
  data() {
    return {
      email: '',
      username: '',
      password: '',
      errors: {},
      formError: '',
      showPassword: false,
      isSubmitting: false,
    };
  },
  computed: {
    usernameDescribedBy() {
      return this.errors.username
        ? 'reg-username-hint reg-username-error'
        : 'reg-username-hint';
    },
    passwordDescribedBy() {
      return this.errors.password
        ? 'reg-password-hint reg-password-error'
        : 'reg-password-hint';
    },
  },
  methods: {
    clearError(field) {
      delete this.errors[field];
      this.formError = '';
    },
    async registerUser() {
      if (this.isSubmitting) {
        return;
      }

      this.formError = '';
      const emailOk = validateEmail(this.email, this.errors);
      const usernameOk = validateUsername(this.username, this.errors);
      const passwordOk = validatePassword(this.password, this.errors);

      if (!emailOk || !usernameOk || !passwordOk) {
        if (!emailOk) {
          this.$refs.emailInput?.focus();
        } else if (!usernameOk) {
          this.$refs.usernameInput?.focus();
        } else {
          this.$refs.passwordInput?.focus();
        }
        return;
      }

      this.isSubmitting = true;
      try {
        await this.register({
          email: this.email.trim(),
          username: this.username.trim(),
          password: this.password,
        });
        await this.$router.push('/');
      } catch (error) {
        this.formError = getErrorMessage(
          error,
          'Не вдалося зареєструватися. Перевірте введені дані.'
        );
      } finally {
        this.isSubmitting = false;
      }
    },
  },
};
</script>

<style scoped src="./styles/RegistrStyle.css"></style>
