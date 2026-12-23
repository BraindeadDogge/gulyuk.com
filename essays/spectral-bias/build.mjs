// Builds the essay for the site (see ../build.mjs) and copies what readers download, the code of the experiments and
// the pictures, to public/spectral-bias/ (generated, not in git).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { buildEssay } from '../build.mjs';

const require = createRequire(import.meta.url);
const root = path.dirname(fileURLToPath(import.meta.url)), lab = path.join(root, '../../experiments/spectral-bias'), pub = path.join(root, '../../public/spectral-bias');
const AP = require('./tests/helpers.js').load(), { toHtml } = require('./scripts/markdown.js');
const REPO = 'https://github.com/BraindeadDogge/gulyuk.com/tree/main/experiments/spectral-bias', RAW = REPO.replace('/tree/', '/blob/');
const read = (f) => fs.readFileSync(path.join(lab, f), 'utf8');

fs.rmSync(pub, { recursive: true, force: true });
const copy = (from, to, ext) => { fs.mkdirSync(path.join(pub, to), { recursive: true }); for (const f of fs.readdirSync(from).filter((n) => n.endsWith(ext))) fs.copyFileSync(path.join(from, f), path.join(pub, to, f)); };
copy(lab, 'code', '.py'); copy(path.join(lab, 'figures'), 'figures', '.png'); copy(path.join(root, 'img'), 'img', '.webp');

const COPY = '<button type="button" class="copy">Copy</button>';
const block = (html, bar) => `<div class="code"><div class="row">${bar}${COPY}</div><pre tabindex="0"><code>${html}</code></pre></div>`;
const github = (f) => `<a href="${RAW}/${f}" target="_blank" rel="noopener noreferrer">${f}</a>`;
const file = (f) => `<details class="src" data-file="${f}"><summary>Code: ${f}</summary>${block('', `<span>${github(f)}</span>`)}</details>`;
const shell = (s) => block(s, '<span>Terminal</span>');

// Excerpts are cut out of the files themselves, so the page cannot drift from the code readers run.
const sb = read('sb.py');
const def = (name) => { const m = sb.match(new RegExp(`^def ${name}\\([\\s\\S]*?(?=\\n\\n\\n)`, 'm')); if (!m) throw new Error('sb.py has no ' + name); return m[0]; };
const loop = def('train').match(/^ {4}for t in range\(steps \+ 1\)[\s\S]*?losses\.append.*$/m)[0].replace(/^ {4}/gm, '');

const png = (f) => { const b = fs.readFileSync(path.join(lab, 'figures', f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const sections = Object.fromEntries(read('RESULTS.md').split(/^## /m).slice(1).map((s) => { const n = s.indexOf('\n'); return [s.slice(0, n).trim(), s.slice(n + 1).trim()]; }));
const part = (name) => { const k = Object.keys(sections).find((t) => t.startsWith(name)); if (!k) throw new Error('RESULTS.md has no section ' + name); return toHtml(sections[k]); };
const figures = fs.readdirSync(path.join(lab, 'figures'));
const list = Object.entries(sections).map(([title, text]) => { const m = title.match(/^E(\d+)\. (.*?) \(`([\w.]+)`(?:, (.*))?\)$/); return m && { n: +m[1], name: m[2], file: m[3], size: m[4], text }; }).filter(Boolean);
if (list.length !== 27) throw new Error(`RESULTS.md: ${list.length} experiments read, not 27`);
const experiments = list.map((e) => {
  const plots = figures.filter((f) => new RegExp(`^e${e.n}[a-z]?_`).test(f)), src = read(e.file);
  return `<details class="experiment" id="e${e.n}"><summary><span class="n">E${e.n}</span> <span>${e.name}</span>${e.size ? ` <span class="size">${e.size}</span>` : ''}</summary>
${toHtml(e.text)}
${plots.map((f) => { const [w, h] = png(f); return `<img src="/spectral-bias/figures/${f}" alt="Plot from experiment ${e.n}: ${f.replace(/^e\d+[a-z]?_|\.png$/g, '').replace(/_/g, ' ')}. The numbers are in the text above." width="${w}" height="${h}" loading="lazy" decoding="async">`; }).join('\n')}
${shell(`python ${e.file}${src.includes('"plot"') ? `\npython ${e.file} plot   # only draw, from the saved results` : ''}`)}
${file(e.file)}
</details>`;
}).join('\n');

buildEssay({ root, namespace: 'SB', nums: {
  ...require('./scripts/numbers.js'), repo: REPO, experiments_n: list.length, experiments,
  setup: part('Setup'), caveats: part('Caveats'), repeated: part('Repeated runs'), next: part('Possible next experiments'),
  code_first_run: block(AP.python(read('first_run.py').trim()), `<span>${github('first_run.py')}</span>`),
  out_first_run: `<pre class="out" tabindex="0">${read('results/first_run.txt').trimEnd()}</pre>`,
  code_error: block(AP.python(def('spectrum') + '\n\n\n' + def('freq_error')), `<span>${github('sb.py')}</span>`),
  code_train: block(AP.python(loop), `<span>${github('sb.py')}, train()</span>`) + file('sb.py') + file('wall.py'),
  code_clone: shell('git clone --depth 1 https://github.com/BraindeadDogge/gulyuk.com\ncd gulyuk.com/experiments/spectral-bias\npython3 -m venv .venv\nsource .venv/bin/activate\npip install -r requirements.txt\npython first_run.py'),
} });
