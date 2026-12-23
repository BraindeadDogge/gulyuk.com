// Chapter 0: the picture with two faces.
AP.chapters.push(function () {
  const F = AP.D.faces, cv = AP.$('c-face'); let which = 'raw';
  const fig = AP.figure(cv, () => {
    const g = AP.chart(cv, { pad: [0, 0, 0, 0] }); if (!g) return;
    const s = Math.min(g.H, g.W), i = Math.min(+AP.$('s-face').value, 30), m = F[which];
    AP.frame(g, 'faces-' + which, i, m, (g.W - s) / 2, 0, s, fig.invalidate);
    const [slow, fast] = m.err[i], names = which === 'raw' ? ['smile', 'frown'] : ['frown', 'smile'];
    AP.$('ro-face').innerHTML = `step <b>${AP.thousands(m.steps[i])}</b> · slow shapes (the ${names[0]}) off by <b>${AP.percent(Math.min(1, slow))}</b> · thin lines (the ${names[1]}) off by <b>${AP.percent(Math.min(1, fast))}</b>`;
  });
  AP.slider('s-face', (i) => AP.thousands(F[which].steps[i]), fig.invalidate);
  AP.play(AP.$('b-face'), 's-face', { ms: 9000, from: 0 });
  AP.choice(AP.$('o-face'), 'raw', (v) => { which = v; AP.syncSlider('s-face'); });
});
AP.chapters.push(function () {
  const cv = AP.$('c-parts'); let part = 0;
  const at = { cols: 8, size: 384 };
  const fig = AP.figure(cv, () => {
    const g = AP.chart(cv, { pad: [0, 0, 0, 0] }); if (!g) return;
    const full = Math.min(g.H, g.W), s = full * Math.pow(26 / full, +AP.$('s-parts').value / 100);
    AP.frame(g, 'faces-parts', part, at, (g.W - s) / 2, (g.H - s) / 2, s, fig.invalidate);
    AP.$('ro-parts').innerHTML = `picture <b>${Math.round(s)}</b> pixels wide on your screen`;
  });
  AP.slider('s-parts', (v) => (v < 5 ? 'close' : v > 85 ? 'across the room' : 'further away'), fig.invalidate);
  AP.choice(AP.$('o-parts'), '0', (v) => { part = +v; fig.invalidate(); });
});
