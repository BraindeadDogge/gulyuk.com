// https://nuxt.com/docs/api/configuration/nuxt-config
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'
import { ORGS } from './shared/orgs'
import remarkOrgs from './shared/orgs-remark'

// What the site says about Grigory lives in the CV only, so a job change edits content/cv.yml and nothing else.
const cv = parse(readFileSync(resolve('content/cv.yml'), 'utf8')) as { profile: { description: string } }

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },

  modules: ['@nuxt/content', '@nuxtjs/seo', '@nuxtjs/color-mode', '@nuxt/fonts'],

  // Fonts for the generated share images only. Local files, so nothing is downloaded from Google at build time.
  fonts: {
    providers: { google: false, googleicons: false },
    families: [
      // The site's own fonts come from @fontsource (see `css` below). Left to itself, @nuxt/fonts takes these families
      // over and drops the italic Newsreader faces, so every italic became a slanted copy of the upright font.
      { name: 'Newsreader Variable', provider: 'none' },
      { name: 'Familjen Grotesk Variable', provider: 'none' },
      { name: 'Commit Mono', src: '/fonts/commit-mono-400.woff2', weight: 400, global: true },
      { name: 'Commit Mono', src: '/fonts/commit-mono-700.woff2', weight: 700, global: true },
    ],
  },

  site: {
    url: 'https://gulyuk.com',
    name: 'Grigory Gulyuk',
    description: cv.profile.description,
    defaultLocale: 'en',
    trailingSlash: false,
  },

  // Visit statistics (Umami). Both values are public by design and read at build time (see docs/analytics.md).
  // Left empty, no analytics code or request is ever made.
  runtimeConfig: {
    public: {
      umamiHost: '',
      umamiId: '',
      umamiDomains: '',
    },
  },

  css: [
    '@fontsource-variable/newsreader/index.css',
    '@fontsource-variable/newsreader/wght-italic.css',
    '@fontsource-variable/familjen-grotesk/index.css',
    '@fontsource/commit-mono/400.css',
    '@fontsource/commit-mono/700.css',
    '~/assets/css/main.css',
  ],

  colorMode: {
    // Bright by default, whatever the visitor's system says. The toggle still switches to dark.
    preference: 'light',
    fallback: 'light',
    classSuffix: '',
    storageKey: 'gulyuk-theme',
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      // The browser-bar colour (theme-color) follows the site's own theme, so it is set in app.vue.
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
      // The .ico is the fallback (and what iOS browsers fall back to), the SVG follows the system's light/dark
      // setting, and iOS uses the apple-touch-icon for tabs, bookmarks and the home screen.
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg', sizes: 'any' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
      // Applies the visitor's saved home view (graph or list) before first paint, on every page,
      // so it also works when they arrive on another page and click through to the home page.
      script: [
        {
          tagPosition: 'head',
          innerHTML:
            "try{var v=localStorage.getItem('gulyuk-view');if(innerWidth>=760&&(v==='graph'||v==='list'))document.documentElement.dataset.view=v}catch(e){}",
        },
      ],
    },
  },

  content: {
    build: {
      markdown: {
        highlight: { theme: { default: 'min-light', dark: 'min-dark' } },
        remarkPlugins: {
          'remark-math': {},
          // Links the organisations in shared/orgs.ts. Nuxt Content runs `instance`; @nuxtjs/mdc imports `src` for its
          // runtime parser. The table is passed only so the parse cache, keyed on this config, notices when it changes.
          'orgs': { instance: remarkOrgs, src: resolve('shared/orgs-remark.ts'), options: { orgs: ORGS } },
        },
        rehypePlugins: {
          'rehype-katex': { options: { output: 'mathml' } },
          // Links that leave the site open in a new tab.
          'rehype-external-links': { options: { target: '_blank', rel: ['noopener', 'noreferrer'] } },
        },
      },
    },
  },

  hooks: {
    // An essay is a Vue component, so its source file holds only a tag. Put the plain-text build of the post
    // (essays/<slug>/dist/essay.md) inside that tag when the content is parsed, so /ideas/<slug>.md,
    // llms.txt and search show the real text. The page itself drops these children again (see ideas/[slug].vue).
    'content:file:beforeParse': (ctx: { file: { id: string, body: string } }) => {
      const slug = ctx.file.id.match(/ideas\/([\w-]+)\.md$/)?.[1]
      const tag = `::${slug}-essay\n`
      if (!slug || !ctx.file.body.includes(`${tag}::`)) return
      let text = ''
      try { text = readFileSync(resolve(`essays/${slug}/dist/essay.md`), 'utf8') }
      catch { return }
      ctx.file.body = ctx.file.body.replace(`${tag}::`, () => `${tag}${text}\n::`)
    },
  },

  // Content is queried only while prerendering; results travel in the page payload,
  // so browsers never download the content database.
  nitro: {
    prerender: {
      crawlLinks: true,
      failOnError: true,
      routes: ['/', '/ideas', '/cv', '/privacy', '/legal', '/rss.xml', '/not-found', '/404.html'],
    },
  },

  experimental: {
    viewTransition: true,
    payloadExtraction: true,
  },

  // Legal pages repeat the owner's name, so indexed they outrank the writing in a name search. Visitors still reach them.
  routeRules: { '/legal': { robots: false }, '/privacy': { robots: false } },
  sitemap: { credits: false, zeroRuntime: true, sources: ['/api/__sitemap__/urls'], exclude: ['/not-found', '/404.html', '/legal', '/privacy'] },
  // No "generated by" credit comments in robots.txt or the sitemap.
  robots: { allow: ['/'], credits: false },
  // Share cards: each idea page renders app/components/OgImage/Idea.takumi.vue into a PNG while the site is generated.
  // Other pages keep the one static card in public/og-image.png.
  // Do not guess tags from file names in public/ (nuxt-seo-utils would register public/og-image.png as a relative
  // default that the browser applies on top of an idea page's own card). Icons and images are declared explicitly.
  seo: { metaDataFiles: false },

  // zeroRuntime: the cards are fixed at build time, so none of the generator ships to the browser (where it would
  // otherwise re-write the og:image tag after hydration with a path it cannot know).
  ogImage: { zeroRuntime: true, defaults: { width: 1200, height: 630 } },
  linkChecker: { enabled: false },
  schemaOrg: {
    identity: {
      type: 'Person',
      name: 'Grigory Gulyuk',
      url: 'https://gulyuk.com',
      image: '/grigory-gulyuk.jpg',
      sameAs: ['https://www.linkedin.com/in/gulyuk', 'https://github.com/BraindeadDogge'],
    },
  },

  typescript: { strict: true },
})
