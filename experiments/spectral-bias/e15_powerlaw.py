"""E15: fit T(k) = C k^p by linear regression in log-log scale, separately per optimiser,
instead of claiming 'exactly k^2'. T = first step where the relative error of the net's own harmonic drops below thr.
Seed-level points, bootstrap 95% CI, and a curvature test (is one power law enough?).
The *_circle series feed (cos x, sin x) instead of x: that is the setting of the theory (Basri et al. 2019),
where the kernel is translation-invariant and its eigenfunctions are exactly the sines.
Usage: python e15_powerlaw.py [series ...]   (no series: only redraw)"""
import sys
import numpy as np
import torch
import sb

ADAM = [([1, 2, 3, 4, 5, 6], 10000), ([8, 10, 12], 30000), ([14, 16, 18, 20, 24], 80000)]  # budget grows like k^2
GD = [([1, 2, 3, 4], 15000), ([5, 6, 8], 60000), ([10, 12, 14, 16], 200000)]
SGD = [([1, 2, 3, 4], 15000), ([5, 6, 8], 60000), ([10, 12], 120000)]
SERIES = {  # name: (train kwargs, circle input?, [(ks, steps)], seeds)
    "relu_adam": (dict(act="relu", opt="adam", lr=1e-3), False, ADAM, 10),
    "tanh_adam": (dict(act="tanh", opt="adam", lr=1e-3), False, ADAM, 10),
    "relu_gd": (dict(act="relu", opt="gd", lr=0.1), False, GD, 10),
    "tanh_gd": (dict(act="tanh", opt="gd", lr=0.05), False, [([1, 2], 15000), ([3, 4], 80000), ([5, 6], 200000)], 10),
    "relu_momentum": (dict(act="relu", opt="gd", lr=0.01, momentum=0.9), False, SGD, 10),
    "relu_minibatch": (dict(act="relu", opt="gd", lr=0.1, batch=32), False, SGD, 10),
    "relu_gd_circle": (dict(act="relu", opt="gd", lr=0.1), True, GD, 10),
    "relu_gd_circle_w1024": (dict(act="relu", opt="gd", lr=0.01, width=1024), True, [([1, 2, 3, 4], 4000), ([6, 8, 10], 20000)], 4),
}
LABEL = {"relu_adam": "ReLU, Adam", "tanh_adam": "tanh, Adam", "relu_gd": "ReLU, full-batch GD",
         "tanh_gd": "tanh, full-batch GD", "relu_momentum": "ReLU, GD + momentum 0.9",
         "relu_minibatch": "ReLU, mini-batch SGD (32)", "relu_gd_circle": "ReLU, GD, circle input",
         "relu_gd_circle_w1024": "ReLU, GD, circle input, width 1024"}
CIRCLE = torch.stack([torch.cos(sb.X), torch.sin(sb.X)], -1)


def crossing(steps, err, thr=0.1):
    """First time err < thr, interpolated between logged steps in log-log scale (the log grid is ~13% wide)."""
    i = np.nonzero(err < thr)[0]
    if not len(i):
        return np.nan
    i = i[0]
    if i == 0 or steps[i - 1] == 0:
        return float(steps[i])
    x0, x1, y0, y1 = *np.log(steps[i - 1:i + 1]), *np.log(err[i - 1:i + 1])
    return float(np.exp(x0 + (np.log(thr) - y0) / (y1 - y0) * (x1 - x0)))


def fit(k, T, rng=np.random.default_rng(0), n=2000):
    """OLS of log T on log k. Uses only frequencies where EVERY seed finished (else slow seeds are silently dropped)
    and k >= 2 (k = 1 is limited by the optimiser's warm-up). Returns p, 95% CI, C, R2, curvature CI, ks used."""
    good = [q for q in np.unique(k) if q >= 2 and np.isfinite(T[k == q]).all()]
    if len(good) < 3:
        return None
    groups = [np.log(T[k == q]) for q in good]
    lk = np.log(np.concatenate([[q] * len(g) for q, g in zip(good, groups)]))
    lt = np.concatenate(groups)
    p, c = np.polyfit(lk, lt, 1)
    r2 = 1 - np.var(lt - p * lk - c) / np.var(lt)
    boot = np.array([[np.polyfit(lk, z, 1)[0], np.polyfit(lk, z, 2)[0]] for z in
                     (np.concatenate([rng.choice(g, len(g)) for g in groups]) for _ in range(n))])
    return dict(p=p, ci=np.percentile(boot[:, 0], [2.5, 97.5]), C=np.exp(c), r2=r2,
                curv=np.percentile(boot[:, 1], [2.5, 97.5]), ks=good)


