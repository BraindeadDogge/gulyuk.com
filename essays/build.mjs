// The part of the build every essay shares. An essay's own build.mjs calls buildEssay() and gets, in its dist/:
//   chapters.html  the whole post body (chapters + chrome), numbers filled in, math pre-rendered as MathML
//   essay.md       a plain-text version of the same post, for /ideas/<slug>.md
//   essay.js       the numerics and figure code, one script, started by <namespace>.boot() from the Vue component
// Run by `pnpm essay` (and by dev/generate), so the files in dist/ are never edited by hand.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import { htmlToMarkdown } from 'mdream';

const katex = createRequire(import.meta.url)('katex');

const unescapeHtml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const stripBalanced = (html, openRe) => {
  let out = html, m;
  while ((m = openRe.exec(out))) {
    const re = /<(\/?)div\b/g; re.lastIndex = m.index; let depth = 0, end = -1, t;
    while ((t = re.exec(out))) { depth += t[1] ? -1 : 1; if (depth === 0) { end = out.indexOf('>', t.index) + 1; break; } }
    if (end < 0) break;
    out = out.slice(0, m.index) + out.slice(end);
    openRe.lastIndex = 0;
  }
  return out;
};
const mathml = (tex, displayMode) =>
  katex.renderToString(unescapeHtml(tex).trim(), { displayMode, output: 'mathml', throwOnError: true, strict: 'error' });

// root: the essay's folder. nums: the values of the {{tokens}} in its prose. namespace: the global its scripts share;
// scripts taken from another essay ("../../function-approximation/src/…" in order.json) are moved into it.
export function buildEssay({ root, nums, namespace = 'AP' }) {
  const order = JSON.parse(fs.readFileSync(path.join(root, 'src/order.json'), 'utf8'));
  const read = (p) => fs.readFileSync(path.join(root, 'src', p), 'utf8');

  // 1. Chapters: figure numbers in order, and every number quoted in the prose recomputed from the code.
  let chapters = order.chapters.map((f) => read('chapters/' + f)).join('\n');
  let figN = 0;
  chapters = chapters.replace(/\{\{(\w+)\}\}/g, (m, k) => {
    if (k === 'fig') return String(++figN);
    if (!(k in nums)) throw new Error('Unknown number token {{' + k + '}}');
    return String(nums[k]);
  });

  // 1b. Plain-text version for crawlers and LLMs (served as /ideas/<slug>.md):
  // the prose, headings, tables and formulas as TeX, without the interactive controls.
  const tex = [];
  let h = chapters
    .replace(/\$\$([\s\S]+?)\$\$/g, (m, t) => { tex.push('\n\n```tex\n' + unescapeHtml(t).trim() + '\n```\n\n'); return '@@M' + (tex.length - 1) + '@@'; })
    .replace(/\\\(([\s\S]+?)\\\)/g, (m, t) => { tex.push('`' + unescapeHtml(t).trim() + '`'); return '@@M' + (tex.length - 1) + '@@'; });
  h = stripBalanced(h, /<div class="(?:ctrls|row|readout)"[^>]*>/);
  h = h.replace(/<canvas[\s\S]*?<\/canvas>/g, '').replace(/<(button|select|input|output|label)\b[\s\S]*?(<\/\1>|>)/g, '')
    .replace(/<ul class="pins"[\s\S]*?<\/ul>/g, '').replace(/<p class="eyebrow">[\s\S]*?<\/p>/g, '');
  const essayMd = htmlToMarkdown(h).replace(/@@M(\d+)@@/g, (m, i) => tex[+i]).replace(/<\/?details>\n*/g, '').replace(/<summary>([\s\S]*?)<\/summary>/g, '**$1**').replace(/^[ \u00a0]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim() + '\n';

  // 2. Math: $$...$$ (display) and \(...\) (inline) become MathML here, so the page needs no
  // script or font to show formulas and crawlers can read them. A bad formula fails the build.
  let formulas = 0;
  chapters = chapters
    .replace(/\$\$([\s\S]+?)\$\$/g, (m, t) => { formulas++; return mathml(t, true); })
    .replace(/\\\(([\s\S]+?)\\\)/g, (m, t) => { formulas++; return mathml(t, false); });

  const contents = [...chapters.matchAll(/<(?:section class="chapter"|div class="(part)") id="([^"]+)" data-title="([^"]+)"/g)].map(([, part, id, title]) => `<li${part ? ' class="part"' : ''}><a href="#${id}">${title}</a></li>`).join('');
  const body = read('template.html').replace('<!--CONTENTS-->', () => contents).replace('<!--CHAPTERS-->', () => chapters);
  if (/\{\{\w+\}\}/.test(body)) throw new Error('An unresolved {{token}} is left in the output');

  // 3. Script: numerics first, then the figures. It runs in the browser only.
  // A .json file in the list becomes AP.D, the essay's data.
  let js = [...order.numerics, ...order.ui].map((f) => `/* ${f} */\n` + (f.endsWith('.json') ? `globalThis.AP = Object.assign(globalThis.AP || {}, { D: ${read(f).trim()} });` : read(f))).join('\n').replaceAll('globalThis.AP', 'globalThis.' + namespace);

  if (namespace !== 'AP') js = `(function (AP) {\n${js}\n})(globalThis.${namespace} = globalThis.${namespace} || {});\n`; // files that say plain AP get this essay's own

  const dist = path.join(root, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  fs.writeFileSync(path.join(dist, 'chapters.html'), body);
  fs.writeFileSync(path.join(dist, 'essay.js'), js);
  // Nuxt Content caches parsed pages by the content file's own hash, and the post's text is injected from essay.md
  // when it is parsed (nuxt.config.ts). So when the text changes, drop the cache and let the next run re-parse.
  const mdPath = path.join(dist, 'essay.md');
  const prevMd = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, 'utf8') : null;
  fs.writeFileSync(mdPath, essayMd);
  if (prevMd !== essayMd) fs.rmSync(path.join(root, '../../.data/content'), { recursive: true, force: true });

  const words = body.replace(/<math[\s\S]*?<\/math>/g, ' ').replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length;
  console.log(`${path.basename(root)} built: ${words} words, ${figN} figures, ${formulas} formulas, ${js.length} bytes of script`);
}
