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

// One portrait, shown next to the name and named in the Person data, so search engines can tie the face to the name.
test.describe('the portrait', () => {
  for (const path of ['/', '/cv']) {
    test(`${path} shows it and lists it as the Person image`, async ({ page, request }) => {
      await page.goto(path)
      const img = page.getByRole('img', { name: 'Grigory Gulyuk', exact: true })
      await expect(img).toBeVisible()
      expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)

      const html = await (await request.get(path)).text()
      const json = html.match(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? '{}'
      type Node = { '@id'?: string, '@type'?: unknown, image?: { '@id'?: string }, url?: string, contentUrl?: string }
      const graph: Node[] = JSON.parse(json)['@graph'] ?? []
      // The Person points at a separate ImageObject node by @id.
      const person = graph.find(n => n['@type'] === 'Person')
      const image = graph.find(n => n['@id'] === person?.image?.['@id'])
      expect(image?.contentUrl ?? image?.url).toBe('https://gulyuk.com/grigory-gulyuk.jpg')
    })
  }
})
