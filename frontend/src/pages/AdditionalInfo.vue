<template>
  <main id="main-content" tabindex="-1" class="page">
    <div class="container">
      <div class="card profile-card stack">
        <div>
          <h1 class="page-title">Профіль гостя</h1>
          <p class="page-subtitle">
            Контактні дані для оформлення бронювання та зв’язку з рецепцією.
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

        <div v-if="formError" class="banner banner-error" role="alert">
          <p>{{ formError }}</p>
        </div>

        <div v-if="isLoading" class="banner banner-info" role="status">
          <p>Завантаження профілю...</p>
        </div>

        <form v-else class="form-grid" novalidate @submit.prevent="saveProfile">
          <div class="field">
            <label for="profile-first-name" class="field-label">Ім’я</label>
            <input
              id="profile-first-name"
              ref="firstNameInput"
              v-model="firstName"
              type="text"
              name="firstName"
              autocomplete="given-name"
              maxlength="100"
              required
              class="input"
              :aria-invalid="errors.firstName ? 'true' : 'false'"
              :aria-describedby="
                errors.firstName ? 'profile-first-name-error' : undefined
              "
              @input="clearError('firstName')"
            />
            <p
              v-if="errors.firstName"
              id="profile-first-name-error"
              class="field-error"
            >
              {{ errors.firstName }}
            </p>
          </div>

          <div class="field">
            <label for="profile-surname" class="field-label">Прізвище</label>
            <input
              id="profile-surname"
              ref="surnameInput"
              v-model="surname"
              type="text"
              name="surname"
              autocomplete="family-name"
              maxlength="100"
              required
              class="input"
              :aria-invalid="errors.surname ? 'true' : 'false'"
              :aria-describedby="
                errors.surname ? 'profile-surname-error' : undefined
              "
              @input="clearError('surname')"
            />
            <p
              v-if="errors.surname"
              id="profile-surname-error"
              class="field-error"
            >
              {{ errors.surname }}
            </p>
          </div>

          <div class="field">
            <label for="profile-phone" class="field-label">
              Номер телефону
            </label>
            <input
              id="profile-phone"
              ref="phoneInput"
              v-model="phone"
              type="tel"
              name="phone"
              autocomplete="tel"
              maxlength="32"
              placeholder="+38(050) 000-01-01"
              required
              class="input"
              :aria-invalid="errors.phone ? 'true' : 'false'"
              :aria-describedby="phoneDescribedBy"
              @input="clearError('phone')"
            />
            <p id="profile-phone-hint" class="field-hint">
              Від 5 до 32 символів: цифри, «+», дужки, пробіли або дефіс.
            </p>
            <p v-if="errors.phone" id="profile-phone-error" class="field-error">
              {{ errors.phone }}
            </p>
          </div>

          <div class="actions-row">
            <button
              type="submit"
              class="btn btn-primary"
              :disabled="isSubmitting"
            >
              {{
                isSubmitting
                  ? 'Збереження...'
                  : hasProfile
                    ? 'Оновити профіль'
                    : 'Зберегти профіль'
              }}
            </button>
            <router-link to="/" class="btn btn-secondary">
              На головну
            </router-link>
          </div>
        </form>
      </div>
    </div>
  </main>
</template>

<script>
import { api, getErrorMessage } from '@/api/client';
import {
  validateFirstName,
  validatePhone,
  validateSurname,
} from '@/pages/validation/allValidation';

export default {
  name: 'AdditionalInfo',
  data() {
    return {
      firstName: '',
      surname: '',
      phone: '',
      errors: {},
      formError: '',
      statusMessage: '',
      hasProfile: false,
      isLoading: false,
      isSubmitting: false,
    };
  },
  computed: {
    phoneDescribedBy() {
      return this.errors.phone
        ? 'profile-phone-hint profile-phone-error'
        : 'profile-phone-hint';
    },
  },
  mounted() {
    this.loadProfile();
  },
  methods: {
    clearError(field) {
      delete this.errors[field];
      this.formError = '';
      this.statusMessage = '';
    },
    async loadProfile() {
      this.isLoading = true;
      this.formError = '';
      try {
        const data = await api.get('/me/profile');
        const profile = data?.profile || {};
        this.firstName = profile.firstName || '';
        this.surname = profile.surname || '';
        this.phone = profile.phone || '';
        this.hasProfile = Boolean(
          profile.firstName || profile.surname || profile.phone
        );
      } catch (error) {
        this.formError = getErrorMessage(
          error,
          'Не вдалося завантажити дані профілю.'
        );
      } finally {
        this.isLoading = false;
      }
    },
    async saveProfile() {
      if (this.isSubmitting) {
        return;
      }

      this.formError = '';
      this.statusMessage = '';

      const firstOk = validateFirstName(this.firstName, this.errors);
      const surnameOk = validateSurname(this.surname, this.errors);
      const phoneOk = validatePhone(this.phone, this.errors);

      if (!firstOk || !surnameOk || !phoneOk) {
        if (!firstOk) {
          this.$refs.firstNameInput?.focus();
        } else if (!surnameOk) {
          this.$refs.surnameInput?.focus();
        } else {
          this.$refs.phoneInput?.focus();
        }
        return;
      }

      this.isSubmitting = true;
      try {
        const data = await api.put('/me/profile', {
          firstName: this.firstName.trim(),
          surname: this.surname.trim(),
          phone: this.phone.trim(),
        });
        const saved = data?.profile;
        if (saved) {
          this.firstName = saved.firstName || '';
          this.surname = saved.surname || '';
          this.phone = saved.phone || '';
        }
        this.hasProfile = true;
        this.statusMessage = 'Контактні дані профілю успішно збережено.';
      } catch (error) {
        this.formError = getErrorMessage(error, 'Не вдалося зберегти профіль.');
      } finally {
        this.isSubmitting = false;
      }
    },
  },
};
</script>

<style scoped src="./styles/AddInfoStyle.css"></style>
