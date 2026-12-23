// Chapter 7: one step of plain descent, computed live by the same network as in the experiments.
AP.chapters.push(function () {
  const T = AP.net, N = 256, cv = AP.$('c-push'); let seed = 1, circle = true, A, L;
  const inputs = (round) => (round ? Float32Array.from({ length: 2 * N }, (_, i) => (i % 2 ? Math.sin(AP.xs[i >> 1]) : Math.cos(AP.xs[i >> 1]))) : Float32Array.from(AP.xs));
  const make = (round) => { const rows = inputs(round), net = T.create([round ? 2 : 1, 128, 128, 128, 1], 'relu', seed); return { net, rows, before: T.forward(net, rows, N)[4] }; };
  // The change of the whole curve when one step is taken towards `ask` (the change we would like), starting from the random network.
  const answer = ({ net, rows, before }, ask) => {
    const copy = Object.assign({}, net, { W: net.W.map((w) => w.slice()), b: net.b.map((w) => w.slice()) });
    T.backward(copy, T.forward(copy, rows, N), ask.map((v) => (-2 * v) / N), N); T.update(copy, 'gd', 0.1);
    return T.forward(copy, rows, N)[4].map((v, i) => v - before[i]);
  };
  const at = () => +AP.$('s-push').value;
  const one = AP.figure(cv, () => {
    const g = AP.chart(cv, { x: [0, 255], y: [-0.15, 1.2], pad: [4, 4, 6, 6] }); if (!g) return;
    const ask = new Float32Array(N); ask[at()] = 1; const d = answer(A, ask), top = Math.max(...d.map(Math.abs)), x = g.X(at());
    g.rule(g.l, g.Y(0), g.W - g.r, g.Y(0)); g.fill(AP.rows(d.map((v) => v / top)), [[0, 0], [255, 0]], '--net', 0.18); g.line(AP.rows(d.map((v) => v / top)), '--net', 3.5);
    g.rule(x, g.Y(0), x, g.Y(1.08), '--fast', 2); g.line([[at() - 3, 1.02], [at(), 1.1], [at() + 3, 1.02]], '--fast', 2); g.dot(x, g.Y(0), 5, '--fast');
    g.text('we push here', x + 16, g.Y(1.08) + 4, '--fast', { bold: true });
    const up = d.filter((v) => v > 0).length / N, half = d.filter((v) => v > top / 2).length / N;
    AP.$('ro-push').innerHTML = `we asked for a change at 1 point of 256 · <b>${AP.percent(up)}</b> of the points moved the same way, <b>${AP.percent(half)}</b> by more than half of the largest move`;
  });
  const cw = AP.$('c-ask'), k = () => +AP.$('s-ask').value, P = AP.D.pull.relu;
  const two = AP.figure(cw, () => {
    const g = AP.stage(cw, { y: [-1.15, 1.15] }); if (!g) return;
    const ask = Float32Array.from(AP.xs, (x) => Math.sin(k() * x)), d = answer(L, ask);
    g.line(AP.rows(ask), '--ink', 1.25); g.line(AP.rows(d), '--net', 3.5); g.text('what we ask for', g.X(4), g.Y(1.02), '--ink'); g.text('what one step gives', g.X(4), g.Y(-1.1), '--net', { bold: true });
    const part = (2 * d.reduce((s, v, i) => s + v * ask[i], 0)) / N;
    AP.$('ro-ask').innerHTML = `wave <b>${k()}</b> · this network got <b>${AP.percent(Math.max(0, part))}</b> of it in one step · average of our 20 networks: <b>${AP.percent(P[k() - 1])}</b>`;
  });
  // The first figure can switch the shape of the input. The second keeps the bare number, as in experiment 8.
  const all = () => { L = make(false); A = circle ? make(true) : L; one.invalidate(); two.invalidate(); };
  all(); AP.slider('s-push', (v) => 'point ' + (v + 1), one.invalidate); AP.slider('s-ask', (v) => 'wave ' + v, two.invalidate);
  AP.drag(cv, (px) => { AP.$('s-push').value = cv._g.at(px); AP.syncSlider('s-push'); });
  AP.choice(AP.$('o-push'), 'circle', (v) => { circle = v === 'circle'; all(); });
  AP.$('b-push').addEventListener('click', () => { seed++; all(); });
});
