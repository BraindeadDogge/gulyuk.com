// Remark plugin: links every mention of an organisation from shared/orgs.ts in the ideas' Markdown.
// rehype-external-links (nuxt.config.ts) then makes these links open in a new tab.
import { linkOrgs } from './orgs'

interface Node { type: string, value?: string, children?: Node[] }

// Not prose: a link inside a link is invalid, and code and headings keep their names as written.
// MDC component props are attributes, not text nodes, so they are never touched.
const SKIP = new Set(['link', 'linkReference', 'definition', 'inlineCode', 'code', 'heading'])

function walk(node: Node) {
  if (!node.children || SKIP.has(node.type)) return
  node.children = node.children.flatMap((child) => {
    if (child.type !== 'text') {
      walk(child)
      return [child]
    }
    const parts = linkOrgs(child.value ?? '')
    if (!parts.some(p => p.href)) return [child]
    return parts.map(p => p.href
      ? { type: 'link', url: p.href, children: [{ type: 'text', value: p.text }] }
      : { type: 'text', value: p.text })
  })
}

export default function remarkOrgs() {
  return (tree: Node) => walk(tree)
}
