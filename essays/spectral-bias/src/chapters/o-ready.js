// Chapter 14: other inputs and other neurons, trained on half of the points.
AP.chapters.push(function () {
  const Q = AP.D.ready, cv = AP.$('c-ready'), y = Array.from(AP.xs, AP.target), seen = new Set(AP.D.half); let kind = 'waves';
  const list = () => Q.filter((q) => q.kind === kind), cur = () => { const l = list(); return l[Math.min(+AP.$('s-ready').value, l.length - 1)]; };
  const fig = AP.figure(cv, () => {
    const g = AP.stage(cv, { y: [-2.4, 2.4] }), q = cur(); if (!g) return;
    g.line(AP.rows(q.curve), '--net', 2.25); y.forEach((v, i) => g.dot(g.X(i), g.Y(v), seen.has(i) ? 2.6 : 2.2, seen.has(i) ? '--ink' : '--fast', !seen.has(i)));
    AP.$('ro-ready').innerHTML = `big wave at step <b>${AP.thousands(AP.median(q.wave))}</b>, ripples at step <b>${AP.thousands(AP.median(q.ripple))}</b> · error on the hidden points <b>${AP.median(q.mse).toPrecision(2)}</b> (a flat line gets 0.53)`;
  });
  AP.slider('s-ready', () => cur().name, fig.invalidate);
  AP.choice(AP.$('o-ready'), kind, (v) => { kind = v; AP.$('s-ready').max = list().length - 1; AP.syncSlider('s-ready'); });
});
// Chapter 15: the painter with ready-made waves, and the third layer of the picture.
AP.chapters.push(function () {
  const F = AP.D.faces, cv = AP.$('c-two'), step = () => Math.round(Math.pow(600, +AP.$('s-two').value / 100)) - 1, near = (m, s) => m.steps.reduce((b, v, j) => (Math.abs(v - s) < Math.abs(m.steps[b] - s) ? j : b), 0);
  const fig = AP.figure(cv, () => {
    const g = AP.chart(cv, { pad: [0, 0, 0, 0] }); if (!g) return;
    const s = Math.min(g.H - 24, (g.W - 16) / 2), x = (g.W - 2 * s - 16) / 2;
    ['raw', 'waves'].forEach((k, j) => { const px = x + j * (s + 16); AP.frame(g, 'faces-' + k, near(F[k], step()), F[k], px, 0, s, fig.invalidate); g.text(j ? 'ready-made waves' : 'bare x and y', px + s / 2, s + 18, '--ink', { align: 'center' }); });
    AP.$('ro-two').innerHTML = `both at step <b>${AP.thousands(step())}</b>`;
  });
  AP.slider('s-two', () => AP.thousands(step()), fig.invalidate); AP.play(AP.$('b-two'), 's-two', { ms: 8000 });
});
AP.chapters.push(function () {
  const M = AP.D.words, cv = AP.$('c-words'); let which = 0;
  const fig = AP.figure(cv, () => {
    const im = AP.sheet('words', fig.invalidate), g = AP.chart(cv, { pad: [0, 0, 0, 0] }); if (!g || !im) return;
    const h = im.naturalHeight / 5, w = Math.min(g.W, (g.H * im.naturalWidth) / h); g.c.drawImage(im, 0, which * h, im.naturalWidth, h, (g.W - w) / 2, 0, w, (w * h) / im.naturalWidth);
  });
  AP.choice(AP.$('o-words'), '0', (v) => { which = +v; cv.setAttribute('aria-label', 'The bottom of the picture: ' + M.names[which]); fig.invalidate(); });
});
