"""E14 (G5): depth. ReLU nets of width 128 with 1 ... 8 hidden layers.
Kernel at init (measured, and the infinite-width formula from E12), then a frequency sweep with Adam.
Literature: Bietti & Bach (ICLR 2021) prove the eigenvalue decay of ReLU NTKs does not depend on depth."""
import numpy as np
import torch
import sb
from e3_ntk import rq_batch
from e12_theory import ntk_inf

DEPTHS, KS, SEEDS, STEPS = [1, 2, 3, 4, 6, 8], [1, 2, 4, 8, 12, 16, 20, 24], 3, 30000
EIG = slice(9, 80)  # eigenvalue index range for the slope (frequencies 5 ... 40)


def run():
    res = {}
    x = sb.X.numpy().astype(np.float64)
    y = torch.stack([sb.target({k: 1.0}) for k in KS for _ in range(SEEDS)])
    kk = np.repeat(KS, SEEDS)
    for L in DEPTHS:
        res[f"d{L}_Kinf"] = ntk_inf(x, x, L)
        res[f"d{L}_rq"] = rq_batch(sb.ntk(sb.BatchMLP(5, 1, 128, L, "relu", 0)))
        r = sb.train(y, depth=L, steps=STEPS)
        res[f"d{L}_err"] = sb.freq_error(r["out"], y.numpy())[:, np.arange(len(kk)), kk]
        res["steps"] = r["steps"]
        print("done depth", L, flush=True)
    np.savez_compressed(f"{sb.RES}/e14_depth.npz", k=kk, **res)


def plot():
    from e13_robust import medians, slope
    plt = sb.style()
    d = np.load(f"{sb.RES}/e14_depth.npz")
    lines = []
    cmap = plt.get_cmap("plasma")
    fig, axs = plt.subplots(1, 3, figsize=(18, 4.6))
    for i, L in enumerate(DEPTHS):
        c = cmap(i / len(DEPTHS))
        w = np.arange(1, sb.N + 1) / 2
        ev = np.linalg.eigvalsh(d[f"d{L}_Kinf"])[::-1]
        x = sb.X.numpy().astype(np.float64)
        e128 = np.linalg.eigvalsh(ntk_inf(x, x, L, 128))[::-1]  # mean kernel at width 128 (cheap, not stored)
        axs[0].loglog(w[:128], e128[:128] / e128[0], color=c, label=f"depth {L}")
        axs[0].loglog(w[:128], ev[:128] / ev[0], ":", color=c, lw=1)
        sl_inf = np.polyfit(np.log(w[EIG]), np.log(ev[EIG]), 1)[0]
        sl_128 = np.polyfit(np.log(w[EIG]), np.log(e128[EIG]), 1)[0]
        q = d[f"d{L}_rq"]
        sl_emp = [np.polyfit(np.log(np.arange(3, 41)), np.log(r[2:40]), 1)[0] for r in q]
        ks, med = medians(d["steps"], d[f"d{L}_err"], d["k"], 0.1, sb.t_reach)
        axs[1].loglog(ks, med, "o-", color=c, label=f"depth {L}: p = {slope(ks, med):.2f}")
        lines.append(f"depth {L}: eigenvalue slope (ω 5..40) formula infinite width {sl_inf:.3f}, width 128 {sl_128:.3f}; Rayleigh λ_k slope at init "
                     f"(k 3..40, 5 seeds) {np.mean(sl_emp):.3f} [{min(sl_emp):.3f}, {max(sl_emp):.3f}]; "
                     f"λ1/λ20 {np.round(q[:, 0] / q[:, 19]).tolist()}; Adam median steps {dict(zip(ks.tolist(), med.tolist()))}; "
                     f"slope {slope(ks, med):.2f}")
        axs[2].plot(L, np.mean(sl_emp), "o", color=c); axs[2].plot(L, sl_inf, "x", color=c, ms=9)
        axs[2].plot(L, sl_128, "+", color=c, ms=11)
    axs[0].set_xlabel("frequency ω of the eigenvector"); axs[0].set_ylabel("eigenvalue / largest")
    axs[0].set_title("ReLU kernel eigenvalues by depth (formula; solid width 128, dotted ∞)"); axs[0].legend(fontsize=8)
    axs[1].set_xlabel("frequency k of target sin(kx)"); axs[1].set_ylabel("steps until error < 0.1 (median of 3)")
    axs[1].set_title("ReLU + Adam, width 128: learning time by depth"); axs[1].legend(fontsize=8)
    axs[2].axhline(-2, color="0.5", ls=":"); axs[2].set_xlabel("number of hidden layers")
    axs[2].set_ylabel("slope of λ vs frequency"); axs[2].set_title("Decay exponent: o Rayleigh on sin(kx), + true eigenvalues w 128, x w ∞")
    fig.savefig(f"{sb.FIG}/e14_depth.png"); plt.close(fig)
    open(f"{sb.RES}/e14_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
