// Chapter 12: a clean wave under noise.
AP.chapters.push(function () {
  const Z = AP.D.noise, cv = AP.$('c-noise'), cd = AP.$('c-noise2'), y = Z.y, tr = { plain: AP.track(Z.plain), waves: AP.track(Z.waves) }; let which = 'plain';
  const i = () => +AP.$('s-noise').value, best = (d) => d.indexOf(Math.min(...d));
  const fig = AP.figure(cv, () => {
    const g = AP.stage(cv, { y: [-1.9, 1.9] }); if (!g) return;
    y.forEach((v, j) => g.dot(g.X(j), g.Y(v), 2, '--muted')); g.line(Array.from(AP.xs, (x, j) => [j, Math.sin(x)]), '--ink', 1.25); g.line(AP.rows(tr[which].row(i())), '--net', 3);
  });
  const dist = AP.figure(cd, () => {
    const s = tr[which].steps, d = Z[which].dist, b = best(d), g = AP.chart(cd, { x: [1, 30000], logx: true, y: [0, 0.42], pad: [44, 12, 8, 24], xt: AP.STEPS.slice(0, 5), yt: [[0, '0'], [0.2, '0.2'], [0.4, '0.4']] }); if (!g) return;
    const pts = (n) => s.slice(0, n).map((v, j) => [Math.max(1, v), d[j]]);
    g.line(pts(s.length), '--line', 2); g.line(pts(i() + 1), '--net', 2.5); g.dot(g.X(Math.max(1, s[i()])), g.Y(Math.min(0.42, d[i()])), 5, '--net');
    g.rule(g.X(s[b]), g.Y(d[b]) + 4, g.X(s[b]), g.H - g.b, '--fast', 1.5); g.text('best: step ' + s[b], g.X(s[b]) + 6, g.H - g.b - 6, '--fast', { bold: true }); g.text('distance to the clean wave', g.W - g.r, g.t + 12, '--muted', { align: 'right' });
    AP.$('ro-noise').innerHTML = `step <b>${AP.thousands(s[i()])}</b> · distance to the clean wave <b>${d[i()].toFixed(3)}</b> · that is <b>${(d[i()] / d[b]).toFixed(1)}</b> times the best`;
  });
  const redraw = () => { fig.invalidate(); dist.invalidate(); };
  AP.slider('s-noise', (v) => AP.thousands(tr[which].steps[v]), redraw); const halt = AP.play(AP.$('b-noise'), 's-noise', { ms: 9000 });
  AP.drag(cd, (px, first) => { if (first) halt(); AP.$('s-noise').value = AP.nearest(tr[which].steps, cd._g.at(px)); AP.syncSlider('s-noise'); });
  AP.$('b-best').addEventListener('click', () => { AP.$('s-noise').value = best(Z[which].dist); AP.syncSlider('s-noise'); });
  AP.choice(AP.$('o-noise'), which, (v) => { which = v; AP.syncSlider('s-noise'); });
});
