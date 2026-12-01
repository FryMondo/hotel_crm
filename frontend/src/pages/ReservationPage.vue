<template>
  <main id="main-content" tabindex="-1" class="page">
    <div class="container">
      <div class="card reservation-card stack">
        <div>
          <h1 class="page-title">Бронювання номера</h1>
          <p class="page-subtitle">
            Оберіть дати заїзду та виїзду в часовому поясі Києва, щоб побачити
            доступні номери.
          </p>
        </div>

        <div
          v-if="successMessage"
          class="banner banner-success"
          role="status"
          aria-live="polite"
        >
          <p>
            {{ successMessage }}
            <router-link to="/reserved">Переглянути мої бронювання</router-link>
          </p>
        </div>

        <div v-if="formError" class="banner banner-error" role="alert">
          <p>{{ formError }}</p>
        </div>

        <form class="form-grid" novalidate @submit.prevent="reserveRoom">
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="res-start-date" class="field-label">
                Дата заїзду
              </label>
              <input
                id="res-start-date"
                ref="startDateInput"
                v-model="startDate"
                type="date"
                name="startDate"
                :min="minStartDate"
                required
                class="input"
                :aria-invalid="errors.startDate ? 'true' : 'false'"
                :aria-describedby="
                  errors.startDate ? 'res-start-date-error' : undefined
                "
                @input="handleDateInput('startDate')"
              />
              <p
                v-if="errors.startDate"
                id="res-start-date-error"
                class="field-error"
              >
                {{ errors.startDate }}
              </p>
            </div>

            <div class="field">
              <label for="res-end-date" class="field-label">
                Дата виїзду
              </label>
              <input
                id="res-end-date"
                ref="endDateInput"
                v-model="endDate"
                type="date"
                name="endDate"
                :min="minEndDate"
                required
                class="input"
                :aria-invalid="errors.endDate ? 'true' : 'false'"
                :aria-describedby="
                  errors.endDate ? 'res-end-date-error' : undefined
                "
                @input="handleDateInput('endDate')"
              />
              <p
                v-if="errors.endDate"
                id="res-end-date-error"
                class="field-error"
              >
                {{ errors.endDate }}
              </p>
            </div>
          </div>

          <div
            v-if="isLoadingRooms"
            class="banner banner-info"
            role="status"
            aria-live="polite"
          >
            <p>Перевіряємо вільні номери на обрані дати...</p>
          </div>

          <div
            v-else-if="availabilityError"
            class="banner banner-error"
            role="alert"
          >
            <p>{{ availabilityError }}</p>
          </div>

          <div
            v-else-if="hasCheckedAvailability && availableRooms.length === 0"
            class="banner banner-warning"
            role="status"
            aria-live="polite"
          >
            <p>
              Вільних номерів на ці дати немає. Спробуйте обрати інший період.
            </p>
          </div>

          <div class="field">
            <label for="res-room" class="field-label">Вільний номер</label>
            <select
              id="res-room"
              ref="roomSelect"
              v-model="selectedRoom"
              name="roomNumber"
              class="select"
              :disabled="isLoadingRooms || availableRooms.length === 0"
              :aria-invalid="errors.selectedRoom ? 'true' : 'false'"
              :aria-describedby="
                errors.selectedRoom ? 'res-room-error' : undefined
              "
              @change="handleRoomChange"
            >
              <option value="" disabled>
                {{
                  availableRooms.length > 0
                    ? 'Оберіть номер'
                    : 'Спочатку оберіть коректні дати'
                }}
              </option>
              <option
                v-for="room in availableRooms"
                :key="room.roomNumber"
                :value="room.roomNumber"
              >
                №{{ room.roomNumber }} ({{ room.roomType }}, до
                {{ room.placesInRoom }} гостей,
                {{ formatPrice(room.roomCost) }} грн/ніч)
              </option>
            </select>
            <p
              v-if="errors.selectedRoom"
              id="res-room-error"
              class="field-error"
            >
              {{ errors.selectedRoom }}
            </p>
          </div>

          <div class="field">
            <label for="res-people" class="field-label">Кількість гостей</label>
            <select
              id="res-people"
              ref="peopleSelect"
              v-model="numberOfPeople"
              name="numberOfPeople"
              class="select"
              :disabled="!selectedRoomInfo"
              :aria-invalid="errors.numberOfPeople ? 'true' : 'false'"
              :aria-describedby="
                errors.numberOfPeople ? 'res-people-error' : undefined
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
              id="res-people-error"
              class="field-error"
            >
              {{ errors.numberOfPeople }}
            </p>
          </div>

          <div v-if="selectedRoomInfo && stayNights > 0" class="stay-summary">
            <p>
              Тривалість: <strong class="tabular-nums">{{ stayNights }}</strong>
              {{ nightsLabel(stayNights) }}
            </p>
            <p>
              Орієнтовна вартість:
              <strong class="tabular-nums">{{
                formatPrice(selectedRoomInfo.roomCost * stayNights)
              }}</strong>
              грн
            </p>
          </div>

          <div class="actions-row">
            <button
              type="submit"
              class="btn btn-primary"
              :disabled="isSubmitting || isLoadingRooms"
            >
              {{ isSubmitting ? 'Бронювання...' : 'Забронювати' }}
            </button>
            <router-link to="/rooms" class="btn btn-secondary">
              Переглянути всі номери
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
  addDaysIso,
  calculateNights,
  formatDisplayDate,
  getHotelTodayIso,
  validateEndDate,
  validateNumberOfPeople,
  validateSelectedRoom,
  validateStartDate,
} from '@/pages/validation/allValidation';

