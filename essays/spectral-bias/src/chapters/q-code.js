// Chapter 17: code is fetched when a reader opens it, and a link to an experiment opens it.
AP.chapters.push(function () {
  document.querySelectorAll('details.src').forEach((d) => d.addEventListener('toggle', async () => {
    const pre = d.querySelector('pre'); if (!d.open || pre.dataset.done) return; pre.dataset.done = '1';
    try { const r = await fetch('/spectral-bias/code/' + d.dataset.file); if (!r.ok) throw new Error(r.status); pre.querySelector('code').innerHTML = AP.python(await r.text()); }
    catch (e) { delete pre.dataset.done; pre.querySelector('code').textContent = 'The file did not load. The link above opens it on GitHub.'; }
  }));
  document.querySelectorAll('button.copy').forEach((b) => b.addEventListener('click', async () => {
    const pre = b.closest('.code').querySelector('pre'), was = b.textContent;
    try { await navigator.clipboard.writeText(pre.textContent); b.textContent = 'Copied'; } catch (e) { b.textContent = 'Select the text to copy it'; }
    setTimeout(() => { b.textContent = was; }, 1600);
  }));
  const open = () => { const el = /^#e\d+$/.test(location.hash) && document.querySelector(location.hash); if (el) { el.open = true; el.scrollIntoView(); } };
  AP.on(document, 'click', (e) => { const a = e.target.closest && e.target.closest('a[href^="#e"]'), el = a && AP.$(a.getAttribute('href').slice(1)); if (el) el.open = true; });
  AP.on(window, 'hashchange', open); open();
});
