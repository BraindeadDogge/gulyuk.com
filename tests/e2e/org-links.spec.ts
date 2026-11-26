import { expect, test } from '@playwright/test'
import { ORGS } from '../../shared/orgs'

const auto = ORGS.filter(o => o.auto)
const providers = ORGS.filter(o => !o.auto)
// Markdown headings and code are not prose, so the ideas leave names there alone.
const notProse = 'h1, h2, h3, h4, h5, h6, code, pre'

const pages = [
  { path: '/cv', root: '.cv', orgs: auto, exempt: '' },
  ...['/ideas/joining-positronic', '/ideas/soqra-school-visit', '/ideas/leaving-jetbrains', '/ideas/function-approximation']
    .map(path => ({ path, root: '.prose', orgs: auto, exempt: notProse })),
  { path: '/privacy', root: 'article', orgs: providers, exempt: '' },
  { path: '/legal', root: 'article', orgs: providers, exempt: '' },
]

type Check = { root: string, orgs: { name: string, href: string }[], exempt: string }

// Runs in the browser, on both what it shows and the generated HTML (what crawlers and readers without scripts get).
// Finds every mention of a name in the table under `root` (longest name first, whole words) and reports each one that
// is not covered by a single link to that organisation's site opening in a new tab.
// shortcut: a name inside a link the author wrote (to somewhere else) is reported too; exempt such links when one appears.
function audit({ check: { root, orgs, exempt }, html }: { check: Check, html: string }) {
  const names = [...orgs].sort((a, b) => b.name.length - a.name.length)
  const escaped = names.map(o => o.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${escaped.join('|')})(?![\\p{L}\\p{N}_])`, 'gu')

  const mentions = (doc: Document) => {
    const box = doc.querySelector(root)
    if (!box) return { found: 0, problems: [`no ${root}`] }
    const segments: { start: number, end: number, a: Element | null }[] = []
    let text = ''
    let block: Element | null = null
    const walker = doc.createTreeWalker(box, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
      const el = n.parentElement!
      // Breaks, so a name is never pieced together across skipped text or from two blocks ("Soqra" + "Pafos").
      if (el.closest(['script', 'style', exempt].filter(Boolean).join(', '))) { text += '\n'; block = null; continue }
      const own = el.closest('p, li, h1, h2, h3, h4, h5, h6, dt, dd, td, th, blockquote, figcaption, div, section, article')
      if (own !== block) { text += '\n'; block = own }
      segments.push({ start: text.length, end: text.length + n.data.length, a: el.closest('a') })
      text += n.data
    }
    const problems: string[] = []
    let found = 0
    for (const m of text.matchAll(pattern)) {
      const before = text.slice(0, m.index)
      // A quoted button label (“Load LinkedIn post”) names a control, not the company.
      if (before.lastIndexOf('“') > before.lastIndexOf('”')) continue
      found++
      const href = names.find(o => o.name === m[0])!.href
      const anchors = new Set(segments.filter(s => s.start < m.index + m[0].length && s.end > m.index).map(s => s.a))
      const [a] = anchors
      if (anchors.size === 1 && a?.getAttribute('href') === href && a.getAttribute('target') === '_blank') continue
      problems.push(`${m[0]}: “${text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).replace(/\s+/g, ' ')}”`)
    }
    return { found, problems }
  }

  return [mentions(document), mentions(new DOMParser().parseFromString(html, 'text/html'))]
}

test.describe('organisations in the table are links that open in a new tab', () => {
  for (const { path, ...check } of pages) {
    test(path, async ({ page, request }) => {
      const html = await (await request.get(path)).text()
      await page.goto(path, { waitUntil: 'networkidle' })
      for (const result of await page.evaluate(audit, { check, html })) {
        expect(result.found).toBeGreaterThan(0)
        expect(result.problems).toEqual([])
      }
      const unsafe = await page.locator('[target="_blank"]').evaluateAll(els =>
        els.filter(el => !(el.getAttribute('rel') ?? '').split(/\s+/).includes('noopener')).map(el => el.outerHTML))
      expect(unsafe).toEqual([])
    })
  }
})
