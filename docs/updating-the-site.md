# Updating the site

This page lists the routines for changing gulyuk.com. Each routine ends with [Ship the change](#ship-the-change),
which puts it on the live site. The table in [What updates by itself](#what-updates-by-itself) shows which other files
a change makes stale.

## Publish an article

1. Read [NEW-IDEA-CHECKLIST.md](../NEW-IDEA-CHECKLIST.md) and pick one area and up to three topics.
2. Create `content/ideas/<slug>.md`. The slug becomes the URL and never changes. The frontmatter template is in the
   [README](../README.md#add-an-idea).
3. Write the `tagline`. It must be 80 characters or fewer, and it is printed on the share picture.
4. Run `pnpm dev` and open `http://localhost:3000/ideas/<slug>` to check the page.
5. Run `pnpm test`. A wrong area, an unknown topic, or a missing tagline fails here with a message.
6. [Ship the change](#ship-the-change).

## Add a LinkedIn post

1. On LinkedIn, open the post menu and select **Copy link to post**.
2. Create a draft from the link:

   ```bash
   pnpm new:linkedin "<the copied link>" <slug>
   ```

   The script reads the post ID from the link and writes `content/ideas/<slug>.md` with the date, the embed address
   and the LinkedIn block already filled in. The date comes from the post ID, so it is the real publication date.
3. In the new file, replace each `TODO` with the title, the summary, the tagline and one to three sentences of
   introduction. Set `area` and `topics` from `content/taxonomy.yml`.
4. Delete the `draft: true` line.
5. Run `pnpm test`.
6. [Ship the change](#ship-the-change).

The site does not load anything from LinkedIn until a visitor presses the button on the post.

## Add the film to the spectral bias essay

1. Copy the video id from the YouTube link: the 11 characters after `watch?v=`.
2. In `content/ideas/spectral-bias.md`, put it between the quotes of `id=""`. If the length changed, update `length`.
3. Run `pnpm generate:test && pnpm test:e2e`. The test of the player runs as soon as there is an id.
4. [Ship the change](#ship-the-change).

While the id is empty, the page shows no player.

## When your job changes

Everything the site says about your work comes from `content/cv.yml`. The site description, the RSS feed, the home
page title and the CV page read it from there, and `tests/e2e/profile.spec.ts` checks that they agree.

1. In `content/cv.yml`, add the new role at the top of `experience`. Give it a new `id` that was never used before,
   because each `id` is an anchor (`/cv#exp-7`) and a node on the graph. If the company has a website, add it to
   `shared/orgs.ts`, as described in [Link a company](#link-a-company).
2. If a role ended, add its `end` month, for example `end: "2026-10"`.
3. Update `profile.summary`.
4. If the kind of work changed, update `profile.headline` and `profile.description`. Keep both general enough to
   survive the next job. The description is for search results and link previews, so keep it under about 160
   characters.
5. Rebuild the CV PDF. Use a plain `pnpm generate` here, not `generate:test`. You need Chrome installed.

   ```bash
   pnpm generate && pnpm cv:pdf && pnpm generate
   ```

6. Run `pnpm test`. `tests/unit/cv-pdf.test.ts` fails if the PDF links to a local address.
7. [Ship the change](#ship-the-change). Commit the PDF together with `content/cv.yml`.
8. Update the places outside this repository: the LinkedIn headline and the LinkedIn **About** section.

Do not edit `nuxt.config.ts`, `app/pages/index.vue` or `server/routes/rss.xml.ts` for a job change. They read
`content/cv.yml`.

## Link a company

Company names become links from one table, `shared/orgs.ts`. Each entry has a `name`, an `href` and an `auto` flag.

- With `auto: true`, every mention of the name on the CV and in every idea becomes a link that opens in a new tab.
  You do not add links by hand in `content/`.
- With `auto: false`, the name is linked only where a page asks for it with `<OrgLink name="..." />`. The service
  providers on `/privacy` and `/legal` work this way, so a LinkedIn post does not turn every "LinkedIn" into a link.

To link a new company, add one entry to `ORGS`, check that its address opens, and run the tests.
When a job change adds a company, do this in step 1 of [When your job changes](#when-your-job-changes).

## Ship the change

1. Run all the tests:

   ```bash
   pnpm test && pnpm test:essay && pnpm generate:test && pnpm test:e2e
   ```

2. Commit, and push to `main`. Railway builds the `Dockerfile` and deploys the site, which takes one to two minutes.
   Wait until the Railway dashboard shows the deployment as **Success**.
3. Clear the Cloudflare cache for every page, the feeds, the CV PDF and the share card. Do not skip this: a Cache Rule keeps pages at
   the edge for a day. You need the `cf` CLI signed in
   (`cf auth whoami`). Check the requests first, then run them.

   ```bash
   pnpm purge --dry-run
   pnpm purge
   ```

   The script takes the page list from `.output/public/sitemap.xml`, which the test build in step 1 creates.
4. If you shared a changed page before, refresh its preview:
   - for Telegram, send the link to [@WebpageBot](https://t.me/WebpageBot);
   - for LinkedIn, paste the link into the [Post Inspector](https://www.linkedin.com/post-inspector/).

Railway needs no change for content. It needs new variables only for visit statistics, as described in
[analytics.md](analytics.md).

## Review the design

`pnpm flow` maps the static build as a screen flow: a screenshot of every page, grouped by area, and one arrow into each
page showing how a visitor reaches it, on desktop and mobile, in the light and the dark theme. Every other link, button
and file on a page is listed in its card's notes. It needs `python3`.

```bash
pnpm generate && pnpm flow
```

Open `screen-flows/<variant>/screen-flow.html`, where the variant is `desktop-light`, `desktop-dark`, `mobile-light` or
`mobile-dark`. Claude reads `flow.json` and `screens/*.png` in the same folder. The map is drawn from the build each
time and is not committed, so build again before a review.

## What updates by itself

| You change | Updates by itself on the next build | You must also |
|---|---|---|
| An idea in `content/ideas/` | Home graph, lists, topic pages, RSS, sitemap, `llms.txt`, the Markdown copy, the share picture | Ship and purge |
| `content/cv.yml` | `/cv`, the home page title and description, the site description, RSS, `llms.txt` | Rebuild the CV PDF, ship and purge, update LinkedIn |
| `content/taxonomy.yml` | Topic pages and the graph hubs | Run `pnpm taxonomy`, rebuild the CV PDF |
| `app/pages/cv.vue`, the print styles, the fonts or the colours | The site | Rebuild the CV PDF |
| The logo in `brand/` | Nothing | Regenerate the icons and the share picture, as described in [brand/README.md](../brand/README.md) |
| An essay's source in `essays/` | The essay page and its Markdown copy | Ship and purge |
| Code, results or plots in `experiments/spectral-bias/` | The spectral-bias essay and the files it shows | Ship and purge, then clear `/spectral-bias/*` in Cloudflare: `pnpm purge` takes only pages from the sitemap |
