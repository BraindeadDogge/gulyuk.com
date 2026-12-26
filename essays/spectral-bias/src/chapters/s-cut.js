// One line across the picture, as a curve. The heights are read back from the sheets of frames.
AP.chapters.push(function () {
  const F = AP.D.faces.raw, cv = AP.$('c-cut'), cl = AP.$('c-cut2'), read = {};
  const step = () => Math.min(+AP.$('s-cutt').value, 30), at = () => +AP.$('s-cut').value;
  const row = (name, i, meta, y) => { // brightness from -1.2 to 1.2 along one row of one frame
    const im = AP.sheet(name, () => lines.invalidate()); if (!im) return null;
    if (!read[name]) { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; read[name] = c.getContext('2d', { willReadFrequently: true }); read[name].drawImage(im, 0, 0); }
    const d = read[name].getImageData((i % meta.cols) * meta.size, Math.floor(i / meta.cols) * meta.size + Math.round((y / 224) * meta.size), meta.size, 1).data;
    return Array.from({ length: meta.size }, (_, x) => [x / (meta.size - 1), (d[4 * x] / 255) * 2.4 - 1.2]);
  };
  const fig = AP.figure(cv, () => {
    const g = AP.chart(cv, { pad: [0, 0, 0, 0] }); if (!g) return;
    const s = Math.min(g.H, g.W), x = (g.W - s) / 2, y = (at() / 224) * s; AP.frame(g, 'faces-raw', step(), F, x, 0, s, fig.invalidate); g.rule(x, y, x + s, y, '--fast', 2);
  });
  const lines = AP.figure(cl, () => {
    const g = AP.chart(cl, { y: [-1.3, 1.3], pad: [4, 4, 6, 6] }); if (!g) return;
    const want = row('faces-parts', 0, { cols: 8, size: 384 }, at()), has = row('faces-raw', step(), F, at());
    if (want) g.line(want, '--ink', 1.25); if (has) g.line(has, '--net', 3);
    AP.$('ro-cut').innerHTML = `step <b>${AP.thousands(F.steps[step()])}</b> · thin line: the picture · thick line: the network`;
  });
  const redraw = () => { fig.invalidate(); lines.invalidate(); };
  AP.slider('s-cut', (v) => Math.round((100 * v) / 224) + '% down', redraw); AP.slider('s-cutt', () => AP.thousands(F.steps[step()]), redraw); AP.play(AP.$('b-cut'), 's-cutt', { ms: 7000 });
  cv.addEventListener('click', (e) => { const r = cv.getBoundingClientRect(); AP.$('s-cut').value = ((e.clientY - r.top) / Math.min(r.height, r.width)) * 224; AP.syncSlider('s-cut'); });
});
