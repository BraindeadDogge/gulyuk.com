// Maps the whole site as a screen flow for design reviews: a screenshot per page, an arrow from each link to the page
// it opens. It crawls the static build, so it is never out of date:
//   pnpm generate && pnpm flow
// Writes screen-flows/<variant>/ (flow.json, screens/*.png, screen-flow.html) for desktop and mobile, light and dark.
// The rules that turn a crawl into a flow are in screen-flow-model.mjs. Needs python3 for tools/screen-flow.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { isFile, sitePath, toFlow } from './screen-flow-model.mjs'
import { serveBuild } from './static-server.mjs'
import { loadTaxonomy } from './taxonomy-doc.mjs'

const OUT = new URL('../screen-flows/', import.meta.url)
const BUILDER = fileURLToPath(new URL('../tools/screen-flow/scripts/build_flow.py', import.meta.url))
const MISSING = '/this-page-does-not-exist'
// The essay is many screens long; past this many viewport heights a card says nothing more.
const MAX_SCREENS = 4

const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
}
const THEMES = ['light', 'dark']

const NAV = { id: 'main', label: 'Main navigation', kind: 'nav', entry: 'home' }
const META = { id: 'meta', label: 'Footer pages and errors' }
const GROUPS = { '/': NAV, '/ideas': NAV, '/cv': NAV, '/privacy': META, '/legal': META, [MISSING]: META }
const areaOf = new Map(loadTaxonomy().areas.flatMap(a => [[a.id, a], ...a.topics.map(t => [t.id, a])]))

// Which area a page belongs to, by its first path segment: a topic names itself, an idea its frontmatter's area.
const AREA_OF_SECTION = {
  topics: slug => slug,
  ideas: (slug) => {
    const file = new URL(`../content/ideas/${slug}.md`, import.meta.url)
    return existsSync(file) ? readFileSync(file, 'utf8').match(/^area:\s*(\S+)/m)?.[1] : undefined
  },
}

function groupOf(page) {
  if (page.state) return { id: 'home-views', label: 'Home views', entry: page.id }
  if (GROUPS[page.path]) return GROUPS[page.path]
  const [, section, slug] = page.path.split('/')
  const area = areaOf.get(AREA_OF_SECTION[section]?.(slug))
  return area ? { id: area.id, label: area.label, entry: idOf(`/topics/${area.id}`) } : { id: 'other', label: 'Other' }
}

const idOf = path => (path === '/' ? 'home' : path.slice(1).replaceAll('/', '-'))

// Runs in the page. Lists every link for discovery, and what a visitor can see: links with their region and box
// (CSS pixels of the full page), buttons, and the page size. Links resolve against the address asked for: the 404
// page swaps it for /not-found as it hydrates, which would turn its skip link into a link to /not-found.
function inspect(address) {
  const page = { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }
  // checkVisibility() and the element's own box both call the home page's visually hidden list visible (a 1px box
  // with overflow hidden and clip-path), so the box is cut by every clipping ancestor and by the page.
  const box = (el) => {
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return null
    const r = el.getBoundingClientRect()
    let [left, top, right, bottom] = [r.left, r.top, r.right, r.bottom]
    const cut = (c) => {
      left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom)
    }
    cut({ left: -scrollX, top: -scrollY, right: page.width - scrollX, bottom: page.height - scrollY })
    for (let a = el.parentElement; a; a = a.parentElement) {
      const s = getComputedStyle(a)
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible' || s.clipPath !== 'none') cut(a.getBoundingClientRect())
    }
    const [w, h] = [right - left, bottom - top]
    return w > 0 && h > 0 && w * h > 4 ? { x: left + scrollX, y: top + scrollY, w, h } : null
  }
  const text = el => (el.innerText ?? el.textContent).trim() || el.getAttribute('aria-label') || el.querySelector('title')?.textContent || ''
  const anchors = [...document.querySelectorAll('a[href]')]
    .map(a => ({ a, href: new URL(a.getAttribute('href'), address).href }))
  return {
    page,
    title: document.title.split(' | ')[0],
    hrefs: anchors.map(x => x.href),
    // Pages have their own <header> in <main> and home has a <footer> there, so <main> decides first.
    links: anchors.map(({ a, href }) => ({ href, text: text(a), region: a.closest('main') ? 'main' : a.closest('header, footer')?.localName ?? 'main', box: box(a) }))
      .filter(l => l.box),
    buttons: [...document.querySelectorAll('button')].filter(box).map(text),
  }
}

