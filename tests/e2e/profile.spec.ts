import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { parse } from 'yaml'

// The CV's headline and description are the only places that say what Grigory does; a job change edits only cv.yml.
const { profile } = parse(readFileSync(join(process.cwd(), 'content/cv.yml'), 'utf8')) as { profile: { headline: string, description: string } }

test.describe('copy about Grigory comes from content/cv.yml', () => {
  test('the home page title and description', async ({ page, request }) => {
    const html = await (await request.get('/')).text()
    // Parse the generated HTML in the browser, so entities are decoded the way a crawler reads them.
    const head = await page.evaluate((h) => {
      const doc = new DOMParser().parseFromString(h, 'text/html')
      return { title: doc.title, description: doc.querySelector('meta[name="description"]')?.getAttribute('content') }
    }, html)
    expect(head.title).toContain(profile.headline)
    expect(head.description).toBe(profile.description)
  })

  test('the RSS channel description', async ({ page, request }) => {
    const xml = await (await request.get('/rss.xml')).text()
    const description = await page.evaluate(
      x => new DOMParser().parseFromString(x, 'application/xml').querySelector('channel > description')?.textContent,
      xml,
    )
    expect(description).toBe(profile.description)
  })

  test('the CV page headline', async ({ page }) => {
    await page.goto('/cv')
    await expect(page.getByText(profile.headline, { exact: true })).toBeVisible()
  })
})
