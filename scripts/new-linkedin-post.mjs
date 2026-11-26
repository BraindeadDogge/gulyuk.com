// Starts a draft note for a LinkedIn post, with the date and the embed filled in:
//   pnpm new:linkedin <post-url-or-urn> <slug>
// Writes content/ideas/<slug>.md and never overwrites an existing file. tests/unit/linkedin-post.test.ts covers the helpers.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The post's URN and id, from a feed or /posts/ address or a bare URN. */
export function parsePost(input) {
  const m = decodeURIComponent(input).match(/\b(activity|share|ugcPost)[:-](\d{15,})/)
  if (!m) throw new Error(`no LinkedIn post id in "${input}": paste the post's address or its urn:li:activity:<id>`)
  return { urn: `urn:li:${m[1]}:${m[2]}`, id: m[2] }
}

/** LinkedIn ids carry their creation time in milliseconds in the bits above the lowest 22. */
export const postDate = id => new Date(Number(BigInt(id) >> 22n))

/** "12 Oct 2026", the label the embeds show. UTC, like the frontmatter date. */
export const dateLabel = d => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`

/** The draft file. The placeholders pass the content schema, so the site still builds while it is a draft. */
export function ideaFile(urn) {
  const date = postDate(urn.split(':').pop())
  const embed = `https://www.linkedin.com/embed/feed/update/${urn}`
  return `---
# TODO: write the title, summary and tagline, pick the area and up to three topics from content/taxonomy.yml,
# then delete the draft line to publish.
title: TODO title of the post
summary: TODO one or two sentences on what the post says and why it matters.
tagline: "TODO one line for the share card, 80 characters at most."
date: ${date.toISOString().slice(0, 10)}
# TODO: career is a guess; pick the area that fits from content/taxonomy.yml.
area: career
topics: []
kind: linkedin
maturity: evergreen
embed: ${embed}
draft: true
---

TODO a short paragraph on what the post is about.

The post is below. It loads from LinkedIn only when you ask for it.

::linkedin-embed{url="${embed}" postUrl="https://www.linkedin.com/feed/update/${urn}/" label="${dateLabel(date)}"}
::
`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [input, slug] = process.argv.slice(2)
  if (!input || !slug) {
    console.error('usage: pnpm new:linkedin <post-url-or-urn> <slug>')
    process.exit(1)
  }
  // The filename becomes the URL, so the same rule as tests/unit/content.test.ts.
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    console.error(`slug "${slug}" must be lowercase words joined by hyphens`)
    process.exit(1)
  }
  const { urn, id } = parsePost(input)
  const path = `content/ideas/${slug}.md`
  try {
    writeFileSync(new URL(`../${path}`, import.meta.url), ideaFile(urn), { flag: 'wx' })
  }
  catch (e) {
    if (e.code !== 'EEXIST') throw e
    console.error(`${path} already exists; pick another slug or edit that file`)
    process.exit(1)
  }
  console.log(`created ${path} (draft, dated ${postDate(id).toISOString().slice(0, 10)})

next:
  1. replace every TODO: title, summary, tagline (80 characters at most), the paragraph, area and topics
  2. pnpm dev and check /ideas/${slug} (drafts are hidden, so remove "draft: true" to see it)
  3. pnpm test, then commit`)
}
