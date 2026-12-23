// Rows of dots on an axis of steps: one dot is one network. Used for the suspects and for the frozen network.
AP.strip = (cv, rows, o) => {
  const label = o.label, g = AP.chart(cv, { x: o.x, logx: true, y: [0, rows.length], pad: [cv.clientWidth < 520 ? 8 : label, 74, 6, 26], xt: o.xt || AP.STEPS }); if (!g) return;
  const h = (g.H - g.t - g.b) / rows.length;
  rows.forEach((r, i) => {
    const y = g.t + h * (i + 0.5) + (g.small ? 8 : 0);
    if (g.small) g.text(r.name, g.l, y - 14, '--ink', { size: 12 }); else g.text(r.name, g.l - 12, y + 4, '--ink', { align: 'right', size: 12 });
    r.sets.forEach(({ t, color }) => {
      const ok = t.filter((v) => v !== null), never = t.length - ok.length;
      ok.forEach((v, j) => g.dot(g.X(v), y + (((j * 7) % 5) - 2) * Math.min(2.2, h / 14), 4, color, false));
      if (never) g.text((never === t.length ? '' : never + ' ') + 'never', g.W - g.r + 8, y + 4, color, { bold: true });
    });
  });
};
AP.chapters.push(function () {
  const S = AP.D.suspects, cv = AP.$('c-sus');
  const SAY = {
    size: 'Two million weights instead of 33 thousand. The ripple comes about {r} times sooner and still {x} times later than the big wave.',
    luck: 'Ten networks from ten random starts. All ten learn the big wave first.',
    height: 'The ripple from 0.03 to 10 high. Making it ten times taller, from 0.1 to 1, changes little. It is never close to the big wave.',
    rule: 'The plain rule without neurons, one knob for each wave, learns both at step 22. With Adam and no neurons the ripple is even first, because it is smaller. The delay appears only with the network.',
    depth: 'Deeper networks learn the ripple sooner. With one or two layers it did not come in 30,000 steps.',
    pace: 'Bigger steps rush the big wave, not the ripple. The boldest one mostly makes it later.',
    bend: 'Here is a real effect: a neuron shaped like a sine wave removes the delay. Chapter 14 comes back to this.',
    start: 'Bigger random weights at the start help tanh a little and break ReLU.',
  };
  let which = 'size';
  const med = (t) => AP.median(t.filter((v) => v !== null));
  const fig = AP.figure(cv, () => {
    const rows = S[which].map(([name, a, b]) => ({ name, sets: [{ t: a, color: '--net' }, { t: b, color: '--fast' }] }));
    AP.strip(cv, rows, { x: [8, 120000], xt: AP.STEPS.slice(1), label: 218 });
  });
  const show = (v) => { which = v; const z = S.size; AP.$('ro-sus').textContent = SAY[v].replace('{r}', AP.times(med(z[0][2]) / med(z[1][2]))).replace('{x}', AP.times(med(z[1][2]) / med(z[1][1]))); cv.style.height = Math.max(150, S[v].length * (cv.clientWidth < 520 ? 48 : 40) + 40) + 'px'; fig.invalidate(); };
  AP.choice(AP.$('o-sus'), which, show); show(which);
});
