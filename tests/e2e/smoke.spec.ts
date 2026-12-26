import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.describe('home', () => {
  test('server-rendered HTML contains real links to every idea (crawlers, no JS)', async ({ request }) => {
    const html = await (await request.get('/')).text()
    const links = html.match(/href="\/ideas\/[a-z0-9-]+"/g) ?? []
    expect(new Set(links).size).toBeGreaterThanOrEqual(4)
    expect(html).toContain('href="/topics/ai"')
    expect(html).toContain('href="/cv"')
  })

  test('shows the graph on wide screens and switches to the list and back', async ({ page }) => {
    await page.goto('/')
    const graph = page.locator('svg.graph')
    await expect(graph).toBeVisible()
    expect(await graph.locator('a.node').count()).toBeGreaterThan(10)

    await page.getByRole('button', { name: 'make everything boring' }).click()
    await expect(page.locator('nav[aria-label="Contents"]')).toBeVisible()
    await expect(graph).toBeHidden()
    await expect(page.getByRole('status').filter({ hasText: 'ok. boring.' })).toHaveCount(1)

    await page.getByRole('button', { name: 'make it interesting again' }).click()
    await expect(graph).toBeVisible()
  })

  test('remembers the chosen view across reloads', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'make everything boring' }).click()
    // The switch animates for about half a second and saves the choice at the end.
    await expect(page.locator('svg.graph')).toBeHidden()
    await page.reload()
    await expect(page.locator('nav[aria-label="Contents"]')).toBeVisible()
    await expect(page.locator('svg.graph')).toBeHidden()
  })

  test('hovering a hub highlights it and dims unrelated nodes', async ({ page }) => {
    await page.goto('/')
    const hub = page.locator('svg.graph a.node--topic').first()
    await hub.hover({ force: true })
    await expect(hub).toHaveClass(/is-active/)
    await expect(page.locator('svg.graph a.node.is-dim').first()).toBeAttached()
  })

  test('graph nodes are not tab stops; the list is the keyboard path', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('svg.graph')).toHaveAttribute('aria-hidden', 'true')
    const nodes = await page.locator('svg.graph a.node').count()
    expect(await page.locator('svg.graph a[tabindex="-1"]').count()).toBe(nodes)
  })

  test('the motion button says what a press will do, and announces the change', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'pause motion' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'motion paused' })).toHaveCount(1)
    await page.getByRole('button', { name: 'resume motion' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'motion on' })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'pause motion' })).toBeVisible()
  })

  test('tabbing into the hidden list reveals it so focus is visible', async ({ page }) => {
    await page.goto('/')
    const first = page.locator('nav[aria-label="Contents"] a').first()
    await first.focus()
    await expect(first).toBeVisible()
    const box = await first.boundingBox()
    expect(box?.width ?? 0).toBeGreaterThan(20)
  })
})

