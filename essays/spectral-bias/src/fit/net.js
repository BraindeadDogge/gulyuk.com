(function (AP) {
  // The network of the experiments, small enough to train while you watch: fully connected, one number in, one out,
  // full-batch mean squared error, PyTorch's default start (every weight and bias uniform on ±1/√(inputs of the layer)).
  // Matrices are flat Float32Arrays; W[l][i * nout + o] joins input i to unit o. Rows are samples.
  const N = 128;
  const X = Float32Array.from({ length: N }, (_, i) => -Math.PI + (2 * Math.PI * i) / N);

  function create(sizes, act, seed) {
    const rand = AP.rng(seed), W = [], b = [];
    for (let l = 0; l + 1 < sizes.length; l++) {
      const s = 1 / Math.sqrt(sizes[l]), u = () => s * (2 * rand() - 1);
      W.push(Float32Array.from({ length: sizes[l] * sizes[l + 1] }, u)); b.push(Float32Array.from({ length: sizes[l + 1] }, u));
    }
    const like = (a) => a.map((v) => new Float32Array(v.length));
    return { sizes, act, W, b, gW: like(W), gb: like(b), mW: like(W), vW: like(W), mb: like(b), vb: like(b), t: 0 };
  }

  // Outputs for n samples; keeps every layer's input, which the backward pass needs.
  function forward(net, input, n) {
    const L = net.W.length, H = [input];
    for (let l = 0; l < L; l++) {
      const p = net.sizes[l], q = net.sizes[l + 1], h = H[l], W = net.W[l], b = net.b[l], out = new Float32Array(n * q);
      for (let r = 0; r < n; r++) {
        const row = r * q;
        for (let o = 0; o < q; o++) out[row + o] = b[o];
        for (let i = 0; i < p; i++) {
          const v = h[r * p + i], w = i * q;
          if (v !== 0) for (let o = 0; o < q; o++) out[row + o] += v * W[w + o];
        }
        if (l < L - 1) {
          if (net.act === 'tanh') for (let o = 0; o < q; o++) out[row + o] = Math.tanh(out[row + o]);
          else for (let o = 0; o < q; o++) if (out[row + o] < 0) out[row + o] = 0;
        }
      }
      H.push(out);
    }
    return H;
  }

  // Gradients of Σ delta[r]·output[r] with respect to every weight, into net.gW and net.gb.
  function backward(net, H, delta, n) {
    let d = delta;
    for (let l = net.W.length - 1; l >= 0; l--) {
      const p = net.sizes[l], q = net.sizes[l + 1], h = H[l], W = net.W[l], gW = net.gW[l].fill(0), gb = net.gb[l].fill(0), prev = l ? new Float32Array(n * p) : null;
      for (let r = 0; r < n; r++) {
        const row = r * q;
        for (let o = 0; o < q; o++) gb[o] += d[row + o];
        for (let i = 0; i < p; i++) {
          const v = h[r * p + i], w = i * q;
          if (v === 0 && net.act !== 'tanh') continue; // a ReLU that is off passes nothing, in either direction
          let s = 0;
          for (let o = 0; o < q; o++) { const e = d[row + o]; gW[w + o] += v * e; s += W[w + o] * e; }
          if (prev) prev[r * p + i] = net.act === 'tanh' ? s * (1 - v * v) : s;
        }
      }
      d = prev;
    }
  }

  function update(net, rule, lr) {
    net.t++;
    const c1 = 1 - Math.pow(0.9, net.t), c2 = 1 - Math.pow(0.999, net.t);
    const go = (p, g, m, v) => {
      if (rule === 'gd') { for (let i = 0; i < p.length; i++) p[i] -= lr * g[i]; return; }
      for (let i = 0; i < p.length; i++) {
        m[i] = 0.9 * m[i] + 0.1 * g[i]; v[i] = 0.999 * v[i] + 0.001 * g[i] * g[i];
        p[i] -= (lr * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + 1e-8);
      }
    };
    for (let l = 0; l < net.W.length; l++) { go(net.W[l], net.gW[l], net.mW[l], net.vW[l]); go(net.b[l], net.gb[l], net.mb[l], net.vb[l]); }
  }

  // One step towards y on the n rows of `input`. Returns the outputs before the step.
  function step(net, input, y, n, rule, lr) {
    const H = forward(net, input, n), out = H[H.length - 1], d = new Float32Array(n);
    for (let r = 0; r < n; r++) d[r] = (2 * (out[r] - y[r])) / n;
    backward(net, H, d, n); update(net, rule, lr);
    return out;
  }

  // The number x itself (sigma 0), or sines and cosines of it at `m` random frequencies around sigma.
  function features(sigma, m, seed, xs = X) {
    if (!sigma) return { dim: 1, rows: Float32Array.from(xs) };
    const rand = AP.rng(seed), B = Array.from({ length: m }, () => sigma * AP.gauss(rand)), rows = new Float32Array(xs.length * 2 * m);
    xs.forEach((x, r) => B.forEach((b, j) => { rows[r * 2 * m + j] = Math.sin(b * x); rows[r * 2 * m + m + j] = Math.cos(b * x); }));
    return { dim: 2 * m, rows };
  }

  // Fourier coefficient k over one full period, scaled so that a·sin(kx) gives length a. The position counts: [sine part, cosine part].
  function coef(y, k) {
    const n = y.length; let s = 0, c = 0;
    for (let i = 0; i < n; i++) { const a = -Math.PI * k + (2 * Math.PI * k * i) / n; s += y[i] * Math.sin(a); c += y[i] * Math.cos(a); }
    return [(2 * s) / n, (2 * c) / n];
  }
  // Swing k obeys s'' + k²s = (k/π)·y and starts at rest. lean(j) is where it is after j points, reach(j) how far it swings;
  // after the whole period the reach is size(y, k).
  const swing = (y, k) => {
    const N = y.length, C = [0], S = [0]; for (let j = 0; j < N; j++) { const a = (2 * Math.PI * k * j) / N; C.push(C[j] + (2 * y[j] * Math.cos(a)) / N); S.push(S[j] + (2 * y[j] * Math.sin(a)) / N); }
    return { lean: (j) => { const a = (2 * Math.PI * k * j) / N; return Math.sin(a) * C[j] - Math.cos(a) * S[j]; }, reach: (j) => Math.hypot(C[j], S[j]) };
  };
  const size = (y, k) => Math.hypot(...coef(y, k));
  // How far wave k of the curve is from wave k of the target, as a share of its height there. Under 0.1 it counts as learned.
  const off = (y, target, k) => { const a = coef(y, k), b = coef(target, k); return Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.hypot(b[0], b[1]); };

  // The size of all the waves from lo to hi together. Wave 0 is the average height.
  const band = (y, lo, hi) => { let s = 0; for (let k = lo; k <= hi; k++) s += size(y, k) ** 2; return Math.sqrt(s); };

  AP.net = { N, X, create, forward, backward, update, step, features, coef, size, swing, off, band };
})(globalThis.AP = globalThis.AP || {});
