"""The recorded runs the figures of the essay draw: src/data.json and img/*.webp. Run it after the experiments:
    python essays/spectral-bias/scripts/export.py [folder with the experiments]
The folder needs the full results of every experiment (the repository keeps a smaller copy, enough for the plots of the scripts)."""
import base64
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ESSAY = os.path.dirname(HERE); REPO = os.path.dirname(os.path.dirname(ESSAY))
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else f"{REPO}/experiments/spectral-bias"
sys.path[:0] = [ROOT, f"{REPO}/experiments/spectral-bias"]
import sb
import wall
from e15_powerlaw import crossing
from e4_fourier_noise import idx as half
from e7_prior import idx as few, polynomial, tv, SPAN
wall.ROOT = sb.RES[:-len("/results")]

load = lambda name: np.load(f"{sb.RES}/{name}.npz")
R = lambda a, d=3: np.round(np.asarray(a, float), d).tolist()
x = sb.X.numpy().astype(float); wave = np.sin(x); target = wave + 0.3 * np.sin(20 * x)
num = lambda t: round(float(t)) if np.isfinite(t) else None
D = {}


def track(steps, out):
    """Curves over time as int16 in units of 1e-4."""
    q = np.round(np.asarray(out, np.float64) * 1e4); assert np.abs(q).max() < 32767
    return dict(steps=[int(s) for s in steps], n=q.shape[1], q=base64.b64encode(q.astype("<i2").tobytes()).decode())


# the race: one network, denser where it moves faster
adam, gd = load("e17_live_adam"), load("e17_live_gd")
i = np.unique(np.r_[0:60:2, np.geomspace(60, 7141, 150).astype(int), 3500, 7141, 9000, 12000]); D["race"] = dict(track(i, adam["out"][i]), err=R(adam["err"][i], 4))
j = np.unique(np.r_[0:60:6, np.geomspace(60, 12000, 40).astype(int)]); D["gd"] = dict(track(j, gd["out"][j]), err=R(gd["err"][j], 4))

# one change at a time: when the big wave and the ripple get within 10%. For good, as in the tables of RESULTS.md; E16 and E22 count the first time
def pair(steps, err, rule=sb.t_reach): return [[num(rule(steps, e)) for e in err[:, :, q].T] for q in (0, 1)]
def of(steps, out): return pair(steps, sb.freq_error(out, target)[:, :, [1, 20]])
S = {}
S["luck"] = [["10 random starts", *pair(load("e1_relu_adam")["steps"], load("e1_relu_adam")["err"][:, :, [1, 20]])]]
S["size"] = [[f"{w:,} neurons in a layer", *pair(load(f"e22_w{w}")["steps"], load(f"e22_w{w}")["err"], sb.t_first)] for w in (128, 1024)]
a = load("e16_adam"); S["height"] = [[f"ripple {v:g} high", *pair(a["steps"], a["err"][:, a["a"] == v], crossing)] for v in (0.03, 0.1, 0.3, 1, 3, 10)]
q = load("e5_control"); e = sb.freq_error(q["plain_out"][:, :1], target)[:, :, [1, 20]]; n = load("e26_no_neurons_adam")
g = load("e1_relu_gd"); S["rule"] = [["network, Adam", *S["luck"][0][1:]], ["network, plain descent", *pair(g["steps"], g["err"][:, :, [1, 20]])],
                                     ["no neurons, plain descent", *pair(q["plain_steps"], e)], ["no neurons, Adam", [num(n["first"][0])], [num(n["first"][1])]]]
r = load("e11_race"); S["bend"] = [[label, *of(r[k + "|steps"], r[k + "|out"])] for label, k in (("ReLU, one sharp bend", "ReLU"), ("tanh, a smooth step", "tanh"), ("sine, slow (ω₀ = 3)", "SIREN ω0=3"), ("sine, fast (ω₀ = 30)", "SIREN ω0=30"))]
g = load("e10_init_scale"); S["start"] = [[f"{act}, start × {v:g}", *of(g[f"{act}_g{v:g}_steps"], g[f"{act}_g{v:g}_out"])] for act in ("relu", "tanh") for v in (0.25, 1, 4, 16)]
def sweep(name, key):
    d = load(name); return [[num(sb.t_reach(d["steps"], d[key][:, q])) for q in np.flatnonzero(d["k"] == k)] for k in (1, 20)]
