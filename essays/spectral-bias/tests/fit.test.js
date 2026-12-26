const test = require('node:test'), assert = require('node:assert/strict');
const AP = require('./helpers').load(), T = AP.net, D = AP.D;

for (const act of ['relu', 'tanh']) test(`the live network's gradient matches finite differences (${act})`, () => {
  const net = T.create([1, 16, 16, 16, 1], act, 3), rows = Float32Array.from(T.X), y = Float32Array.from(T.X, (x) => Math.sin(2 * x));
  const loss = () => { const o = T.forward(net, rows, T.N); return o[o.length - 1].reduce((s, v, i) => s + (v - y[i]) ** 2, 0) / T.N; };
  const h = T.forward(net, rows, T.N), g = Float32Array.from(h[h.length - 1], (v, i) => (2 * (v - y[i])) / T.N);
  const before = net.W.map((w) => w.slice()), bias = net.b.map((w) => w.slice()); T.backward(net, h, g, T.N); T.update(net, 'gd', 1);
  const grad = net.W.map((w, l) => w.map((v, i) => before[l][i] - v)); net.W.forEach((w, l) => { w.set(before[l]); net.b[l].set(bias[l]); });
  for (const l of [0, 1, 3]) {
    const i = grad[l].reduce((b, v, j) => (Math.abs(v) > Math.abs(grad[l][b]) ? j : b), 0), e = 1e-2;
    net.W[l][i] = before[l][i] + e; const up = loss(); net.W[l][i] = before[l][i] - e; const down = loss(); net.W[l][i] = before[l][i];
    const fd = (up - down) / (2 * e); assert.ok(Math.abs(fd - grad[l][i]) < 0.05 * Math.abs(fd) + 1e-3, `layer ${l}: ${fd} against ${grad[l][i]}`);
  }
});

test('the network in the page learns the slow wave first, as the recorded ones do', () => {
  const f = T.features(0, 32, 1, undefined), net = T.create([f.dim, 32, 32, 32, 1], 'relu', 1), y = Float32Array.from(T.X, (x) => Math.sin(x) + 0.3 * Math.sin(6 * x));
  let slow = 0, fast = 0;
  for (let t = 1; t <= 12000 && !(slow && fast); t++) { T.step(net, f.rows, y, T.N, 'adam', 1e-3); if (t % 10) continue; const o = T.forward(net, f.rows, T.N).at(-1); if (!slow && T.off(o, y, 1) < 0.1) slow = t; if (!fast && T.off(o, y, 6) < 0.1) fast = t; }
  assert.ok(slow > 0 && fast > 5 * slow, `slow at ${slow}, fast at ${fast}`);
});

test('the power law fitted in the page gives the slopes of experiment 15', () => {
  const want = { relu_adam: 2.31, tanh_adam: 1.98, relu_gd: 2.84, tanh_gd: 2.95, relu_momentum: 1.93, relu_minibatch: 3.04, relu_gd_circle: 2.54, relu_gd_circle_w1024: 2.71 };
  for (const [k, p] of Object.entries(want)) assert.equal(AP.powerlaw(D.law[k].k, D.law[k].t['0.1']).p.toFixed(2), p.toFixed(2), k);
});

test('straight pieces: more bends fit better, and enough bends draw the ripples', () => {
  const y = Array.from(AP.xs, AP.target), miss = (n) => { const b = AP.bends(y, n); return Math.sqrt(y.reduce((s, v, i) => s + (v - b.at(i)) ** 2, 0) / 256); };
  assert.ok(miss(1) > miss(8) && miss(8) > 0.18 && miss(128) < 0.02, [miss(1), miss(8), miss(128)].join(' '));
});

test('the exam reads the height of a wave', () => {
  const y = Float32Array.from(AP.xs, AP.target);
  assert.ok(Math.abs(T.size(y, 1) - 1) < 1e-4 && Math.abs(T.size(y, 20) - 0.3) < 1e-4 && T.size(y, 7) < 1e-4);
});

test('the lab splits any curve into a slow and a fast part, and the network finds the slow part first', () => {
  const y = Float32Array.from(T.X, (x) => 0.5 + Math.sin(2 * x) + 0.4 * Math.sin(10 * x));
  assert.ok(Math.abs(T.band(y, 0, 3) - Math.hypot(1, 1)) < 1e-4 && Math.abs(T.band(y, 8, 63) - 0.4) < 1e-4 && T.band(y, 4, 7) < 1e-4);
  // A drawn-looking line, a hill with square teeth, and the city of chapter 4. After 300 steps the slow part is far ahead.
  const hill = Float32Array.from(T.X, (x, i) => 1.2 * Math.exp(-x * x) + (i % 10 < 5 ? 0.3 : 0)), C = D.city, city = Float32Array.from({ length: T.N }, (_, i) => 2.4 * (C.y[4 * i] - C.mean));
  for (const [name, goal] of [['hill', hill], ['city', city]]) for (const seed of [1, 2, 3]) {
    const net = T.create([1, 64, 64, 64, 1], 'relu', seed), rows = Float32Array.from(T.X);
    for (let t = 0; t < 300; t++) T.step(net, rows, goal, T.N, 'adam', 1e-3);
    const d = T.forward(net, rows, T.N).at(-1).map((v, i) => v - goal[i]), slow = T.band(d, 0, 3) / T.band(goal, 0, 3), fast = T.band(d, 8, 63) / T.band(goal, 8, 63);
    assert.ok(slow < 0.4 && fast > 0.75, `${name} ${seed}: slow part off by ${slow}, fast part by ${fast}`);
  }
});

test('a swing pushed by the curve ends up going as far as its wave is high', () => {
  const y = Float32Array.from(AP.xs, (x) => Math.sin(x) + 0.3 * Math.sin(20 * x + 1));
  for (const [k, v] of [[1, 1], [7, 0], [20, 0.3]]) { const s = T.swing(y, k); assert.ok(Math.abs(s.reach(256) - v) < 1e-4 && Math.abs(s.reach(256) - T.size(y, k)) < 1e-6 && Math.abs(s.lean(256)) <= s.reach(256) + 1e-9, `swing ${k}`); }
});
