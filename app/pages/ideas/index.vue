<script setup lang="ts">
const { data: ideas } = await useIdeasIndex()
const vocab = await useVocabulary()
const list = computed(() => ideas.value ?? [])

// Counted the way an area page lists them (its own ideas, and others using one of its topics), so each number
// matches the page its link opens.
const areas = computed(() => vocab.value.areas
  .map(a => ({ ...a, count: list.value.filter(i => i.area === a.id || i.topics.some(t => vocab.value.parentOf[t] === a.id)).length }))
  .filter(a => a.count > 0))
const years = computed(() => [...new Set(list.value.map(i => i.date.slice(0, 4)))]
  .map(year => ({ year, ideas: list.value.filter(i => i.date.startsWith(year)) })))

useSeoMeta({
  title: 'Ideas',
  description: 'Research notes, projects and interactive experiments by Grigory Gulyuk.',
})
useSchemaOrg([
  defineBreadcrumb({ itemListElement: [{ name: 'Home', item: '/' }, { name: 'Ideas' }] }),
])
</script>

<template>
  <div class="page">
    <header class="head">
      <h1>Ideas</h1>
      <p class="muted lede">
        Research notes, projects and experiments. The
        <NuxtLink to="/">map</NuxtLink> shows how they connect.
      </p>
    </header>
    <div class="ledger">
      <ul class="mono filters" aria-label="Areas">
        <li><NuxtLink to="/ideas">all <span class="muted">{{ list.length }}</span></NuxtLink></li>
        <li v-for="a in areas" :key="a.id">
          <NuxtLink :to="`/topics/${a.id}`">{{ a.label }} <span class="muted">{{ a.count }}</span></NuxtLink>
        </li>
      </ul>
      <section v-for="y in years" :key="y.year" class="ledger-year" :aria-labelledby="`year-${y.year}`">
        <div>
          <h2 :id="`year-${y.year}`">{{ y.year }}</h2>
          <p class="mono muted">{{ y.ideas.length }} {{ y.ideas.length === 1 ? 'idea' : 'ideas' }}</p>
        </div>
        <ul class="rows">
          <IdeaRow v-for="idea in y.ideas" :key="idea.slug" :idea="idea" :newest="idea.slug === list[0]?.slug" />
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.head { padding: 2rem 0 1rem; }
.lede { max-width: 52ch; margin: 0.75rem 0 0; }
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1.25rem;
  list-style: none;
  margin: 1rem 0 0;
  padding: 0 0 0.75rem;
  text-transform: lowercase;
}
.filters a { text-decoration: none; }
.filters a:hover { color: var(--accent); }
.filters a[aria-current='page'] {
  text-decoration: underline 2px var(--accent);
  text-underline-offset: 0.4em;
}
</style>
