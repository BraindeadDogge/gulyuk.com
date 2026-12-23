// Chapter 2: mix a wave, hear it, build a city.
AP.chapters.push(function () {
  const cv = AP.$('c-mix'), k = () => +AP.$('s-mixk').value, a = () => +AP.$('s-mixa').value;
  const fig = AP.figure(cv, () => {
    const g = AP.stage(cv, { x: [0, 1], y: [-2.1, 2.1] }); if (!g) return;
    const pts = (f) => Array.from({ length: 1201 }, (_, i) => [i / 1200, f(-Math.PI + (2 * Math.PI * i) / 1200)]);
    g.line(pts(Math.sin), '--net', 1.5); g.line(pts((x) => a() * Math.sin(k() * x)), '--fast', 1.5); g.line(pts((x) => Math.sin(x) + a() * Math.sin(k() * x)), '--ink', 3);
    AP.$('ro-mix').innerHTML = `the sum: sin x + <b>${a().toFixed(2)}</b> · sin <b>${k()}</b>x`;
  });
  AP.slider('s-mixk', (v) => v + ' waves', fig.invalidate); AP.slider('s-mixa', (v) => v.toFixed(2), fig.invalidate);
  let stop = () => {};
  AP.$('b-slow').addEventListener('click', () => { stop(); stop = AP.tone([[110, 1]], 1.6); });
  AP.$('b-fast').addEventListener('click', () => { stop(); stop = AP.tone([[110 * k(), 0.4]], 1.6); });
});
AP.chapters.push(function () {
  const C = AP.D.city, cv = AP.$('c-city');
  const fig = AP.figure(cv, () => {
    const n = +AP.$('s-city').value, g = AP.chart(cv, { x: [0, 511], y: [-0.12, 1.12], pad: [4, 4, 6, 6] }); if (!g) return;
    const y = C.y.map((_, i) => { let v = C.mean; const u = (2 * Math.PI * i) / 512; for (let j = 0; j < n; j++) v += C.re[j] * Math.cos((j + 1) * u) - C.im[j] * Math.sin((j + 1) * u); return v; });
    g.fill(AP.rows(C.y), [[0, 0], [511, 0]], '--ghost', 0.45); g.line(AP.rows(y), '--net', 3);
    const miss = Math.sqrt(y.reduce((s, v, i) => s + (v - C.y[i]) ** 2, 0) / y.length) / Math.sqrt(C.y.reduce((s, v) => s + (v - C.mean) ** 2, 0) / y.length);
    AP.$('ro-city').innerHTML = `<b>${n}</b> wave${n > 1 ? 's' : ''} · the copy is off by <b>${AP.percent(miss)}</b>`;
  });
  AP.slider('s-city', null, fig.invalidate); AP.play(AP.$('b-city'), 's-city', { ms: 7000 });
});
