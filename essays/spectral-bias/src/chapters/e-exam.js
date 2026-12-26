// The curve pushes twenty-four swings; a swing that keeps swinging is a wave inside the curve.
AP.chapters.push(function () {
  const R = AP.track(AP.D.race), cv = AP.$('c-exam'), cb = AP.$('c-exam2'), curves = { target: Float32Array.from(AP.xs, AP.target) }, N = 24;
  for (const s of [28, 3500]) curves[s] = R.row(R.steps.indexOf(s));
  const runs = Object.fromEntries(Object.entries(curves).map(([name, y]) => [name, Array.from({ length: N }, (_, i) => AP.net.swing(y, i + 1))]));
  let which = 'target'; const at = () => +AP.$('s-exam').value;
  const fig = AP.figure(cv, () => {
    const g = AP.chart(cv, { x: [0, 256], y: [-1.5, 1.5], pad: [4, 4, 6, cv.clientHeight * 0.56] }); if (!g) return;
    const c = g.c, y = curves[which], j = at(), top = g.H * 0.52, len = g.H * 0.36, side = g.small ? 14 : 36, gap = (g.W - 2 * side) / N; // room for the widest swing
    g.rule(g.l, g.Y(0), g.W - g.r, g.Y(0)); g.line(AP.rows(y), '--ghost', 1.5); g.line(AP.rows(y).slice(0, j + 1), '--ink', 2.5);
    const d = Math.min(j, 255); g.rule(g.X(j), g.Y(0), g.X(j), g.Y(y[d]), '--ink', 1.5); g.dot(g.X(j), g.Y(y[d]), 6, '--ink');
    g.rule(0, top, g.W, top, '--ink', 1.5);
    runs[which].forEach((s, i) => {
      const x = side + gap * (i + 0.5), col = AP.hue(i / (N - 1)), a = 0.9 * s.lean(j), w = Math.min(1.2, 0.9 * s.reach(j));
      c.globalAlpha = 0.22; c.fillStyle = col; c.beginPath(); c.moveTo(x, top); c.arc(x, top, len, Math.PI / 2 - w, Math.PI / 2 + w); c.fill(); c.globalAlpha = 1;
      const bx = x + len * Math.sin(a), by = top + len * Math.cos(a); g.rule(x, top, bx, by, col, 1.5); g.dot(bx, by, g.small ? 4 : 6, col);
      if (!g.small || [1, 5, 10, 15, 20].includes(i + 1)) g.text(String(i + 1), x, g.H - 6, '--muted', { align: 'center', bare: true });
    });
    const going = runs[which].flatMap((s, i) => (s.reach(j) > 0.05 ? [i + 1] : []));
    AP.$('ro-exam').innerHTML = !j ? 'all the swings are at rest' : `swinging now: <b>${going.length > 6 ? going.length + ' of 24' : going.join(', ') || 'none'}</b>` + (j === 256 ? ' · the curve is over, so these are the waves inside it' : '');
  });
  const bars = AP.figure(cb, () => {
    const g = AP.chart(cb, { x: [0.5, N + 0.5], y: [0, 1.1], pad: cb.clientWidth < 520 ? [14, 14, 8, 22] : [36, 36, 8, 22] }); if (!g) return;
    const w = (g.X(2) - g.X(1)) * 0.6; g.rule(0, g.Y(0), g.W, g.Y(0), '--ink');
    for (let k = 1; k <= N; k++) {
      const v = Math.min(1.1, runs[which][k - 1].reach(at())), goal = runs.target[k - 1].reach(256), x = g.X(k);
      g.bar(x - w / 2, g.Y(v), w, g.Y(0) - g.Y(v), AP.hue((k - 1) / (N - 1)));
      if (goal > 0.02) { const y = g.Y(goal); g.rule(x - w, y, x + w, y, '--ink', 1.5, [4, 3]); g.text(goal.toFixed(1), x + w + 3, y + 4, '--ink'); }
      if ([1, 5, 10, 15, 20].includes(k)) g.text(String(k), x, g.H - 6, '--muted', { align: 'center' });
    }
  });
  const redraw = () => { fig.invalidate(); bars.invalidate(); };
  AP.slider('s-exam', (v) => Math.round((100 * v) / 256) + '%', redraw); AP.play(AP.$('b-exam'), 's-exam', { ms: 9000 }); AP.choice(AP.$('o-exam'), 'target', (v) => { which = v; redraw(); });
});
