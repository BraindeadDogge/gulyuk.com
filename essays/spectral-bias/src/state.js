(function (AP) {
  // The figures of this essay have their own data, so the shared figure code gets an empty shared state.
  AP.idea = 'spectral-bias';
  AP.onState = () => {}; AP.clearStateListeners = () => {}; AP.dataKey = () => ''; AP.score = () => null; AP.S = { notice: {} };
  const D = AP.D;
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  // Recorded curves: row i is the curve at step steps[i].
  AP.track = (t) => {
    const q = new Int16Array(bytes(t.q).buffer), n = t.n;
    const row = (i) => Float32Array.from(q.subarray(i * n, (i + 1) * n), (v) => v / 1e4);
    return { steps: t.steps, n, row, last: t.steps.length - 1 };
  };
  AP.thousands = (v) => Math.round(v).toLocaleString('en-US');
  AP.times = (v) => (v >= 10 ? AP.thousands(v) : String(Math.round(v * 10) / 10));
  AP.percent = (v) => (v >= 0.0995 ? Math.round(100 * v) + '%' : v >= 0.00995 ? (100 * v).toFixed(1) + '%' : (100 * v).toFixed(2) + '%');
  AP.median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  AP.xs = Float32Array.from({ length: 256 }, (_, i) => -Math.PI + (2 * Math.PI * i) / 256);
  AP.target = (x) => Math.sin(x) + 0.3 * Math.sin(20 * x);

  // T(k) = C·k^p by least squares on the logarithms, one point per network. As in e15_powerlaw.py: k = 1 is left out,
  // and a frequency counts only if every network learned it.
  AP.powerlaw = (k, t) => {
    const all = [...new Set(k)].filter((q) => q > 1 && k.every((v, i) => v !== q || t[i] !== null));
    const pts = k.map((v, i) => [v, t[i]]).filter(([v]) => all.includes(v)).map(([v, s]) => [Math.log(v), Math.log(s)]);
    const n = pts.length, mx = pts.reduce((s, q) => s + q[0], 0) / n, my = pts.reduce((s, q) => s + q[1], 0) / n;
    const p = pts.reduce((s, q) => s + (q[0] - mx) * (q[1] - my), 0) / pts.reduce((s, q) => s + (q[0] - mx) ** 2, 0);
    return { p, C: Math.exp(my - p * mx), ks: all };
  };

  // The best curve made of straight pieces with n bends, evenly spaced: least squares on the 256 points of the target.
  AP.bends = (y, n) => {
    const m = n + 2, h = 255 / (n + 1), a = new Float64Array(m), b = new Float64Array(m), r = new Float64Array(m); // diagonal, off-diagonal, right side
    for (let i = 0; i < 256; i++) { const j = Math.min(n, Math.floor(i / h)), u = i / h - j; a[j] += (1 - u) ** 2; a[j + 1] += u * u; b[j] += u * (1 - u); r[j] += (1 - u) * y[i]; r[j + 1] += u * y[i]; }
    for (let j = 1; j < m; j++) { a[j - 1] += 1e-9; const w = b[j - 1] / a[j - 1]; a[j] -= w * b[j - 1]; r[j] -= w * r[j - 1]; }
    const c = new Float64Array(m); for (let j = m - 1; j >= 0; j--) c[j] = (r[j] - (j < m - 1 ? b[j] * c[j + 1] : 0)) / (a[j] + 1e-9);
    return { knots: c, at: (i) => { const j = Math.min(n, Math.floor(i / h)), u = i / h - j; return c[j] * (1 - u) + c[j + 1] * u; } };
  };
})(globalThis.AP = globalThis.AP || {});
