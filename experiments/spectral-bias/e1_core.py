"""E1: f = sin x + 0.3 sin 20x. Does the net learn k=1 before k=20? 5 seeds x {ReLU, tanh} x {Adam, plain GD}."""
import numpy as np
import sb

SEEDS, KMAX = 10, 40  # G1: was 5
CONFIGS = {  # name: (act, opt, lr, steps)
    "relu_adam": ("relu", "adam", 1e-3, 30000),
    "tanh_adam": ("tanh", "adam", 1e-3, 30000),
    "relu_gd": ("relu", "gd", 0.1, 100000),
    "tanh_gd": ("tanh", "gd", 0.1, 100000),
}
y = sb.target({1: 1.0, 20: 0.3})


def run():
    for name, (act, opt, lr, steps) in CONFIGS.items():
        r = sb.train(y[None].repeat(SEEDS, 1), act=act, opt=opt, lr=lr, steps=steps)
        err = sb.freq_error(r["out"], y.numpy())[..., :KMAX + 1]  # (L, seeds, k)
        amp = np.abs(sb.spectrum(r["out"]))[..., :KMAX + 1]
        np.savez_compressed(f"{sb.RES}/e1_{name}.npz", steps=r["steps"], err=err, amp=amp,
                            loss=r["loss"], out0=r["out"][:, 0])
        print("done", name, flush=True)


def plot():
    plt = sb.style()
    D = {n: np.load(f"{sb.RES}/e1_{n}.npz") for n in CONFIGS}
    x = sb.X.numpy()
    lines = []

    # 1. snapshots of the fit (ReLU + Adam, seed 0)
    d = D["relu_adam"]
    show = [0, 30, 300, 3000, 10000, 30000]
    fig, axs = plt.subplots(2, 3, figsize=(12, 5.5), sharex=True, sharey=True)
    for ax, t in zip(axs.flat, show):
        i = np.searchsorted(d["steps"], t)
        ax.plot(x, y, color="0.75", lw=2.5, label="target")
        ax.plot(x, d["out0"][i], color="k", lw=1.2, label="network")
        ax.set_title(f"step {d['steps'][i]}")
    axs[0, 0].legend(loc="lower right", fontsize=8)
    fig.suptitle("ReLU MLP fitting sin x + 0.3 sin 20x (Adam): smooth part first, wiggles much later")
    fig.savefig(f"{sb.FIG}/e1_fit_snapshots.png"); plt.close(fig)

    # 2. per-frequency error vs step, all configs, mean and min/max over seeds
    fig, axs = plt.subplots(2, 2, figsize=(11, 7), sharey=True)
    for ax, (n, d) in zip(axs.flat, D.items()):
        for k, c in ((1, sb.C_LOW), (20, sb.C_HIGH)):
            e = d["err"][:, :, k]
            st = np.maximum(d["steps"], 0.8)
            ax.plot(st, e.mean(1), color=c, label=f"k = {k}")
            ax.fill_between(st, e.min(1), e.max(1), color=c, alpha=0.2)
            tr = [sb.t_reach(d["steps"], e[:, s]) for s in range(e.shape[1])]
            lines.append(f"{n:10s} k={k:2d}: steps to err<0.1 per seed = {tr}")
        ax.set_xscale("log"); ax.set_yscale("log"); ax.set_ylim(1e-3, 3)
        ax.axhline(0.1, color="0.5", ls=":", lw=1)
        ax.set_title(n.replace("_", " + ")); ax.set_xlabel("training step")
    axs[0, 0].set_ylabel("relative error of Fourier coefficient"); axs[1, 0].set_ylabel("relative error")
    axs[0, 0].legend()
    fig.suptitle(f"Per-frequency error |c_k(net) - c_k(f)| / |c_k(f)|  ({SEEDS} seeds, band = min..max)")
    fig.savefig(f"{sb.FIG}/e1_freq_error_curves.png"); plt.close(fig)

    # 3. spectrum over training (not an STFT spectrogram): amplitude of every frequency in the network output over training
    fig, axs = plt.subplots(1, 2, figsize=(12, 4.2))
    for ax, n in zip(axs, ("relu_adam", "relu_gd")):
        d = D[n]
        st = np.maximum(d["steps"], 0.8)
        im = ax.pcolormesh(st, np.arange(d["amp"].shape[-1]), np.log10(d["amp"][:, 0].T + 1e-4),
                           shading="nearest", cmap="magma", vmin=-3, vmax=0)
        ax.set_xscale("log"); ax.set_xlabel("training step"); ax.set_ylabel("frequency k")
        ax.set_title(f"log10 |c_k(network)|, {n.replace('_', ' + ')}, seed 0"); ax.grid(False)
    fig.colorbar(im, ax=axs, shrink=0.85)
    fig.savefig(f"{sb.FIG}/e1_spectrum_over_training.png"); plt.close(fig)

    # 4. loss with the plateau predicted by "k=1 learned, k=20 not yet" = energy of 0.3 sin 20x
    fig, ax = plt.subplots(figsize=(7, 4))
    for n, d in D.items():
        ax.plot(np.arange(1, len(d["loss"]) + 1), d["loss"].mean(1), label=n.replace("_", " + "))
    ax.axhline(0.3 ** 2 / 2, color="k", ls="--", lw=1, label="0.3²/2 = energy of the k=20 term")
    ax.set_xscale("log"); ax.set_yscale("log"); ax.set_xlabel("training step"); ax.set_ylabel("MSE (mean of seeds)")
    ax.legend(fontsize=8); ax.set_title("The loss plateau is exactly the unlearned high frequency")
    fig.savefig(f"{sb.FIG}/e1_loss_plateau.png"); plt.close(fig)

    open(f"{sb.RES}/e1_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
