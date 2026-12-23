"""E6a staircase: equal-amplitude sum of sin(kx), k = 1, 2, 4, ..., 32 -> frequencies switch on one by one.
E6b chirp: sin(phi(x)) with local frequency rising 1 -> 25 from left to right -> learning sweeps across x.
(Chirp error is shown along x, NOT as a time-frequency spectrogram: that is topic 19.)"""
import numpy as np
import torch
import sb

KS, AMP, SEEDS, STEPS = [1, 2, 4, 8, 16, 32], 0.4, 5, 60000
CH_SEEDS, CH_STEPS, WIN = 5, 40000, 21  # G1: chirp seeds 3 -> 5
x = sb.X.numpy()
u = x + np.pi
chirp = np.sin(u + 6 * u ** 2 / np.pi)  # phi'(x) = 1 + 24u/(2pi): local frequency 1 at x=-pi, 25 at x=pi
omega = 1 + 24 * u / (2 * np.pi)


def local_rms(e):
    """RMS of e over a sliding window of WIN points along the last axis (edges: shorter window)."""
    w = np.ones(WIN)
    num = np.apply_along_axis(lambda r: np.convolve(r ** 2, w, "same"), -1, e)
    return np.sqrt(num / np.convolve(np.ones(e.shape[-1]), w, "same"))


def run():
    y = sb.target({k: AMP for k in KS})
    r = sb.train(y[None].repeat(SEEDS, 1), steps=STEPS)
    np.savez_compressed(f"{sb.RES}/e6_staircase.npz", steps=r["steps"], out=r["out"], loss=r["loss"])
    print("done staircase", flush=True)
    yc = torch.as_tensor(chirp, dtype=torch.float32)
    r = sb.train(yc[None].repeat(CH_SEEDS, 1), steps=CH_STEPS)
    np.savez_compressed(f"{sb.RES}/e6_chirp.npz", steps=r["steps"], out=r["out"])
    print("done chirp", flush=True)


