<template>
  <main id="main-content" tabindex="-1" class="page">
    <div class="container faq-container stack">
      <div class="page-header">
        <div>
          <h1 class="page-title">Часті запитання</h1>
          <p class="page-subtitle">
            Правила бронювання, перевірка доступності номерів та особливості
            демонстраційного середовища.
          </p>
        </div>
        <router-link to="/reservation" class="btn btn-primary btn-sm">
          Перейти до бронювання
        </router-link>
      </div>

      <div class="faq-list">
        <article
          v-for="(item, index) in items"
          :key="item.id"
          class="faq-item card"
        >
          <h2 class="faq-heading">
            <button
              :id="`faq-trigger-${index}`"
              type="button"
              class="faq-trigger"
              :aria-expanded="String(openIndex === index)"
              :aria-controls="`faq-panel-${index}`"
              @click="toggleItem(index)"
            >
              <span>{{ item.question }}</span>
              <span class="faq-icon" aria-hidden="true">
                {{ openIndex === index ? '−' : '+' }}
              </span>
            </button>
          </h2>
          <div
            :id="`faq-panel-${index}`"
            role="region"
            :aria-labelledby="`faq-trigger-${index}`"
            :hidden="openIndex !== index"
            class="faq-panel"
          >
            <p>{{ item.answer }}</p>
          </div>
        </article>
      </div>
    </div>
  </main>
</template>

<script>
export default {
  name: 'FAQ',
  data() {
    return {
      openIndex: 0,
      items: [
        {
          id: 'stay-dates',
          question: 'Як рахуються дати заїзду та виїзду при бронюванні?',
          answer:
            'Бронювання працює за готельними ночами за напіввідкритим інтервалом [дата заїзду, дата виїзду). Мінімальна тривалість проживання становить 1 ніч. Усі перевірки дат виконуються відносно поточного дня у часовому поясі Києва (Europe/Kyiv).',
        },
        {
          id: 'availability-conflicts',
          question:
            'Як перевіряється доступність номерів і що відбувається при конфлікті дат?',
          answer:
            'Після вибору дат заїзду та виїзду система автоматично завантажує лише вільні на цей період номери. Якщо інший гість встиг забронювати номер на ті самі дати раніше, сервер поверне повідомлення про конфлікт (409), а ваші введені дані залишаться у формі.',
        },
        {
          id: 'manage-booking',
          question:
            'Чи можна змінити дати або кількість гостей після бронювання?',
          answer:
            'Так. На сторінці «Мої бронювання» ви можете обрати конкретний запис, змінити дати проживання або кількість гостей у межах місткості номера та зберегти зміни.',
        },
        {
          id: 'rooms-and-pricing',
          question:
            'Де переглянути доступні категорії номерів, площу та вартість?',
          answer:
            'На сторінці «Номери» відображається повний каталог номерів із площею в м², кількістю кімнат, максимальною кількістю гостей, описом та вартістю за одну ніч. Онлайн-еквайринг у демо-версії не підключено.',
        },
        {
          id: 'demo-mode',
          question: 'Які обмеження діють у демонстраційному режимі?',
          answer:
            'Коли на сервері активовано DEMO_MODE, гості можуть переглядати номери, створювати й редагувати власні бронювання та оновлювати свій профіль. Адміністративні операції створення, редагування й видалення номерів, зміни ролей і видалення користувачів у цьому режимі обмежені.',
        },
      ],
    };
  },
  methods: {
    toggleItem(index) {
      this.openIndex = this.openIndex === index ? -1 : index;
    },
  },
};
</script>

<style scoped src="./styles/FAQStyle.css"></style>