export default {
  name: 'ReservationPage',
  data() {
    return {
      startDate: '',
      endDate: '',
      selectedRoom: '',
      numberOfPeople: 1,
      availableRooms: [],
      errors: {},
      formError: '',
      successMessage: '',
      availabilityError: '',
      isLoadingRooms: false,
      hasCheckedAvailability: false,
      isSubmitting: false,
      availabilityRequestSeq: 0,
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
    stayNights() {
      return calculateNights(this.startDate, this.endDate);
    },
    selectedRoomInfo() {
      return (
        this.availableRooms.find(
          (room) => Number(room.roomNumber) === Number(this.selectedRoom)
        ) || null
      );
    },
    peopleCountOptions() {
      const max = this.selectedRoomInfo
        ? this.selectedRoomInfo.placesInRoom
        : 1;
      return Array.from({ length: max }, (_, index) => index + 1);
    },
  },
  watch: {
    startDate() {
      this.onDateRangeChanged();
    },
    endDate() {
      this.onDateRangeChanged();
    },
  },
  methods: {
    formatPrice(value) {
      return Number(value).toLocaleString('uk-UA');
    },
    nightsLabel(nights) {
      const mod10 = nights % 10;
      const mod100 = nights % 100;
      if (mod10 === 1 && mod100 !== 11) {
        return 'ніч';
      }
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
        return 'ночі';
      }
      return 'ночей';
    },
    clearError(field) {
      delete this.errors[field];
      this.formError = '';
    },
    handleDateInput(field) {
      this.clearError(field);
      this.successMessage = '';
    },
    handleRoomChange() {
      this.clearError('selectedRoom');
      this.clearError('numberOfPeople');
      if (
        this.selectedRoomInfo &&
        Number(this.numberOfPeople) > this.selectedRoomInfo.placesInRoom
      ) {
        this.numberOfPeople = this.selectedRoomInfo.placesInRoom;
      } else if (!this.numberOfPeople) {
        this.numberOfPeople = 1;
      }
    },
    hasValidDateRangeForFetch() {
      if (!this.startDate || !this.endDate) {
        return false;
      }
      const probeErrors = {};
      return (
        validateStartDate(this.startDate, this.endDate, probeErrors) &&
        validateEndDate(this.startDate, this.endDate, probeErrors)
      );
    },
    onDateRangeChanged() {
      this.availabilityError = '';
      if (!this.hasValidDateRangeForFetch()) {
        this.availabilityRequestSeq += 1;
        this.isLoadingRooms = false;
        this.hasCheckedAvailability = false;
        this.availableRooms = [];
        this.selectedRoom = '';
        return;
      }
      this.fetchAvailableRooms();
    },
    async fetchAvailableRooms({ preserveSelectionOnKeep = true } = {}) {
      const seq = ++this.availabilityRequestSeq;
      this.isLoadingRooms = true;
      this.availabilityError = '';

      try {
        const data = await api.get('/rooms/available', {
          query: {
            startDate: this.startDate,
            endDate: this.endDate,
            guests: 1,
          },
        });
        if (seq !== this.availabilityRequestSeq) {
          return;
        }
        const rooms = Array.isArray(data?.rooms) ? data.rooms : [];
        this.availableRooms = rooms;
        this.hasCheckedAvailability = true;

        const stillAvailable = rooms.some(
          (room) => Number(room.roomNumber) === Number(this.selectedRoom)
        );
        if (!preserveSelectionOnKeep || !stillAvailable) {
          this.selectedRoom = '';
        }
        if (
          this.selectedRoomInfo &&
          Number(this.numberOfPeople) > this.selectedRoomInfo.placesInRoom
        ) {
          this.numberOfPeople = this.selectedRoomInfo.placesInRoom;
        }
      } catch (error) {
        if (seq !== this.availabilityRequestSeq) {
          return;
        }
        this.availableRooms = [];
        this.hasCheckedAvailability = false;
        this.availabilityError = getErrorMessage(
          error,
          'Не вдалося перевірити доступні номери.'
        );
      } finally {
        if (seq === this.availabilityRequestSeq) {
          this.isLoadingRooms = false;
        }
      }
    },
    async reserveRoom() {
      if (this.isSubmitting) {
        return;
      }

      this.formError = '';
      this.successMessage = '';

      const startOk = validateStartDate(
        this.startDate,
        this.endDate,
        this.errors
      );
      const endOk = validateEndDate(this.startDate, this.endDate, this.errors);
      const roomOk = validateSelectedRoom(this.selectedRoom, this.errors);
      const maxPlaces = this.selectedRoomInfo
        ? this.selectedRoomInfo.placesInRoom
        : 50;
      const peopleOk = validateNumberOfPeople(
        this.numberOfPeople,
        this.errors,
        maxPlaces
      );

      if (!startOk || !endOk || !roomOk || !peopleOk) {
        if (!startOk) {
          this.$refs.startDateInput?.focus();
        } else if (!endOk) {
          this.$refs.endDateInput?.focus();
        } else if (!roomOk) {
          this.$refs.roomSelect?.focus();
        } else {
          this.$refs.peopleSelect?.focus();
        }
        return;
      }

      this.isSubmitting = true;
      try {
        const result = await api.post('/reservations', {
          roomNumber: Number(this.selectedRoom),
          startDate: this.startDate,
          endDate: this.endDate,
          numberOfPeople: Number(this.numberOfPeople),
        });
        const booked = result?.reservation;
        this.successMessage = booked
          ? `Номер №${booked.roomNumberID} успішно заброньовано (з ${formatDisplayDate(this.startDate)} по ${formatDisplayDate(this.endDate)}).`
          : 'Бронювання успішно створено.';
        this.selectedRoom = '';
        this.numberOfPeople = 1;
        await this.fetchAvailableRooms({ preserveSelectionOnKeep: false });
      } catch (error) {
        // Keep all entered form values intact on 409/400/error.
        this.formError = getErrorMessage(
          error,
          'Не вдалося завершити бронювання.'
        );
      } finally {
        this.isSubmitting = false;
      }
    },
  },
};
</script>

<style scoped src="./styles/ReserveStyle.css"></style>
