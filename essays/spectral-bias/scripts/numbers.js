// Every number quoted in the prose is read or computed here, from the same recorded runs the figures draw.
const AP = require('../tests/helpers').load();
const D = AP.D, n = AP.thousands, first = (steps, err) => steps[err.findIndex((e) => e <= 0.1)]; // the errors are rounded to 4 digits: 0.09996 is stored as 0.1
const race = D.race, wave = first(race.steps, race.err.map((e) => e[0])), ripple = first(race.steps, race.err.map((e) => e[1]));
const adam = AP.powerlaw(D.law.relu_adam.k, D.law.relu_adam.t['0.1']), gd = AP.powerlaw(D.law.relu_gd.k, D.law.relu_gd.t['0.1']);
const faces = D.faces.raw;
const dist = D.noise.plain.dist, best = dist.indexOf(Math.min(...dist));

module.exports = {
  face_start: n(faces.steps[18]), face_smile: n(faces.first[0]), face_frown: n(faces.first[1]), // first below 20% error, from the whole run (the sheet of frames is coarser)
  painter_knobs: n(2 * 256 + 3 * 256 * 256 + 4 * 256 + 256 + 1), cat_last: D.cat.steps.length - 1, cat_start: D.cat.steps.findIndex((s) => s >= 100),
  race_wave: n(wave), race_ripple: n(ripple), race_start: race.steps.indexOf(wave), race_last: race.steps.length - 1, race_naive: n(20 * wave), race_ratio: n(ripple / wave),
  weights: n(128 * 2 + 2 * (128 * 128 + 128) + 129),
  suspects_n: n(Object.entries(D.suspects).flatMap(([g, rows]) => rows.map((r) => (g === 'rule' && r[0] === 'network, Adam' ? 0 : r[1].length))).reduce((a, b) => a + b, 0)),
  law_adam: adam.p.toFixed(2), law_gd: gd.p.toFixed(2), law_double: Math.round(Math.pow(2, adam.p)),
  pull_1: AP.percent(D.pull.relu[0]), pull_20: AP.percent(D.pull.relu[19]), pull_ratio: n(Math.round(D.pull.relu[0] / D.pull.relu[19] / 10) * 10),
  ear_start: 20, ear_last: D.ear.gd.steps.length - 1, chord_last: D.chord.steps.length - 1, chord_start: D.chord.steps.findIndex((s) => s >= 300),
  wall_n: n(D.wall.k.length), wall_ok: n(D.wall.t.filter((t) => t > 0).length),
  noise_last: D.noise.plain.steps.length - 1, noise_best_i: best, noise_best: D.noise.plain.steps[best], noise_ratio: (dist[dist.length - 1] / dist[best]).toFixed(1), noise_plain: dist[best].toFixed(2), noise_waves: Math.min(...D.noise.waves.dist).toFixed(2),
  ready_10: Math.max(...D.ready.find((q) => q.value === 10 && q.kind === 'waves').ripple, ...D.ready.find((q) => q.value === 10 && q.kind === 'waves').wave),
};