async function settle(page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
}

/** Screenshots the page into dir and returns it as a crawl Page (see screen-flow-model.mjs). */
async function capture(page, { origin, dir, id, path, viewport }) {
  const seen = await page.evaluate(inspect, origin + path)
  const width = seen.page.width
  const height = Math.min(seen.page.height, MAX_SCREENS * viewport.height)
  const image = `screens/${id}.png`
  await page.screenshot({ path: fileURLToPath(new URL(image, dir)), fullPage: true, clip: { x: 0, y: 0, width, height } })
  const fraction = b => (b.y >= height ? undefined : { x: b.x / width, y: b.y / height, w: b.w / width, h: Math.min(b.h, height - b.y) / height })
  const links = seen.links.map(l => ({ ...l, path: sitePath(l.href, origin) }))
  return {
    found: seen.hrefs.map(h => sitePath(h, origin)).filter(p => p && !isFile(p)),
    page: {
      id, path, title: seen.title, image,
      links: links.filter(l => l.path && !isFile(l.path)).map(l => ({ to: l.path, text: l.text, region: l.region, box: fraction(l.box) })),
      buttons: seen.buttons,
      externals: links.filter(l => !l.path).map(l => ({ href: l.href, text: l.text })),
      files: links.filter(l => l.path && isFile(l.path)).map(l => ({ href: l.path, text: l.text })),
    },
    fraction,
  }
}

async function crawl(browser, origin, { size, theme, dir }) {
  const options = SIZES[size]
  const context = await browser.newContext({ ...options, reducedMotion: 'reduce' })
  try {
    // Nothing leaves the machine: no visit statistics, no LinkedIn.
    await context.route('**/*', route => (route.request().url().startsWith(origin + '/') ? route.continue() : route.abort()))
    // The site ignores prefers-color-scheme; the theme toggle stores its choice under this key (nuxt.config.ts).
    if (theme === 'dark') await context.addInitScript(() => localStorage.setItem('gulyuk-theme', 'dark'))
    const page = await context.newPage()
    const pages = []
    const queue = ['/', MISSING]
    for (const path of queue) {
      const res = await page.goto(origin + path)
      if (res.status() !== (path === MISSING ? 404 : 200)) console.warn(`warning: ${path} answered ${res.status()}`)
      await settle(page)
      const shot = await capture(page, { origin, dir, id: idOf(path), path, viewport: options.viewport })
      pages.push(shot.page)
      for (const p of shot.found) if (!queue.includes(p)) queue.push(p)

      // The home page's main control swaps the graph and the plain list: capture the other view too.
      const toggle = page.locator('.ctl--main')
      if (path !== '/' || !(await toggle.isVisible())) continue
      const state = (await toggle.innerText()).trim()
      const at = await toggle.boundingBox()
      await toggle.click()
      await page.waitForFunction(text => document.querySelector('.ctl--main').innerText.trim() !== text, state)
      await settle(page)
      const toggled = await capture(page, { origin, dir, id: 'home-toggled', path, viewport: options.viewport })
      pages.push({ ...toggled.page, state, stateBox: shot.fraction({ x: at.x, y: at.y, w: at.width, h: at.height }) })
      for (const p of toggled.found) if (!queue.includes(p)) queue.push(p)
    }
    return { pages }
  } finally {
    await context.close()
  }
}

const server = await serveBuild()
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const size of Object.keys(SIZES)) {
    for (const theme of THEMES) {
      const variant = `${size}-${theme}`
      const dir = new URL(`${variant}/`, OUT)
      rmSync(dir, { recursive: true, force: true })
      mkdirSync(new URL('screens/', dir), { recursive: true })
      const { width, height } = SIZES[size].viewport
      const flow = toFlow(await crawl(browser, server.origin, { size, theme, dir }), {
        title: `gulyuk.com: ${variant}`,
        platform: `Static build, Chrome ${width}×${height}, ${theme} theme`,
        groupOf,
      })
      const file = fileURLToPath(new URL('flow.json', dir))
      writeFileSync(file, JSON.stringify(flow, null, 2) + '\n')
      execFileSync('python3', [BUILDER, file], { stdio: ['ignore', 'ignore', 'inherit'] })
      const spots = flow.edges.filter(e => e.hotspot).length
      console.log(`${variant}: ${flow.screens.length} screens, ${flow.edges.length} arrows (${spots} with hotspots) -> screen-flows/${variant}/screen-flow.html`)
    }
  }
} finally {
  await browser.close()
  server.close()
}
