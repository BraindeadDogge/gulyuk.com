// Purges Cloudflare's copy of every page after a deploy, so visitors see the new HTML at once:
//   pnpm purge --dry-run   show the requests cf would send
//   pnpm purge             purge for real
// Reads the page list from the last build, so run `pnpm generate` first. Hashed files (/_nuxt/, /_og/) need no purge.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const sitemap = fileURLToPath(new URL('../.output/public/sitemap.xml', import.meta.url))
if (!existsSync(sitemap)) {
  console.error('.output/public/sitemap.xml is missing: run `pnpm generate` first')
  process.exit(1)
}
const locs = [...readFileSync(sitemap, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'))
if (!locs.length) {
  console.error('the sitemap lists no pages: check the build')
  process.exit(1)
}
const site = new URL(locs[0])
// Files that change with the content but are not in the sitemap: feeds, the PDF, the site-wide share card and its
// portrait, and pages kept out of search.
const extra = ['/rss.xml', '/sitemap.xml', '/robots.txt', '/llms.txt', '/llms-full.txt', '/pdf/Grigory-Gulyuk-CV.pdf', '/og-image.png', '/grigory-gulyuk.jpg', '/legal', '/privacy']
// Every page also has a Markdown copy (/cv.md, /index.md for the home page) that goes stale with it.
const markdown = locs
  .map(l => new URL(l).pathname)
  .map(p => (p === '/' ? '/index.md' : `${p}.md`))
  .filter(p => existsSync(fileURLToPath(new URL(`../.output/public${p}`, import.meta.url))))
const urls = [...new Set([...locs, ...[...extra, ...markdown].map(p => new URL(p, site).href)])]

// cf takes a domain name for -z, but the purge path then holds the name instead of the id and the API rejects it.
const zones = JSON.parse(execFileSync('cf', ['zones', 'list', '--name', site.hostname], { encoding: 'utf8' }))
const zone = zones.find(z => z.name === site.hostname)?.id
if (!zone) {
  console.error(`no Cloudflare zone named ${site.hostname} in this cf account`)
  process.exit(1)
}

// Batches of 30 stay under the purge API's per-request limit on every plan (100 on Free).
const mode = process.argv.includes('--dry-run') ? '--dry-run' : '--force'
for (let i = 0; i < urls.length; i += 30) {
  const files = urls.slice(i, i + 30)
  console.log(`purging ${files.length} URLs (${i + 1} to ${i + files.length} of ${urls.length})`)
  execFileSync('cf', ['cache', 'purge', '-z', zone, '--body', JSON.stringify({ files }), mode], { stdio: 'inherit' })
}
