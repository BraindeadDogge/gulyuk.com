// The Markdown used in experiments/spectral-bias/RESULTS.md, turned into HTML: headings, paragraphs, nested bullets,
// tables, bold, code, links. "E12" becomes a link to that experiment.
// shortcut: no ordered lists, quotes or fenced code, use a real parser when RESULTS.md needs them.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => s.split(/(`[^`]*`)/).map((t) => (t[0] === '`' && t.length > 1 ? `<code>${esc(t.slice(1, -1))}</code>` : esc(t)
  .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
  .replace(/\bE([1-9]|1\d|2[0-7])\b/g, '<a href="#e$1">E$1</a>'))).join('').replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>').replace(/\*([^\s*][^*]*)\*/g, '<em>$1</em>');
const row = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => inline(c.trim().replace(/\\\|/g, '|')));
const table = (ls) => { const [h, , ...b] = ls.map(row); return `<div class="tablewrap"><table><thead><tr>${h.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${b.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`; };

exports.toHtml = function toHtml(md) {
  const ls = md.split('\n'), out = []; let i = 0;
  const run = (test) => { const from = i; while (i < ls.length && test(ls[i])) i++; return ls.slice(from, i); };
  while (i < ls.length) {
    if (!ls[i].trim()) { i++; continue; }
    const head = ls[i].match(/^#{3,4} (.*)/);
    if (head) { out.push(`<h4>${inline(head[1])}</h4>`); i++; continue; }
    if (/^\s*\|/.test(ls[i])) { out.push(table(run((l) => /^\s*\|/.test(l)))); continue; }
    if (/^- /.test(ls[i])) { // an item owns every indented line below it, so nested lists and tables convert the same way
      const items = [];
      while (i < ls.length && /^- /.test(ls[i])) {
        const first = ls[i++].slice(2), rest = [];
        while (i < ls.length && (/^\s+\S/.test(ls[i]) || (!ls[i].trim() && /^\s+\S/.test(ls[i + 1] || '')))) rest.push(ls[i++].replace(/^ {2}/, ''));
        items.push(`<li>${inline(first)}${rest.length ? toHtml(rest.join('\n')) : ''}</li>`);
        if (!(ls[i] || '').trim() && /^- /.test(ls[i + 1] || '')) i++;
      }
      out.push(`<ul>${items.join('')}</ul>`); continue;
    }
    out.push(`<p>${inline(run((l) => l.trim() && !/^(- |#|\s*\|)/.test(l)).join(' '))}</p>`);
  }
  return out.join('\n');
};
