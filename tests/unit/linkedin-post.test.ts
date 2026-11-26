import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
// @ts-expect-error plain ESM script without types
import { dateLabel, ideaFile, parsePost, postDate } from '../../scripts/new-linkedin-post.mjs'

const root = join(__dirname, '../..')
const ID = '7515450353639792640'

describe('parsePost', () => {
  it.each([
    `https://www.linkedin.com/feed/update/urn:li:activity:${ID}/`,
    `https://www.linkedin.com/posts/gulyuk_leaving-activity-tracker-activity-${ID}-AbCd?utm_source=share`,
    `urn:li:activity:${ID}`,
    `https://www.linkedin.com/feed/update/urn%3Ali%3Aactivity%3A${ID}/`,
  ])('reads the activity from %s', (input) => {
    expect(parsePost(input)).toEqual({ urn: `urn:li:activity:${ID}`, id: ID })
  })

  it('keeps share and ugcPost URNs as they are (their ids differ from the activity id)', () => {
    expect(parsePost(`urn:li:share:${ID}`).urn).toBe(`urn:li:share:${ID}`)
    expect(parsePost(`https://www.linkedin.com/posts/gulyuk_x-ugcPost-${ID}-Zz`).urn).toBe(`urn:li:ugcPost:${ID}`)
  })

  it('refuses anything without a post id', () => {
    expect(() => parsePost('https://www.linkedin.com/in/gulyuk')).toThrow(/post/)
  })
})

describe('postDate', () => {
  it.each([
    ['7515450353639792640', '2026-10-12'],
    ['7459684468187021312', '2026-05-11'],
    ['7531616859604041728', '2026-11-26'],
  ])('%s was posted on %s', (id, day) => {
    expect(postDate(id).toISOString().slice(0, 10)).toBe(day)
  })
})

describe('dateLabel', () => {
  it('writes the day the way the embeds do, in UTC', () => {
    expect(dateLabel(postDate(ID))).toBe('12 Oct 2026')
    expect(dateLabel(new Date('2026-09-05T23:30:00Z'))).toBe('5 Sep 2026')
  })
})

describe('ideaFile', () => {
  const text = ideaFile(`urn:li:activity:${ID}`)
  const fm = parse(text.match(/^---\n([\s\S]*?)\n---/)![1]!)
  const areas = (parse(readFileSync(join(root, 'content/taxonomy.yml'), 'utf8')) as { areas: { id: string }[] }).areas.map(a => a.id)

  it('is a draft linkedin note with valid placeholder fields', () => {
    expect(fm).toMatchObject({ kind: 'linkedin', maturity: 'evergreen', draft: true, topics: [] })
    expect(fm.date).toBe('2026-10-12')
    expect(areas).toContain(fm.area)
    for (const field of ['title', 'summary', 'tagline']) expect(fm[field]).toMatch(/^TODO/)
    expect(fm.tagline.length).toBeLessThanOrEqual(80)
  })

  it('writes the embed exactly as the published LinkedIn notes do', () => {
    const existing = readFileSync(join(root, 'content/ideas/leaving-jetbrains.md'), 'utf8')
    const embedLine = /^embed: .+$/m
    const block = /^::linkedin-embed\{.+\}\n::\n$/m
    expect(text.match(embedLine)![0]).toBe(existing.match(embedLine)![0])
    expect(text.match(block)![0]).toBe(existing.match(block)![0])
    expect(text).toMatch(/The post is below\. It loads from LinkedIn only when you ask for it\.\n\n::linkedin-embed\{.+\}\n::\n$/)
  })
})
