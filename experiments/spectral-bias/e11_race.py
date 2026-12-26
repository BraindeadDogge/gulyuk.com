"""E11 (N5): architecture race on f = sin x + 0.3 sin 20x. Same optimiser (Adam 1e-3), same width/depth.
Who learns the ripple first, and who still generalises from 128 points? Runs on the Apple GPU (one device for all)."""
import numpy as np
import torch
import sb
from e4_fourier_noise import features

SEEDS, STEPS, NTRAIN, DEVICE = 5, 20000, 128, sb.GPU
f = sb.target({1: 1.0, 20: 0.3})
idx = torch.as_tensor(np.sort(np.random.default_rng(0).choice(sb.N, NTRAIN, replace=False)))  # same split as E4
RACERS = {  # name: (act, input sigma for Fourier features or None, extra net kwargs)
    "ReLU": ("relu", None, {}),
    "tanh": ("tanh", None, {}),
    "ReLU + Fourier feat. σ=10": ("relu", 10, {}),
    "SIREN ω0=3": ("sin", None, {"w0": 3.0}),
    "SIREN ω0=10": ("sin", None, {"w0": 10.0}),
    "SIREN ω0=30": ("sin", None, {"w0": 30.0}),
    "SIREN ω0=100": ("sin", None, {"w0": 100.0}),
}


def inputs(sigma):
    if sigma is None:
        return sb.X[None, :, None].expand(SEEDS, -1, -1)
    return torch.stack([features(sigma, s) for s in range(SEEDS)])


def run():
    res = {}
    for name, (act, sigma, kw) in RACERS.items():
        full = inputs(sigma)
        r = sb.train(f[None].repeat(SEEDS, 1), inp=full, act=act, steps=STEPS, device=DEVICE, **kw)
        res[name + "|steps"], res[name + "|out"] = r["steps"], r["out"]
        r = sb.train(f[idx][None].repeat(SEEDS, 1), inp=full[:, idx], eval_inp=full, act=act, steps=STEPS,
                     device=DEVICE, **kw)
        res[name + "|gen"] = r["out"][-1]
        print("done", name, flush=True)
    np.savez_compressed(f"{sb.RES}/e11_race.npz", **res)


def plot():
    plt = sb.style()
    d = np.load(f"{sb.RES}/e11_race.npz")
    fy, x = f.numpy(), sb.X.numpy()
    test = np.setdiff1d(np.arange(sb.N), idx.numpy())
    names = list(RACERS)
    cols = ["#2a6fdb", "#7b3fbf", "#e0533d", "#9ecae1", "#4292c6", "#08519c", "#08306b"]
    lines, t20s, tests = [], [], []
    fig, axs = plt.subplots(1, 3, figsize=(18, 4.8))
    for n, c in zip(names, cols):
        steps, out = d[n + "|steps"], d[n + "|out"]
        err = sb.freq_error(out, fy)
        st = np.maximum(steps, 0.8)
        axs[0].plot(st, err[:, :, 20].mean(1), color=c, label=n)
        t1 = [sb.t_reach(steps, err[:, s, 1]) for s in range(SEEDS)]
        t20 = [sb.t_reach(steps, err[:, s, 20]) for s in range(SEEDS)]
        te = ((d[n + "|gen"][:, test] - fy[test]) ** 2).mean(-1)
        t20s.append(np.nanmedian(t20) if np.isfinite(t20).any() else np.nan); tests.append(te)
        lines.append(f"{n:26s}: k=1 learned at {t1}; k=20 at {t20}; held-out MSE {te.round(4).tolist()}")
    axs[0].set_xscale("log"); axs[0].set_yscale("log"); axs[0].set_ylim(1e-3, 3)
    axs[0].axhline(0.1, color="0.5", ls=":", lw=1); axs[0].legend(fontsize=7)
    axs[0].set_xlabel("training step"); axs[0].set_ylabel("relative error at k = 20 (mean of seeds)")
    axs[0].set_title(f"Race to learn the ripple (full grid, {SEEDS} seeds)")
    xs = np.arange(len(names))
    tv = np.array(t20s, float)
    axs[1].bar(xs, np.where(np.isfinite(tv), tv, STEPS), color=[c if np.isfinite(t) else "0.85" for c, t in zip(cols, tv)])
    axs[1].set_yscale("log"); axs[1].set_xticks(xs, names, rotation=35, ha="right", fontsize=8)
    axs[1].set_ylabel("steps until k=20 learned (grey: not in budget)"); axs[1].set_title("Speed")
    T = np.array(tests)
    axs[2].bar(xs, np.median(T, 1), color=cols)
    axs[2].plot(np.repeat(xs, SEEDS), T.ravel(), "k.", ms=3)
    axs[2].set_yscale("log"); axs[2].set_xticks(xs, names, rotation=35, ha="right", fontsize=8)
    axs[2].set_ylabel(f"held-out MSE (train on {NTRAIN} points)"); axs[2].set_title("Generalisation")
    fig.savefig(f"{sb.FIG}/e11_race.png"); plt.close(fig)

    # the race as snapshots: every racer at the same moments (seed 0)
    show = [30, 300, 3000, 20000]
    fig, axs = plt.subplots(len(names), len(show), figsize=(16, 2.0 * len(names)), sharex=True, sharey=True)
    for i, (n, c) in enumerate(zip(names, cols)):
        steps, out = d[n + "|steps"], d[n + "|out"]
        for j, t in enumerate(show):
            k = np.searchsorted(steps, t)
            axs[i, j].plot(x, fy, color="0.8", lw=2); axs[i, j].plot(x, out[k, 0], color=c, lw=1)
            axs[i, j].set_ylim(-2, 2)
            if i == 0:
                axs[i, j].set_title(f"step {steps[k]}")
        axs[i, 0].set_ylabel(n, fontsize=8)
    fig.suptitle("Same target, same optimiser, different architectures")
    fig.savefig(f"{sb.FIG}/e11_race_snapshots.png"); plt.close(fig)
    open(f"{sb.RES}/e11_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
