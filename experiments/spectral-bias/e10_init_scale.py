"""E10 (N3): initial weight scale as a knob inside the network. Every weight matrix except the output layer is
multiplied by `gain` at init. Does a 'rougher' start (larger gain) weaken the bias, and what does it cost?"""
import numpy as np
import torch
import sb
from e3_ntk import rq_batch

GAINS = [0.25, 0.5, 1, 2, 4, 8, 16]
ACTS, SEEDS, STEPS, NTRAIN = ("relu", "tanh"), 5, 20000, 128
f = sb.target({1: 1.0, 20: 0.3})
idx = torch.as_tensor(np.sort(np.random.default_rng(0).choice(sb.N, NTRAIN, replace=False)))  # same split as E4


def swings(v):
    """Total variation divided by range: ~1 for a monotone curve, grows with every extra up-and-down swing."""
    return np.abs(np.diff(v, axis=-1)).sum(-1) / np.ptp(v, axis=-1)


def run():
    res = {}
    full = sb.X[None, :, None].expand(SEEDS, -1, -1)
    for act in ACTS:
        for g in GAINS:
            key = f"{act}_g{g}"
            res[key + "_rq0"] = rq_batch(sb.ntk(sb.BatchMLP(SEEDS, 1, 128, 3, act, 0, gain=g)))
            r = sb.train(f[None].repeat(SEEDS, 1), act=act, steps=STEPS, gain=g)
            res[key + "_steps"], res[key + "_out"] = r["steps"], r["out"]
            r = sb.train(f[idx][None].repeat(SEEDS, 1), inp=full[:, idx], eval_inp=full, act=act, steps=STEPS, gain=g)
            res[key + "_gen"] = r["out"][-1]
            print("done", key, flush=True)
    np.savez_compressed(f"{sb.RES}/e10_init_scale.npz", **res)


def plot():
    plt = sb.style()
    d = np.load(f"{sb.RES}/e10_init_scale.npz")
    fy, x = f.numpy(), sb.X.numpy()
    test = np.setdiff1d(np.arange(sb.N), idx.numpy())
    ks = np.arange(1, 65)
    cmap = plt.get_cmap("viridis")
    lines = []
    fig, axs = plt.subplots(2, 4, figsize=(20, 8.5))
    for row, act in enumerate(ACTS):
        summ = {k: [] for k in ("sw", "t1", "t20", "test", "slope")}
        for j, g in enumerate(GAINS):
            key, c = f"{act}_g{g}", cmap(j / (len(GAINS) - 1))
            steps, out, q = d[key + "_steps"], d[key + "_out"], d[key + "_rq0"]
            f0 = out[0]
            axs[row, 0].plot(x, (f0[0] - f0[0].mean()) / np.ptp(f0[0]), color=c, lw=1, label=f"gain {g}")
            axs[row, 1].loglog(ks, (q / q[:, :1]).mean(0), color=c, lw=1.2)
            err = sb.freq_error(out, fy)
            t1 = [sb.t_reach(steps, err[:, s, 1]) for s in range(SEEDS)]
            t20 = [sb.t_reach(steps, err[:, s, 20]) for s in range(SEEDS)]
            te = ((d[key + "_gen"][:, test] - fy[test]) ** 2).mean(-1)
            sl = [np.polyfit(np.log(ks[2:40]), np.log(r[2:40]), 1)[0] for r in q]
            for k_, v in (("sw", swings(f0).mean()), ("t1", np.nanmedian(t1)), ("t20", np.nanmedian(t20)),
                          ("test", np.median(te)), ("slope", np.mean(sl))):
                summ[k_].append(v)
            lines.append(f"{act} gain {g:5}: init swings {swings(f0).round(1).tolist()}; NTK slope {np.mean(sl):.2f}, "
                         f"lam1/lam20 {np.round(q[:, 0] / q[:, 19]).tolist()}; k=1 at {t1}; k=20 at {t20}; "
                         f"held-out MSE {te.round(4).tolist()}")
        G = np.array(GAINS)
        axs[row, 2].plot(G, summ["t1"], "o-", color=sb.C_LOW, label="k = 1")
        axs[row, 2].plot(G, summ["t20"], "o-", color=sb.C_HIGH, label="k = 20")
        axs[row, 2].set_xscale("log", base=2); axs[row, 2].set_yscale("log"); axs[row, 2].legend(fontsize=8)
        axs[row, 2].set_xlabel("init gain"); axs[row, 2].set_ylabel("steps until learned (median of seeds)")
        axs[row, 2].set_title(f"{act}: speed vs initial scale")
        ax2 = axs[row, 3]
        ax2.plot(G, summ["test"], "o-", color="k", label=f"held-out MSE ({NTRAIN} training points)")
        ax2.set_xscale("log", base=2); ax2.set_yscale("log"); ax2.set_xlabel("init gain")
        ax2.set_title(f"{act}: generalisation and NTK slope")
        ax3 = ax2.twinx(); ax3.plot(G, summ["slope"], "s--", color="#7b3fbf", label="NTK slope of λ_k (right axis)")
        ax3.set_ylabel("slope of λ_k vs k", color="#7b3fbf"); ax3.grid(False)
        ax2.legend(loc="upper left", fontsize=7); ax3.legend(loc="lower right", fontsize=7)
        axs[row, 0].set_title(f"{act}: network at init (seed 0, scaled to unit range)")
        axs[row, 1].set_title(f"{act}: λ_k / λ_1 at init (mean of {SEEDS} seeds)")
        axs[row, 1].set_xlabel("frequency k")
    axs[0, 0].legend(fontsize=7, ncol=2)
    fig.suptitle("Initial weight scale: a knob inside the network")
    fig.savefig(f"{sb.FIG}/e10_init_scale.png"); plt.close(fig)
    open(f"{sb.RES}/e10_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
