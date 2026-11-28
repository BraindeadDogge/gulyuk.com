import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'

const wide = { width: 1440, height: 900 }
const phone = { width: 390, height: 844 }

const box = async (l: Locator) => (await l.boundingBox())!
// The ::after underline under a header link, as the browser draws it.
const underline = (l: Locator) => l.evaluate((el) => {
  const s = getComputedStyle(el, '::after')
  return { height: s.height, color: s.backgroundColor, transform: s.transform }
})
const accent = (page: Page) => page.evaluate(() => {
  const probe = document.createElement('i')
  probe.style.color = 'var(--accent)'
  document.body.append(probe)
  const rgb = getComputedStyle(probe).color
  probe.remove()
  return rgb
})

test.describe('the ideas ledger', () => {
  test('area links carry counts that match the pages they open', async ({ page }) => {
    await page.goto('/ideas')
    const filters = page.getByRole('list', { name: 'Areas' })
    const all = filters.getByRole('link', { name: /^all \d+$/ })
    await expect(all).toHaveAttribute('aria-current', 'page')
    const total = Number((await all.innerText()).match(/\d+/)![0])
    expect(await page.locator('ul.rows > li').count()).toBe(total)

    const areas = await filters.getByRole('link').evaluateAll(as => as
      .filter(a => a.getAttribute('aria-current') !== 'page')
      .map(a => ({ href: a.getAttribute('href')!, n: Number(a.textContent!.match(/\d+/)![0]) })))
    expect(areas.length).toBeGreaterThanOrEqual(3)
    for (const { href, n } of areas) {
      expect(href).toMatch(/^\/topics\/[a-z-]+$/)
      await page.goto(href)
      expect(await page.locator('ul.rows > li').count(), href).toBe(n)
    }
  })

  test('ideas sit under their year, newest first, with a short date and no topic chips', async ({ page }) => {
    await page.goto('/ideas')
    const year = page.getByRole('region', { name: '2026' })
    await expect(year.getByRole('heading', { level: 2, name: '2026' })).toBeVisible()
    const rows = year.locator('ul.rows > li')
    await expect(year.getByText(`${await rows.count()} ideas`, { exact: true })).toBeVisible()

    const dates = await rows.locator('time').evaluateAll(ts => ts.map(t => ({ iso: t.getAttribute('datetime')!, text: t.textContent!.trim() })))
    for (const d of dates) expect(d.text).toMatch(/^\d{1,2} [A-Z][a-z]{2}$/)
    expect(dates.map(d => d.iso)).toEqual([...dates.map(d => d.iso)].sort().reverse())

    await expect(rows.first().getByRole('heading', { level: 3 })).toBeVisible()
    await expect(page.locator('ul.rows a[href^="/topics/"]')).toHaveCount(0)
    await expect(rows.filter({ hasText: 'Machine learning is function approximation' })).toContainText('research')
    await expect(rows.filter({ hasText: 'Joining Positronic Robotics' })).toContainText('linkedin')
  })

  test('only the newest idea is marked as newest', async ({ page }) => {
    await page.goto('/ideas')
    const mark = page.getByRole('img', { name: 'newest' })
    await expect(mark).toHaveCount(1)
    await expect(page.locator('ul.rows > li').first().getByRole('img', { name: 'newest' })).toHaveCount(1)
  })

  test('uses the width on a laptop, keeps summaries to a readable measure, and stacks on a phone', async ({ page }) => {
    await page.setViewportSize(wide)
    await page.goto('/ideas')
    const row = page.locator('ul.rows > li').first()
    expect((await box(row.locator('.meta'))).x + (await box(row.locator('.meta'))).width).toBeGreaterThan(1000)
    expect((await box(row.locator('.summary'))).width).toBeLessThanOrEqual(720)

    await page.setViewportSize(phone)
    const date = await box(row.locator('time'))
    const title = await box(row.getByRole('heading', { level: 3 }))
    expect(date.y + date.height).toBeLessThanOrEqual(title.y + 1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(phone.width)
  })

  test('topic pages use the same ledger and a lowercase back link like the idea page', async ({ page }) => {
    await page.goto('/topics/ai')
    await expect(page.getByRole('region', { name: '2026' }).locator('ul.rows > li').first()).toBeVisible()
    const back = page.getByRole('link', { name: '← ideas', exact: true })
    await expect(back).toBeVisible()
    const style = (l: Locator) => l.evaluate(el => { const s = getComputedStyle(el); return [s.textTransform, s.fontFamily, s.fontSize, s.color] })
    const topicBack = await style(back)
    expect(topicBack[0]).toBe('none')
    await page.setViewportSize({ width: 900, height: 900 })
    await page.goto('/ideas/joining-positronic')
    expect(await style(page.getByRole('link', { name: '← ideas', exact: true }))).toEqual(topicBack)
  })
})

test.describe('the idea page', () => {
  test('on a wide screen the metadata moves into a margin rail and the title starts the page', async ({ page }) => {
    await page.setViewportSize(wide)
    await page.goto('/ideas/joining-positronic')
    const rail = page.getByRole('complementary', { name: 'About this idea' })
    await expect(rail).toBeVisible()
    for (const term of ['Published', 'Area', 'Kind', 'Maturity', 'Topics']) await expect(rail.getByRole('term').filter({ hasText: term })).toBeVisible()
    await expect(rail.getByRole('link', { name: 'Career' })).toHaveAttribute('href', '/topics/career')
    await expect(rail.getByRole('link', { name: 'Internships' })).toHaveAttribute('href', '/topics/internships')
    await expect(rail.getByRole('link', { name: '← all ideas' })).toHaveAttribute('href', '/ideas')
    await expect(rail).toContainText(/linkedin · \d+ min/)
    await expect(page.getByRole('link', { name: '← ideas', exact: true })).toBeHidden()
    const h1 = await box(page.getByRole('heading', { level: 1 }))
    expect(Math.abs(h1.y - (await box(rail)).y)).toBeLessThan(24)
  })

  test('below that, the metadata line sits above the title as before', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 900 })
    await page.goto('/ideas/joining-positronic')
    await expect(page.getByRole('complementary', { name: 'About this idea' })).toBeHidden()
    const back = page.getByRole('link', { name: '← ideas', exact: true })
    await expect(back).toBeVisible()
    expect((await box(back)).y).toBeLessThan((await box(page.getByRole('heading', { level: 1 }))).y)
    await expect(page.locator('.head').getByRole('link', { name: 'Internships' })).toBeVisible()
  })

  test('the embed, the text and the connected ideas share one right edge', async ({ page }) => {
    await page.setViewportSize(wide)
    await page.goto('/ideas/joining-positronic')
    const right = async (l: Locator) => { const b = await box(l); return Math.round(b.x + b.width) }
    const text = await right(page.locator('.prose > p').first())
    expect(await right(page.locator('figure.embed'))).toBe(text)
    expect(await right(page.getByRole('complementary', { name: 'Connected' }))).toBe(text)
  })

  test('the essay figures still break out of the text column', async ({ page }) => {
    await page.setViewportSize(wide)
    await page.goto('/ideas/function-approximation')
    const p = await box(page.locator('.essay-root .chapter > p').first())
    const figure = await box(page.locator('.essay-root .figure').first())
    expect(figure.x + figure.width).toBeGreaterThan(p.x + p.width + 100)
  })

  test('connected ideas say what they share', async ({ page }) => {
    await page.goto('/ideas/joining-positronic')
    const connected = page.getByRole('complementary', { name: 'Connected' })
    const item = connected.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Leaving JetBrains' }) })
    await expect(item).toContainText('shares #Internships · Career')
    await expect(item.locator('time')).toHaveText('12 Oct')
  })

  test('the load button gives way when pressed, unless motion is reduced', async ({ page }) => {
    await page.goto('/ideas/joining-positronic')
    const button = page.getByRole('button', { name: /Load LinkedIn post/ })
    const pressed = async () => {
      await button.hover()
      await page.mouse.down()
      await page.waitForTimeout(250)
      const t = await button.evaluate(el => getComputedStyle(el).transform)
      // Leave before letting go, so no click (and nothing from LinkedIn) happens.
      await page.mouse.move(0, 0)
      await page.mouse.up()
      return t
    }
    expect(await pressed()).toBe('matrix(0.97, 0, 0, 0.97, 0, 0)')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await pressed()).toBe('none')
    await expect(page.locator('iframe')).toHaveCount(0)
  })
})

