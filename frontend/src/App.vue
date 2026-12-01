<template>
  <div class="app-shell">
    <a href="#main-content" class="skip-link">Перейти до основного вмісту</a>
    <AppHeader />
    <router-view />
  </div>
</template>

<script>
import AppHeader from '@/components/AppHeader.vue';

export default {
  name: 'App',
  components: {
    AppHeader,
  },
};
</script>
