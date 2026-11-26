// The organisations the site links to, in one table. Every link opens the organisation's site in a new tab.

export interface Org {
  name: string
  href: string
  /** Linked wherever the name appears in the CV and in the ideas; otherwise only where a page asks for it (OrgLink). */
  auto: boolean
}

export const ORGS: Org[] = [
  { name: 'Positronic Robotics', href: 'https://positronic.ro', auto: true },
  { name: 'Positronic', href: 'https://positronic.ro', auto: true },
  { name: 'Soqra.io', href: 'https://soqra.io', auto: true },
  { name: 'Soqra', href: 'https://soqra.io', auto: true },
  { name: 'JetBrains Foundation', href: 'https://www.jetbrains.com', auto: true },
  { name: 'JetBrains', href: 'https://www.jetbrains.com', auto: true },
  { name: 'Neapolis University Pafos', href: 'https://www.nup.ac.cy', auto: true },
  { name: 'Higher School of Economics', href: 'https://www.hse.ru/en/', auto: true },
  { name: 'SMS Aero', href: 'https://smsaero.ru', auto: true },
  // Service providers, linked on /privacy and /legal.
  { name: 'Railway', href: 'https://railway.com', auto: false },
  { name: 'Cloudflare', href: 'https://www.cloudflare.com', auto: false },
  { name: 'LinkedIn', href: 'https://www.linkedin.com', auto: false },
  { name: 'Umami', href: 'https://umami.is', auto: false },
]

/** The site of an organisation in the table. Throws on any other name, so a typo fails the build. */
export function orgHref(name: string): string {
  const org = ORGS.find(o => o.name === name)
  if (!org) throw new Error(`"${name}" is not in shared/orgs.ts`)
  return org.href
}

// Longest name first, so "JetBrains Foundation" wins over "JetBrains"; never part of a longer word ("MySoqra").
const AUTO = ORGS.filter(o => o.auto).map(o => o.name).sort((a, b) => b.length - a.length)
const MENTION = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${AUTO.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}_])`,
  'gu',
)

/** `text` split into plain parts and the automatically linked names in it; the parts join back to `text`. */
export function linkOrgs(text: string): { text: string, href?: string }[] {
  const parts: { text: string, href?: string }[] = []
  let at = 0
  for (const m of text.matchAll(MENTION)) {
    if (m.index > at) parts.push({ text: text.slice(at, m.index) })
    parts.push({ text: m[0], href: orgHref(m[0]) })
    at = m.index + m[0].length
  }
  if (at < text.length) parts.push({ text: text.slice(at) })
  return parts
}