S["depth"] = [[f"{d} hidden layer{'s' * (d > 1)}", *sweep("e14_depth", f"d{d}_err")] for d in (1, 2, 3, 4, 6, 8)]
S["pace"] = [[f"step size {lr}", *sweep("e13_lr", f"lr{lr}_err")] for lr in ("0.0003", "0.001", "0.003", "0.01")]
D["suspects"] = S

# one wave per network: the power law
D["law"] = {}
for name in ("relu_adam", "tanh_adam", "relu_gd", "tanh_gd", "relu_momentum", "relu_minibatch", "relu_gd_circle", "relu_gd_circle_w1024"):
    if not os.path.exists(f"{sb.RES}/e15_{name}.npz"): print("no", name); continue
    d = load(f"e15_{name}"); D["law"][name] = dict(k=d["k"].tolist(), t={str(h): [None if np.isnan(v) else round(float(v), 2) for v in d[f"first{h}"]] for h in (0.03, 0.05, 0.1, 0.2, 0.3)})

# one step: how much of the error of sin kx it removes (mean of 20 networks), and the tent on the circle
p = load("e8_pull"); D["pull"] = dict(relu=R(p["relu_iso"].mean(0), 6), tanh=R(p["tanh_iso"].mean(0), 6))
t = load("e24"); D["tent"] = R(t["tent"] / t["tent"].max()); D["bars"] = R(t["bars"][:40] / t["bars"][0], 6)
g15 = load("e15_relu_gd"); D["frozen"] = [dict(k=int(k), frozen=[num(v) for v in np.sort(f)], real=[num(v) for v in g15["first0.1"][g15["k"] == k]]) for k, f in zip(t["kinds"], t["frozen"])]
D["ear"] = {}
for name in ("gd", "adam"):
    e = load(f"e3_evolution_relu_{name}"); D["ear"][name] = dict(steps=e["steps"].tolist(), grow=R(np.median(e["rq"] / e["rq"][:1], 1)[:, :48], 2))

# the wall
W = sorted(wall.rows(), key=lambda q: (q[1], not q[3], q[0])); kinds = sorted({q[0] for q in W})
D["wall"] = dict(kinds=kinds, kind=[kinds.index(q[0]) for q in W], k=[q[1] for q in W], t=[round(q[2]) if np.isfinite(q[2]) else 0 for q in W], ready=[int(q[3]) for q in W])

# noise
D["noise"] = {}
for name, s in (("plain", 0), ("waves", 10)):
    d = load(f"e4b_sigma{s}"); D["noise"][name] = dict(track(d["steps"], d["out"][:, 1]), dist=R(np.sqrt(((d["out"] - wave) ** 2).mean(-1).mean(1)), 5))
D["noise"]["y"] = R(d["noisy"][1])

# twelve points, and past the edge
e7 = load("e7_prior"); D["few"] = dict(idx=few.tolist(), poly=R(np.clip(polynomial(), -40, 40)), nets=R(e7["few_relu"]), tv=R(tv(e7["few_relu"][:, SPAN]), 1), tvTrue=float(R(tv(target[SPAN]), 1)), tvPoly=float(R(tv(polynomial()[SPAN]), 0)))
D["beyond"] = {k: R(e7[f"ext_{q}"][:, ::2]) for k, q in (("relu", "relu"), ("tanh", "tanh"), ("waves", "relu_ff10"))}

# ready-made waves and sine neurons: trained on half of the points
hidden = np.setdiff1d(np.arange(256), half.numpy()); D["half"] = half.numpy().tolist(); D["ready"] = []
def ready(name, kind, value, speed, gen):
    mse = ((gen[:, hidden] - target[hidden]) ** 2).mean(1); pick = int(np.argsort(mse)[2])
    D["ready"].append(dict(name=name, kind=kind, value=value, wave=speed[0], ripple=speed[1], mse=R(mse, 5), curve=R(gen[pick])))
for s in (0, 1, 3, 10, 30, 100): d = load(f"e4a_speed_sigma{s}"); ready("bare x" if s == 0 else f"waves around {s}", "waves", s, of(d["steps"], d["out"]), load(f"e4a_gen_sigma{s}")["out"][-1])
for w in (3, 10, 30, 100): ready(f"sine neurons, ω₀ = {w}", "sine", w, of(r[f"SIREN ω0={w}|steps"], r[f"SIREN ω0={w}|out"]), r[f"SIREN ω0={w}|gen"])

