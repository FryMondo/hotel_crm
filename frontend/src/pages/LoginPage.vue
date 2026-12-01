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

        <div class="demo-box">
          <p class="demo-title">Демо-доступ для ознайомлення</p>
          <p class="demo-details">
            Гість: <code>guest@hotel-demo.example.test</code> /
            <code>DemoGuest123!</code>
          </p>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="isSubmitting"
            @click="fillDemoGuest"
          >
            Підставити дані демо-гостя
          </button>
        </div>

        <p class="auth-footer">
          Ще немає акаунта?
          <router-link to="/registration">Зареєструватися</router-link>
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
} from '@/pages/validation/allValidation';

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
    };
  },
  methods: {
    clearError(field) {
      delete this.errors[field];
      this.formError = '';
    },
    fillDemoGuest() {
      this.form.email = 'guest@hotel-demo.example.test';
      this.form.password = 'DemoGuest123!';
      this.errors = {};
      this.formError = '';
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
