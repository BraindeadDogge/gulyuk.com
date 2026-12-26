// The picture taken apart. Three sheets in space, one for each layer; the reader's scroll moves the camera, and so does the slider.
AP.chapters.push(function () {
  const cv = AP.$('c-fly'), el = AP.$('s-fly'), box = cv.closest('.figure'), stick = box.querySelector('.stick'), meta = { cols: 8, size: 384 }, N = 384, D = 3, MID = 1.15;
  const Z = [0, MID, 2 * MID], half = (z) => (D + z) / D / 2; // farther sheets are bigger by just enough to line up from the front
  const S = (p, a, b) => { const u = Math.max(0, Math.min(1, (p - a) / (b - a))); return u * u * (3 - 2 * u); };
  let sheets = null, key = '';
  const canvas = (n) => Object.assign(document.createElement('canvas'), { width: n, height: n });
  const paint = (im) => { // the layers as ink on paper, or as paint on the dark page
    const dark = document.documentElement.classList.contains('dark'), k = dark + AP.css('--net'); if (k === key) return; key = k;
    sheets = ['--net', '--mid', '--fast'].map((name, i) => {
      const a = canvas(N), c = a.getContext('2d'), col = AP.css(name).replace('#', '').match(/../g).map((h) => parseInt(h, 16)); c.drawImage(im, (i + 1) * N, 0, N, N, 0, 0, N, N);
      const px = c.getImageData(0, 0, N, N), d = px.data;
      for (let j = 0; j < d.length; j += 4) { const v = d[j], q = i === 0 ? (dark ? v : 255 - v) : i === 1 ? 2.6 * Math.abs(v - 127.5) : 5 * Math.max(0, 122 - v); d.set([col[0], col[1], col[2], Math.min(255, q)], j); }
      c.putImageData(px, 0, 0); const b = canvas(3 * N), t = b.getContext('2d'); t.imageSmoothingQuality = 'high'; t.drawImage(a, 0, 0, 3 * N, 3 * N); return b;
    });
  };
  const fig = AP.figure(cv, () => {
    const im = AP.sheet('faces-parts', fig.invalidate), g = AP.chart(cv, { pad: [0, 0, 0, 0] }); if (!g || !im) return;
    paint(im);
    const c = g.c, p = el.value / 200, swing = S(p, 0.08, 0.34) - S(p, 0.52, 0.72), f = Math.min(g.H * 0.96, g.W * 0.9) * D, th = -0.86 * swing, back = (g.small ? 3.6 : 1.5) * swing, stop = Math.max(0.68, (0.47 * f) / g.W), go = (D + Z[2] - stop) * S(p, 0.66, 0.96), eye = 0.335 * half(Z[2]) * 2 * S(p, 0.74, 0.96), cs = Math.cos(th), sn = Math.sin(th), away = MID * swing + D + back - go;
    const depth = (x, z) => x * sn + (z - MID * swing) * cs + away, at = (x, y, z) => { const d = depth(x, z); return [g.W / 2 + (f * (x * cs - (z - MID * swing) * sn)) / d, g.H / 2 + (f * (y - eye)) / d]; };
    const sheet = (img, z, alpha) => { // one column of the screen at a time: exact perspective
      const h = half(z), A = Math.max(0, Math.floor(at(-h, 0, z)[0])), B = Math.min(g.W, at(h, 0, z)[0]), w = z - MID * swing, n = img.width; c.globalAlpha = alpha; c.imageSmoothingQuality = 'high';
      for (let X = A; X < B; X++) { const k = (X + 0.5 - g.W / 2) / f, x = (w * (sn + k * cs) + k * away) / (cs - k * sn), u = (x + h) / (2 * h); if (u < 0 || u >= 1) continue; const d = depth(x, z); c.drawImage(img, Math.floor(u * n), 0, 1, n, X, g.H / 2 + (f * (-h - eye)) / d, 1.5, (2 * h * f) / d); }
      c.globalAlpha = 1;
    };
    const near = (i) => (i === 2 ? 1 : Math.max(0, Math.min(1, (depth(0, Z[i]) - 0.25) / 0.9))), whole = p < 0.4 ? 1 - S(p, 0.05, 0.22) : 0; // a sheet melts away as the camera passes it; it stops where the words fill the width
    if (whole > 0) { const s = f / D; c.globalAlpha = whole; AP.frame(g, 'faces-parts', 0, meta, (g.W - s) / 2, (g.H - s) / 2, s, fig.invalidate); c.globalAlpha = 1; }
    for (const i of [2, 1, 0]) { const a = near(i) * (1 - whole); if (a <= 0.003 || depth(0, Z[i]) < 0.2) continue; sheet(sheets[i], Z[i], a);
      if (swing > 0.01) { const h = half(Z[i]), q = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => at(x, y, Z[i])); c.globalAlpha = a * swing; q.forEach((v, j) => g.rule(...v, ...q[(j + 1) % 4], ['--net', '--mid', '--fast'][i], 1.5)); c.globalAlpha = 1; } }
  });
  AP.slider('s-fly', (v) => (v < 20 ? 'the picture' : v < 116 ? 'from the side' : v < 150 ? 'through the smile' : v < 180 ? 'through the frown' : 'the words'), fig.invalidate);
  // The figure is taller than its picture only where the stylesheet makes it so: not with reduced motion, not on a very low screen.
  const scroll = () => { const room = box.offsetHeight - stick.offsetHeight; if (room < 200) return; const v = String(Math.round(200 * Math.max(0, Math.min(1, (stick.getBoundingClientRect().top - box.getBoundingClientRect().top) / room)))); if (v !== el.value) { el.value = v; AP.syncSlider('s-fly'); } };
  AP.on(window, 'scroll', scroll, { passive: true }); scroll();
});
