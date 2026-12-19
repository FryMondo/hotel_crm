<template>
  <main id="main-content" tabindex="-1" class="page">
    <div class="container stack">
      <div class="page-header">
        <div>
          <h1 class="page-title">Номери готелю</h1>
          <p class="page-subtitle">
            Актуальний перелік доступних категорій номерів, площі та вартості
            проживання за ніч.
          </p>
        </div>
        <div class="actions-row">
          <router-link to="/reservation" class="btn btn-primary btn-sm">
            Забронювати номер
          </router-link>
          <button
            v-if="isAdmin"
            type="button"
            class="btn btn-danger btn-sm"
            :disabled="
              selectedRooms.length === 0 || isDeleting || isDemoModeRestricted
            "
            @click="deleteRooms"
          >
            {{
              isDeleting
                ? 'Видалення...'
                : `Видалити обрані (${selectedRooms.length})`
            }}
          </button>
        </div>
      </div>

      <div
        v-if="isAdmin && isDemoModeRestricted"
        class="banner banner-warning"
        role="status"
      >
        <p>
          Увімкнено демонстраційний режим (DEMO_MODE): створення, редагування та
          видалення номерів адміністратором вимкнено.
        </p>
      </div>

      <div v-if="statusMessage" class="banner banner-success" role="status">
        <p>{{ statusMessage }}</p>
      </div>

      <div v-if="errorMessage" class="banner banner-error" role="alert">
        <p>{{ errorMessage }}</p>
      </div>

      <section
        v-if="isAdmin"
        class="card stack"
        aria-labelledby="room-editor-heading"
      >
        <div class="editor-header">
          <h2 id="room-editor-heading" class="section-heading">
            {{ formTitle }}
          </h2>
          <button
            v-if="mode === 'edit'"
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="isSubmitting"
            @click="cancelEdit"
          >
            Скасувати редагування
          </button>
        </div>

        <form
          class="form-grid form-grid-2"
          novalidate
          @submit.prevent="submitForm"
        >
          <div class="field">
            <label for="room-number" class="field-label">Номер кімнати</label>
            <input
              id="room-number"
              ref="roomNumberInput"
              v-model="roomNumber"
              type="number"
              min="1"
              max="99999"
              step="1"
              required
              :disabled="mode === 'edit'"
              class="input"
              :aria-invalid="errors.roomNumber ? 'true' : 'false'"
              :aria-describedby="
                errors.roomNumber ? 'room-number-error' : undefined
              "
              @input="clearError('roomNumber')"
            />
            <p
              v-if="errors.roomNumber"
              id="room-number-error"
              class="field-error"
            >
              {{ errors.roomNumber }}
            </p>
          </div>

          <div class="field">
            <label for="room-type" class="field-label">Тип номера</label>
            <input
              id="room-type"
              ref="roomTypeInput"
              v-model="roomType"
              type="text"
              maxlength="64"
              required
              class="input"
              :aria-invalid="errors.roomType ? 'true' : 'false'"
              :aria-describedby="
                errors.roomType ? 'room-type-error' : undefined
              "
              @input="clearError('roomType')"
            />
            <p v-if="errors.roomType" id="room-type-error" class="field-error">
              {{ errors.roomType }}
            </p>
          </div>

          <div class="field">
            <label for="room-count" class="field-label">Кількість кімнат</label>
            <input
              id="room-count"
              ref="numberOfRoomsInput"
              v-model="numberOfRooms"
              type="number"
              min="1"
              max="20"
              step="1"
              required
              class="input"
              :aria-invalid="errors.numberOfRooms ? 'true' : 'false'"
              :aria-describedby="
                errors.numberOfRooms ? 'room-count-error' : undefined
              "
              @input="clearError('numberOfRooms')"
            />
            <p
              v-if="errors.numberOfRooms"
              id="room-count-error"
              class="field-error"
            >
              {{ errors.numberOfRooms }}
            </p>
          </div>

          <div class="field">
            <label for="room-area" class="field-label">Площа (м²)</label>
            <input
              id="room-area"
              ref="roomAreaInput"
              v-model="roomArea"
              type="number"
              min="1"
              max="1000"
              step="1"
              required
              class="input"
              :aria-invalid="errors.roomArea ? 'true' : 'false'"
              :aria-describedby="
                errors.roomArea ? 'room-area-error' : undefined
              "
              @input="clearError('roomArea')"
            />
            <p v-if="errors.roomArea" id="room-area-error" class="field-error">
              {{ errors.roomArea }}
            </p>
          </div>

          <div class="field">
            <label for="room-places" class="field-label">
              Спальних місць
            </label>
            <input
              id="room-places"
              ref="placesInRoomInput"
              v-model="placesInRoom"
              type="number"
              min="1"
              max="50"
              step="1"
              required
              class="input"
              :aria-invalid="errors.placesInRoom ? 'true' : 'false'"
              :aria-describedby="
                errors.placesInRoom ? 'room-places-error' : undefined
              "
              @input="clearError('placesInRoom')"
            />
            <p
              v-if="errors.placesInRoom"
              id="room-places-error"
              class="field-error"
            >
              {{ errors.placesInRoom }}
            </p>
          </div>

          <div class="field">
            <label for="room-cost" class="field-label">
              Вартість за ніч (грн)
            </label>
            <input
              id="room-cost"
              ref="roomCostInput"
              v-model="roomCost"
              type="number"
              min="1"
              max="10000000"
              step="1"
              required
              class="input"
              :aria-invalid="errors.roomCost ? 'true' : 'false'"
              :aria-describedby="
                errors.roomCost ? 'room-cost-error' : undefined
              "
              @input="clearError('roomCost')"
            />
            <p v-if="errors.roomCost" id="room-cost-error" class="field-error">
              {{ errors.roomCost }}
            </p>
          </div>

          <div class="field field-full">
            <label for="room-description" class="field-label">
              Опис номера
            </label>
            <textarea
              id="room-description"
              ref="descriptionInput"
              v-model="description"
              maxlength="500"
              required
              class="textarea"
              :aria-invalid="errors.description ? 'true' : 'false'"
              :aria-describedby="
                errors.description ? 'room-description-error' : undefined
              "
              @input="clearError('description')"
            ></textarea>
            <p
              v-if="errors.description"
              id="room-description-error"
              class="field-error"
            >
              {{ errors.description }}
            </p>
          </div>

          <div class="actions-row field-full">
            <button
              type="submit"
              class="btn btn-primary"
              :disabled="isSubmitting || isDemoModeRestricted"
            >
              {{ submitButtonLabel }}
            </button>
          </div>
        </form>
      </section>

      <div v-if="isLoading" class="card">
        <p class="loading-text">Завантаження номерів...</p>
      </div>

      <div v-else-if="rooms.length === 0" class="card">
        <p class="loading-text">Наразі список номерів порожній.</p>
      </div>

      <div
        v-else
        class="table-wrapper"
        tabindex="0"
        role="region"
        aria-labelledby="rooms-table-caption"
      >
        <table class="data-table">
          <caption id="rooms-table-caption">
            Список номерів готелю
          </caption>
          <thead>
            <tr>
              <th v-if="isAdmin" scope="col" class="checkbox-cell">Вибір</th>
              <th scope="col">Номер</th>
              <th scope="col">Тип</th>
              <th scope="col">Кімнат</th>
              <th scope="col">Площа</th>
              <th scope="col">Місць</th>
              <th scope="col">Ціна за ніч</th>
              <th scope="col">Опис</th>
              <th v-if="isAdmin" scope="col">Дії</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="room in rooms"
              :key="room.roomNumber"
              :class="{
                'is-selected':
                  selectedRooms.includes(room.roomNumber) ||
                  editingRoomNumber === room.roomNumber,
              }"
            >
              <td v-if="isAdmin" class="checkbox-cell">
                <input
                  v-model="selectedRooms"
                  type="checkbox"
                  class="checkbox-control"
                  :value="room.roomNumber"
                  :disabled="isDemoModeRestricted"
                  :aria-label="`Обрати номер ${room.roomNumber}`"
                />
              </td>
              <td class="tabular-nums">
                <strong>{{ room.roomNumber }}</strong>
              </td>
              <td>{{ room.roomType }}</td>
              <td class="tabular-nums">{{ room.numberOfRooms }}</td>
              <td class="tabular-nums">{{ room.roomArea }} м²</td>
              <td class="tabular-nums">{{ room.placesInRoom }}</td>
              <td class="tabular-nums">{{ formatCost(room.roomCost) }} грн</td>
              <td class="description-cell">{{ room.description }}</td>
              <td v-if="isAdmin">
                <button
                  type="button"
                  class="btn btn-secondary btn-sm"
                  :disabled="isDemoModeRestricted"
                  :aria-label="`Редагувати номер ${room.roomNumber}`"
                  @click="startEdit(room)"
                >
                  Редагувати
                </button>
              </td>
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
import {
  validateRoomArea,
  validateDescription,
  validateRoomCost,
  validateRoomNumber,
  validateRoomType,
  validatePlacesInRoom,
  validateNumberOfRooms,
} from '@/pages/validation/allValidation';

