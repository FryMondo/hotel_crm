<template>
  <main id="main-content" tabindex="-1">
    <section class="hero-stage" aria-labelledby="hero-title">
      <div class="container hero-inner">
        <template v-if="isAuthenticated">
          <h1 id="hero-title" class="hero-title">
            Вітаємо, {{ user.username }}
          </h1>
          <p class="hero-lead">
            Ваш акаунт активний (роль: {{ roleLabel }}). Оберіть дати заїзду та
            вільний номер для нового бронювання.
          </p>
          <div class="hero-actions">
            <router-link to="/reservation" class="btn hero-cta">
              Забронювати номер
            </router-link>
          </div>
        </template>
        <template v-else>
          <h1 id="hero-title" class="hero-title">
            Готель «Україна» у центрі Києва
          </h1>
          <p class="hero-lead">
            Комфортне розміщення на Майдані Незалежності з перевіреною
            доступністю номерів та прозорими умовами бронювання.
          </p>
          <div class="hero-actions">
            <router-link to="/rooms" class="btn hero-cta">
              Переглянути номери
            </router-link>
          </div>
        </template>
      </div>
    </section>

    <div class="container home-sections">
      <section
        id="information"
        class="home-section"
        aria-labelledby="hotel-info-heading"
      >
        <h2 id="hotel-info-heading" class="section-heading">Про готель</h2>
        <div class="editorial-split">
          <div class="media-frame">
            <img
              :src="currentImageHotel"
              :alt="altTextHotel"
              class="hotel-image"
            />
            <div class="media-controls">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                aria-label="Попереднє фото готелю"
                @click="prevImage"
              >
                Назад
              </button>
              <span class="media-counter tabular-nums">
                {{ currentImageIndex + 1 }} / {{ imagesHotel.length }}
              </span>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                aria-label="Наступне фото готелю"
                @click="nextImage"
              >
                Далі
              </button>
            </div>
          </div>
          <div class="editorial-copy">
            <p>
              Чотирьохзірковий готель «Україна» розташований у серці Києва на
              Майдані Незалежності. Це зручна точка для ділових поїздок і
              подорожей столицею.
            </p>
            <p>
              Поруч знаходяться провідні київські театри, урядовий квартал,
              ділові центри, зручні транспортні розв’язки та міські парки.
            </p>
          </div>
        </div>
      </section>

      <section
        id="room-information"
        class="home-section"
        aria-labelledby="room-info-heading"
      >
        <h2 id="room-info-heading" class="section-heading">
          Безпека та комфорт номерів
        </h2>
        <div class="editorial-split editorial-split-reverse">
          <div class="editorial-copy">
            <ul class="feature-list">
              <li>
                Обладнане укриття в будівлі готелю з безкоштовним Wi-Fi,
                санвузлом, душем, TV та окремим виходом на вулицю.
              </li>
              <li>
                Система оперативного оповіщення про повітряну тривогу та інші
                позаштатні ситуації.
              </li>
              <li>
                Персонал, що пройшов інструктаж щодо дій у разі надзвичайних
                подій.
              </li>
              <li>
                Усі номери оснащено датчиками диму та системою пожежогасіння.
              </li>
              <li>Цілодобова охорона та відеоспостереження території.</li>
            </ul>
          </div>
          <div class="media-frame">
            <img
              :src="currentImageRoom"
              :alt="altTextRoom"
              class="hotel-image"
            />
          </div>
        </div>
      </section>

      <section
        id="location"
        class="home-section"
        aria-labelledby="location-heading"
      >
        <h2 id="location-heading" class="section-heading">Розташування</h2>
        <p class="location-address">
          Адреса готелю: <strong>м. Київ, вул. Інститутська, 4</strong>
        </p>
        <div class="map-frame">
          <iframe
            title="Карта розташування готелю «Україна» у Києві"
            src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2540.599071102534!2d30.524697976557064!3d50.44856817159185!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x40d4ce53dbbdc391%3A0x71aa7c1dce2058dc!2z0JPQvtGC0LXQu9GMINCj0LrRgNCw0ZfQvdCw!5e0!3m2!1suk!2sua!4v1700596919974!5m2!1suk!2sua"
            loading="lazy"
            allowfullscreen
          ></iframe>
        </div>
      </section>
    </div>
  </main>

  <footer class="site-footer">
    <div class="container footer-inner">
      <div>
        <h2 class="footer-heading">Контакти</h2>
        <ul class="footer-list">
          <li><a href="tel:+380123456789">+38(012) 345-67-89</a></li>
          <li><a href="tel:+380987654321">+38(098) 765-43-21</a></li>
        </ul>
      </div>
      <div>
        <h2 class="footer-heading">Соціальні мережі</h2>
        <ul class="social-list">
          <li>
            <a
              href="https://www.instagram.com/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
            >
              <img
                src="/pictures/social/instagram.png"
                alt="Instagram"
                width="28"
                height="28"
              />
            </a>
          </li>
          <li>
            <a
              href="https://t.me/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Telegram"
            >
              <img
                src="/pictures/social/telegram.png"
                alt="Telegram"
                width="28"
                height="28"
              />
            </a>
          </li>
          <li>
            <a
              href="https://www.facebook.com/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
            >
              <img
                src="/pictures/social/facebook.png"
                alt="Facebook"
                width="28"
                height="28"
              />
            </a>
          </li>
        </ul>
      </div>
    </div>
  </footer>
</template>

<script>
import { useSession } from '@/composables/useSession';

export default {
  name: 'HomePage',
  setup() {
    const { user, isAuthenticated, isAdmin } = useSession();
    return {
      user,
      isAuthenticated,
      isAdmin,
    };
  },
  data() {
    return {
      imagesHotel: [
        '/pictures/hotel_info/main_hotel1.jpeg',
        '/pictures/hotel_info/main_hotel2.jpeg',
        '/pictures/hotel_info/main_hotel3.jpeg',
      ],
      imagesRoom: [
        '/pictures/room_info/main_room1.jpg',
        '/pictures/room_info/main_room2.jpg',
        '/pictures/room_info/main_room3.jpg',
      ],
      currentImageIndex: 0,
      intervalId: null,
    };
  },
  computed: {
    roleLabel() {
      return this.isAdmin ? 'Адміністратор' : 'Гість';
    },
    currentImageHotel() {
      return this.imagesHotel[this.currentImageIndex];
    },
    currentImageRoom() {
      return this.imagesRoom[this.currentImageIndex];
    },
    altTextHotel() {
      return `Інтер’єр та фасад готелю «Україна», фото ${this.currentImageIndex + 1}`;
    },
    altTextRoom() {
      return `Готельний номер, фото ${this.currentImageIndex + 1}`;
    },
  },
  mounted() {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) {
      this.startImageRotation();
    }
  },
  beforeUnmount() {
    this.stopImageRotation();
  },
  methods: {
    startImageRotation() {
      this.intervalId = setInterval(this.nextImage, 5000);
    },
    stopImageRotation() {
      if (this.intervalId) {
        clearInterval(this.intervalId);
        this.intervalId = null;
      }
    },
    nextImage() {
      this.currentImageIndex =
        (this.currentImageIndex + 1) % this.imagesHotel.length;
    },
    prevImage() {
      this.currentImageIndex =
        (this.currentImageIndex - 1 + this.imagesHotel.length) %
        this.imagesHotel.length;
    },
  },
};
</script>

<style scoped src="./styles/HomeStyle.css"></style>