# the chord: six octaves, network 0
d = load("e6_staircase"); amp = np.abs(sb.spectrum(d["out"][:, 0]))[:, [1, 2, 4, 8, 16, 32]] / 0.4; D["chord"] = dict(track(d["steps"], d["out"][:, 0]), amp=R(np.minimum(amp, 2)))

# a city skyline as a sum of waves
xs = np.arange(1024) / 1024; city = np.full(1024, 0.12)
for a, b, h in ((.03, .09, .34), (.09, .13, .52), (.15, .22, .42), (.22, .27, .78), (.29, .37, .30), (.38, .44, .62), (.44, .47, .92), (.49, .57, .48), (.58, .62, .70), (.64, .72, .36), (.73, .78, .84), (.79, .86, .44), (.87, .91, .58), (.92, .97, .28)):
    city[(xs >= a) & (xs < b)] = h
for a, h in ((.245, .96), (.755, 1.0)): city[abs(xs - a) < .004] = h
c = np.fft.rfft(city) / 512; D["city"] = dict(y=R(city[::2]), mean=float(c[0].real / 2), re=R(c[1:101].real, 4), im=R(c[1:101].imag, 4))

# the pictures: sprites of frames, one row per run
shade = lambda a: np.uint8(np.clip((a + 1.2) / 2.4, 0, 1) * 255)
def sprite(name, pics, size, quality=72):
    ims = [Image.fromarray(shade(p.astype(float))).resize((size, size), Image.LANCZOS) for p in pics]; cols = 8; rows = -(-len(ims) // cols)
    s = Image.new("L", (cols * size, rows * size)); [s.paste(m, (i % cols * size, i // cols * size)) for i, m in enumerate(ims)]
    s.save(f"{ESSAY}/img/{name}.webp", quality=quality, method=6); return dict(cols=cols, size=size, n=len(ims))
raw, waves, swap = load("e23_raw_0"), load("e23_waves10_0"), load("e25_swap_0"); D["faces"] = {}
near = lambda d, want: np.unique([np.abs(d["steps"] - w).argmin() for w in want])
G = np.r_[0, np.geomspace(6, 8000, 30)]
for name, d, want in (("raw", raw, np.r_[G, 20000, 40000]), ("swap", swap, G), ("waves", waves, np.r_[0:12:2, np.geomspace(12, 600, 17)])):
    i = near(d, want); err = d["err"][i][:, :2]; D["faces"][name] = dict(sprite(f"faces-{name}", d["out"][i], 224), steps=d["steps"][i].tolist(), err=R(err))
cat = load("e28_raw_0"); i = near(cat, G); D["cat"] = dict(sprite("cat", [*cat["out"][i], cat["pic"]], 288), steps=cat["steps"][i].tolist())
D["faces"]["raw"]["first"] = [num(sb.t_first(raw["steps"], raw["err"][:, j], 0.2)) for j in (0, 1)]
sprite("faces-parts", [raw["pic"], raw["low"], raw["high"], raw["tiny"], swap["pic"], swap["low"], swap["high"]], 384, 80)
# the hidden words: the same strip of three pictures, the two faces taken away and the contrast raised equally
rest = raw["pic"].astype(float) - raw["tiny"]; box = slice(286, 360), slice(56, 328); at = lambda d, s: d["out"][np.abs(d["steps"] - s).argmin()].astype(float)
strips = [at(raw, 8000), at(raw, 20000), at(raw, 40000), at(waves, 600), raw["pic"].astype(float)]
s = np.vstack([np.uint8(np.clip(128 + 2.4 * 255 / 2.4 * (p - rest)[box], 0, 255)) for p in strips]); Image.fromarray(s).resize((s.shape[1] * 3, s.shape[0] * 3), Image.LANCZOS).save(f"{ESSAY}/img/words.webp", quality=80, method=6)
D["words"] = dict(names=["bare x and y, step 8,000", "bare x and y, step 20,000", "bare x and y, step 40,000", "ready-made waves, step 600", "what they were shown"], h=int(box[0].stop - box[0].start), w=int(box[1].stop - box[1].start))

json.dump(D, open(f"{ESSAY}/src/data.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(f"data.json {os.path.getsize(f'{ESSAY}/src/data.json') / 1e3:.0f} KB;", {f: f"{os.path.getsize(f'{ESSAY}/img/{f}') / 1e3:.0f} KB" for f in sorted(os.listdir(f'{ESSAY}/img'))}, len(W), "networks on the wall")
for k in D: print(k, len(json.dumps(D[k])) // 1000, end=" | ")
