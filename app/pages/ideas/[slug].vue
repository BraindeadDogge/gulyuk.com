<script setup lang="ts">
import { formatDate } from '~~/shared/graph/build-graph'
import { ideaTagline } from '~~/shared/og/tagline'

const route = useRoute()
const slug = String(route.params.slug)
const article = ref<HTMLElement>()
useReadingProgress(() => article.value?.querySelector<HTMLElement>('.prose') ?? null, slug)

type MinimarkNode = string | [string, Record<string, unknown>, ...unknown[]]
// An interactive essay carries a plain-text copy of itself inside its component tag, for the .md and llms.txt
// output. The page renders the component instead, so drop the copy here to keep it out of the page payload.
const withoutTextCopy = <T extends { body: { value?: unknown } }>(p: T): T => {
  const value = p.body?.value
  if (!Array.isArray(value)) return p
  // The copy's code blocks also leave a syntax-highlighting <style> node at the end of the body; it is not needed either.
  const trimmed = (value as MinimarkNode[])
    .filter(n => !(Array.isArray(n) && n[0] === 'style'))
    .map(n => (Array.isArray(n) && n[0].endsWith('-essay') ? [n[0], n[1]] : n))
  return { ...p, body: { ...p.body, value: trimmed, toc: undefined } }
}

const { data: page } = await useAsyncData(`idea-${slug}`, async () => {
  if (!canQueryContent) return null
  const found = await queryCollection('ideas').path(`/ideas/${slug}`).first()
  return found ? withoutTextCopy(found) : null
})
if (!page.value || page.value.draft) {
  throw createError({ statusCode: 404, statusMessage: 'No such idea', fatal: true })
}
const { data: index } = await useIdeasIndex()
const vocab = await useVocabulary()
const labelOf = (id: string) => vocab.value.labels[id] ?? id

const date = String(page.value.date).slice(0, 10)
const updated = page.value.updated ? String(page.value.updated).slice(0, 10) : null
const minutes = page.value.minutes ?? readingMinutes(page.value.body)

// Connected: shared topics count most; sharing the area counts a little, so there is always something to show.
// Each one says what it shares, which is the interesting part.
const connected = computed(() =>
  (index.value ?? [])
    .filter(i => i.slug !== slug)
    .map((i) => {
      const topics = i.topics.filter(t => page.value!.topics.includes(t))
      const sameArea = i.area === page.value!.area
      const why = [...topics.map(t => `#${labelOf(t)}`), ...(sameArea ? [labelOf(i.area)] : [])].join(' · ')
      return { idea: i, why, score: topics.length * 2 + (sameArea ? 1 : 0) }
    })
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4),
)
// The year only when it differs from this idea's.
const shortDate = (iso: string) => (iso.startsWith(date.slice(0, 4)) ? formatDate(iso).replace(/ \d{4}$/, '') : formatDate(iso))

useSeoMeta({
  title: page.value.title,
  description: page.value.summary,
  ogTitle: page.value.title,
  ogDescription: page.value.summary,
  ogType: 'article',
  articlePublishedTime: date,
  articleModifiedTime: updated ?? date,
  articleSection: labelOf(page.value.area),
  articleTag: page.value.topics.map(labelOf),
})
// The share card for this idea, drawn at build time from OgImage/Idea.takumi.vue.
defineOgImage('Idea', {
  title: page.value.title,
  tagline: ideaTagline(page.value.tagline, page.value.summary),
  meta: [page.value.kind, page.value.maturity, `${minutes} min read`].join(' · '),
}, { alt: page.value.title })
useSchemaOrg([
  defineArticle({
    headline: page.value.title,
    description: page.value.summary,
    datePublished: date,
    dateModified: updated ?? date,
    articleSection: labelOf(page.value.area),
    keywords: page.value.topics.map(labelOf),
  }),
  defineBreadcrumb({
    itemListElement: [{ name: 'Home', item: '/' }, { name: 'Ideas', item: '/ideas' }, { name: page.value.title }],
  }),
])
</script>

