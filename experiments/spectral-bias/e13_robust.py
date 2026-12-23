"""E13 (G4): is the k^2 law an artefact of our choices?
(a) threshold: re-read the E2 runs with error thresholds 0.03 ... 0.3 and with t_first instead of t_reach (no training).
(b) learning rate: ReLU + Adam frequency sweep at lr 3e-4, 1e-3, 3e-3, 1e-2."""
import numpy as np
import torch
import sb
from e2_sweep import SWEEP

THRS = [0.03, 0.05, 0.1, 0.2, 0.3]
LRS, KS, SEEDS, STEPS = [3e-4, 1e-3, 3e-3, 1e-2], [1, 2, 4, 8, 12, 16, 20], 3, 30000


def slope(ks, t):
    ok = np.isfinite(t) & (ks > 1)
    return np.polyfit(np.log(ks[ok]), np.log(t[ok]), 1)[0] if ok.sum() > 2 else np.nan


def medians(steps, err, kk, thr, fn):
    tr = np.array([fn(steps, err[:, i], thr) for i in range(len(kk))], float)
    ks = np.unique(kk)
    return ks, np.array([np.nanmedian(tr[kk == k]) if np.isfinite(tr[kk == k]).any() else np.nan for k in ks])


def run():
    y = torch.stack([sb.target({k: 1.0}) for k in KS for _ in range(SEEDS)])
    kk = np.repeat(KS, SEEDS)
    res = {}
    for lr in LRS:
        r = sb.train(y, lr=lr, steps=STEPS)
        res[f"lr{lr}_err"] = sb.freq_error(r["out"], y.numpy())[:, np.arange(len(kk)), kk]
        res["steps"] = r["steps"]
        print("done lr", lr, flush=True)
    np.savez_compressed(f"{sb.RES}/e13_lr.npz", k=kk, **res)


def plot():
    plt = sb.style()
    lines = []
    fig, axs = plt.subplots(1, 3, figsize=(18, 4.6))
    for name, c in zip(SWEEP, ("#2a6fdb", "#7b3fbf", "#e0533d")):
        d = np.load(f"{sb.RES}/e2_sweep_{name}.npz")
        for fn, ls, lab in ((sb.t_reach, "o-", "stays below"), (sb.t_first, "s--", "first crossing")):
            sl = [slope(*medians(d["steps"], d["err"], d["k"], t, fn)) for t in THRS]
            axs[0].plot(THRS, sl, ls, color=c, label=f"{name.replace('_', ' + ')}, {lab}")
            lines.append(f"{name} ({lab}): slope at thresholds {THRS}: {np.round(sl, 2).tolist()}")
    axs[0].axhline(2, color="0.5", ls=":", lw=1); axs[0].set_xscale("log"); axs[0].set_ylim(1, 3)
    axs[0].set_xlabel("error threshold for 'learned'"); axs[0].set_ylabel("exponent p in steps ∝ k^p")
    axs[0].set_title("Exponent vs definition of 'learned' (E2 runs)"); axs[0].legend(fontsize=7)

    d = np.load(f"{sb.RES}/e13_lr.npz")
    cmap = plt.get_cmap("viridis")
    for i, lr in enumerate(LRS):
        ks, med = medians(d["steps"], d[f"lr{lr}_err"], d["k"], 0.1, sb.t_reach)
        c = cmap(i / (len(LRS) - 1))
        axs[1].loglog(ks, med, "o-", color=c, label=f"Adam lr {lr}: p = {slope(ks, med):.2f}")
        axs[2].loglog(ks, med * lr, "o-", color=c)
        lines.append(f"Adam lr {lr}: k -> median steps {dict(zip(ks.tolist(), med.tolist()))}; slope {slope(ks, med):.2f}")
    axs[1].set_xlabel("frequency k"); axs[1].set_ylabel("steps until error < 0.1 (median of 3)")
    axs[1].set_title("ReLU + Adam: different learning rates"); axs[1].legend(fontsize=8)
    axs[2].set_xlabel("frequency k"); axs[2].set_ylabel("steps × lr")
    axs[2].set_title("Same curves, time measured as steps × lr")
    fig.savefig(f"{sb.FIG}/e13_robust.png"); plt.close(fig)
    open(f"{sb.RES}/e13_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
