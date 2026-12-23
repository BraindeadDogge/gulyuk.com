<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/mark-dark.svg">
    <img src="brand/mark-colour.svg" alt="" width="96">
  </picture>
</p>

<h1 align="center">gulyuk.com</h1>

<p align="center">
  A personal site: a CV, notes, interactive explainers about machine learning, and a graph that connects them.<br>
  <a href="https://gulyuk.com">gulyuk.com</a>
</p>

![The home page: a graph of ideas, areas and CV entries on warm paper](docs/images/home.png)

## What is in it

- **Ideas.** Markdown notes with a small fixed vocabulary (one area, up to three topics), a maturity level, and
  an automatically drawn share picture for every idea.
- **A graph as the home page.** Server-rendered SVG with a deterministic layout, so it is already settled when the page
  arrives. The plain list of the same pages is always there too, as the accessible and mobile version.
- **Interactive essays.** *Machine learning is function approximation* and *Neural networks learn the slow waves first*:
  playable figures that train models in the browser, maths rendered as MathML, and a plain-text copy served as Markdown
  and in `llms.txt`. The second one comes with its [27 experiments](experiments/spectral-bias/), code and results.
- **A CV** kept in one YAML file, rendered as a page with a print stylesheet and a downloadable PDF.
- **Made to be found and shared.** Per-idea share cards, JSON-LD, sitemap, RSS, `llms.txt`, and a Markdown copy of
  every page.
- **No cookies.** Optional self-hosted, cookieless visit statistics that respect Global Privacy Control, Do Not Track
  and a footer opt-out.

Built with Nuxt 4 and Nuxt Content 3, generated to static files, and served by Caddy on Railway behind Cloudflare.

## Quick start

Needs Node 22.22+ (or 24.15+) and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev            # http://localhost:3000
```

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server (builds the essay bundles first) |
| `pnpm generate` | Static build into `.output/public` |
| `pnpm test` | Unit tests (Vitest): graph, content schema, taxonomy, analytics logic |
| `pnpm test:essay` | The essays' own tests (`node:test`) |
| `pnpm generate:test && pnpm test:e2e` | Playwright and axe against the static build, using your installed Chrome |
| `pnpm taxonomy` | Regenerate the vocabulary tables in [NEW-IDEA-CHECKLIST.md](NEW-IDEA-CHECKLIST.md) |
| `pnpm cv:pdf` | Rebuild the downloadable CV PDF |
| `pnpm new:linkedin "<link>" <slug>` | Create a draft idea from a LinkedIn post |
| `pnpm purge` | Clear the Cloudflare cache for every page after a deploy (`--dry-run` to check first) |
| `pnpm generate && pnpm flow` | Screen-flow map of every page for a design review, in `screen-flows/` (needs python3) |

## Writing content

### Add an idea

Create `content/ideas/some-slug.md`. The filename becomes the URL (`/ideas/some-slug`) and never changes.
The area and topics must come from the fixed vocabulary in `content/taxonomy.yml`: read
[NEW-IDEA-CHECKLIST.md](NEW-IDEA-CHECKLIST.md) first, and only add a topic when nothing in the list fits.

```md
---
title: What the note is called
summary: One or two sentences. Required; it feeds the list, RSS and search snippets.
tagline: One short line, 80 characters at most. Required; it is printed on the idea's share picture.
date: 2026-10-20
area: ai                    # exactly one area; it is the idea's hub on the graph
topics: [ml-fundamentals, math]   # 0 to 3 topics; tags only, never graph nodes
kind: research              # research | project | note | linkedin
maturity: seedling          # seedling | budding | evergreen
math: true                  # only if the note has equations
draft: true                 # hide it everywhere until you remove this line
---

Write markdown. Inline math is $x^2$, display math is $$ ... $$.
```

The graph, the list, topic pages, RSS, the sitemap and `llms.txt` all update on the next build, and so does the
**share picture**: a 1200x630 card with the mark, title, tagline, and kind and reading time, drawn at build time. It is
what Telegram, LinkedIn and iMessage show when the link is posted (chat apps cache previews; Telegram's
[@WebpageBot](https://t.me/WebpageBot) refreshes one). A bad frontmatter field fails the build with a message instead
of publishing a broken page.

### Embed an interactive demo

A demo is a Vue component in `app/components/content/`. A file named `MyDemo.vue` is used in Markdown as `::my-demo`
followed by `::` on its own line. Give the root element `class="breakout"` to let it run wider than the text column.
The essays are the full examples: `FunctionApproximationEssay.vue`, built from `essays/function-approximation/`, and
`SpectralBiasEssay.vue`.

### Add a LinkedIn post

Copy the post's link on LinkedIn, then run `pnpm new:linkedin "<link>" <slug>`. It writes a draft idea with the real
date and the embed already filled in. Nothing from LinkedIn loads until the visitor presses the button.

### Edit the CV

Everything is in `content/cv.yml`, including the headline and the one-sentence description that the home page, the
site metadata and the RSS feed read. The downloadable PDF is a committed file, so rebuild it after every CV change.

The full routines are in [docs/updating-the-site.md](docs/updating-the-site.md): publishing, LinkedIn posts, a job
change, shipping, and clearing the Cloudflare cache.

## Project layout

| Path | What lives there |
|---|---|
| `app/` | Pages, components, composables and plugins (the Nuxt app) |
| `app/components/OgImage/` | The share-card template |
| `content/` | `ideas/*.md`, `cv.yml`, `taxonomy.yml` |
| `essays/` | Source and build of the interactive essays |
| `experiments/spectral-bias/` | PyTorch code, results and plots behind the spectral-bias essay |
| `shared/` | Pure, unit-tested logic: graph building, analytics rules, tagline helper |
| `brand/` | The logo kit and usage rules |
| `public/` | Icons, web manifest, fonts for share images, the CV PDF |
| `scripts/` | Taxonomy table generator, CV PDF builder, screen-flow map |
| `tools/screen-flow/` | The screen-flow builder and viewer, vendored unmodified (MIT) |
| `tests/` | Vitest unit tests and Playwright end-to-end tests |
| `Dockerfile`, `Caddyfile` | Static build and server (what Railway runs) |

## Deploying

Railway builds the `Dockerfile` (a Node stage generates the static site, a Caddy stage serves it) on every push to
`main`. DNS, Cloudflare and the `www` redirect are covered step by step in [DEPLOY.md](DEPLOY.md).

## Documentation

- [docs/updating-the-site.md](docs/updating-the-site.md): routines for publishing, a job change, and shipping
- [docs/design.md](docs/design.md): the design notes: concept, stack, content model, graph, visual system, sharing
- [docs/analytics.md](docs/analytics.md): visit statistics: what is counted, the events, how to switch it on
- [DEPLOY.md](DEPLOY.md): hosting on Railway behind Cloudflare
- [NEW-IDEA-CHECKLIST.md](NEW-IDEA-CHECKLIST.md): the vocabulary, and how to file a new idea
- [brand/README.md](brand/README.md): the logo, colours and rules
- [CLAUDE.md](CLAUDE.md): project context for working on the site with Claude Code