<template>
  <article v-if="page" ref="article" class="page idea">
    <!-- On wide screens the metadata sits in this margin rail; below that, in the line above the title. -->
    <aside class="mono rail" aria-label="About this idea">
      <dl>
        <div><dt>Published</dt><dd><time :datetime="date">{{ formatDate(date) }}</time></dd></div>
        <div v-if="updated"><dt>Updated</dt><dd><time :datetime="updated">{{ formatDate(updated) }}</time></dd></div>
        <div><dt>Area</dt><dd><NuxtLink :to="`/topics/${page.area}`">{{ labelOf(page.area) }}</NuxtLink></dd></div>
        <div><dt>Kind</dt><dd>{{ page.kind }} · {{ minutes }} min</dd></div>
        <div><dt>Maturity</dt><dd><MaturityBadge :value="page.maturity" /></dd></div>
        <div v-if="page.topics.length">
          <dt>Topics</dt>
          <dd>
            <ul class="tags">
              <li v-for="t in page.topics" :key="t"><NuxtLink :to="`/topics/${t}`">{{ labelOf(t) }}</NuxtLink></li>
            </ul>
          </dd>
        </div>
      </dl>
      <p><NuxtLink to="/ideas" class="back">← all ideas</NuxtLink></p>
    </aside>

    <header class="head">
      <p class="mono muted meta">
        <NuxtLink to="/ideas" class="back">← ideas</NuxtLink>
        <span>
          <time :datetime="date">{{ formatDate(date) }}</time>
          <template v-if="updated"> · updated <time :datetime="updated">{{ formatDate(updated) }}</time></template>
          · {{ page.kind }} ·
          <NuxtLink :to="`/topics/${page.area}`" class="area">{{ labelOf(page.area) }}</NuxtLink>
          · <MaturityBadge :value="page.maturity" /> · {{ minutes }} min read
        </span>
      </p>
      <h1>{{ page.title }}</h1>
      <p class="lede">{{ page.summary }}</p>
      <ul v-if="page.topics.length" class="tags topics" aria-label="Topics">
        <li v-for="t in page.topics" :key="t"><NuxtLink :to="`/topics/${t}`" class="mono">{{ labelOf(t) }}</NuxtLink></li>
      </ul>
    </header>

    <ContentRenderer :value="page" class="prose" />

    <aside v-if="connected.length" class="connected" aria-labelledby="connected-h">
      <h2 id="connected-h" class="label">Connected</h2>
      <ul>
        <li v-for="c in connected" :key="c.idea.slug">
          <span>
            <NuxtLink :to="c.idea.path" class="title">{{ c.idea.title }}</NuxtLink>
            <span class="why">shares {{ c.why }}</span>
          </span>
          <time class="mono muted" :datetime="c.idea.date">{{ shortDate(c.idea.date) }}</time>
        </li>
      </ul>
    </aside>
  </article>
</template>

<style scoped>
.head { padding: 2rem 0 2.5rem; max-width: var(--measure); }
.meta { display: flex; flex-wrap: wrap; gap: 0.25rem 1.25rem; margin: 0 0 1.25rem; }
.back { text-decoration: none; }
.area { color: var(--ink); }
.lede { margin: 1.25rem 0 0; font-size: 1.35rem; line-height: 1.45; font-style: italic; }
.tags { list-style: none; margin: 0; padding: 0; }
.tags a::before { content: '#' / ''; }
.topics { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; margin-top: 1.25rem; }
.topics a { text-decoration: none; color: var(--muted); }
.topics a:hover { color: var(--accent); }

.rail { display: none; }
.rail dl { display: grid; gap: 0.9rem; margin: 0; }
.rail dt { font-size: 0.6875rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
.rail dd { margin: 0.1rem 0 0; }
.rail p { margin: 1.5rem 0 0; }

@media (min-width: 68.75rem) {
  .idea { display: grid; grid-template-columns: 11rem minmax(0, 1fr); column-gap: 2.5rem; align-items: start; }
  .idea > * { grid-column: 2; }
  .idea > .rail {
    display: block;
    grid-column: 1;
    grid-row: 1 / span 3;
    margin-top: 2rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--ink);
  }
  .meta, .head .topics { display: none; }
}

.connected { max-width: var(--measure); margin-top: 4rem; padding-top: 1.25rem; border-top: 1px solid var(--ink); }
.connected ul { list-style: none; margin: 0.75rem 0 0; padding: 0; }
.connected li { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; padding: 0.4rem 0; }
.connected .title { font: 600 1.05rem/1.3 var(--font-ui); text-decoration: none; }
.connected .title:hover { text-decoration: underline; }
.connected .why { display: block; font-size: 1rem; line-height: 1.45; color: var(--muted); }
.connected time { white-space: nowrap; }
</style>
