<script setup lang="ts">
// Idea and topic pages are part of the "ideas" section.
const route = useRoute()
const section = computed(() => (/^\/(ideas|topics)(\/|$)/.test(route.path) ? 'ideas' : route.path.startsWith('/cv') ? 'cv' : ''))
</script>

<template>
  <header class="site-header">
    <NuxtLink to="/" class="wordmark" aria-label="gulyuk.com, home">gulyuk.com</NuxtLink>
    <nav aria-label="Main">
      <NuxtLink to="/ideas" class="draw-link" :class="{ 'is-current': section === 'ideas' }">ideas</NuxtLink>
      <NuxtLink to="/cv" class="draw-link" :class="{ 'is-current': section === 'cv' }">cv</NuxtLink>
      <ThemeToggle />
    </nav>
  </header>
</template>
