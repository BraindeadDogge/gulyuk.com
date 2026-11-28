<script setup lang="ts">
import type { AreaGroup, IdeaListItem } from '~/composables/useSiteData'
import { formatDate } from '~~/shared/graph/build-graph'

// One ledger: each area is a row, its ideas are lines with the date in a fixed gutter. Each idea appears once,
// under its own area; only the newest in each area shows its summary, unless the Newest block above already does.
defineProps<{
  groups: AreaGroup[]
  latest: IdeaListItem | null
  roles: { id: string, title: string, when: string }[]
  roleCount: number
}>()
</script>

<template>
  <nav class="classic" aria-label="Contents">
    <div v-if="latest" class="newest" :style="{ '--i': 0 }">
      <p class="mono eyebrow">Newest · <time :datetime="latest.date">{{ formatDate(latest.date).replace(/ \d+$/, '') }}</time></p>
      <p class="newest-title"><NuxtLink :to="latest.path" :data-node="`idea:${latest.slug}`" class="draw-link">{{ latest.title }}</NuxtLink></p>
      <p class="muted summary">{{ latest.summary }}</p>
    </div>

    <section v-for="(g, gi) in groups" :key="g.area" class="group" :style="{ '--i': gi + 1 }">
      <h2 class="area">
        <NuxtLink :to="`/topics/${g.area}`" :data-node="`topic:${g.area}`" class="glyph-hub">{{ g.label }}</NuxtLink>
        <span class="mono muted count">{{ g.ideas.length }} {{ g.ideas.length === 1 ? 'idea' : 'ideas' }}</span>
      </h2>
      <ul class="rows">
        <li v-for="(idea, i) in g.ideas" :key="idea.slug" class="row">
          <time class="mono muted when" :datetime="idea.date">{{ formatDate(idea.date) }}</time>
          <div class="what">
            <NuxtLink :to="idea.path" :data-node="`idea:${idea.slug}`" class="title draw-link glyph-idea">{{ idea.title }}</NuxtLink>
            <p v-if="i === 0 && idea.slug !== latest?.slug" class="muted summary">{{ idea.summary }}</p>
          </div>
          <span class="mono muted meta">{{ idea.kind }} · <MaturityBadge :value="idea.maturity" /></span>
        </li>
      </ul>
    </section>

    <section class="group" :style="{ '--i': groups.length + 1 }">
      <h2 class="area">
        <NuxtLink to="/cv" data-node="cv:root" class="glyph-cv">CV</NuxtLink>
        <span class="mono muted count">{{ roleCount }} {{ roleCount === 1 ? 'role' : 'roles' }}</span>
      </h2>
      <ul class="rows">
        <li v-for="r in roles" :key="r.id" class="row">
          <span class="mono muted when">{{ r.when }}</span>
          <div class="what"><NuxtLink :to="`/cv#${r.id}`" data-node="cv:root" class="role draw-link">{{ r.title }}</NuxtLink></div>
        </li>
        <li class="row">
          <div class="what"><NuxtLink to="/cv" data-node="cv:root" class="more">Full CV, education and skills</NuxtLink></div>
        </li>
      </ul>
    </section>
  </nav>
</template>

<style scoped>
.classic { padding: 1.25rem 0 0; }

.newest { display: grid; gap: 0.3rem; padding: 0 0 1.5rem; border-bottom: 1px solid var(--ink); }
.newest p { margin: 0; }
.eyebrow { color: var(--accent); text-transform: uppercase; letter-spacing: 0.08em; font-size: 0.75rem; }
.newest-title { font: 600 1.5rem/1.2 var(--font-ui); letter-spacing: -0.015em; }
.newest-title a { overflow-wrap: anywhere; }

/* Each area is one row of the ledger: its name on the left, its ideas on the right. */
.group {
  display: grid;
  grid-template-columns: 10rem minmax(0, 1fr);
  gap: 0.5rem 2rem;
  padding: 1.25rem 0;
}
.group + .group { border-top: 1px solid var(--line); }
.area { font: 600 1.25rem/1.3 var(--font-ui); letter-spacing: -0.01em; }
.area a { text-decoration: none; }
.area a:hover { text-decoration: underline; }
.count { display: block; margin-top: 0.15rem; font-weight: 400; letter-spacing: 0; }

.rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.9rem; }
.row { display: grid; grid-template-columns: 7rem minmax(0, 1fr) auto; gap: 0.15rem 1.25rem; align-items: baseline; }
.when { grid-column: 1; white-space: nowrap; }
.what { grid-column: 2; min-width: 0; line-height: 1.3; }
.meta { white-space: nowrap; }
.title { font: 600 1.125rem/1.3 var(--font-ui); overflow-wrap: anywhere; }
.role { font: 500 1.0625rem/1.3 var(--font-ui); }
.more { font: 500 1rem/1.3 var(--font-ui); }
.more::after { content: ' →' / ''; }
.summary { margin: 0.25rem 0 0; font-size: 1rem; line-height: 1.5; max-width: 60ch; }

/* The list keeps the graph's alphabet: filled disc = area, hollow ring = idea, square = CV. */
.glyph-hub::before, .glyph-idea::before, .glyph-cv::before {
  content: '';
  display: inline-block;
  vertical-align: 0.04em;
  margin-right: 0.55rem;
}
.glyph-hub::before { width: 0.6em; height: 0.6em; border-radius: 50%; background: var(--ink); }
.glyph-idea::before { width: 0.5em; height: 0.5em; border-radius: 50%; border: 1.5px solid var(--ink); }
.glyph-cv::before { width: 0.55em; height: 0.55em; background: var(--muted); }

/* Phones: one column, the area name above its rows, and each row one title long. Summaries and kinds stay on the
   idea pages and /ideas; the Newest block keeps its summary. */
@media (max-width: 600px) {
  .group { grid-template-columns: minmax(0, 1fr); padding: 1rem 0; }
  .count { display: inline; margin-left: 0.5rem; }
  .row { grid-template-columns: 7rem minmax(0, 1fr); column-gap: 0.75rem; }
  .row .summary, .meta { display: none; }
}

/* Items rise in one after another when the list is brought back from the graph. */
.explorer.is-entering :is(.newest, .group) {
  animation: rise var(--t-slow) var(--ease-out) both;
  animation-delay: calc(var(--i, 0) * 70ms);
}
@keyframes rise {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}
</style>