test.describe('header and footer', () => {
  test('the current section is underlined in the accent, idea and topic pages included', async ({ page }) => {
    for (const [path, current, other] of [['/ideas', 'ideas', 'cv'], ['/ideas/joining-positronic', 'ideas', 'cv'], ['/topics/career', 'ideas', 'cv'], ['/cv', 'cv', 'ideas']] as const) {
      await page.goto(path)
      const nav = page.getByRole('navigation', { name: 'Main' })
      const on = await underline(nav.getByRole('link', { name: current, exact: true }))
      expect(on, path).toEqual({ height: '2px', color: await accent(page), transform: 'matrix(1, 0, 0, 1, 0, 0)' })
      expect((await underline(nav.getByRole('link', { name: other, exact: true }))).transform, path).toBe('matrix(0, 0, 0, 1, 0, 0)')
    }
  })

  test('the footer is two groups: who and what is counted, then the links', async ({ page }) => {
    await page.setViewportSize(wide)
    await page.goto('/ideas')
    const footer = page.locator('footer.site-footer')
    await expect(footer).not.toContainText('built by hand')
    const [who, links] = [footer.locator('p').first(), footer.locator('p').last()]
    await expect(who).toContainText('© Grigory Gulyuk · no cookies, pseudonymous visit counts')
    await expect(who.getByRole('button', { name: 'stop counting my visits' })).toBeVisible()
    expect(await links.getByRole('link').allInnerTexts()).toEqual(['privacy', 'legal', 'rss', 'llms.txt'])
    expect(Math.abs((await box(who)).y - (await box(links)).y)).toBeLessThan(4)

    await page.setViewportSize(phone)
    const lines = await footer.evaluate((f) => {
      const ps = [...f.querySelectorAll('p')]
      return ps.reduce((n, p) => n + Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight)), 0)
    })
    expect(lines).toBeLessThanOrEqual(3)
  })

  test('the legal notice says how the site was built', async ({ page }) => {
    await page.goto('/legal')
    await expect(page.locator('main')).toContainText('built by hand and by Claude')
  })
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: wide })

  test('the ledger, the rail and the footer are all there', async ({ page }) => {
    await page.goto('/ideas')
    await expect(page.getByRole('list', { name: 'Areas' }).getByRole('link', { name: /^all \d+$/ })).toBeVisible()
    await expect(page.getByRole('region', { name: '2026' }).locator('ul.rows > li').first()).toBeVisible()
    await page.goto('/ideas/joining-positronic')
    await expect(page.getByRole('complementary', { name: 'About this idea' })).toBeVisible()
    await expect(page.getByRole('complementary', { name: 'Connected' })).toBeVisible()
    await expect(page.locator('footer.site-footer').getByRole('link', { name: 'llms.txt' })).toBeVisible()
  })
})

test.describe('accessibility (axe), idea page with a rail', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test(`/ideas/joining-positronic (${scheme}) has no serious violations`, async ({ page }) => {
      await page.setViewportSize(wide)
      await page.addInitScript((value) => localStorage.setItem('gulyuk-theme', value), scheme)
      await page.goto('/ideas/joining-positronic')
      await expect(page.locator('html')).toHaveClass(new RegExp(scheme))
      await page.waitForTimeout(400)
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
      const serious = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
      expect(serious.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
    })
  }
})
