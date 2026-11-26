import { describe, expect, it } from 'vitest'
import { ORGS, linkOrgs, orgHref } from '../../shared/orgs'
import remarkOrgs from '../../shared/orgs-remark'

const joined = (text: string) => linkOrgs(text).map(p => p.text).join('')
const links = (text: string) => linkOrgs(text).filter(p => p.href).map(p => [p.text, p.href])

describe('linkOrgs', () => {
  it('joins back to the original text exactly', () => {
    for (const text of [
      'I joined Positronic Robotics in October, after JetBrains.',
      'Soqra.io and Soqra’s classroom, at Neapolis University Pafos.',
      'Nothing to see here.',
      '',
    ]) expect(joined(text)).toBe(text)
  })

  it('links every occurrence to the site in the table', () => {
    expect(links('JetBrains IDEs, made by JetBrains.')).toEqual([
      ['JetBrains', 'https://www.jetbrains.com'],
      ['JetBrains', 'https://www.jetbrains.com'],
    ])
    expect(links('Frontend at SMS Aero, then the Higher School of Economics.')).toEqual([
      ['SMS Aero', 'https://smsaero.ru'],
      ['Higher School of Economics', 'https://www.hse.ru/en/'],
    ])
  })

  it('links Positronic on its own, and Positronic Robotics as one link', () => {
    expect(links('Before Positronic, I was at JetBrains.')).toEqual([
      ['Positronic', 'https://positronic.ro'],
      ['JetBrains', 'https://www.jetbrains.com'],
    ])
    expect(links('An intern at Positronic Robotics.')).toEqual([['Positronic Robotics', 'https://positronic.ro']])
  })

  it('prefers the longest name', () => {
    expect(links('the JetBrains Foundation program')).toEqual([['JetBrains Foundation', 'https://www.jetbrains.com']])
    expect(links('see Soqra.io for more')).toEqual([['Soqra.io', 'https://soqra.io']])
    expect(linkOrgs('Soqra.io')).toEqual([{ text: 'Soqra.io', href: 'https://soqra.io' }])
  })

  it('matches whole words only', () => {
    expect(links('MySoqra, Soqras and JetBrainsy are not names')).toEqual([])
    expect(links('the address smsaero.ru')).toEqual([])
  })

  it('links the name in a possessive', () => {
    expect(linkOrgs('Soqra\'s team')).toEqual([{ text: 'Soqra', href: 'https://soqra.io' }, { text: '\'s team' }])
    expect(links('Soqra’s team')).toEqual([['Soqra', 'https://soqra.io']])
  })

  it('returns the text as one plain part when nothing matches', () => {
    expect(linkOrgs('A school visit.')).toEqual([{ text: 'A school visit.' }])
  })

  it('leaves providers that are not linked automatically alone', () => {
    expect(links('Hosted by Railway behind Cloudflare, posted on LinkedIn, counted by Umami.')).toEqual([])
  })
})

describe('remarkOrgs', () => {
  const text = (value: string) => ({ type: 'text', value })
  const run = (children: object[]) => {
    const tree = { type: 'root', children }
    remarkOrgs()(tree as never)
    return tree.children
  }

  it('turns each mention in prose into a link', () => {
    expect(run([{ type: 'paragraph', children: [text('Soqra and JetBrains.')] }])).toEqual([{
      type: 'paragraph',
      children: [
        { type: 'link', url: 'https://soqra.io', children: [text('Soqra')] },
        text(' and '),
        { type: 'link', url: 'https://www.jetbrains.com', children: [text('JetBrains')] },
        text('.'),
      ],
    }])
  })

  it('links inside emphasis too', () => {
    const [p] = run([{ type: 'paragraph', children: [{ type: 'emphasis', children: [text('at JetBrains')] }] }]) as never[]
    expect(JSON.stringify(p)).toContain('"url":"https://www.jetbrains.com"')
  })

  it('leaves links, code and headings alone', () => {
    const untouched = [
      { type: 'paragraph', children: [{ type: 'link', url: '/ideas/leaving-jetbrains', children: [text('Leaving JetBrains')] }] },
      { type: 'paragraph', children: [{ type: 'inlineCode', value: 'JetBrains' }] },
      { type: 'code', value: 'JetBrains' },
      { type: 'heading', depth: 2, children: [text('Why JetBrains')] },
    ]
    expect(run(structuredClone(untouched))).toEqual(untouched)
  })
})

describe('orgHref', () => {
  it('finds any organisation in the table by name', () => {
    expect(orgHref('Railway')).toBe('https://railway.com')
    expect(orgHref('Soqra')).toBe(orgHref('Soqra.io'))
  })

  it('fails on a name that is not in the table, so a typo breaks the build', () => {
    expect(() => orgHref('Railways')).toThrow()
  })

  it('has one entry per name', () => {
    expect(new Set(ORGS.map(o => o.name)).size).toBe(ORGS.length)
  })
})
