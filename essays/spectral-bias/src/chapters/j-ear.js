// Chapter 9: how the push changes while the network learns.
AP.chapters.push(function () {
  const cv = AP.$('c-ear'); let which = 'gd';
  const fig = AP.figure(cv, () => {
    const E = AP.D.ear[which], i = Math.min(+AP.$('s-ear').value, E.steps.length - 1), top = which === 'gd' ? 2000 : 8000;
    const g = AP.chart(cv, { x: [0, 48], y: [0.7, top], logy: true, pad: [58, 8, 10, 26], xt: [1, 10, 20, 30, 40].map((v) => [v, String(v)]), yt: [[1, '×1'], [10, '×10'], [100, '×100'], [1000, '×1,000']] }); if (!g) return;
    const w = Math.max(2.5, (g.X(2) - g.X(1)) * 0.6), row = E.grow[i];
    row.forEach((v, j) => g.bar(g.X(j + 1) - w / 2, Math.min(g.Y(v), g.Y(1)), w, Math.max(1.5, Math.abs(g.Y(1) - g.Y(v))), j === 19 ? '--fast' : '--net'));
    g.text('the ripple, wave 20', g.X(20), Math.max(24, g.Y(Math.max(1.6, row[19])) - 10), '--fast', { bold: true, align: 'center' });
    AP.$('ro-ear').innerHTML = `step <b>${AP.thousands(E.steps[i])}</b> · wave 1 is pushed <b>${AP.times(row[0])}</b> times harder than at the start, wave 20 <b>${AP.times(row[19])}</b> times`;
  });
  AP.slider('s-ear', (i) => AP.thousands(AP.D.ear[which].steps[Math.min(i, AP.D.ear[which].steps.length - 1)]), fig.invalidate);
  AP.play(AP.$('b-ear'), 's-ear', { ms: 6000 }); AP.choice(AP.$('o-ear'), which, (v) => { which = v; AP.syncSlider('s-ear'); });
});
AP.chapters.push(function () {
  const cv = AP.$('c-frozen');
  AP.figure(cv, () => AP.strip(cv, AP.D.frozen.map((r) => ({ name: 'wave ' + r.k, sets: [{ t: r.frozen, color: '--ink' }, { t: r.real, color: '--net' }] })), { x: [400, 1e8], label: 90, xt: [[1000, '1,000'], [10000, '10,000'], [100000, '100,000'], [1000000, '1 million'], [10000000, cv.clientWidth < 520 ? '' : '10 million']] }));
});
