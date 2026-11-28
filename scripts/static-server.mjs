// Serves the static build on a free local port the way the Caddyfile does: /ideas/foo -> /ideas/foo/index.html, and
// anything else is a 404 with the not-found page. Used by `pnpm cv:pdf` and `pnpm flow`.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../.output/public', import.meta.url))
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.pdf': 'application/pdf' }

/** Starts the server. Resolves to its origin (http://127.0.0.1:<port>) and a close function. */
export async function serveBuild() {
  if (!existsSync(root)) throw new Error('Run `pnpm generate` first: .output/public does not exist.')
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
    const candidates = [join(root, path), join(root, path, 'index.html')]
    for (const file of candidates) {
      try {
        const body = await readFile(file)
        res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
        return res.end(body)
      } catch { /* try the next candidate */ }
    }
    res.writeHead(404, { 'content-type': 'text/html' }).end(await readFile(join(root, 'not-found/index.html')))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }
}
