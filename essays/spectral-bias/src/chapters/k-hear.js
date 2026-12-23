// Chapter 10: the chord of six octaves, played as the network learns it.
AP.chapters.push(function () {
  const C = AP.D.chord, cv = AP.$('c-chord'), notes = [1, 2, 4, 8, 16, 32], n = C.steps.length; let stop = () => {}, halt = () => {};
  const fig = AP.figure(cv, () => {
    const a = C.amp[+AP.$('s-chord').value], g = AP.chart(cv, { x: [0, 6], y: [0, 1.35], pad: [8, 8, 8, 26] }); if (!g) return;
    g.rule(g.l, g.Y(1), g.W - g.r, g.Y(1), '--ink', 1.25, [4, 4]); g.text('height in the target', g.l + 4, g.Y(1) - 6, '--ink');
    a.forEach((v, j) => { const w = g.X(1) - g.X(0); g.bar(g.X(j) + w * 0.18, g.Y(Math.min(1.3, v)), w * 0.64, g.Y(0) - g.Y(Math.min(1.3, v)) + 1, AP.hue(notes[j] / 32)); g.text((g.small ? '' : 'wave ') + notes[j], g.X(j + 0.5), g.H - 8, '--muted', { align: 'center' }); });
    AP.$('ro-chord').innerHTML = `step <b>${AP.thousands(C.steps[+AP.$('s-chord').value])}</b>`;
  });
  const hz = (k) => 82.4 * k, loud = (k) => 0.55 / Math.sqrt(k);
  AP.slider('s-chord', (i) => AP.thousands(C.steps[i]), fig.invalidate);
  const MS = 14000;
  halt = AP.play(AP.$('b-chord'), 's-chord', { ms: MS, from: 0, start: () => { stop(); AP.$('s-chord').value = 0; stop = AP.tone(notes.map((k, j) => [hz(k), C.amp.map((a, i) => [0.05 + ((MS / 1000) * i) / (n - 1), loud(k) * Math.min(1.2, a[j])])]), MS / 1000 + 0.6); } });
  AP.$('b-chord').addEventListener('click', () => { if (AP.$('b-chord').textContent !== 'Pause') stop(); });
  AP.$('b-goal').addEventListener('click', () => { halt(); stop(); stop = AP.tone(notes.map((k) => [hz(k), loud(k)]), 2.4); });
});
