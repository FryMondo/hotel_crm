<template>
  <main id="main-content" tabindex="-1" class="page">
    <div class="container stack">
      <div class="page-header">
        <div>
          <h1 class="page-title">Мої бронювання</h1>
          <p class="page-subtitle">
            Перегляд ваших бронювань та редагування дат або кількості гостей для
            обраного запису.
          </p>
        </div>
        <router-link to="/reservation" class="btn btn-primary btn-sm">
          Нове бронювання
        </router-link>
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

      <div v-if="isLoading" class="card">
        <p class="empty-text">Завантаження бронювань...</p>
      </div>

      <div v-else-if="reservations.length === 0" class="card stack">
        <p class="empty-text">У вас ще немає жодного бронювання.</p>
        <div>
          <router-link to="/reservation" class="btn btn-primary">
            Створити бронювання
          </router-link>
        </div>
      </div>

      <template v-else>
        <section class="card stack" aria-labelledby="edit-reservation-heading">
          <h2 id="edit-reservation-heading" class="section-heading">
            Зміна бронювання
          </h2>

          <form
            class="form-grid form-grid-2"
            novalidate
            @submit.prevent="changeReserve"
          >
            <div class="field">
              <label for="edit-res-id" class="field-label">Бронювання</label>
              <select
                id="edit-res-id"
                ref="reservationSelect"
                v-model="selectedReservationId"
                name="reservationId"
                class="select"
                :aria-invalid="errors.selectedRoom ? 'true' : 'false'"
                :aria-describedby="
                  errors.selectedRoom ? 'edit-res-id-error' : undefined
                "
                @change="handleReservationSelect"
              >
                <option value="" disabled>Оберіть бронювання</option>
                <option
                  v-for="item in reservations"
                  :key="item.id"
                  :value="item.id"
                >
                  №{{ item.roomNumberID }} ({{ item.roomType }}): з
                  {{ formatDate(item.startDate) }} по
                  {{ formatDate(item.endDate) }}
                </option>
              </select>
              <p
                v-if="errors.selectedRoom"
                id="edit-res-id-error"
                class="field-error"
              >
                {{ errors.selectedRoom }}
              </p>
            </div>

            <div class="field">
              <label for="edit-res-people" class="field-label">
                Кількість гостей
              </label>
              <select
                id="edit-res-people"
                ref="peopleSelect"
                v-model="numberOfPeople"
                name="numberOfPeople"
                class="select"
                :disabled="!selectedReservation"
                :aria-invalid="errors.numberOfPeople ? 'true' : 'false'"
                :aria-describedby="
                  errors.numberOfPeople ? 'edit-res-people-error' : undefined
                "
                @change="clearError('numberOfPeople')"
              >
                <option
                  v-for="count in peopleCountOptions"
                  :key="count"
                  :value="count"
                >
                  {{ count }}
                </option>
              </select>
              <p
                v-if="errors.numberOfPeople"
                id="edit-res-people-error"
                class="field-error"
              >
                {{ errors.numberOfPeople }}
              </p>
            </div>

            <div class="field">
              <label for="edit-start-date" class="field-label">
                Дата заїзду
              </label>
              <input
                id="edit-start-date"
                ref="startDateInput"
                v-model="startDate"
                type="date"
                name="startDate"
                :min="minStartDate"
                :disabled="!selectedReservation"
                required
                class="input"
                :aria-invalid="errors.startDate ? 'true' : 'false'"
                :aria-describedby="
                  errors.startDate ? 'edit-start-date-error' : undefined
                "
                @input="clearError('startDate')"
              />
              <p
                v-if="errors.startDate"
                id="edit-start-date-error"
                class="field-error"
              >
                {{ errors.startDate }}
              </p>
            </div>

            <div class="field">
              <label for="edit-end-date" class="field-label">
                Дата виїзду
              </label>
              <input
                id="edit-end-date"
                ref="endDateInput"
                v-model="endDate"
                type="date"
                name="endDate"
                :min="minEndDate"
                :disabled="!selectedReservation"
                required
                class="input"
                :aria-invalid="errors.endDate ? 'true' : 'false'"
                :aria-describedby="
                  errors.endDate ? 'edit-end-date-error' : undefined
                "
                @input="clearError('endDate')"
              />
              <p
                v-if="errors.endDate"
                id="edit-end-date-error"
                class="field-error"
              >
                {{ errors.endDate }}
              </p>
            </div>

            <div class="actions-row field-full">
              <button
                type="submit"
                class="btn btn-primary"
                :disabled="isSubmitting || !selectedReservation"
              >
                {{ isSubmitting ? 'Збереження...' : 'Зберегти зміни' }}
              </button>
            </div>
          </form>
        </section>

        <div
          class="table-wrapper"
          tabindex="0"
          role="region"
          aria-labelledby="reserved-table-caption"
        >
          <table class="data-table">
            <caption id="reserved-table-caption">
              Ваші бронювання
            </caption>
            <thead>
              <tr>
                <th scope="col">Номер</th>
                <th scope="col">Тип</th>
                <th scope="col">Заїзд</th>
                <th scope="col">Виїзд</th>
                <th scope="col">Гостей</th>
                <th scope="col">Ціна за ніч</th>
                <th scope="col">Дія</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="reservation in reservations"
                :key="reservation.id"
                :class="{
                  'is-selected': reservation.id === selectedReservationId,
                }"
              >
                <td class="tabular-nums">
                  <strong>{{ reservation.roomNumberID }}</strong>
                </td>
                <td>{{ reservation.roomType }}</td>
                <td class="tabular-nums">
                  {{ formatDate(reservation.startDate) }}
                </td>
                <td class="tabular-nums">
                  {{ formatDate(reservation.endDate) }}
                </td>
                <td class="tabular-nums">{{ reservation.numberOfPeople }}</td>
                <td class="tabular-nums">
                  {{ formatPrice(reservation.roomCost) }} грн
                </td>
                <td>
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    :aria-label="`Редагувати бронювання номера ${reservation.roomNumberID}`"
                    @click="selectReservationForEdit(reservation)"
                  >
                    Редагувати
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </div>
  </main>
