// Chapter 16: a network that trains in the page.
AP.chapters.push(function () {
  const T = AP.net, cv = AP.$('c-lab'), ce = AP.$('c-lab2'), N = T.N, CAP = 20000;
  const S = { input: 'x', rule: 'adam', act: 'relu', width: '64' }, k = () => +AP.$('s-labk').value, a = () => +AP.$('s-laba').value;
  let seed = 1, net, y, f, t, log, done, run = false, raf = 0, runs = 0;
  const out = () => T.forward(net, f.rows, N)[4];
  const note = (o) => { const e = [T.off(o, y, 1), T.off(o, y, k())]; log.push([t, ...e]); e.forEach((v, j) => { if (v < 0.1 && done[j] === null) done[j] = t; }); return e; };
  const setup = () => {
    stop(); f = T.features(S.input === 'x' ? 0 : 10, 32, seed + 100); net = T.create([f.dim, +S.width, +S.width, +S.width, 1], S.act, seed);
    y = Float32Array.from(T.X, (x) => Math.sin(x) + a() * Math.sin(k() * x)); t = 0; log = []; done = [null, null]; note(out()); draw();
  };
  const fig = AP.figure(cv, () => {
    const g = AP.stage(cv, { x: [0, N - 1], y: [-2.1, 2.1] }); if (!g || !net) return;
    g.line(AP.rows(y), '--ink', 1.25); g.line(AP.rows(out()), '--net', 3.5);
  });
  const err = AP.figure(ce, () => {
    const g = AP.chart(ce, { x: [10, CAP], logx: true, y: [0, 1.15], pad: [44, 12, 8, 24], xt: AP.STEPS.slice(1, 5), yt: [[0, '0'], [0.5, '50%'], [1, '100%']] }); if (!g || !log) return;
    g.rule(g.l, g.Y(0.1), g.W - g.r, g.Y(0.1), '--ink', 1.25, [4, 4]); g.text('10%: learned', g.W - g.r, g.Y(0.1) - 6, '--ink', { align: 'right' });
    [['--net', 1], ['--fast', 2]].forEach(([c, j]) => { const pts = log.map((r) => [Math.max(10, r[0]), Math.min(1.15, r[j])]); g.line(pts, c, 2.5); const [x, v] = pts[pts.length - 1]; g.dot(g.X(x), Math.max(g.t, g.Y(v)), 4, c); });
  });
  const draw = () => {
    fig.invalidate(); err.invalidate(); const [, u, v] = log[log.length - 1];
    AP.$('ro-lab').innerHTML = `step <b>${AP.thousands(t)}</b> · big wave ${done[0] === null ? 'off by <b>' + AP.percent(u) + '</b>' : 'learned at <b>' + AP.thousands(done[0]) + '</b>'} · fast wave ${done[1] === null ? 'off by <b>' + AP.percent(v) + '</b>' : 'learned at <b>' + AP.thousands(done[1]) + '</b>'}${done[0] && done[1] ? ' · <b>' + AP.times(done[1] / done[0]) + '</b> times ' + 'the wait' : ''}`;
  };
  const row = () => { // the reader's own table of results
    const tr = document.createElement('tr'), cells = [++runs, `wave ${k()}, height ${a()}`, `${S.width} neurons, ${S.act}, ${S.rule === 'adam' ? 'Adam' : 'plain'}, ${S.input === 'x' ? 'bare x' : 'ready-made waves'}`, ...done.map((v) => (v === null ? 'not by ' + AP.thousands(t) : AP.thousands(v)))];
    cells.forEach((v, i) => { const c = document.createElement(i ? 'td' : 'th'); if (!i) c.scope = 'row'; c.textContent = v; tr.append(c); }); AP.$('t-lab').hidden = false; AP.$('t-lab').querySelector('tbody').prepend(tr);
  };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; run = false; AP.$('b-lab').textContent = 'Train'; };
  const frame = () => {
    const until = performance.now() + 11; // the rest of the frame is for the page
    do { T.step(net, f.rows, y, N, S.rule, S.rule === 'adam' ? 0.001 : 0.1); t++; if (t % 10 === 0) note(out()); } while (performance.now() < until && t < CAP && !(done[0] && done[1]));
    if (t % 10) log.push([t, ...log[log.length - 1].slice(1)]);
    if (!isFinite(log[log.length - 1][1])) { stop(); AP.$('ro-lab').textContent = 'This network fell apart: the numbers grew without limit. Try another start.'; return; }
    draw(); if ((done[0] && done[1]) || t >= CAP) { stop(); row(); return; } raf = requestAnimationFrame(frame);
  };
  AP.$('b-lab').addEventListener('click', () => { if (run) { stop(); return; } if ((done[0] && done[1]) || t >= CAP) { seed++; setup(); } run = true; AP.$('b-lab').textContent = 'Pause'; raf = requestAnimationFrame(frame); });
  AP.$('b-labnew').addEventListener('click', () => { seed++; setup(); });
  AP.slider('s-labk', (v) => v + ' waves', () => setup()); AP.slider('s-laba', (v) => v.toFixed(1), () => setup());
  for (const q of ['input', 'rule', 'act', 'width']) AP.choice(AP.$('o-lab' + q), S[q], (v) => { S[q] = v; setup(); });
  AP.defer(stop); setup();
});