test.describe('pages', () => {
  test('a click-to-load LinkedIn embed stays inert until asked', async ({ page }) => {
    await page.goto('/ideas/leaving-jetbrains')
    await expect(page.locator('iframe')).toHaveCount(0)
    await page.getByRole('button', { name: /Load LinkedIn post/ }).click()
    await expect(page.locator('iframe[title^="LinkedIn post"]')).toHaveAttribute('referrerpolicy', 'no-referrer')
  })

  test('the film stays on this site until asked for', async ({ page }) => {
    const outside: string[] = []
    await page.route(/youtube|ytimg|google/, (route) => { outside.push(route.request().url()); return route.abort() })
    await page.goto('/ideas/spectral-bias')
    const play = page.getByRole('button', { name: /Play the film/ })
    test.skip(await play.count() === 0, 'the film has no YouTube id yet')
    await expect(page.locator('iframe')).toHaveCount(0)
    expect(outside).toEqual([])
    await play.click()
    await expect(page.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}\?/)
  })

  test.describe('the function-approximation essay', () => {
    test('is a real article in the page source, with its math as MathML and no external scripts', async ({ request }) => {
      const html = await (await request.get('/ideas/function-approximation')).text()
      expect(html).toContain('Machine learning is function approximation')
      expect(html).toContain('Fit it by hand')
      expect(html).toContain('Runge')
      expect(html).toContain('<math')
      expect(html).not.toMatch(/cdnjs\.cloudflare\.com|fonts\.googleapis/)
    })

    test('starts its figures, lists its chapters and trains without errors', async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', e => errors.push(e.message))
      page.on('console', m => m.type() === 'error' && errors.push(m.text()))
      await page.goto('/ideas/function-approximation')
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Machine learning is function approximation')
      await expect(page.locator('#toc li')).toHaveCount(13)
      const mse = async () => Number((await page.locator('#ro0').innerText()).match(/([0-9.]+)\s*$/)?.[1])
      await page.locator('#c0').scrollIntoViewIfNeeded()
      await expect.poll(mse).toBeGreaterThan(0)
      const before = await mse()
      await page.locator('#fit0').click()
      await expect.poll(mse).toBeLessThan(before)
      expect(errors).toEqual([])
    })

    test('the target bar appears after the first figure and changes every figure at once', async ({ page }) => {
      await page.goto('/ideas/function-approximation')
      // The contents list is filled in when the figures start, so it marks the page as ready.
      await expect(page.locator('#toc li')).toHaveCount(13)
      await expect(page.locator('#bar')).toBeHidden()
      await page.locator('#ch1').scrollIntoViewIfNeeded()
      await expect(page.locator('#bar')).toBeVisible()
      await page.getByRole('button', { name: 'Wiggly' }).click()
      await expect(page.getByRole('button', { name: 'Wiggly' })).toHaveAttribute('aria-pressed', 'true')
    })

    test('the lecture math is there and opens', async ({ page }) => {
      await page.goto('/ideas/function-approximation')
      const box = page.locator('details.math', { hasText: 'what one training step does' })
      await box.locator('summary').click()
      await expect(box.locator('math').first()).toBeVisible()
      expect(await box.locator('math').count()).toBeGreaterThan(5)
    })

    test('leaving the page and coming back leaves no stray popovers or doubled figures', async ({ page }) => {
      await page.goto('/ideas/function-approximation')
      await page.getByRole('link', { name: 'ideas', exact: true }).first().click()
      await expect(page).toHaveURL(/\/ideas$/)
      await expect(page.locator('#gpop')).toHaveCount(0)
      await page.getByRole('link', { name: /Machine learning is function approximation/ }).first().click()
      await expect(page.locator('#c0')).toBeVisible()
      await expect(page.locator('#gpop')).toHaveCount(1)
      await expect(page.locator('#toc li')).toHaveCount(13)
    })
  })

  test.describe('the spectral-bias essay', () => {
    test('is a real article in the page source, with its results and code', async ({ request }) => {
      const html = await (await request.get('/ideas/spectral-bias')).text()
      for (const part of ['A friendly face', '7,141', '<math', 'id="e28"', 'torch.manual_seed']) expect(html).toContain(part)
      const md = await (await request.get('/ideas/spectral-bias.md')).text()
      expect(md).toContain('A friendly face')
    })

    test('runs the race, trains a network and opens an experiment with its code, without errors', async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', e => errors.push(e.message))
      page.on('console', m => m.type() === 'error' && errors.push(m.text()))
      await page.emulateMedia({ reducedMotion: 'reduce' }) // the race jumps to its end
      await page.goto('/ideas/spectral-bias')
      await expect(page.locator('#toc li')).toHaveCount(26)
      await page.locator('#b-race').click()
      await expect(page.locator('#ro-race')).toContainText('passed at step 7,141')
      await page.locator('#b-lab').click()
      await expect(page.locator('#ro-lab')).toContainText('big wave learned at', { timeout: 15_000 })
      await page.locator('#ch2 a[href="#e17"]').click()
      await expect(page.locator('#e17')).toHaveAttribute('open', '')
      await page.locator('#e17 details.src > summary').click()
      await expect(page.locator('#e17 details.src code')).toContainText('import')
      expect(errors).toEqual([])
    })

    test('the chapter list stands in the margin on a wide screen, clear of the metadata, and marks the chapter', async ({ page }) => {
      for (const width of [1100, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/ideas/spectral-bias')
        const rail = (await page.locator('.rail').boundingBox())!, toc = (await page.locator('#toc').boundingBox())!, text = (await page.locator('#ch0').boundingBox())!
        expect(toc.y).toBeGreaterThan(rail.y + rail.height)
        expect(toc.x + toc.width).toBeLessThan(text.x)
      }
      await page.locator('#toc a[href="#ch7"]').click()
      await expect(page.locator('#toc a[href="#ch7"]')).toHaveAttribute('aria-current', 'true')
      await expect(page.locator('#toc')).toBeInViewport()
    })

    test('the swings, the cut through the picture and the cat answer to their controls', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/ideas/spectral-bias')
      await expect(page.locator('#toc .part')).toHaveText(['What happens?', 'How do we measure it?', 'Why does it happen?', 'Why does it matter?', 'Your turn'])
      await expect(page.locator('#s-examo')).toHaveText('23%') // the figures have started
      await page.locator('#b-exam').click()
      await expect(page.locator('#ro-exam')).toContainText('swinging now: 1, 20 ·')
      await page.locator('#o-exam [data-v="28"]').click()
      await expect(page.locator('#ro-exam')).not.toContainText('20 ·')
      await page.locator('#c-cut').click({ position: { x: 5, y: 40 } })
      await expect(page.locator('#s-cuto')).toHaveText('9% down')
      await page.locator('#o-cat [data-v="photo"]').click()
      await expect(page.locator('#ro-cat')).toHaveText('the photo it was shown')
      await page.locator('#b-cat').click()
      await expect(page.locator('#ro-cat')).toHaveText('step 8,000')
    })

    test('a reader draws a line in the lab and the network learns its slow part', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      // A busy browser reports several changes at once, oldest first. Every report here starts with a stale "off screen".
      await page.addInitScript(() => {
        window.IntersectionObserver = class extends IntersectionObserver {
          constructor(cb: IntersectionObserverCallback, o?: IntersectionObserverInit) {
            super((es, io) => cb(es.flatMap(e => [{ target: e.target, isIntersecting: false } as IntersectionObserverEntry, e]), io), o)
          }
        }
      })
      await page.goto('/ideas/spectral-bias')
      await page.locator('#o-labtarget [data-v="own"]').click()
      await expect(page.locator('#b-lab')).toBeDisabled()
      const canvas = page.locator('#c-lab')
      await canvas.scrollIntoViewIfNeeded()
      const box = (await canvas.boundingBox())!
      await page.mouse.move(box.x + 2, box.y + box.height * 0.8)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.2, { steps: 10 })
      await page.mouse.move(box.x + box.width - 2, box.y + box.height * 0.8, { steps: 10 })
      await page.mouse.up()
      await page.locator('#b-lab').click()
      await expect(page.locator('#ro-lab')).toContainText('slow part learned at', { timeout: 15_000 })
    })

    test('scrolling walks through the three sheets, and with reduced motion the slider does it', async ({ page }) => {
      await page.goto('/ideas/spectral-bias')
      await expect(page.locator('#toc li')).toHaveCount(26)
      const at = (share: number) => page.locator('.fly').evaluate((el, share) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + share * el.clientHeight), share)
      await at(-0.2)
      await expect(page.locator('#s-flyo')).toHaveText('the picture')
      await at(0.3)
      await expect(page.locator('#s-flyo')).toHaveText('from the side')
      await expect(page.locator('#c-fly')).toBeInViewport()
      await at(0.9)
      await expect(page.locator('#s-flyo')).toHaveText('the words')
      await page.emulateMedia({ reducedMotion: 'reduce' })
      expect(await page.locator('.fly').evaluate(el => el.clientHeight < 1.5 * innerHeight)).toBe(true)
      await page.locator('#s-fly').fill('80')
      await expect(page.locator('#s-flyo')).toHaveText('from the side')
    })

    for (const motion of ['no-preference', 'reduce'] as const) {
      test(`the chord sounds after a press and falls silent when the reader takes the slider (${motion})`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: motion })
        await page.addInitScript(() => { // count the notes that are sounding
          const live = new Set<object>(), start = OscillatorNode.prototype.start, stop = OscillatorNode.prototype.stop
          OscillatorNode.prototype.start = function (t) { live.add(this); start.call(this, t) }
          OscillatorNode.prototype.stop = function (t) { if (t === undefined) live.delete(this); stop.call(this, t) }
          Object.assign(window, { notes: () => live.size })
        })
        const notes = () => page.evaluate(() => (window as unknown as { notes: () => number }).notes())
        await page.goto('/ideas/spectral-bias')
        await page.locator('#b-chord').click()
        await page.waitForTimeout(300)
        expect(await notes()).toBe(6)
        await page.locator('#s-chord').press('ArrowRight')
        expect(await notes()).toBe(0)
      })
    }

    test('both essays keep their own figures when a reader goes from one to the other', async ({ page }) => {
      await page.goto('/ideas/function-approximation')
      await expect(page.locator('#toc li')).toHaveCount(13)
      await page.getByRole('link', { name: 'ideas', exact: true }).first().click()
      await page.getByRole('link', { name: /Neural networks learn the slow waves first/ }).first().click()
      await expect(page.locator('#toc li')).toHaveCount(26)
      await page.getByRole('link', { name: 'ideas', exact: true }).first().click()
      await page.getByRole('link', { name: /Machine learning is function approximation/ }).first().click()
      await expect(page.locator('#toc li')).toHaveCount(13)
    })
  })

  test('cv page has sections, anchors and a PDF link', async ({ page }) => {
    await page.goto('/cv')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Grigory Gulyuk')
    await expect(page.locator('#exp-1')).toBeAttached()
    await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveAttribute('href', '/pdf/Grigory-Gulyuk-CV.pdf')
  })

  test('an area page lists its ideas and offers only the topics that are in use', async ({ page }) => {
    await page.goto('/topics/career')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Career')
    expect(await page.locator('ul.rows > li').count()).toBeGreaterThanOrEqual(2)
    await expect(page.getByRole('link', { name: 'Internships' }).first()).toBeVisible()
    // "Job search" is in the vocabulary but no idea uses it yet, so it is not offered.
    await expect(page.getByRole('link', { name: 'Job search' })).toHaveCount(0)
  })

  test('a topic page points back to its area', async ({ page }) => {
    await page.goto('/topics/internships')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Internships')
    await expect(page.getByRole('link', { name: /← Career/ })).toHaveAttribute('href', '/topics/career')
    expect(await page.locator('ul.rows > li').count()).toBeGreaterThanOrEqual(2)
  })

  test('the plain list shows every idea exactly once, under its own area', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'make everything boring' }).click()
    const list = page.locator('nav[aria-label="Contents"]')
    await expect(list).toBeVisible()
    const hrefs = await list.locator('a.title').evaluateAll(as => as.map(a => a.getAttribute('href')))
    expect(hrefs.length).toBeGreaterThanOrEqual(4)
    expect(new Set(hrefs).size, 'an idea appears more than once in the list').toBe(hrefs.length)
    // Each section is an area, not a topic.
    const headings = await list.locator('h2').allInnerTexts()
    for (const h of headings) expect(['AI & ML', 'Engineering', 'Startups', 'Education', 'Career', 'Life', 'CV'].some(a => h.startsWith(a))).toBe(true)
  })

  test('an unknown topic is a 404, not an empty page', async ({ page }) => {
    const response = await page.goto('/topics/not-a-topic')
    expect(response?.status()).toBe(404)
  })

  test('unknown routes show the 404 page with a way home', async ({ page }) => {
    const response = await page.goto('/nope')
    expect(response?.status()).toBe(404)
    await expect(page.getByRole('link', { name: /Back to home/ })).toBeVisible()
  })

  test('the prerendered not-found page has a title and heading without JavaScript', async ({ request }) => {
    const html = await (await request.get('/not-found')).text()
    expect(html).toContain('<title>Page not found')
    expect(html).toContain('no edges lead here.')
    expect(html).toContain('Back to home')
  })

  test('feeds exist', async ({ request }) => {
    const rss = await request.get('/rss.xml')
    expect(rss.ok()).toBe(true)
    expect(await rss.text()).toContain('<item>')
    expect((await request.get('/sitemap.xml')).ok()).toBe(true)
    expect((await request.get('/llms.txt')).ok()).toBe(true)
  })
})