</template>

<script>
import { api, getErrorMessage } from '@/api/client';
import {
  addDaysIso,
  formatDisplayDate,
  getHotelTodayIso,
  validateEndDate,
  validateNumberOfPeople,
  validateStartDate,
} from '@/pages/validation/allValidation';

export default {
  name: 'ReservedRooms',
  data() {
    return {
      reservations: [],
      selectedReservationId: '',
      startDate: '',
      endDate: '',
      numberOfPeople: 1,
      errors: {},
      formError: '',
      statusMessage: '',
      isLoading: false,
      isSubmitting: false,
    };
  },
  computed: {
    minStartDate() {
      return getHotelTodayIso();
    },
    minEndDate() {
      if (this.startDate && this.startDate >= this.minStartDate) {
        return addDaysIso(this.startDate, 1);
      }
      return addDaysIso(this.minStartDate, 1);
    },
    selectedReservation() {
      return (
        this.reservations.find(
          (item) => Number(item.id) === Number(this.selectedReservationId)
        ) || null
      );
    },
    peopleCountOptions() {
      const max = this.selectedReservation
        ? this.selectedReservation.placesInRoom
        : 1;
      return Array.from({ length: max }, (_, index) => index + 1);
    },
  },
  mounted() {
    this.fetchReservations();
  },
  methods: {
    formatDate(isoDate) {
      return formatDisplayDate(isoDate);
    },
    formatPrice(value) {
      return Number(value).toLocaleString('uk-UA');
    },
    clearError(field) {
      delete this.errors[field];
      this.formError = '';
    },
    populateFormFromReservation(reservation) {
      if (!reservation) {
        return;
      }
      this.selectedReservationId = reservation.id;
      this.startDate = reservation.startDate;
      this.endDate = reservation.endDate;
      this.numberOfPeople = reservation.numberOfPeople;
      this.errors = {};
    },
    handleReservationSelect() {
      this.clearError('selectedRoom');
      this.formError = '';
      this.statusMessage = '';
      if (this.selectedReservation) {
        this.populateFormFromReservation(this.selectedReservation);
      }
    },
    selectReservationForEdit(reservation) {
      this.formError = '';
      this.statusMessage = '';
      this.populateFormFromReservation(reservation);
      this.$nextTick(() => {
        this.$refs.startDateInput?.focus();
      });
    },
    async fetchReservations({ keepCurrentSelection = true } = {}) {
      this.isLoading = true;
      try {
        const data = await api.get('/me/reservations');
        const list = Array.isArray(data?.reservations) ? data.reservations : [];
        this.reservations = list;

        if (list.length === 0) {
          this.selectedReservationId = '';
          this.startDate = '';
          this.endDate = '';
          this.numberOfPeople = 1;
          return;
        }

        const existing = keepCurrentSelection
          ? list.find(
              (item) => Number(item.id) === Number(this.selectedReservationId)
            )
          : null;

        this.populateFormFromReservation(existing || list[0]);
      } catch (error) {
        this.formError = getErrorMessage(
          error,
          'Не вдалося завантажити ваші бронювання.'
        );
      } finally {
        this.isLoading = false;
      }
    },
    async changeReserve() {
      if (this.isSubmitting) {
        return;
      }

      this.formError = '';
      this.statusMessage = '';

      if (!this.selectedReservation) {
        this.errors.selectedRoom = 'Оберіть бронювання для редагування';
        this.$refs.reservationSelect?.focus();
        return;
      }

      const startOk = validateStartDate(
        this.startDate,
        this.endDate,
        this.errors
      );
      const endOk = validateEndDate(this.startDate, this.endDate, this.errors);
      const peopleOk = validateNumberOfPeople(
        this.numberOfPeople,
        this.errors,
        this.selectedReservation.placesInRoom
      );

      if (!startOk || !endOk || !peopleOk) {
        if (!startOk) {
          this.$refs.startDateInput?.focus();
        } else if (!endOk) {
          this.$refs.endDateInput?.focus();
        } else {
          this.$refs.peopleSelect?.focus();
        }
        return;
      }

      this.isSubmitting = true;
      try {
        const targetId = Number(this.selectedReservation.id);
        const result = await api.patch(`/reservations/${targetId}`, {
          startDate: this.startDate,
          endDate: this.endDate,
          numberOfPeople: Number(this.numberOfPeople),
        });
        await this.fetchReservations({ keepCurrentSelection: true });
        const updated = result?.reservation;
        this.statusMessage = updated
          ? `Бронювання номера №${updated.roomNumberID} оновлено (з ${this.formatDate(updated.startDate)} по ${this.formatDate(updated.endDate)}).`
          : 'Бронювання успішно оновлено.';
      } catch (error) {
        // Keep entered values intact on 409/400/error.
        this.formError = getErrorMessage(
          error,
          'Не вдалося оновити бронювання.'
        );
      } finally {
        this.isSubmitting = false;
      }
    },
  },
};
</script>

<style scoped src="./styles/ReservedStyles.css"></style>
