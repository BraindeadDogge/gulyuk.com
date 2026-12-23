// Chapter 3: one neuron is one bend.
AP.chapters.push(function () {
  const cv = AP.$('c-bend'), y = Array.from(AP.xs, AP.target);
  const fig = AP.figure(cv, () => {
    const n = +AP.$('s-bend').value, g = AP.stage(cv), b = AP.bends(y, n); if (!g) return;
    g.line(AP.rows(y), '--ink', 1.25); g.line(y.map((_, i) => [i, b.at(i)]), '--net', 3);
    for (let j = 1; j <= n; j++) g.dot(g.X((j * 255) / (n + 1)), g.Y(b.knots[j]), n > 60 ? 2 : 4, '--net', n <= 60);
    const miss = Math.sqrt(y.reduce((s, v, i) => s + (v - b.at(i)) ** 2, 0) / 256);
    AP.$('ro-bend').innerHTML = `<b>${n}</b> bend${n > 1 ? 's' : ''} · average miss <b>${miss.toFixed(2)}</b> (the ripples alone are worth 0.21)`;
  });
  AP.slider('s-bend', null, fig.invalidate); AP.play(AP.$('b-bend'), 's-bend', { ms: 8000 });
});
