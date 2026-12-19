<template>
  <main id="main-content" tabindex="-1" class="page">
    <div class="container">
      <div class="card auth-card stack">
        <div>
          <h1 class="page-title">Вхід у систему</h1>
          <p class="page-subtitle">
            Увійдіть, щоб керувати бронюваннями та профілем гостя.
          </p>
        </div>

        <div v-if="formError" class="banner banner-error" role="alert">
          <p>{{ formError }}</p>
        </div>

        <form class="form-grid" novalidate @submit.prevent="loginUser">
          <div class="field">
            <label for="login-email" class="field-label"
              >Електронна пошта</label
            >
            <input
              id="login-email"
              ref="emailInput"
              v-model="form.email"
              type="email"
              name="email"
              autocomplete="username"
              spellcheck="false"
              required
              class="input"
              :aria-invalid="errors.email ? 'true' : 'false'"
              :aria-describedby="errors.email ? 'login-email-error' : undefined"
              @input="clearError('email')"
            />
            <p v-if="errors.email" id="login-email-error" class="field-error">
              {{ errors.email }}
            </p>
          </div>

          <div class="field">
            <label for="login-password" class="field-label">Пароль</label>
            <div class="password-wrapper">
              <input
                id="login-password"
                ref="passwordInput"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                name="password"
                autocomplete="current-password"
                required
                class="input"
                :aria-invalid="errors.password ? 'true' : 'false'"
                :aria-describedby="
                  errors.password ? 'login-password-error' : undefined
                "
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
            <p
              v-if="errors.password"
              id="login-password-error"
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
            {{ isSubmitting ? 'Виконується вхід...' : 'Увійти' }}
          </button>
        </form>

        <section
          v-if="demoMode"
          class="demo-box"
          aria-labelledby="demo-login-heading"
        >
          <h2 id="demo-login-heading" class="demo-title">Швидкий демо-вхід</h2>
          <p class="demo-details">
            Оберіть готовий демо-акаунт для швидкого ознайомлення із системою:
          </p>
          <div class="demo-actions">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="isSubmitting"
              @click="loginAsDemo('guest')"
            >
              Увійти як Гість (demo_guest)
            </button>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="isSubmitting"
              @click="loginAsDemo('admin')"
            >
              Увійти як Адмін (demo_admin)
            </button>
          </div>
        </section>

        <p class="auth-footer">
          Ще немає акаунта?
          <router-link to="/registration">Зареєструватися</router-link>
        </p>
      </div>
    </div>
  </main>
</template>

<script>
import { getErrorMessage, getMeta } from '@/api/client';
import { useSession } from '@/composables/useSession';
import {
  validateEmail,
  validatePassword,
} from '@/pages/validation/allValidation';

const DEMO_ACCOUNTS = {
  guest: {
    email: 'guest@hotel-demo.example.test',
    password: 'DemoGuest123!',
  },
  admin: {
    email: 'admin@hotel-demo.example.test',
    password: 'DemoAdmin123!',
  },
};

export default {
  name: 'LoginPage',
  setup() {
    const { login } = useSession();
    return { login };
  },
  data() {
    return {
      form: {
        email: '',
        password: '',
      },
      errors: {},
      formError: '',
      showPassword: false,
      isSubmitting: false,
      demoMode: false,
    };
  },
  async mounted() {
    const meta = await getMeta();
    this.demoMode = Boolean(meta.demoMode);
  },
  methods: {
    clearError(field) {
      delete this.errors[field];
      this.formError = '';
    },
    async loginAsDemo(roleKey) {
      if (!this.demoMode || this.isSubmitting) {
        return;
      }
      const account = DEMO_ACCOUNTS[roleKey];
      if (!account) {
        return;
      }
      this.form.email = account.email;
      this.form.password = account.password;
      this.errors = {};
      this.formError = '';
      await this.loginUser();
    },
    getSafeRedirectTarget() {
      const target = this.$route.query.redirect;
      if (
        typeof target === 'string' &&
        target.startsWith('/') &&
        !target.startsWith('//')
      ) {
        return target;
      }
      return '/';
    },
    async loginUser() {
      if (this.isSubmitting) {
        return;
      }

      this.formError = '';
      const emailOk = validateEmail(this.form.email, this.errors);
      const passwordOk = validatePassword(this.form.password, this.errors, {
        isLogin: true,
      });

      if (!emailOk || !passwordOk) {
        if (!emailOk) {
          this.$refs.emailInput?.focus();
        } else {
          this.$refs.passwordInput?.focus();
        }
        return;
      }

      this.isSubmitting = true;
      try {
        await this.login({
          email: this.form.email.trim(),
          password: this.form.password,
        });
        await this.$router.push(this.getSafeRedirectTarget());
      } catch (error) {
        this.formError = getErrorMessage(
          error,
          'Не вдалося увійти. Перевірте введені дані.'
        );
      } finally {
        this.isSubmitting = false;
      }
    },
  },
};
</script>

<style scoped src="./styles/LoginStyle.css"></style>