def plot():
    plt = sb.style()
    lines = []
    y = sb.target({k: AMP for k in KS}).numpy()
    d = np.load(f"{sb.RES}/e6_staircase.npz")
    steps, out = d["steps"], d["out"]
    err = sb.freq_error(out, y)  # (L, seeds, k)
    st = np.maximum(steps, 0.8)
    cmap = plt.get_cmap("plasma")
    fig, axs = plt.subplots(1, 2, figsize=(14, 4.6))
    learned = {}
    for j, k in enumerate(KS):
        c = cmap(j / len(KS))
        axs[0].plot(st, err[:, :, k].mean(1), color=c, label=f"k = {k}")
        axs[0].fill_between(st, err[:, :, k].min(1), err[:, :, k].max(1), color=c, alpha=0.15)
        tr = [sb.t_first(steps, err[:, s, k]) for s in range(SEEDS)]
        strict = [sb.t_reach(steps, err[:, s, k]) for s in range(SEEDS)]
        learned[k] = np.nanmedian(tr)
        lines.append(f"staircase k={k:2d}: first below 0.1 at steps {tr}; strict (never above again) {strict}")
        axs[1].plot(st, np.abs(sb.spectrum(out[:, 0]))[:, k], color=c, label=f"k = {k}")
    ks = np.array(KS[1:]); tl = np.array([learned[k] for k in KS[1:]])
    ok = np.isfinite(tl)
    lines.append(f"staircase log-log slope of learning time vs k (k>=2): {np.polyfit(np.log(ks[ok]), np.log(tl[ok]), 1)[0]:.2f}")
    axs[0].set_xscale("log"); axs[0].set_yscale("log"); axs[0].set_ylim(1e-3, 3)
    axs[0].axhline(0.1, color="0.5", ls=":", lw=1); axs[0].legend(fontsize=8, ncol=2)
    axs[0].set_xlabel("training step"); axs[0].set_ylabel("relative error of Fourier coefficient")
    axs[0].set_title(f"Equal amplitudes, {SEEDS} seeds: frequencies are learned strictly in order")
    axs[1].axhline(AMP, color="0.5", ls="--", lw=1, label="target amplitude")
    axs[1].set_xscale("log"); axs[1].set_xlabel("training step"); axs[1].set_ylabel("|c_k(network)|")
    axs[1].set_title("Amplitude of each frequency in the network output (seed 0)"); axs[1].legend(fontsize=8, ncol=2)
    fig.savefig(f"{sb.FIG}/e6_staircase.png"); plt.close(fig)

    # snapshots: the fit at the moments when each next frequency has been learned
    fig, axs = plt.subplots(2, 3, figsize=(14, 5.5), sharex=True, sharey=True)
    for ax, k in zip(axs.flat, KS):
        t = learned[k]
        i = np.searchsorted(steps, t) if np.isfinite(t) else len(steps) - 1
        ax.plot(x, y, color="0.75", lw=2.2); ax.plot(x, out[i, 0], color="k", lw=1)
        ax.set_title(f"step {steps[i]}: k = {k} reached (median of seeds)", fontsize=10)
    fig.suptitle("Staircase target (grey) and network (black): detail is added one octave at a time")
    fig.savefig(f"{sb.FIG}/e6_staircase_snapshots.png"); plt.close(fig)

    # chirp
    d = np.load(f"{sb.RES}/e6_chirp.npz")
    steps, out = d["steps"], d["out"]
    le = local_rms(out - chirp)  # (L, seeds, N)
    thr = 0.1 / np.sqrt(2)  # 10% of the RMS of a unit sine
    t_x = np.array([[sb.t_first(steps, le[:, s, i], thr) for i in range(sb.N)] for s in range(CH_SEEDS)], float)
    t_x_strict = np.array([[sb.t_reach(steps, le[:, s, i], thr) for i in range(sb.N)] for s in range(CH_SEEDS)], float)
    fig, axs = plt.subplots(1, 3, figsize=(17, 4.6))
    im = axs[0].pcolormesh(x, np.maximum(steps, 0.8), np.log10(le[:, 0] + 1e-4), shading="nearest",
                           cmap="magma_r", vmin=-2.5, vmax=0)
    axs[0].set_yscale("log"); axs[0].set_xlabel("x"); axs[0].set_ylabel("training step"); axs[0].grid(False)
    axs[0].set_title("log10 local error of the network along x (seed 0)")
    fig.colorbar(im, ax=axs[0])
    sec = axs[0].secondary_xaxis("top", functions=(lambda v: 1 + 24 * (v + np.pi) / (2 * np.pi),
                                                   lambda w: (w - 1) * 2 * np.pi / 24 - np.pi))
    sec.set_xlabel("local frequency")
    for t, a in ((300, 0.3), (3000, 0.6), (CH_STEPS, 1.0)):
        i = np.searchsorted(steps, t)
        axs[1].plot(x, out[i, 0], color="k", alpha=a, lw=1, label=f"step {steps[i]}")
    axs[1].plot(x, chirp, color=sb.C_HIGH, lw=0.8, alpha=0.5, label="target (chirp)")
    axs[1].legend(fontsize=7, loc="lower left"); axs[1].set_title("Left (slow) part is fitted first")
    med = np.nanmedian(t_x, 0)
    axs[2].plot(omega, med, color="k", lw=1.2, label="chirp: first time local error at x < 10% (median of seeds)")
    sw = np.load(f"{sb.RES}/e2_sweep_relu_adam.npz")
    tr = np.array([sb.t_reach(sw["steps"], sw["err"][:, i]) for i in range(len(sw["k"]))], float)
    axs[2].plot(sw["k"], tr, "o", color=sb.C_LOW, ms=4, alpha=0.6, label="pure sin(kx) (E2), same network")
    axs[2].set_xscale("log"); axs[2].set_yscale("log"); axs[2].set_xlim(0.9, 30)
    axs[2].set_xlabel("(local) frequency"); axs[2].set_ylabel("steps until learned"); axs[2].legend(fontsize=7)
    axs[2].set_title("Learned left to right, but not a clean k² law", fontsize=10)
    fig.savefig(f"{sb.FIG}/e6_chirp.png"); plt.close(fig)
    for w in (2, 5, 10, 15, 20, 24):
        i = np.argmin(np.abs(omega - w))
        lines.append(f"chirp: local frequency {w:2d} (x={x[i]:+.2f}) first below threshold at {t_x[:, i].tolist()}; "
                     f"strict {t_x_strict[:, i].tolist()}")
    ok = np.isfinite(med) & (omega > 2)
    lines.append(f"chirp log-log slope of time vs local frequency (omega>2): "
                 f"{np.polyfit(np.log(omega[ok]), np.log(med[ok]), 1)[0]:.2f}")
    open(f"{sb.RES}/e6_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
