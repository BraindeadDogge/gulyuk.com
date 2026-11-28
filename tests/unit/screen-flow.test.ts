import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import { isFile, sitePath, toFlow } from '../../scripts/screen-flow-model.mjs'

type Region = 'header' | 'main' | 'footer'
const box = (y: number) => ({ x: 0.1, y, w: 0.05, h: 0.02 })
const link = (to: string, text: string, region: Region = 'main', b?: ReturnType<typeof box>) => ({ to, text, region, box: b })
const page = (id: string, path: string, title: string, extra: Record<string, unknown> = {}) =>
  ({ id, path, title, links: [], buttons: [], externals: [], files: [], image: `screens/${id}.png`, ...extra })

// A small site: home with the chrome, its toggled view, an index, an idea, a topic, the CV, a footer page and
// a 404 page nothing links to. The 404 page comes first so the group order cannot just follow the crawl.
const crawl = {
  pages: [
    page('missing', '/missing', 'Page not found', { links: [link('/cv', 'cv', 'header'), link('/', 'go home')] }),
    page('home', '/', 'Home', {
      links: [
        link('/ideas', 'ideas', 'header', box(0.01)),
        link('/cv', 'cv', 'header', box(0.02)),
        link('/topics/t', '', 'main', box(0.3)),
        link('/ideas', 'all the ideas', 'main', box(0.4)),
        link('/nowhere', 'gone'),
        link('/privacy', 'privacy', 'footer', box(0.9)),
      ],
      buttons: ['Toggle colour theme', 'make everything boring'],
      files: [{ href: '/rss.xml', text: 'rss' }],
    }),
    page('home-toggled', '/', 'Home', {
      state: 'make everything boring',
      stateBox: box(0.8),
      links: [link('/ideas', 'ideas', 'header'), link('/ideas/a', '  Idea\n   A ', 'main', box(0.5))],
    }),
    page('ideas', '/ideas', 'Ideas', {
      links: [link('/cv', 'cv', 'header'), link('/ideas/a', 'A very long link text that goes on and on')],
    }),
    page('idea-a', '/ideas/a', 'Idea A', {
      links: [link('/ideas', 'all ideas'), link('/topics/t', 'Topic T'), link('/ideas/a', 'this page')],
      externals: [{ href: 'https://www.linkedin.com/feed/update/1', text: 'LinkedIn' }],
    }),
    page('topic-t', '/topics/t', 'Topic T', { links: [link('/ideas/a', 'Idea A')] }),
    page('cv', '/cv', 'CV', { files: [{ href: '/pdf/cv.pdf', text: 'PDF' }] }),
    page('privacy', '/privacy', 'Privacy', { links: [link('/', 'home')] }),
  ],
}

const NAV = { id: 'main', label: 'Main navigation', kind: 'nav' }
const groupOf = (p: { path: string, state?: string }) =>
  p.state ? { id: 'home-views', label: 'Home views', entry: 'home-toggled' }
    : ['/', '/ideas', '/cv'].includes(p.path) ? { ...NAV, entry: 'home' }
      : p.path.startsWith('/ideas/') || p.path.startsWith('/topics/') ? { id: 'area', label: 'Area', entry: 'topic-t' }
        : { id: 'meta', label: 'Footer pages and errors' }

const flow = toFlow(crawl, { title: 'Test site', platform: 'Chrome', groupOf })
const notes = (id: string): string => flow.screens.find((s: { id: string }) => s.id === id).notes ?? ''
const edge = (from: string, to: string) => flow.edges.find((e: { from: string, to: string }) => e.from === from && e.to === to)

describe('site paths', () => {
  it('drops the hash, the query and a trailing slash, so variants of one address are one page', () => {
    expect(sitePath('http://x.test/ideas/#top', 'http://x.test')).toBe('/ideas')
    expect(sitePath('http://x.test/?ref=mail', 'http://x.test')).toBe('/')
    expect(sitePath('/cv', 'http://x.test')).toBe('/cv')
  })

  it('has no path for another origin', () => {
    expect(sitePath('https://www.linkedin.com/in/someone', 'http://x.test')).toBeNull()
    expect(sitePath('mailto:someone@example.com', 'http://x.test')).toBeNull()
  })

  it('treats addresses with an extension as files, not pages', () => {
    expect(isFile('/rss.xml')).toBe(true)
    expect(isFile('/pdf/Grigory-Gulyuk-CV.pdf')).toBe(true)
    expect(isFile('/ideas/joining-jetbrains')).toBe(false)
    expect(isFile('/')).toBe(false)
  })
})