export default {
  name: 'RoomsPage',
  setup() {
    const { isAdmin } = useSession();
    return { isAdmin };
  },
  data() {
    return {
      mode: 'create', // 'create' | 'edit'
      editingRoomNumber: null,
      roomNumber: '',
      numberOfRooms: '',
      roomArea: '',
      placesInRoom: '',
      description: '',
      roomType: '',
      roomCost: '',
      rooms: [],
      errors: {},
      selectedRooms: [],
      isLoading: false,
      isSubmitting: false,
      isDeleting: false,
      isDemoModeRestricted: false,
      statusMessage: '',
      errorMessage: '',
    };
  },
  computed: {
    formTitle() {
      return this.mode === 'edit'
        ? `Редагування номера №${this.editingRoomNumber}`
        : 'Додати новий номер';
    },
    submitButtonLabel() {
      if (this.isSubmitting) {
        return this.mode === 'edit' ? 'Збереження...' : 'Додавання...';
      }
      return this.mode === 'edit' ? 'Зберегти зміни' : 'Додати номер';
    },
  },
  mounted() {
    this.fetchRooms();
    this.loadMeta();
  },
  methods: {
    async loadMeta() {
      const meta = await getMeta();
      if (meta.demoMode) {
        this.isDemoModeRestricted = true;
      }
    },
    formatCost(cost) {
      return Number(cost).toLocaleString('uk-UA');
    },
    clearError(field) {
      delete this.errors[field];
      this.errorMessage = '';
    },
    resetForm() {
      this.mode = 'create';
      this.editingRoomNumber = null;
      this.roomNumber = '';
      this.numberOfRooms = '';
      this.roomArea = '';
      this.placesInRoom = '';
      this.description = '';
      this.roomType = '';
      this.roomCost = '';
      this.errors = {};
    },
    startEdit(room) {
      this.mode = 'edit';
      this.editingRoomNumber = room.roomNumber;
      this.roomNumber = room.roomNumber;
      this.numberOfRooms = room.numberOfRooms;
      this.roomArea = room.roomArea;
      this.placesInRoom = room.placesInRoom;
      this.roomType = room.roomType;
      this.roomCost = room.roomCost;
      this.description = room.description;
      this.errors = {};
      this.errorMessage = '';
      this.statusMessage = '';
      this.$nextTick(() => {
        this.$refs.roomTypeInput?.focus();
      });
    },
    cancelEdit() {
      this.resetForm();
      this.errorMessage = '';
    },
    validateAllFields() {
      const isEdit = this.mode === 'edit';
      const checks = [
        {
          ok: isEdit
            ? true
            : validateRoomNumber(this.rooms, this.roomNumber, this.errors),
          ref: 'roomNumberInput',
        },
        {
          ok: validateRoomType(this.roomType, this.errors),
          ref: 'roomTypeInput',
        },
        {
          ok: validateNumberOfRooms(this.numberOfRooms, this.errors),
          ref: 'numberOfRoomsInput',
        },
        {
          ok: validateRoomArea(this.roomArea, this.errors),
          ref: 'roomAreaInput',
        },
        {
          ok: validatePlacesInRoom(this.placesInRoom, this.errors),
          ref: 'placesInRoomInput',
        },
        {
          ok: validateRoomCost(this.roomCost, this.errors),
          ref: 'roomCostInput',
        },
        {
          ok: validateDescription(this.description, this.errors),
          ref: 'descriptionInput',
        },
      ];

      const firstFailed = checks.find((item) => !item.ok);
      if (firstFailed) {
        this.$refs[firstFailed.ref]?.focus();
        return false;
      }
      return true;
    },
    async fetchRooms() {
      this.isLoading = true;
      try {
        const data = await api.get('/rooms');
        this.rooms = Array.isArray(data?.rooms) ? data.rooms : [];
        const availableSet = new Set(this.rooms.map((r) => r.roomNumber));
        this.selectedRooms = this.selectedRooms.filter((num) =>
          availableSet.has(num)
        );
      } catch (error) {
        this.errorMessage = getErrorMessage(
          error,
          'Не вдалося завантажити список номерів.'
        );
      } finally {
        this.isLoading = false;
      }
    },
    async submitForm() {
      if (this.isSubmitting) {
        return;
      }
      this.statusMessage = '';
      this.errorMessage = '';

      if (!this.validateAllFields()) {
        return;
      }

      this.isSubmitting = true;
      try {
        if (this.mode === 'edit') {
          const targetRoom = Number(this.editingRoomNumber);
          await api.patch(`/rooms/${targetRoom}`, {
            numberOfRooms: Number(this.numberOfRooms),
            roomArea: Number(this.roomArea),
            placesInRoom: Number(this.placesInRoom),
            roomCost: Number(this.roomCost),
            roomType: this.roomType.trim(),
            description: this.description.trim(),
          });
          await this.fetchRooms();
          this.resetForm();
          this.statusMessage = `Інформацію про номер №${targetRoom} оновлено.`;
        } else {
          const createdNumber = Number(this.roomNumber);
          await api.post('/rooms', {
            roomNumber: createdNumber,
            numberOfRooms: Number(this.numberOfRooms),
            roomArea: Number(this.roomArea),
            placesInRoom: Number(this.placesInRoom),
            roomCost: Number(this.roomCost),
            roomType: this.roomType.trim(),
            description: this.description.trim(),
          });
          await this.fetchRooms();
          this.resetForm();
          this.statusMessage = `Номер №${createdNumber} успішно додано.`;
        }
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.code === 'DEMO_MODE_RESTRICTED'
        ) {
          this.isDemoModeRestricted = true;
        }
        this.errorMessage = getErrorMessage(
          error,
          'Не вдалося зберегти інформацію про номер.'
        );
      } finally {
        this.isSubmitting = false;
      }
    },
    async deleteRooms() {
      if (this.selectedRooms.length === 0 || this.isDeleting) {
        return;
      }

      const confirmed = window.confirm(
        `Ви впевнені, що хочете видалити обрані номери (${this.selectedRooms.join(', ')})?`
      );
      if (!confirmed) {
        return;
      }

      this.statusMessage = '';
      this.errorMessage = '';
      this.isDeleting = true;

      try {
        const roomNumbers = this.selectedRooms.map((n) => Number(n));
        await api.delete('/admin/rooms', { roomNumbers });
        this.selectedRooms = [];
        if (
          this.mode === 'edit' &&
          roomNumbers.includes(this.editingRoomNumber)
        ) {
          this.resetForm();
        }
        await this.fetchRooms();
        this.statusMessage = `Видалено номери: ${roomNumbers.join(', ')}.`;
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.code === 'DEMO_MODE_RESTRICTED'
        ) {
          this.isDemoModeRestricted = true;
        }
        this.errorMessage = getErrorMessage(
          error,
          'Не вдалося видалити обрані номери.'
        );
      } finally {
        this.isDeleting = false;
      }
    },
  },
};
</script>

<style scoped src="./styles/RoomsStyle.css"></style>
