// A network that trains in the page.
AP.chapters.push(function () {
  const T = AP.net, cv = AP.$('c-lab'), ce = AP.$('c-lab2'), N = T.N, CAP = 20000;
  const S = { target: 'two', input: 'x', rule: 'adam', act: 'relu', width: '64' }, k = () => +AP.$('s-labk').value, a = () => +AP.$('s-laba').value;
  let seed = 1, net, y, f, t, log, done, parts, run = false, raf = 0, runs = 0;
  const own = new Float32Array(N), C = AP.D.city, city = Float32Array.from({ length: N }, (_, i) => 2.4 * (C.y[4 * i] - C.mean)), two = () => S.target === 'two';
  // The two parts we follow: two single waves, or everything slow and everything fast in another curve. [name, first wave, last wave, size]
  const split = () => (two() ? [['big wave', 1, 1], ['fast wave', k(), k()]] : [['slow part', 0, 3], ['fast part', 8, 63]]).map((p) => [...p, T.band(y, p[1], p[2])]);
  const there = (j) => parts[j][3] > 0.03, over = () => parts.every((_, j) => !there(j) || done[j] !== null);
  const out = () => T.forward(net, f.rows, N)[4];
  const note = (o) => { const d = o.map((v, i) => v - y[i]); const e = parts.map(([, lo, hi, all], j) => (there(j) ? T.band(d, lo, hi) / all : 0)); log.push([t, ...e]); e.forEach((v, j) => { if (there(j) && v < 0.1 && done[j] === null) done[j] = t; }); };
  const setup = () => {
    stop(); f = T.features(S.input === 'x' ? 0 : 10, 32, seed + 100); net = T.create([f.dim, +S.width, +S.width, +S.width, 1], S.act, seed);
    y = two() ? Float32Array.from(T.X, (x) => Math.sin(x) + a() * Math.sin(k() * x)) : S.target === 'city' ? city : own; parts = split(); AP.$('b-lab').disabled = !there(0) && !there(1); t = 0; log = []; done = [null, null]; note(out()); draw();
  };
  const fig = AP.figure(cv, () => {
    const g = AP.stage(cv, { x: [0, N - 1], y: [-2.1, 2.1] }); if (!g || !net) return;
    g.line(AP.rows(y), '--ink', 1.25); g.line(AP.rows(out()), '--net', 3.5); if (AP.$('b-lab').disabled) g.text('draw here, from edge to edge', g.W / 2, g.Y(1.2), '--muted', { align: 'center' });
  });
  const err = AP.figure(ce, () => {
    const g = AP.chart(ce, { x: [10, CAP], logx: true, y: [0, 1.15], pad: [44, 12, 8, 24], xt: AP.STEPS.slice(1, 5), yt: [[0, '0'], [0.5, '50%'], [1, '100%']] }); if (!g || !log) return;
    g.rule(g.l, g.Y(0.1), g.W - g.r, g.Y(0.1), '--ink', 1.25, [4, 4]); g.text('10%: learned', g.W - g.r, g.Y(0.1) - 6, '--ink', { align: 'right' });
    [['--net', 1], ['--fast', 2]].forEach(([c, j]) => { if (!there(j - 1)) return; const pts = log.map((r) => [Math.max(10, r[0]), Math.min(1.15, r[j])]); g.line(pts, c, 2.5); const [x, v] = pts[pts.length - 1]; g.dot(g.X(x), Math.max(g.t, g.Y(v)), 4, c); });
  });
  const draw = () => {
    fig.invalidate(); err.invalidate(); const now = log[log.length - 1];
    if (AP.$('b-lab').disabled) { AP.$('ro-lab').textContent = 'Draw a line with the mouse or a finger. Give it some hills and some teeth.'; return; }
    AP.$('ro-lab').innerHTML = `step <b>${AP.thousands(t)}</b> · ` + parts.map(([name], j) => name + (!there(j) ? ': none in this curve' : done[j] === null ? ' off by <b>' + AP.percent(now[j + 1]) + '</b>' : ' learned at <b>' + AP.thousands(done[j]) + '</b>')).join(' · ') + `${done[0] && done[1] ? ' · <b>' + AP.times(done[1] / done[0]) + '</b> times ' + 'the wait' : ''}`;
  };
  const row = () => { // the reader's own table of results
    const tr = document.createElement('tr'), cells = [++runs, two() ? `wave 1 and wave ${k()}, height ${a()}` : S.target === 'city' ? 'city skyline' : 'my line', `${S.width} neurons, ${S.act}, ${S.rule === 'adam' ? 'Adam' : 'plain'}, ${S.input === 'x' ? 'bare x' : 'ready-made waves'}`, ...done.map((v, j) => (!there(j) ? 'not there' : v === null ? 'not by ' + AP.thousands(t) : AP.thousands(v)))];
    cells.forEach((v, i) => { const c = document.createElement(i ? 'td' : 'th'); if (!i) c.scope = 'row'; c.textContent = v; tr.append(c); }); AP.$('t-lab').hidden = false; AP.$('t-lab').querySelector('tbody').prepend(tr);
  };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; run = false; AP.running(AP.$('b-lab'), false, 'Train'); };
  const frame = () => {
    if (!fig.visible && !err.visible) { raf = requestAnimationFrame(frame); return; } // training waits while its plots are off screen
    const until = performance.now() + 11; // the rest of the frame is for the page
    do { T.step(net, f.rows, y, N, S.rule, S.rule === 'adam' ? 0.001 : 0.1); t++; if (t % 10 === 0) note(out()); } while (performance.now() < until && t < CAP && !over());
    if (t % 10) log.push([t, ...log[log.length - 1].slice(1)]);
    if (!isFinite(log[log.length - 1][1])) { stop(); AP.$('ro-lab').textContent = 'This network fell apart: the numbers grew without limit. Try another start.'; return; }
    draw(); if (over() || t >= CAP) { stop(); row(); return; } raf = requestAnimationFrame(frame);
  };
  AP.$('b-lab').addEventListener('click', () => { if (run) { stop(); return; } if (over() || t >= CAP) { seed++; setup(); } run = true; AP.running(AP.$('b-lab'), true, 'Pause'); raf = requestAnimationFrame(frame); });
  AP.$('b-labnew').addEventListener('click', () => { seed++; setup(); });
  AP.slider('s-labk', (v) => v + ' waves', () => setup()); AP.slider('s-laba', (v) => v.toFixed(1), () => setup());
  const pen = AP.pen(cv, own, 2.1, (end) => { if (end) setup(); else fig.invalidate(); }), mine = (fn) => (e) => { if (S.target === 'own') fn(e); };
  cv.addEventListener('pointerdown', mine((e) => { stop(); pen.down(e); })); cv.addEventListener('pointermove', mine(pen.move)); for (const q of ['pointerup', 'pointercancel']) cv.addEventListener(q, mine(pen.end));
  AP.choice(AP.$('o-labtarget'), S.target, (v) => { S.target = v; own.fill(0); AP.$('k-lab').hidden = v !== 'two'; cv.classList.toggle('pen', v === 'own'); setup(); });
  for (const q of ['input', 'rule', 'act', 'width']) AP.choice(AP.$('o-lab' + q), S[q], (v) => { S[q] = v; setup(); });
  AP.defer(stop); setup();
});
