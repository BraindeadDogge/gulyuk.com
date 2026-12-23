const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), site = path.join(root, '../..'), pub = path.join(site, 'public/spectral-bias'), lab = path.join(site, 'experiments/spectral-bias');
execFileSync('node', [path.join(root, 'build.mjs')]);
const html = fs.readFileSync(path.join(root, 'dist/chapters.html'), 'utf8'), js = fs.readFileSync(path.join(root, 'dist/essay.js'), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const { toHtml } = require('../scripts/markdown.js');

test('ids are unique and every id the figures ask for exists', () => {
  assert.equal(new Set(ids).size, ids.length);
  const src = fs.readdirSync(path.join(root, 'src/chapters')).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(root, 'src/chapters', f), 'utf8')).join('\n');
  for (const [, id] of src.matchAll(/(?:AP\.\$|AP\.slider|AP\.syncSlider)\('([^']+)'[,)]/g)) assert.ok(ids.includes(id), id);
  for (const [, id] of html.matchAll(/<input id="([^"]+)"/g)) assert.ok(ids.includes(id + 'o'), id + ' has no output');
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id), 'broken link #' + id);
});

test('every canvas has a name', () => { for (const [tag] of html.matchAll(/<canvas[^>]*>/g)) assert.match(tag, /role="img" aria-label="[^"]{10,}"/); });

test('the script keeps to its own namespace and carries its data', () => { assert.doesNotMatch(js, /globalThis\.AP\b/); assert.match(js, /globalThis\.SB/); assert.match(js, /"race":/); });

test('all 27 experiments are on the page with their code and plots', () => {
  for (let n = 1; n <= 27; n++) assert.ok(ids.includes('e' + n), 'e' + n);
  for (const [, f] of html.matchAll(/data-file="([^"]+)"/g)) assert.deepEqual(fs.readFileSync(path.join(pub, 'code', f)), fs.readFileSync(path.join(lab, f)), f);
  for (const [, f] of html.matchAll(/src="\/spectral-bias\/([^"]+)"/g)) assert.ok(fs.existsSync(path.join(pub, f)), f);
  for (const f of fs.readdirSync(path.join(lab, 'figures'))) assert.ok(html.includes('figures/' + f), f + ' is not shown');
  for (const f of fs.readdirSync(lab).filter((n) => /^e\d+.*\.py$/.test(n))) assert.ok(html.includes(`data-file="${f}"`), f + ' is not shown');
});

test('Markdown: nested lists, tables, code and links to experiments', () => {
  assert.equal(toHtml('- a **b** `x|y`\n  - c\n- d'), '<ul><li>a <strong>b</strong> <code>x|y</code><ul><li>c</li></ul></li><li>d</li></ul>');
  assert.match(toHtml('| a | b |\n|---|---|\n| 1 | 2 < 3 |'), /<th scope="row">1<\/th><td>2 &lt; 3<\/td>/);
  assert.equal(toHtml('See E15.'), '<p>See <a href="#e15">E15</a>.</p>');
  assert.doesNotMatch(html.slice(html.indexOf('id="e1"'), html.indexOf('id="ch18"')).replace(/<(pre|code)[\s\S]*?<\/\1>/g, ''), /\*\*|^\s*\|/m, 'unconverted Markdown is left on the page');
});
