import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { parse } from 'yaml'

// Expected values come from the content files, so the tests follow the content instead of restating it.
const root = process.cwd()
const { profile, experience } = parse(readFileSync(join(root, 'content/cv.yml'), 'utf8')) as {
  profile: { name: string, headline: string }
  experience: { id: string, role: string, org: string }[]
}
const ideas = readdirSync(join(root, 'content/ideas'))
  .map(file => ({ slug: file.replace(/\.md$/, ''), ...parse(readFileSync(join(root, 'content/ideas', file), 'utf8').split(/^---$/m)[1]!) }))
  .filter(i => !i.draft)
  .sort((a, b) => String(b.date).localeCompare(String(a.date))) as { slug: string, title: string, tagline: string, date: string }[]
const newest = ideas[0]!

test.describe('home, graph view', () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })

  test('names the owner above the graph and fits the graph and its controls on the first screen', async ({ page }) => {
    await page.goto('/')
    const h1 = page.getByRole('heading', { level: 1 })
    await expect(h1).toHaveText(profile.name)
    await expect(page.getByText(profile.headline, { exact: true })).toBeVisible()
    const graph = (await page.locator('svg.graph').boundingBox())!
    expect((await h1.boundingBox())!.y).toBeLessThan(graph.y)
    const toggle = (await page.getByRole('button', { name: 'make everything boring' }).boundingBox())!
    expect(toggle.y + toggle.height).toBeLessThanOrEqual(900)
  })

  for (const [width, height] of [[1440, 900], [1024, 768]] as const) {
    test(`writes idea labels in full, none overlapping another or leaving the plate (${width}x${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/')
      const labels = page.locator('svg.graph text.glabel')
      const texts = await labels.allTextContents()
      for (const idea of ideas.slice(0, 6)) expect(texts).toContain(idea.title)
      // Labels are settled once the fonts are in, so poll until the layout reports no problems.
      await expect.poll(() => labels.evaluateAll((els) => {
        const plate = document.querySelector('svg.graph')!.getBoundingClientRect()
        const boxes = els.map(el => ({ text: el.textContent, r: el.getBoundingClientRect() }))
        const problems = boxes.filter(b => b.r.left < plate.left || b.r.right > plate.right).map(b => `"${b.text}" leaves the plate`)
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i]!.r, b = boxes[j]!.r
            if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) problems.push(`"${boxes[i]!.text}" overlaps "${boxes[j]!.text}"`)
          }
        }
        return problems
      })).toEqual([])
    })
  }

  test('draws the CV as one node that says how many roles it holds', async ({ page }) => {
    await page.goto('/')
    const cv = page.locator('svg.graph a.node--cv')
    await expect(cv).toHaveCount(1)
    await expect(cv).toHaveAttribute('href', '/cv')
    await expect(cv).toContainText(`${experience.length} roles`)
  })

  test('hovering an idea previews its date, area and tagline next to it', async ({ page }) => {
    await page.goto('/')
    await page.locator(`svg.graph a.node--idea[href="/ideas/${newest.slug}"] .hit`).hover({ force: true })
    const card = page.locator('svg.graph .preview')
    await expect(card).toBeVisible()
    await expect(card.locator('.pv-title')).toHaveText(newest.title)
    await expect(card.locator('.pv-caption')).toContainText('newest')
    expect((await card.locator('.pv-blurb tspan').allTextContents()).join(' ')).toBe(newest.tagline)
    await page.mouse.move(5, 5)
    await expect(card).toHaveCount(0)
  })

  test('focusing an idea in the list lights its node and shows its preview', async ({ page }) => {
    await page.goto('/')
    await page.locator(`nav[aria-label="Contents"] a.title[href="/ideas/${newest.slug}"]`).focus()
    await expect(page.locator(`svg.graph a.node[href="/ideas/${newest.slug}"]`)).toHaveClass(/is-active/)
    await expect(page.locator('svg.graph .preview .pv-title')).toHaveText(newest.title)
  })
})

test.describe('home, list view', () => {
  test('leads with the newest idea and lists the latest roles under the CV', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'make everything boring' }).click()
    const list = page.locator('nav[aria-label="Contents"]')
    await expect(list).toBeVisible()
    await expect(list.getByText(/^Newest/)).toBeVisible()
    await expect(list.getByRole('link').first()).toHaveAttribute('href', `/ideas/${newest.slug}`)
    for (const e of experience.slice(0, 3))
      await expect(list.getByRole('link', { name: `${e.role} · ${e.org}` })).toHaveAttribute('href', `/cv#${e.id}`)
    await expect(list.getByRole('link', { name: /Full CV/ })).toHaveAttribute('href', '/cv')
  })
})

test.describe('home on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('shows the list as one column: each area above its ideas', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('svg.graph')).toBeHidden()
    const group = page.locator('nav[aria-label="Contents"] section').first()
    const heading = (await group.getByRole('heading').boundingBox())!
    const firstRow = (await group.locator('li').first().boundingBox())!
    expect(heading.y + heading.height).toBeLessThanOrEqual(firstRow.y)
  })
})

test.describe('home without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } })

  test('still names the owner and lists every idea and the CV', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(profile.name)
    await expect(page.getByText(profile.headline, { exact: true })).toBeVisible()
    const list = page.locator('nav[aria-label="Contents"]')
    for (const idea of ideas) await expect(list.locator(`a.title[href="/ideas/${idea.slug}"]`)).toBeVisible()
    await expect(list.getByRole('link', { name: /Full CV/ })).toBeVisible()
  })
})
