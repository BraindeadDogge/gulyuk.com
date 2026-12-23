// Chapter 8: the tent taken apart into waves.
AP.chapters.push(function () {
  const B = AP.D.bars, tent = AP.D.tent, cv = AP.$('c-tent'), cb = AP.$('c-tent2'), n = () => +AP.$('s-tent').value;
  const amp = tent.reduce((s, v, i) => s + v * Math.cos((2 * Math.PI * (i - 128)) / 256), 0) / 128, mean = tent.reduce((s, v) => s + v, 0) / 256;
  const fig = AP.figure(cv, () => {
    const g = AP.chart(cv, { x: [0, 255], y: [Math.min(...tent) - 0.02, 1.04], pad: [4, 4, 10, 6] }); if (!g) return;
    const sum = tent.map((_, i) => { let v = mean; for (let k = 1; k <= n(); k++) v += amp * B[k - 1] * Math.cos((2 * Math.PI * k * (i - 128)) / 256); return v; });
    g.line(AP.rows(tent), '--ink', 1.25); g.line(AP.rows(sum), '--net', 3); g.text('answer to one push', g.X(4), g.t + 12, '--ink'); g.text(n() + (n() > 1 ? ' waves' : ' wave'), g.X(4), g.t + 30, '--net', { bold: true });
  });
  const bars = AP.figure(cb, () => {
    const g = AP.chart(cb, { x: [0.9, 44], logx: true, y: [0.0002, 1.6], logy: true, pad: [58, 10, 8, 26], xt: [1, 2, 5, 10, 20, 40].map((v) => [v, String(v)]), yt: [[1, '1'], [0.1, '1/10'], [0.01, '1/100'], [0.001, '1/1,000']] }); if (!g) return;
    g.line([[1, 1], [40, 1 / 1600]], '--ink', 1.5, [5, 5]); g.text('1/k²', g.X(3.2), g.Y(1 / 8), '--ink');
    B.forEach((v, i) => g.dot(g.X(i + 1), g.Y(v), i < n() ? 4.5 : 3.5, i < n() ? '--net' : '--ghost'));
    AP.$('ro-tent').innerHTML = `wave <b>${n()}</b> is pushed <b>${AP.times(1 / B[n() - 1])}</b> times weaker than wave 1` + (n() <= 20 ? ` · wave ${2 * n()} is <b>${(B[n() - 1] / B[2 * n() - 1]).toFixed(1)}</b> times weaker again` : '');
  });
  AP.slider('s-tent', null, () => { fig.invalidate(); bars.invalidate(); }); AP.play(AP.$('b-tent'), 's-tent', { ms: 7000 });
});
