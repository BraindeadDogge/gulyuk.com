// Chapter 1: one line, one network, two waves.
AP.chapters.push(function () {
  const R = AP.track(AP.D.race), err = AP.D.race.err, wave = R.steps.indexOf(28), end = R.steps.indexOf(7141), cv = AP.$('c-race'), ce = AP.$('c-race2');
  const target = Array.from({ length: 1021 }, (_, i) => [i / 4, AP.target(-Math.PI + (2 * Math.PI * i) / 1024)]);
  let ran = false;
  const guess = () => Math.pow(10, +AP.$('s-guess').value), now = () => Math.min(R.last, +AP.$('s-race').value);
  const fig = AP.figure(cv, () => {
    const g = AP.stage(cv); if (!g) return;
    g.line(target, '--ink', 1.25); g.line(AP.rows(R.row(now())), '--net', 3.5);
    g.text('target', g.X(196), g.Y(1.42), '--ink'); g.text('network', g.X(70), g.Y(0.3), '--net', { bold: true });
  });
  const errors = AP.figure(ce, () => {
    const i = now(), g = AP.chart(ce, { x: [1, 100000], logx: true, y: [0, 1.15], pad: [44, 12, 8, 24], xt: AP.STEPS, yt: [[0, '0'], [0.5, '50%'], [1, '100%']] }); if (!g) return;
    g.rule(g.l, g.Y(0.1), g.W - g.r, g.Y(0.1), '--ink', 1.25, [4, 4]); g.text('10%: learned', g.W - g.r, g.Y(0.1) - 6, '--ink', { align: 'right' });
    const pts = (j) => R.steps.slice(0, i + 1).map((s, q) => [Math.max(1, s), err[q][j]]);
    g.line(pts(0), '--net', 2.5); g.line(pts(1), '--fast', 2.5);
    if (i > 14) g.text('big wave', g.X(9), g.Y(0.42), '--net', { bold: true, align: 'right' }); g.text('ripples', g.X(5), g.Y(1.06), '--fast', { bold: true });
    const x = g.X(guess()); g.rule(x, g.t, x, g.H - g.b, '--ink', 1.5); g.text('your guess', x, g.Y(0.72), '--ink', { align: 'center' });
  });
  const redraw = () => {
    fig.invalidate(); errors.invalidate(); const i = now(), s = R.steps[i], e = err[i]; if (i >= end) ran = true;
    const q = guess() / 7141;
    AP.$('ro-race').innerHTML = `step <b>${AP.thousands(s)}</b> · big wave off by <b>${AP.percent(e[0])}</b> · ripples off by <b>${AP.percent(e[1])}</b>` + (ran ? ` · the ripples passed at step <b>7,141</b>, ${q > 0.8 && q < 1.25 ? 'close to your guess' : q < 1 ? AP.times(1 / q) + ' times later than you guessed' : AP.times(q) + ' times sooner than you guessed'}` : '');
  };
  AP.slider('s-guess', () => 'step ' + AP.thousands(guess()), redraw); AP.slider('s-race', () => AP.thousands(R.steps[now()]), redraw); redraw();
  const halt = AP.play(AP.$('b-race'), 's-race', { ms: 14000, from: wave });
  let hold, gap; // what the pointer took: the guess, if it was near that line, or the step
  AP.drag(ce, (px, first) => {
    const g = ce._g; if (first) { gap = px - g.X(guess()); hold = Math.abs(gap) < 24 ? 's-guess' : 's-race'; if (hold === 's-race') { gap = 0; halt(); } }
    const v = g.at(px - gap); AP.$(hold).value = hold === 's-guess' ? Math.log10(v) : AP.nearest(R.steps, v); AP.syncSlider(hold);
  });
});
