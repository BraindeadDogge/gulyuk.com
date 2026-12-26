// A photograph that nobody split into layers. The last frame of the sheet is the photo itself.
AP.chapters.push(function () {
  const M = AP.D.cat, cv = AP.$('c-cat'); let which = 'net'; const i = () => +AP.$('s-cat').value;
  const fig = AP.figure(cv, () => {
    const g = AP.chart(cv, { pad: [0, 0, 0, 0] }); if (!g) return;
    const s = Math.min(g.H, g.W); AP.frame(g, 'cat', which === 'net' ? i() : M.n - 1, M, (g.W - s) / 2, 0, s, fig.invalidate);
    AP.$('ro-cat').innerHTML = which === 'net' ? `step <b>${AP.thousands(M.steps[i()])}</b>` : 'the photo it was shown';
  });
  const pick = AP.choice(AP.$('o-cat'), which, (v) => { which = v; fig.invalidate(); });
  AP.slider('s-cat', (v) => AP.thousands(M.steps[v]), () => { which = 'net'; pick('net'); fig.invalidate(); }); AP.play(AP.$('b-cat'), 's-cat', { ms: 9000 });
});
