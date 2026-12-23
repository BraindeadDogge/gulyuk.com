// Chapter 13: twelve points, your line, theirs, the truth. Then past the edge of the data.
AP.chapters.push(function () {
  const F = AP.D.few, cv = AP.$('c-few'), y = Array.from(AP.xs, AP.target), lo = F.idx[0], hi = F.idx[11], mine = new Array(256).fill(null), on = { nets: false, poly: false, truth: false }; let last = null;
  const travel = () => { let s = 0, prev = null, n = 0; for (let i = lo; i <= hi; i++) if (mine[i] !== null) { if (prev !== null) s += Math.abs(mine[i] - prev); prev = mine[i]; n++; } return n > (hi - lo) * 0.8 ? s : null; };
  const fig = AP.figure(cv, () => {
    const g = AP.stage(cv, { y: [-2, 2] }); if (!g) return; cv._g = g;
    if (on.truth) g.line(AP.rows(y), '--fast', 1.75); if (on.poly) g.line(AP.rows(F.poly), '--ink', 1.5, [6, 5]); if (on.nets) F.nets.forEach((n) => g.line(AP.rows(n), '--net', 1.25));
    g.line(AP.rows(mine), '--ink', 3); F.idx.forEach((i) => g.dot(g.X(i), g.Y(y[i]), 5.5, '--ink'));
    if (mine.every((v) => v === null) && !on.nets && !on.truth && !on.poly) g.text('draw here', g.X(150), g.Y(1.65), '--muted');
    const t = travel(), avg = F.tv.reduce((s, v) => s + v, 0) / 10;
    AP.$('ro-few').innerHTML = 'up and down along the way: ' + [t !== null && `your line <b>${t.toFixed(1)}</b>`, on.nets && `networks <b>${avg.toFixed(1)}</b>`, on.poly && `polynomial <b>${AP.thousands(F.tvPoly)}</b>`, on.truth && `true curve <b>${F.tvTrue}</b>`].filter(Boolean).join(' · ') || '';
    if (t === null && !on.nets && !on.poly && !on.truth) AP.$('ro-few').textContent = 'Draw a line through all twelve points, with the mouse or a finger.';
  });
  cv.style.touchAction = 'pan-y';
  const at = (e) => { const r = cv.getBoundingClientRect(), g = cv._g; return [Math.round(((e.clientX - r.left - g.l) / (g.W - g.l - g.r)) * 255), 2 - ((e.clientY - r.top - g.t) / (g.H - g.t - g.b)) * 4]; };
  const put = (e) => { const [x, v] = at(e), [a, w] = last || [x, v], n = Math.max(1, Math.abs(x - a)); for (let j = 0; j <= n; j++) { const i = Math.round(a + ((x - a) * j) / n); if (i >= 0 && i < 256) mine[i] = Math.max(-2, Math.min(2, w + ((v - w) * j) / n)); } last = [x, v]; fig.invalidate(); };
  cv.addEventListener('pointerdown', (e) => { last = null; cv.setPointerCapture(e.pointerId); put(e); }); cv.addEventListener('pointermove', (e) => { if (last) put(e); });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { last = null; });
  document.querySelectorAll('#o-few button').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.v; on[k] = !on[k]; b.setAttribute('aria-pressed', String(on[k])); fig.invalidate(); }));
  AP.$('b-few').addEventListener('click', () => { mine.fill(null); fig.invalidate(); });
});
AP.chapters.push(function () {
  const B = AP.D.beyond, cv = AP.$('c-out'), y = Array.from({ length: 1024 }, (_, i) => [i / 2, AP.target(-2 * Math.PI + (4 * Math.PI * i) / 1023)]); let which = 'relu';
  const fig = AP.figure(cv, () => {
    const g = AP.chart(cv, { x: [0, 511.5], y: [-2.6, 2.6], pad: [4, 4, 6, 6] }); if (!g) return;
    g.c.globalAlpha = 0.45; g.bar(g.X(0), g.t, g.X(127.75) - g.X(0), g.H - g.t - g.b, '--line'); g.bar(g.X(383.75), g.t, g.X(511.5) - g.X(383.75), g.H - g.t - g.b, '--line'); g.c.globalAlpha = 1;
    g.line(y, '--ink', 1); B[which].forEach((n) => g.line(AP.rows(n), '--net', 1.75)); g.text('data', g.X(255.5), g.t + 14, '--ink', { align: 'center' }); g.text('no data', g.X(64), g.t + 14, '--muted', { align: 'center', bare: true }); g.text('no data', g.X(447), g.t + 14, '--muted', { align: 'center', bare: true });
  });
  AP.choice(AP.$('o-out'), which, (v) => { which = v; fig.invalidate(); });
});
