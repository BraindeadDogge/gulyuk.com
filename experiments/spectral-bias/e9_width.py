"""E9 (G2): width sweep. Does a wider network change its kernel less during training ("lazy" regime), and does the
frozen-initial-kernel (NTK) theory then predict learning times? Plain GD, ReLU, depth 3, run on the Apple GPU.
Learning rate is set per width so that 2*eta*lam_max/N = 1 (the stiffest mode is critically damped): with PyTorch's
default init the NTK grows with width, so a fixed lr would diverge for wide nets."""
import numpy as np
import torch
import sb
from e3_ntk import rq_batch

WIDTHS = [32, 64, 128, 256, 512, 1024, 2048]
SEEDS, STEPS, DEVICE = 3, 30000, sb.GPU
# 2*eta*lam_max/N at init. 1.0 = main run; "low" = 0.2, far from the stability limit 2 (run: python e9_width.py low)
SHARP, TAG = (0.2, "_low") if "low" in __import__("sys").argv else (1.0, "")
KS = [1, 4, 8]  # pure sin(kx) targets; plus the E1 target f
f = sb.target({1: 1.0, 20: 0.3})
x = sb.X.numpy()


def targets():
    ys = [torch.sin(k * sb.X) for k in KS] + [f]
    return torch.stack([y for y in ys for _ in range(SEEDS)])  # net j: target j // SEEDS


def predict(K0, r0, steps, eta):
    """Error under linearised GD with the frozen init kernel, at the given steps: (L, n)."""
    lam, V = np.linalg.eigh(K0)
    decay = np.clip(1 - 2 * eta * np.clip(lam, 0, None) / sb.N, -1, 1)
    a0 = V.T @ r0
    return np.stack([V @ (decay ** t * a0) for t in steps])


def run():
    Y = targets()
    B = len(Y)
    for w in WIDTHS:
        K0 = sb.ntk(sb.BatchMLP(B, 1, w, 3, "relu", 0))  # same init as the run below (seed 0)
        lmax = np.linalg.eigvalsh(K0)[:, -1]
        eta = float(SHARP * sb.N / (2 * lmax.max()))
        r = sb.train(Y, width=w, opt="gd", lr=eta, steps=STEPS, device=DEVICE)
        KT = sb.ntk(r["net"])
        np.savez_compressed(f"{sb.RES}/e9_width{w}{TAG}.npz", steps=r["steps"], out=r["out"], K0=K0, KT=KT,
                            eta=eta, lmax=lmax)
        print(f"done width {w}: eta {eta:.4g}, lam_max {lmax.mean():.4g}", flush=True)