describe('the flow of a crawl', () => {
  it('has one screen per page, each group\'s entry page marked, and the toggled view as a state', () => {
    expect(flow.screens.map((s: { id: string }) => s.id)).toEqual(crawl.pages.map(p => p.id))
    expect(flow.screens.find((s: { id: string }) => s.id === 'home')).toMatchObject({ route: '/', entry: true, image: 'screens/home.png', group: 'main' })
    expect(flow.screens.find((s: { id: string }) => s.id === 'home-toggled')).toMatchObject({ route: '/', state: 'make everything boring', group: 'home-views' })
    expect(flow.screens.filter((s: { entry?: boolean }) => s.entry).map((s: { id: string }) => s.id)).toEqual(['home', 'home-toggled', 'topic-t'])
  })

  it('draws header and footer links only from the home page', () => {
    expect(edge('home', 'cv')).toBeDefined()
    expect(edge('home', 'privacy')).toBeDefined()
    expect(edge('ideas', 'cv')).toBeUndefined()
    expect(edge('missing', 'cv')).toBeUndefined()
    expect(edge('home-toggled', 'ideas')).toBeUndefined()
    expect(flow.description).toMatch(/every page/)
  })

  it('keeps one edge per pair of screens, labelled and placed by the first link', () => {
    expect(flow.edges.filter((e: { from: string, to: string }) => e.from === 'home' && e.to === 'ideas')).toHaveLength(1)
    expect(edge('home', 'ideas')).toMatchObject({ label: 'ideas', hotspot: box(0.01) })
  })

  it('labels with the trimmed link text, cut to 30 characters, or the title of the target', () => {
    expect(edge('home', 'topic-t')!.label).toBe('Topic T')
    expect(notes('home-toggled')).toContain('Idea A → Idea A')
    expect(notes('ideas')).toContain('A very long link text that go… → Idea A')
  })

  it('links the toggled view from the control that opens it', () => {
    expect(edge('home', 'home-toggled')).toMatchObject({ label: 'make everything boring', hotspot: box(0.8), kind: 'nav' })
  })

  it('draws one arrow into each page, entering another group through its entry page', () => {
    // Idea A is linked from the toggled home view, the ideas index and its topic; the topic is its group's entry.
    expect(edge('topic-t', 'idea-a')).toBeDefined()
    expect(edge('ideas', 'idea-a')).toBeUndefined()
    expect(edge('home-toggled', 'idea-a')).toBeUndefined()
    expect(edge('idea-a', 'ideas')).toBeUndefined()
    expect(edge('privacy', 'home')).toBeUndefined()
    for (const s of flow.screens.filter((s: { id: string }) => !['home', 'missing'].includes(s.id))) {
      expect(flow.edges.filter((e: { to: string }) => e.to === s.id), s.id).toHaveLength(1)
    }
  })

  it('keeps every link of a page that nothing reaches', () => {
    expect(edge('missing', 'home')).toBeDefined()
  })

  it('lists every drawn and undrawn link of a page in its notes', () => {
    expect(notes('idea-a')).toContain('all ideas → Ideas')
    expect(notes('idea-a')).toContain('Topic T → Topic T')
    expect(notes('privacy')).toContain('home → Home')
  })

  it('drops links to pages outside the crawl and links to the page itself', () => {
    const ids = new Set(flow.screens.map((s: { id: string }) => s.id))
    for (const e of flow.edges) expect(ids.has(e.to) && e.from !== e.to, `${e.from} > ${e.to}`).toBe(true)
    expect(flow.edges).toHaveLength(7)
  })

  it('notes what the buttons, external links and files on each screen are', () => {
    expect(notes('home')).toContain('Toggle colour theme')
    expect(notes('home')).toContain('make everything boring')
    expect(notes('home')).toContain('/rss.xml')
    expect(notes('idea-a')).toContain('https://www.linkedin.com/feed/update/1')
    expect(notes('cv')).toContain('/pdf/cv.pdf')
    expect(notes('ideas')).not.toMatch(/Buttons|External|Files/)
  })

  it('lists each group once, the navigation group first', () => {
    expect(flow.groups.map((g: { id: string }) => g.id)).toEqual(['main', 'meta', 'home-views', 'area'])
    expect(flow.groups[0]).toEqual(NAV)
  })
})
