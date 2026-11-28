<script setup lang="ts">
import type { IdeaListItem } from '~/composables/useSiteData'
import { formatDate } from '~~/shared/graph/build-graph'

// Rows sit under a year heading, so the date drops the year.
defineProps<{ idea: IdeaListItem, newest?: boolean }>()
</script>

<template>
  <li class="row">
    <time class="mono muted date" :datetime="idea.date">{{ formatDate(idea.date).replace(/ \d{4}$/, '') }}</time>
    <div class="text">
      <h3 class="title">
        <NuxtLink :to="idea.path">{{ idea.title }}</NuxtLink>
        <span v-if="newest" class="new" role="img" aria-label="newest" />
      </h3>
      <p class="summary">{{ idea.summary }}</p>
    </div>
    <p class="mono muted meta">{{ idea.kind }} · <span :title="idea.maturity"><MaturityBadge :value="idea.maturity" /></span></p>
  </li>
</template>

<style scoped>
.row {
  display: grid;
  grid-template-columns: 4.5rem minmax(0, 1fr) auto;
  gap: 0.25rem 1.25rem;
  align-items: baseline;
  padding: 0.9rem 0;
}
.title { font-size: 1.15rem; line-height: 1.3; }
.title a { text-decoration: none; }
.title a:hover { text-decoration: underline; text-decoration-thickness: 1px; }
.new {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-left: 0.4rem;
  vertical-align: 0.2em;
  border-radius: 50%;
  background: var(--accent);
}
.summary { margin: 0.2rem 0 0; max-width: var(--measure); font-size: 1rem; line-height: 1.5; color: var(--muted); }
.meta { margin: 0; white-space: nowrap; }
/* Only the glyph: the word stays in the page for screen readers and shows on hover. */
.meta :deep(.badge) { font-size: 0; vertical-align: -0.05em; }

@media (max-width: 600px) {
  .row { grid-template-columns: minmax(0, 1fr); gap: 0.15rem; }
}
</style>