test.describe('search engines', () => {
  // Legal pages repeat the owner's name, so left indexed they outrank the writing in a name search.
  test('keeps /legal and /privacy out of search, and the writing in', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text()
    for (const path of ['/legal', '/privacy']) {
      expect(sitemap).not.toContain(`gulyuk.com${path}<`)
      expect(await (await request.get(path)).text()).toMatch(/<meta name="robots" content="noindex/)
    }
    expect(sitemap).toContain('/ideas/function-approximation<')
    expect(await (await request.get('/ideas/function-approximation')).text()).toMatch(/<meta name="robots" content="index/)
  })
})

test.describe('accessibility (axe)', () => {
  for (const path of ['/', '/ideas', '/ideas/function-approximation', '/ideas/spectral-bias', '/cv', '/topics/ai', '/topics/internships']) {
    for (const scheme of ['light', 'dark'] as const) {
      test(`${path} (${scheme}) has no serious violations`, async ({ page }) => {
        // The site is light by default; its own theme switch stores the choice under this key.
        await page.addInitScript((value) => localStorage.setItem('gulyuk-theme', value), scheme)
        await page.goto(path)
        await expect(page.locator('html')).toHaveClass(new RegExp(scheme))
        await page.waitForTimeout(400)
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
        const serious = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
        expect(serious.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
      })
    }
  }
})
