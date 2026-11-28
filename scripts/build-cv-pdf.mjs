// Prints the built /cv page to public/pdf/Grigory-Gulyuk-CV.pdf using the Chrome already
// installed on this machine (nothing is downloaded). Run after `pnpm generate`:
//   pnpm generate && pnpm cv:pdf && pnpm generate
// The second generate copies the fresh PDF into .output/public.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { serveBuild } from './static-server.mjs'

const SITE = 'https://gulyuk.com'
const out = fileURLToPath(new URL('../public/pdf/Grigory-Gulyuk-CV.pdf', import.meta.url))
const server = await serveBuild()

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.emulateMedia({ media: 'print', colorScheme: 'light' })
  await page.goto(`${server.origin}/cv`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  // The page is printed from a local copy, and Chrome writes each link's resolved address into the PDF. Point every
  // link that stays on the site at the live address instead, so none of them says http://127.0.0.1:<port>.
  await page.evaluate((site) => {
    for (const a of document.querySelectorAll('a[href]')) {
      const url = new URL(a.href)
      if (url.origin === location.origin) a.href = site + url.pathname + url.search + url.hash
    }
  }, SITE)
  const pdf = await page.pdf({ format: 'A4', printBackground: true, margin: { top: '16mm', bottom: '16mm', left: '16mm', right: '16mm' }, preferCSSPageSize: false })
  await mkdir(join(out, '..'), { recursive: true })
  await writeFile(out, pdf)
  console.log(`wrote ${out} (${(pdf.length / 1024).toFixed(1)} KB)`)
} finally {
  await browser.close()
  server.close()
}
