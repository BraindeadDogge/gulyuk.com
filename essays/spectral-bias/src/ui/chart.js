(function (AP) {
  // One drawing helper for every figure here: axes (plain or logarithmic) and marks named by their meaning.
  const MONO = '"Commit Mono",ui-monospace,monospace', UI = '"Familjen Grotesk Variable",system-ui,sans-serif';
  AP.chart = (cv, o) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return null;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const [l, r, t, b] = o.pad || [8, 8, 8, 22], css = AP.css;
    const scale = (d, log, a, z) => { const f = log ? Math.log : (v) => v, u = f(d[0]), v = f(d[1]); return (x) => a + ((f(x) - u) / (v - u)) * (z - a); };
    const X = scale(o.x || [0, 1], o.logx, l, W - r), Y = scale(o.y || [0, 1], o.logy, H - b, t);
    c.lineJoin = c.lineCap = 'round';
    const g = { c, W, H, X, Y, l, r, t, b, small: W < 520 };
    const [x0, x1] = o.x || [0, 1]; // back from pixels to values, for dragging on the plot
    g.at = (px) => { const u = Math.max(0, Math.min(1, (px - l) / (W - l - r))); return o.logx ? x0 * Math.pow(x1 / x0, u) : x0 + (x1 - x0) * u; };
    cv._g = g;
    const col = (k) => (k.startsWith('--') ? css(k) : k);
    g.line = (pts, k, w = 2.5, dash) => {
      c.strokeStyle = col(k); c.lineWidth = w; c.setLineDash(dash || []); c.beginPath(); let pen = false;
      for (const [x, y] of pts) { if (y === null || !isFinite(y)) { pen = false; continue; } const py = Math.max(-H, Math.min(2 * H, Y(y))); if (pen) c.lineTo(X(x), py); else c.moveTo(X(x), py); pen = true; }
      c.stroke(); c.setLineDash([]);
    };
    g.fill = (pts, base, k, alpha = 0.25) => { c.globalAlpha = alpha; c.fillStyle = col(k); c.beginPath(); pts.forEach(([x, y]) => c.lineTo(X(x), Y(y))); base.slice().reverse().forEach(([x, y]) => c.lineTo(X(x), Y(y))); c.closePath(); c.fill(); c.globalAlpha = 1; };
    g.rule = (x0, y0, x1, y1, k = '--line', w = 1, dash) => { c.strokeStyle = col(k); c.lineWidth = w; c.setLineDash(dash || []); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.setLineDash([]); };
    g.dot = (px, py, r2, k, hollow) => { c.beginPath(); c.arc(px, py, r2, 0, 6.2832); if (hollow) { c.fillStyle = col('--bg'); c.fill(); c.strokeStyle = col(k); c.lineWidth = 1.5; c.stroke(); } else { c.fillStyle = col(k); c.fill(); } };
    g.bar = (px, py, w, h, k) => { c.fillStyle = col(k); c.fillRect(px, py, w, h); };
    // Labels sit on a patch of the page colour, so a line behind them does not cross the letters.
    g.text = (s, px, py, k = '--muted', o2 = {}) => {
      c.font = (o2.bold ? '600 ' : '') + (o2.size || 12) + 'px ' + (o2.ui ? UI : MONO); c.textAlign = o2.align || 'left'; c.textBaseline = 'alphabetic';
      const w = c.measureText(s).width, dx = c.textAlign === 'right' ? w : c.textAlign === 'center' ? w / 2 : 0;
      px = Math.max(dx + 1, Math.min(W - (w - dx) - 1, px));
      if (!o2.bare) { c.fillStyle = col('--bg'); c.fillRect(px - dx - 3, py - (o2.size || 12) + 1, w + 6, (o2.size || 12) + 3); }
      c.fillStyle = col(k); c.fillText(s, px, py);
    };
    let end = -1; // on a narrow screen a label that would run into the one before it is left out
    (o.xt || []).forEach(([v, s]) => { g.rule(X(v), t, X(v), H - b); if (!s) return; c.font = '12px ' + MONO; const w = c.measureText(s).width, at = Math.min(W - w / 2 - 1, X(v)); if (at - w / 2 < end + 6) return; end = at + w / 2; g.text(s, at, H - b + 16, '--muted', { align: 'center' }); });
    (o.yt || []).forEach(([v, s]) => { g.rule(l, Y(v), W - r, Y(v)); if (s) g.text(s, l - 6, Y(v) + 4, '--muted', { align: 'right' }); });
    return g;
  };
  // From slow (0) to fast (1): the colour of the network, violet, the accent.
  const rgb = (k) => AP.css(k).replace('#', '').match(/../g).map((h) => parseInt(h, 16));
  AP.hue = (u) => { u = Math.max(0, Math.min(1, u)); const [a, b, q] = u < 0.5 ? [rgb('--net'), rgb('--mid'), 2 * u] : [rgb('--mid'), rgb('--fast'), 2 * u - 1]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * q)).join(',')})`; };
  // The usual stage: one period, heights from -1.5 to 1.5, no numbers.
  AP.stage = (cv, o = {}) => { const g = AP.chart(cv, Object.assign({ x: [0, 255], y: [-1.5, 1.5], pad: [4, 4, 6, 6] }, o)); if (g) g.rule(g.l, g.Y(0), g.W - g.r, g.Y(0)); return g; };
  AP.rows = (y) => Array.from(y, (v, i) => [i, v]);
  AP.STEPS = [[1, '1'], [10, '10'], [100, '100'], [1000, '1,000'], [10000, '10,000'], [100000, '100,000']];

  // A start button and its state. It keeps its width, so its neighbours stay in place, and the numbers that run while
  // it plays are not read out one by one.
  AP.running = (button, on, label) => {
    if (on) button.style.minWidth = button.offsetWidth + 'px';
    button.textContent = label; button.classList.toggle('on', on);
    const ro = button.closest('.figure').querySelector('.readout'); if (ro) ro.setAttribute('aria-live', on ? 'off' : 'polite');
  };

  // Dragging on a plot. fn(px, first) gets the place under the pointer in the canvas's own pixels. A finger that moves up
  // or down scrolls the page and changes nothing. Every plot that uses this also has a slider, for the keyboard.
  AP.drag = (cv, fn) => {
    let from = null, on = false;
    const go = (e) => { fn(e.clientX - cv.getBoundingClientRect().left, !on); on = true; };
    cv.classList.add('drag');
    cv.addEventListener('pointerdown', (e) => { if (e.button) return; cv.setPointerCapture(e.pointerId); from = e.clientX; on = false; if (e.pointerType === 'mouse') go(e); });
    cv.addEventListener('pointermove', (e) => { if (from !== null && (on || Math.abs(e.clientX - from) > 6)) go(e); });
    cv.addEventListener('pointerup', (e) => { if (from !== null && !on) go(e); from = null; });
    cv.addEventListener('pointercancel', () => { from = null; });
  };
  AP.nearest = (list, v) => list.reduce((b, s, i) => (Math.abs(Math.log((s + 1) / (v + 1))) < Math.abs(Math.log((list[b] + 1) / (v + 1))) ? i : b), 0);

  // Drawing a line with the pointer into `y`, heights from -top to top. fn(done) after every change and at the end of a line.
  AP.pen = (cv, y, top, fn) => {
    let last = null;
    const n = y.length - 1;
    const put = (e) => {
      const r = cv.getBoundingClientRect(), g = cv._g, x = Math.round(((e.clientX - r.left - g.l) / (g.W - g.l - g.r)) * n), v = top - ((e.clientY - r.top - g.t) / (g.H - g.t - g.b)) * 2 * top;
      const [a, w] = last || [x, v], m = Math.max(1, Math.abs(x - a));
      for (let j = 0; j <= m; j++) { const i = Math.round(a + ((x - a) * j) / m); if (i >= 0 && i <= n) y[i] = Math.max(-top, Math.min(top, w + ((v - w) * j) / m)); }
      last = [x, v]; fn(false);
    };
    const end = () => { if (last) { last = null; fn(true); } };
    return { down: (e) => { last = null; cv.setPointerCapture(e.pointerId); put(e); }, move: (e) => { if (last) put(e); }, end };
  };

  // Moves a slider from where it is to its end, at a steady pace. The button that starts it also stops it.
  // With o.stop (a sound that must fall silent when the reader interrupts) it also runs under reduced motion: the picture follows the sound.
  AP.play = (button, slider, o) => {
    const el = AP.$(slider), label = button.textContent; let raf = 0, t0 = 0, from = 0;
    const stop = () => { cancelAnimationFrame(raf); raf = 0; AP.running(button, false, label); };
    const halt = () => { if (raf && o.stop) o.stop(); stop(); };
    const set = (v) => { el.value = v; AP.syncSlider(slider); };
    const frame = (t) => {
      if (!t0) t0 = t;
      const u = Math.min(1, (t - t0) / (o.ms * (1 - (from - +el.min) / (+el.max - +el.min) || 1)));
      set(from + (+el.max - from) * u);
      if (u < 1) raf = requestAnimationFrame(frame); else { stop(); if (o.end) o.end(); }
    };
    button.addEventListener('click', () => {
      if (raf) { halt(); return; }
      if (o.start) o.start();
      if (!o.stop && matchMedia('(prefers-reduced-motion: reduce)').matches) { set(el.max); if (o.end) o.end(); return; }
      from = +el.value >= +el.max ? +(o.from ?? el.min) : +el.value; t0 = 0; AP.running(button, true, 'Pause'); raf = requestAnimationFrame(frame);
    });
    for (const t of ['pointerdown', 'keydown']) el.addEventListener(t, halt);
    AP.defer(halt);
    return halt;
  };

  // Sound: made only after a press, quiet, and stopped when the reader leaves.
  let ctx = null;
  AP.tone = (partials, seconds, late) => {
    try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch (e) { return () => {}; }
    const t = ctx.currentTime, out = ctx.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.14, t + 0.05); out.gain.setValueAtTime(0.14, t + seconds - 0.2); out.gain.linearRampToValueAtTime(0, t + seconds); out.connect(ctx.destination);
    const os = partials.map(([hz, gain]) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = hz; if (Array.isArray(gain)) gain.forEach(([s, v]) => a.gain.linearRampToValueAtTime(v, t + s)); else a.gain.value = gain; o.connect(a); a.connect(out); o.start(t); o.stop(t + seconds); return o; });
    const stop = () => os.forEach((o) => { try { o.stop(); } catch (e) { /* already silent */ } });
    AP.defer(stop); return stop;
  };

  // Pictures come as sheets of frames; a figure redraws when its sheet arrives.
  const sheets = {};
  AP.sheet = (name, then) => { let im = sheets[name]; if (!im) { im = sheets[name] = new Image(); im.src = '/spectral-bias/img/' + name + '.webp'; } if (im.complete && im.naturalWidth) return im; im.addEventListener('load', then, { once: true }); return null; };
  AP.frame = (g, name, i, meta, px, py, size, then) => { const im = AP.sheet(name, then); if (im) { g.c.imageSmoothingQuality = 'high'; g.c.drawImage(im, (i % meta.cols) * meta.size, Math.floor(i / meta.cols) * meta.size, meta.size, meta.size, px, py, size, size); } };
})(globalThis.AP = globalThis.AP || {});