def plot():
    plt = sb.style()
    Y = targets().numpy()
    lines, rows = [], []
    for w in WIDTHS:
        d = np.load(f"{sb.RES}/e9_width{w}{TAG}.npz")
        steps, out, K0, KT, eta = d["steps"], d["out"], d["K0"], d["KT"], float(d["eta"])
        change = np.linalg.norm(KT - K0, axis=(1, 2)) / np.linalg.norm(K0, axis=(1, 2))
        unit = lambda K: K / np.linalg.norm(K, axis=(1, 2))[:, None, None]
        shape = np.linalg.norm(unit(KT) - unit(K0), axis=(1, 2))  # change of the kernel's shape, scale removed
        sharp0 = 2 * eta * np.linalg.eigvalsh(K0)[:, -1] / sb.N
        sharpT = 2 * eta * np.linalg.eigvalsh(KT)[:, -1] / sb.N
        fin = {k: [sb.freq_error(out[-1, i * SEEDS + s], Y[i * SEEDS + s])[k] for s in range(SEEDS)] for i, k in enumerate(KS)}
        q0, qT = rq_batch(K0), rq_batch(KT)
        ks = np.arange(1, 65)
        slope = [np.polyfit(np.log(ks[2:40]), np.log(q[2:40]), 1)[0] for q in q0]
        ratio = {}
        for i, k in enumerate(KS):
            rs = []
            for s in range(SEEDS):
                j = i * SEEDS + s
                pred = predict(K0[j], out[0, j] - Y[j], steps, eta) + Y[j]
                ta = sb.t_reach(steps, sb.freq_error(out[:, j], Y[j])[:, k])
                tp = sb.t_reach(steps, sb.freq_error(pred, Y[j])[:, k])
                rs.append(ta / tp if np.isfinite(ta) and np.isfinite(tp) else np.nan)
            ratio[k] = rs
        fj = slice(len(KS) * SEEDS, (len(KS) + 1) * SEEDS)  # nets trained on f
        e20, e20p = [], []
        for j in range(fj.start, fj.stop):
            pred = predict(K0[j], out[0, j] - Y[j], steps, eta) + Y[j]
            e20.append(sb.freq_error(out[-1, j], Y[j])[20]); e20p.append(sb.freq_error(pred[-1], Y[j])[20])
        g20 = qT[fj, 19] / q0[fj, 19]
        finp = {}
        for i, k in enumerate(KS):
            finp[k] = [sb.freq_error(predict(K0[j], out[0, j] - Y[j], steps[-1:], eta)[0] + Y[j], Y[j])[k]
                       for j in range(i * SEEDS, (i + 1) * SEEDS)]
        rows.append(dict(shape=shape, sharpT=sharpT, w=w, change=change, slope=slope, ratio=ratio, e20=e20, e20p=e20p, g20=g20, eta=eta))
        lines.append(f"width {w:4d}: 2*eta*lam_max/N init {sharp0.mean():.2f} -> end {sharpT.mean():.2f} "
                     f"(stability limit 2); kernel shape change {shape.mean():.3f}; final own-k error actual vs frozen-NTK: "
                     + "; ".join(f"k={k} {np.mean(fin[k]):.3g} vs {np.mean(finp[k]):.3g}" for k in KS))
        lines.append(f"width {w:4d}: lr {eta:.4g}; kernel change |K_T-K_0|/|K_0| mean {change.mean():.3f} "
                     f"(f-nets {change[fj].round(3).tolist()}); init slope of lam_k {np.mean(slope):.2f}; "
                     f"actual/predicted steps k=1 {np.round(ratio[1], 2).tolist()}, k=4 {np.round(ratio[4], 2).tolist()}, "
                     f"k=8 {np.round(ratio[8], 2).tolist()}; f-target k=20 error at step {STEPS}: actual "
                     f"{np.round(e20, 3).tolist()}, frozen-NTK {np.round(e20p, 3).tolist()}; lam_20 growth {g20.round(1).tolist()}")

    W = np.array(WIDTHS)
    fig, axs = plt.subplots(1, 4, figsize=(20, 4.4))
    ch = np.array([r["change"] for r in rows])  # (widths, nets)
    axs[0].plot(W, ch.mean(1), "o-", color="k")
    axs[0].fill_between(W, ch.min(1), ch.max(1), color="k", alpha=0.15)
    sl = np.polyfit(np.log(W), np.log(ch.mean(1)), 1)[0]
    lines.append(f"kernel change vs width: log-log slope {sl:.2f} (lazy-regime theory: about -0.5)")
    axs[0].set_xscale("log", base=2); axs[0].set_yscale("log"); axs[0].set_xlabel("width (neurons per layer)")
    axs[0].set_ylabel("|K_end − K_init| / |K_init|"); axs[0].set_title(f"Kernel change in {STEPS} GD steps (slope {sl:.2f})")
    for k, c in zip(KS, (sb.C_LOW, "#7b3fbf", sb.C_HIGH)):
        v = np.array([r["ratio"][k] for r in rows])
        axs[1].plot(W, np.nanmean(v, 1), "o-", color=c, label=f"pure sin({k}x)")
        axs[1].plot(np.repeat(W, SEEDS), v.ravel(), ".", color=c, alpha=0.4)
    axs[1].axhline(1, color="0.5", ls="--", lw=1); axs[1].set_xscale("log", base=2); axs[1].set_yscale("log")
    axs[1].set_xlabel("width"); axs[1].set_ylabel("actual steps / frozen-NTK predicted steps")
    axs[1].set_title("Does the frozen-kernel theory become exact?"); axs[1].legend(fontsize=8)
    e20 = np.array([r["e20"] for r in rows]); e20p = np.array([r["e20p"] for r in rows])
    axs[2].plot(W, e20.mean(1), "o-", color=sb.C_HIGH, label="actual network")
    axs[2].plot(W, e20p.mean(1), "s--", color="0.4", label="frozen-NTK prediction")
    axs[2].set_xscale("log", base=2); axs[2].set_yscale("log"); axs[2].set_xlabel("width")
    axs[2].set_ylabel(f"k=20 relative error at step {STEPS}"); axs[2].legend(fontsize=8)
    axs[2].set_title("Target sin x + 0.3 sin 20x: ripple progress")
    g = np.array([r["g20"] for r in rows])
    axs[3].plot(W, g.mean(1), "o-", color=sb.C_HIGH)
    axs[3].fill_between(W, g.min(1), g.max(1), color=sb.C_HIGH, alpha=0.15)
    axs[3].axhline(1, color="0.5", ls="--", lw=1)
    axs[3].set_xscale("log", base=2); axs[3].set_yscale("log"); axs[3].set_xlabel("width")
    axs[3].set_ylabel("λ_20(end) / λ_20(init)"); axs[3].set_title("Kernel adaptation at the ripple's frequency")
    fig.suptitle(f"Width sweep, plain GD, 2ηλ_max/N = {SHARP} at init ({SEEDS} seeds, {STEPS} steps)")
    fig.savefig(f"{sb.FIG}/e9_width{TAG}.png"); plt.close(fig)

    fig, ax = plt.subplots(figsize=(7, 4.4))
    for r, c in zip(rows, plt.get_cmap("viridis")(np.linspace(0, 0.9, len(rows)))):
        d = np.load(f"{sb.RES}/e9_width{r['w']}{TAG}.npz")
        q = rq_batch(d["K0"][:1])[0]
        ax.loglog(np.arange(1, 65), q / q[0], color=c, label=f"width {r['w']}, slope {np.mean(r['slope']):.2f}")
    ax.set_xlabel("frequency k"); ax.set_ylabel("λ_k / λ_1 at init"); ax.legend(fontsize=7)
    ax.set_title("The k⁻² ordering of the initial kernel holds at every width")
    fig.savefig(f"{sb.FIG}/e9_width_init_spectrum.png"); plt.close(fig)
    sh = np.array([r["shape"] for r in rows]); sT = np.array([r["sharpT"] for r in rows])
    lines.append(f"shape change vs width: log-log slope {np.polyfit(np.log(W), np.log(sh.mean(1)), 1)[0]:.2f}; "
                 f"end sharpness 2*eta*lam_max/N per width {sT.mean(1).round(2).tolist()}")
    open(f"{sb.RES}/e9_summary{TAG}.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
