"""E2a: time to learn a pure sin(kx) as a function of k.  E2b: is the delay about frequency or amplitude?"""
import numpy as np
import torch
import sb

KS = [1, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48]
SWEEP = {  # name: (act, opt, lr, steps, ks, seeds)
    "relu_adam": ("relu", "adam", 1e-3, 30000, KS, 5),  # G1: seeds 3 -> 5
    "tanh_adam": ("tanh", "adam", 1e-3, 30000, KS, 5),
    "relu_gd": ("relu", "gd", 0.1, 100000, [1, 2, 4, 8, 12, 16, 20, 24], 4),  # G1: 2 -> 4
}
AMPS = [0.1, 0.3, 1.0, 3.0]
AMP_SEEDS = 5  # G1: was 3


def run():
    for name, (act, opt, lr, steps, ks, seeds) in SWEEP.items():
        y = torch.stack([sb.target({k: 1.0}) for k in ks for _ in range(seeds)])
        r = sb.train(y, act=act, opt=opt, lr=lr, steps=steps)
        err = sb.freq_error(r["out"], y.numpy())  # (L, B, k)
        kk = np.repeat(ks, seeds)
        e_own = err[:, np.arange(len(kk)), kk]  # error at each net's own frequency
        np.savez_compressed(f"{sb.RES}/e2_sweep_{name}.npz", steps=r["steps"], err=e_own, k=kk)
        print("done sweep", name, flush=True)
    # amplitude control: sin x + a sin 20x for several a, and 0.3 sin 20x alone
    cases = [{1: 1.0, 20: a} for a in AMPS] + [{20: 0.3}]
    y = torch.stack([sb.target(c) for c in cases for _ in range(AMP_SEEDS)])
    r = sb.train(y, steps=30000)
    err = sb.freq_error(r["out"], y.numpy())[..., [1, 20]]
    np.savez_compressed(f"{sb.RES}/e2_amp.npz", steps=r["steps"], err=err)
    print("done amp", flush=True)


def plot():
    plt = sb.style()
    lines = []
    fig, axs = plt.subplots(1, 2, figsize=(12, 4.5))
    for name, c in zip(SWEEP, ("#2a6fdb", "#7b3fbf", "#e0533d")):
        d = np.load(f"{sb.RES}/e2_sweep_{name}.npz")
        steps, err, kk = d["steps"], d["err"], d["k"]
        tr = np.array([sb.t_reach(steps, err[:, i]) for i in range(len(kk))], float)
        ks = np.unique(kk)
        med = np.array([np.nanmedian(tr[kk == k]) if np.isfinite(tr[kk == k]).any() else np.nan for k in ks])
        axs[0].plot(kk, tr, "o", color=c, alpha=0.35, ms=4)
        axs[0].plot(ks, med, "-", color=c, label=name.replace("_", " + "))
        never = ks[~np.isfinite(med)]
        if len(never):
            axs[0].plot(never, [steps[-1] * 1.4] * len(never), "^", color=c, ms=7)
        ok = np.isfinite(med) & (ks > 1)
        slope = np.polyfit(np.log(ks[ok]), np.log(med[ok]), 1)[0] if ok.sum() > 2 else np.nan
        lines.append(f"{name}: k -> median steps to err<0.1: {dict(zip(ks.tolist(), med.tolist()))}; "
                     f"log-log slope (k>1) = {slope:.2f}; not learned within {steps[-1]}: {never.tolist()}")
    axs[0].set_xscale("log"); axs[0].set_yscale("log")
    axs[0].set_xlabel("frequency k of target sin(kx)"); axs[0].set_ylabel("steps until relative error < 0.1")
    axs[0].set_title("Higher frequency -> slower to learn (triangles: not learned in budget)")
    axs[0].legend(fontsize=8)

    d = np.load(f"{sb.RES}/e2_amp.npz")
    steps, err = d["steps"], d["err"].reshape(len(d["steps"]), len(AMPS) + 1, AMP_SEEDS, 2)
    labels = [f"sin x + {a} sin 20x" for a in AMPS] + ["0.3 sin 20x alone"]
    cmap = plt.get_cmap("viridis")
    for i, lab in enumerate(labels):
        col = cmap(i / len(labels)) if i < len(AMPS) else "k"
        st = np.maximum(steps, 0.8)
        axs[1].plot(st, err[:, i, :, 1].mean(1), color=col, ls="-" if i < len(AMPS) else "--", label=lab)
        tr20 = [sb.t_reach(steps, err[:, i, s, 1]) for s in range(AMP_SEEDS)]
        tr1 = [sb.t_reach(steps, err[:, i, s, 0]) for s in range(AMP_SEEDS)] if i < len(AMPS) else "-"
        lines.append(f"amp {lab:22s}: steps to err<0.1  k=20 {tr20}  k=1 {tr1}")
    axs[1].set_xscale("log"); axs[1].set_yscale("log"); axs[1].set_ylim(1e-3, 3)
    axs[1].axhline(0.1, color="0.5", ls=":", lw=1)
    axs[1].set_xlabel("training step"); axs[1].set_ylabel("relative error at k = 20")
    axs[1].set_title("k=20 is slow whatever its amplitude (ReLU + Adam)"); axs[1].legend(fontsize=8)
    fig.savefig(f"{sb.FIG}/e2_frequency_sweep.png"); plt.close(fig)
    open(f"{sb.RES}/e2_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
