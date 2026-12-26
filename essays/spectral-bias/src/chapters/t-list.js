// What a network gets instead of x: the heights of ready-made waves at that place. Then the race with both inputs.
AP.chapters.push(function () {
  const K = [1, 2, 3, 5, 8, 12, 16, 20], cv = AP.$('c-list'), at = () => +AP.$('s-list').value;
  const fig = AP.figure(cv, () => {
    const g = AP.chart(cv, { x: [0, 255], pad: [4, 96, 4, 4] }); if (!g) return;
    const h = (g.H - 8) / K.length, x = -Math.PI + (2 * Math.PI * at()) / 256;
    K.forEach((k, i) => {
      const y = 4 + h * (i + 0.5), col = AP.hue(i / (K.length - 1)), v = Math.sin(k * x), a = h * 0.4;
      g.c.strokeStyle = col; g.c.lineWidth = 1.75; g.c.beginPath(); for (let j = 0; j <= 1020; j++) g.c.lineTo(g.X(j / 4), y - a * Math.sin(k * (-Math.PI + (2 * Math.PI * j) / 1024))); g.c.stroke();
      g.dot(g.X(at()), y - a * v, 4.5, col); g.text((v < 0 ? '−' : ' ') + Math.abs(v).toFixed(2), g.W - 4, y + 5, '--ink', { align: 'right', size: 15 });
    });
    g.rule(g.X(at()), 0, g.X(at()), g.H, '--ink', 1);
    AP.$('ro-list').innerHTML = `before: one number, <b>${x.toFixed(2).replace('-', '−')}</b> · now: the ${K.length} numbers on the right`;
  });
  AP.slider('s-list', (v) => (-Math.PI + (2 * Math.PI * v) / 256).toFixed(2).replace('-', '−'), fig.invalidate);
  AP.drag(cv, (px) => { AP.$('s-list').value = cv._g.at(px); AP.syncSlider('s-list'); });
});
AP.chapters.push(function () {
  const cv = AP.$('c-again'), rows = [[0, 'bare x'], [10, 'ready-made waves']].map(([v, name]) => [name, AP.D.ready.find((q) => q.kind === 'waves' && q.value === v)]);
  AP.figure(cv, () => {
    const g = AP.chart(cv, { x: [1, 100000], logx: true, y: [0, 2], pad: [8, 12, 4, 24], xt: AP.STEPS }); if (!g) return;
    rows.forEach(([name, q], i) => { const y = g.Y(1.45 - i); g.text(name, g.l, y - 20, '--ink'); g.rule(g.l, y, g.W - g.r, y); q.wave.forEach((s) => g.dot(g.X(s), y - 6, 5, '--net')); q.ripple.forEach((s) => g.dot(g.X(s), y + 6, 5, '--fast')); });
  });
});
