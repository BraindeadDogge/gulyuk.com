// Chapter 11: every network at once.
AP.chapters.push(function () {
  const W = AP.D.wall, N = W.k.length, cv = AP.$('c-wall'), step = () => Math.round(Math.pow(10, +AP.$('s-wall').value)); const odd = (i) => W.ready[i] || W.kinds[W.kind[i]].includes('SIREN'); let ready = false, pick = -1, geo = null;
  const NAME = [['e15_', 'one wave for each network, experiment 15'], ['e2_', 'one wave for each network, experiment 2'], ['e13_', 'step sizes, experiment 13'], ['e14_', 'depth, experiment 14'], ['e9_', 'width, experiment 9'], ['e1_', 'big wave and ripple, experiment 1'], ['e16_', 'ripple height, experiment 16'], ['e22_', 'size, experiment 22'], ['e10_', 'random start, experiment 10'], ['e11_', 'shape of a neuron, experiment 11'], ['e4a_', 'ready-made waves, experiment 4'], ['e6', 'the chord, experiment 6']];
  const about = (kind) => (NAME.find(([p]) => kind.startsWith(p)) || ['', kind])[1];
  const lit = (i) => W.t[i] > 0 && W.t[i] <= step();
  const fig = AP.figure(cv, () => {
    const g = AP.chart(cv, { pad: [0, 0, 0, 0] }); if (!g) return;
    const H = g.H - 22; let s = Math.sqrt((g.W * H) / N); while (Math.ceil(N / Math.floor(H / s)) * s > g.W) s -= 0.05; // the largest squares that fit
    const per = Math.floor(H / s); geo = { s, per };
    for (let i = 0; i < N; i++) { const x = Math.floor(i / per) * s, y = (i % per) * s; g.c.globalAlpha = ready && !odd(i) ? 0.18 : 1; g.bar(x + 0.5, y + 0.5, s - 1.5, s - 1.5, lit(i) ? AP.hue(Math.log(W.k[i]) / Math.log(32)) : '--line'); if (i === pick) { g.c.strokeStyle = AP.css('--ink'); g.c.lineWidth = 2; g.c.strokeRect(x, y, s - 0.5, s - 0.5); } }
    g.c.globalAlpha = 1; let last = -99; for (const k of [1, 2, 4, 8, 12, 16, 20, 32]) { const i = W.k.indexOf(k); if (i < 0) continue; const x = Math.floor(i / per) * s; if (x - last > (k === 1 ? 0 : 30)) { g.text((k === 1 ? 'wave ' : '') + k, x, g.H - 4, '--muted'); last = x + (k === 1 ? 26 : 0); } }
    let n = 0; for (let i = 0; i < N; i++) n += lit(i);
    AP.$('ro-wall').innerHTML = pick >= 0 ? `asked for wave <b>${W.k[pick]}</b> · ${W.t[pick] ? 'learned at step <b>' + AP.thousands(W.t[pick]) + '</b>' : '<b>never</b> learned it'} · ${about(W.kinds[W.kind[pick]])}${W.ready[pick] ? ' · with ready-made waves' : odd(pick) ? ' · with sine neurons' : ''}` : `<b>${AP.thousands(n)}</b> of ${AP.thousands(N)} networks have passed`;
  });
  AP.slider('s-wall', () => AP.thousands(step()), () => { pick = -1; fig.invalidate(); }); AP.play(AP.$('b-wall'), 's-wall', { ms: 11000 });
  AP.$('b-ready').addEventListener('click', (e) => { ready = !ready; e.currentTarget.setAttribute('aria-pressed', String(ready)); fig.invalidate(); });
  const at = (e) => { const r = cv.getBoundingClientRect(), i = Math.floor((e.clientX - r.left) / geo.s) * geo.per + Math.floor((e.clientY - r.top) / geo.s); pick = e.clientY - r.top < geo.per * geo.s && i < N ? i : -1; fig.invalidate(); };
  cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') at(e); }); cv.addEventListener('click', at); cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { pick = -1; fig.invalidate(); } });
});
