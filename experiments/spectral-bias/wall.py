"""One row per network with a stored training history: the fastest wave it was asked for, and the step at which that wave passed the exam.
Run it to see the counts. The article draws its wall of networks from these rows.
Needs the outputs of every experiment, those of E9 included, so run e9_width.py first (the packed results leave them out)."""
import glob
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = HERE
import sb
from e15_powerlaw import crossing

load = lambda n: np.load(f"{ROOT}/results/{n}.npz")
TWO = sb.target({1: 1.0, 20: 0.3}).numpy()


def rows():
    R = []  # (recipe, wave, step or inf, got ready-made waves)
    add = lambda name, k, t, ready=False: R.append((name, int(k), float(t) if np.isfinite(t) else np.inf, ready))
    for f in sorted(glob.glob(f"{ROOT}/results/e15_*.npz")):  # one wave per network
        n = os.path.basename(f)[:-4]; d = load(n)
        for k, t in zip(d["k"], d["first0.1"]): add(n, k, t)
    for n in ("relu_adam", "relu_gd", "tanh_adam"):
        d = load("e2_sweep_" + n)
        for i, k in enumerate(d["k"]): add("e2_" + n, k, crossing(d["steps"], d["err"][:, i]))
    for n in ("e13_lr", "e14_depth"):
        d = load(n)
        for q in d.files:
            if q.endswith("_err"):
                for i, k in enumerate(d["k"]): add(f"{n}_{q[:-4]}", k, crossing(d["steps"], d[q][:, i]))
    for f in sorted(glob.glob(f"{ROOT}/results/e9_width*.npz")):  # 3 networks each on sin x, sin 4x, sin 8x and the two-wave target
        n = os.path.basename(f)[:-4]; d = load(n)
        for j in range(12):
            k = (1, 4, 8, 20)[j // 3]; y = TWO if k == 20 else np.sin(k * sb.X.numpy()); add(n, k, crossing(d["steps"], sb.freq_error(d["out"][:, j], y)[:, k]))
    for n in ("relu_adam", "relu_gd", "tanh_adam", "tanh_gd"):  # the two-wave target, ten networks each
        d = load("e1_" + n)
        for j in range(10): add("e1_" + n, 20, crossing(d["steps"], d["err"][:, j, 20]))
    for n in ("e16_adam", "e16_gd"):
        d = load(n)
        for j in range(d["err"].shape[1]): add(n, 8 if n == "e16_gd" else 20, crossing(d["steps"], d["err"][:, j, 1]))  # CASES in e16_amplitude.py
    for w in (128, 1024):
        d = load(f"e22_w{w}")
        for j in range(5): add(f"e22_{w}", 20, crossing(d["steps"], d["err"][:, j, 1]))
    outs = [(f"e10_{q[:-4]}", load("e10_init_scale")[q[:-4] + "_steps"], load("e10_init_scale")[q], False) for q in load("e10_init_scale").files if q.endswith("_out")]
    d = load("e11_race"); outs += [("e11_" + q[:-4], d[q[:-4] + "|steps"], d[q], "Fourier" in q) for q in d.files if q.endswith("|out")]
    outs += [(f"e4a_sigma{v}", load(f"e4a_speed_sigma{v}")["steps"], load(f"e4a_speed_sigma{v}")["out"], v > 0) for v in (0, 1, 3, 10, 30, 100)]
    for n, steps, out, ready in outs:
        for j in range(out.shape[1]): add(n, 20, crossing(steps, sb.freq_error(out[:, j], TWO)[:, 20]), ready)
    d = load("e6_staircase"); y = 0.4 * sum(np.sin(k * sb.X.numpy()) for k in (1, 2, 4, 8, 16, 32))
    for j in range(5): add("e6", 32, crossing(d["steps"], sb.freq_error(d["out"][:, j], y)[:, 32]))
    for n in ("adam", "gd"): e = load("e17_live_" + n)["err"][:, 1]; add("e17_" + n, 20, np.argmax(e < 0.1) if (e < 0.1).any() else np.inf)
    # the same recipe and seed trained in two experiments counts once: E14 depth 3 is E13 lr 0.001, sigma 0 is E10, sigma 10 is E11, E17 is E1's seed 0, part of E13 is E2;
    # E10 gain 1, E11 plain and E22 width 128 are E1 again (same starting curves, the steps differ by rounding)
    twin = {"e4a_sigma0", "e4a_sigma10", "e17_adam", "e17_gd", "e10_relu_g1", "e10_tanh_g1", "e11_ReLU", "e11_tanh", "e22_128"}; seen, out = {}, []
    for r in R:
        key = (r[1], f"{r[2]:.5g}")
        if r[0] in twin or (r[0] == "e14_depth_d3" and r[1] < 24) or (np.isfinite(r[2]) and seen.setdefault(key, r[0]) != r[0] and {r[0][:4], seen[key][:4]} == {"e2_r", "e13_"}): continue
        out.append(r)
    return out


if __name__ == "__main__":
    R = rows(); k = np.array([r[1] for r in R]); t = np.array([r[2] for r in R]); q = np.array([r[3] for r in R])
    print(len(R), "networks,", np.isfinite(t).sum(), "passed;", q.sum(), "got ready-made waves, their steps", np.sort(t[q])[[0, -1]])
    for a, b in ((1, 2), (3, 5), (6, 10), (11, 48)): m = (k >= a) & (k <= b) & ~q; print(f"k {a}-{b}: {m.sum()} networks, lit at 100/300/3,000/30,000: {[round(float((t[m] <= s).mean()), 2) for s in (100, 300, 3000, 30000)]}")
    early = (k > 10) & (t < 200); print("fast waves passed before step 200:", sorted({r[0] for r, e in zip(R, early) if e}), early.sum())
    print("lowest step of a fast wave without ready-made waves:", np.sort(t[(k > 10) & ~q])[:12], [R[i][0] for i in np.where((k > 10) & ~q)[0][np.argsort(t[(k > 10) & ~q])[:12]]])
