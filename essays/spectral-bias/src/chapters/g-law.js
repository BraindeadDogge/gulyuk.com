// Chapter 6: how long a wave takes, measured one wave at a time.
AP.chapters.push(function () {
  const L = AP.D.law, cv = AP.$('c-law'), T = ['0.03', '0.05', '0.1', '0.2', '0.3']; let which = 'relu_adam', log = true;
  const cur = () => { const d = L[which], t = d.t[T[+AP.$('s-law').value]]; return { d, t, f: AP.powerlaw(d.k, t) }; };
  const fig = AP.figure(cv, () => {
    const { d, t, f } = cur(), top = log ? 200000 : Math.max(...t.filter((v) => v !== null)) * 1.1, ks = [1, 2, 4, 8, 16, 32];
    const g = AP.chart(cv, { x: log ? [0.9, 36] : [0, 25], logx: log, y: log ? [6, top] : [0, top], logy: log, pad: [58, 10, 10, 38], xt: (log ? ks : [0, 5, 10, 15, 20, 25]).map((v) => [v, String(v)]), yt: log ? AP.STEPS.slice(1) : [0, 0.25, 0.5, 0.75].map((q) => [q * top, AP.thousands(Math.round((q * top) / 100) * 100)]) }); if (!g) return;
    g.text('frequency of the wave', (g.l + g.W - g.r) / 2, g.H - 4, '--muted', { align: 'center' }); g.text('steps to learn it', g.l + 4, g.t + 12, '--muted');
    if (isFinite(f.p)) g.line(Array.from({ length: 81 }, (_, i) => { const k = f.ks[0] * Math.pow(f.ks[f.ks.length - 1] / f.ks[0], i / 80); return [k, f.C * Math.pow(k, f.p)]; }), '--fast', 2);
    d.k.forEach((k, i) => { if (t[i] !== null) g.dot(g.X(k), g.Y(t[i]), 3.5, '--net', !f.ks.includes(k)); });
    AP.$('ro-law').innerHTML = `T(k) = ${f.C < 10 ? f.C.toFixed(1) : AP.thousands(f.C)} · k<sup>${f.p.toFixed(2)}</sup> · twice the frequency means <b>${Math.pow(2, f.p).toFixed(1)}</b> times longer · fitted on waves ${f.ks[0]} to ${f.ks[f.ks.length - 1]}`;
  });
  AP.slider('s-law', (i) => Math.round(100 * +T[i]) + '%', fig.invalidate);
  AP.choice(AP.$('o-law'), which, (v) => { which = v; fig.invalidate(); }); AP.choice(AP.$('o-axes'), 'log', (v) => { log = v === 'log'; fig.invalidate(); });
});