def run(name):
    kw, circle, groups, seeds = SERIES[name]
    ks, first, curves = [], {t: [] for t in (0.03, 0.05, 0.1, 0.2, 0.3)}, {}
    for g, (gk, steps) in enumerate(groups):
        kk = np.repeat(gk, seeds)
        y = torch.stack([sb.target({int(k): 1.0}) for k in kk])
        inp = CIRCLE[None].expand(len(kk), -1, -1) if circle else None
        r = sb.train(y, inp=inp, steps=steps, seed=1000 + g, device=sb.GPU, stop_rel=3e-4, **kw)  # stop once the whole group is far below 0.03
        err = sb.freq_error(r["out"], y.numpy())[:, np.arange(len(kk)), kk]
        ks.append(kk)
        for t in first:
            first[t] += [crossing(r["steps"], e, t) for e in err.T]
        curves[f"steps{g}"], curves[f"err{g}"] = r["steps"], err
        print("done", name, gk, flush=True)
    np.savez_compressed(f"{sb.RES}/e15_{name}.npz", k=np.concatenate(ks),
                        **{f"first{t}": np.array(v) for t, v in first.items()}, **curves)


def plot():
    import os
    plt = sb.style()
    have = [n for n in SERIES if os.path.exists(f"{sb.RES}/e15_{n}.npz")]
    lines = []
    fig, axs = plt.subplots(2, 4, figsize=(20, 9), sharex=True, sharey=True)
    for ax, name in zip(axs.flat, have):
        d = np.load(f"{sb.RES}/e15_{name}.npz")
        k, T = d["k"], d["first0.1"]
        c = {"adam": sb.C_LOW, "circle": "#3a9d5d"}.get("circle" if "circle" in name else name.split("_")[1], sb.C_HIGH)
        ax.loglog(k, T, "o", ms=4, alpha=0.4, color=c)
        f = fit(k, T)
        done = {int(q): f"{np.isfinite(T[k == q]).sum()}/{(k == q).sum()}" for q in np.unique(k) if np.isnan(T[k == q]).any()}
        if f:
            q = np.array([f["ks"][0], f["ks"][-1]])
            ax.loglog(q, f["C"] * q ** f["p"], "k", lw=1.5)
            ax.set_title(f"{LABEL[name]}\np = {f['p']:.2f}  [95% CI {f['ci'][0]:.2f}, {f['ci'][1]:.2f}],  R² = {f['r2']:.3f}", fontsize=10)
            thr = {t: fit(k, d[f"first{t}"]) for t in (0.03, 0.05, 0.2, 0.3)}
            med = {int(q): m if np.isinf(m) else round(m) for q in np.unique(k) for m in [float(np.median(np.where(np.isnan(T[k == q]), np.inf, T[k == q])))]}  # inf: over half never learned it
            lines.append(f"{LABEL[name]:36s} p={f['p']:.2f} CI[{f['ci'][0]:.2f},{f['ci'][1]:.2f}] C={f['C']:.1f} R2={f['r2']:.3f} "
                         f"k={f['ks'][0]}..{f['ks'][-1]} curvature CI[{f['curv'][0]:+.2f},{f['curv'][1]:+.2f}]; "
                         f"p by threshold " + ", ".join(f"{t}: {v['p']:.2f} (k..{v['ks'][-1]})" if v else f"{t}: -" for t, v in thr.items())
                         + f"; unfinished {done}; medians {med}")
        ax.set_xlabel("frequency k")
    for ax in axs[:, 0]:
        ax.set_ylabel("T(k): steps until harmonic k is learned")
    fig.suptitle("Learning time as a power law, T(k) = C·k^p, fitted separately for every optimiser")
    fig.savefig(f"{sb.FIG}/e15_powerlaw.png"); plt.close(fig)
    open(f"{sb.RES}/e15_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    # self-check: the fit recovers a known law, and refuses frequencies with unfinished seeds
    _k = np.repeat([1, 2, 4, 8, 16], 10); _T = 5.0 * _k ** 1.7 * np.exp(np.random.default_rng(1).normal(0, 0.1, 50))
    _T[-1] = np.nan
    _f = fit(_k, _T); assert abs(_f["p"] - 1.7) < 0.1 and _f["ks"] == [2, 4, 8]
    assert abs(crossing(np.array([0, 10, 100]), np.array([1, 1, 0.01])) - 10 ** 1.5) < 1e-6
    for n in sys.argv[1:]:
        run(n)
    if not sys.argv[1:]:
        plot()
