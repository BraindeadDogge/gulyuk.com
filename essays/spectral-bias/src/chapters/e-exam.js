// Chapter 4: push the curve with a test wave.
AP.chapters.push(function () {
  const R = AP.track(AP.D.race), cv = AP.$('c-exam'), cb = AP.$('c-exam2'), curves = { target: Float32Array.from(AP.xs, AP.target) };
  for (const s of [28, 3000]) { const i = R.steps.reduce((b, v, j) => (Math.abs(v - s) < Math.abs(R.steps[b] - s) ? j : b), 0); curves[s] = R.row(i); }
  let which = 'target'; const k = () => +AP.$('s-exam').value;
  const fig = AP.figure(cv, () => {
    const g = AP.stage(cv); if (!g) return;
    const y = curves[which], prod = AP.rows(y).map(([i, v]) => [i, v * Math.sin(k() * AP.xs[i])]), zero = [[0, 0], [255, 0]];
    g.line(AP.rows(y), '--ink', 1.25); g.fill(prod.map(([i, v]) => [i, Math.max(0, v)]), zero, '--net', 0.55); g.fill(prod.map(([i, v]) => [i, Math.min(0, v)]), zero, '--fast', 0.55);
    AP.$('ro-exam').innerHTML = `test wave <b>${k()}</b> · the pushes add up to <b>${Math.abs((2 * prod.reduce((s, q) => s + q[1], 0)) / 256).toFixed(2)}</b> ` + (AP.net.size(y, k()) > 0.02 ? '· this wave is inside, about that high' : '· they cancel, this wave is not inside');
  });
  const bars = AP.figure(cb, () => {
    const g = AP.chart(cb, { x: [0.4, 25.6], y: [0, 1.1], pad: [36, 4, 8, 22], xt: [], yt: [[0, '0'], [0.3, '0.3'], [1, '1']] }); if (!g) return;
    const w = Math.max(3, (g.X(2) - g.X(1)) * 0.6);
    for (let j = 1; j <= 25; j++) { const v = AP.net.size(curves[which], j); g.bar(g.X(j) - w / 2, g.Y(v), w, g.Y(0) - g.Y(v) + 1, j === k() ? '--ink' : '--ghost'); if ([1, 5, 10, 15, 20, 25].includes(j)) g.text(String(j), g.X(j), g.H - 6, j === k() ? '--ink' : '--muted', { align: 'center' }); }
  });
  const redraw = () => { fig.invalidate(); bars.invalidate(); };
  AP.slider('s-exam', null, redraw); AP.play(AP.$('b-exam'), 's-exam', { ms: 9000 }); AP.choice(AP.$('o-exam'), 'target', (v) => { which = v; redraw(); });
});
