"""E4a: random Fourier features gamma(x) = [sin(bx), cos(bx)], b ~ N(0, sigma^2), remove the bias; too large sigma
overfits between training points.  E4b: with noisy labels, spectral bias acts as a regulariser (fit signal first,
noise later); Fourier features lose that."""
import numpy as np
import torch
import sb

SIGMAS = [0, 1, 3, 10, 30, 100]  # 0 = raw x input
SEEDS, NFEAT, NTRAIN, STEPS = 5, 64, 128, 20000  # G1: seeds 3 -> 5;  # 128 of 256 points: ~6 samples per period of sin 20x
NOISE = 0.3
f = sb.target({1: 1.0, 20: 0.3})
idx = torch.as_tensor(np.sort(np.random.default_rng(0).choice(sb.N, NTRAIN, replace=False)))


def features(sigma, seed):
    if sigma == 0:
        return sb.X[:, None]
    b = torch.as_tensor(np.random.default_rng(1000 + seed).normal(0, sigma, NFEAT), dtype=torch.float32)
    return torch.cat([torch.sin(sb.X[:, None] * b), torch.cos(sb.X[:, None] * b)], 1)


def run():
    # E4a: sigma sweep. Plain input (sigma 0) has d_in=1, others 2*NFEAT: train separately, one batch per sigma.
    # speed: train on the full grid (as E1).  generalisation: train on NTRAIN random points, test on the rest.
    for s in SIGMAS:
        full = torch.stack([features(s, i) for i in range(SEEDS)])  # (seeds, N, d)
        r = sb.train(f[None].repeat(SEEDS, 1), inp=full, steps=STEPS)
        np.savez_compressed(f"{sb.RES}/e4a_speed_sigma{s}.npz", steps=r["steps"], out=r["out"])
        r = sb.train(f[idx][None].repeat(SEEDS, 1), inp=full[:, idx], eval_inp=full, steps=STEPS)
        np.savez_compressed(f"{sb.RES}/e4a_gen_sigma{s}.npz", steps=r["steps"], out=r["out"])
        print("done sigma", s, flush=True)
    # E4b: clean signal sin x, labels + N(0, NOISE^2) on the full grid; error measured against the clean signal
    clean = sb.target({1: 1.0})
    noisy = clean + NOISE * torch.as_tensor(np.random.default_rng(7).normal(size=(SEEDS, sb.N)), dtype=torch.float32)
    for s in (0, 10):
        inp = torch.stack([features(s, i) for i in range(SEEDS)])
        r = sb.train(noisy, inp=inp, steps=30000)
        np.savez_compressed(f"{sb.RES}/e4b_sigma{s}.npz", steps=r["steps"], out=r["out"], noisy=noisy.numpy())
        print("done noise sigma", s, flush=True)


def plot():
    plt = sb.style()
    x, fy = sb.X.numpy(), f.numpy()
    test = np.setdiff1d(np.arange(sb.N), idx.numpy())
    lines = []
    cmap = plt.get_cmap("plasma")

    fig, axs = plt.subplots(1, 3, figsize=(16, 4.4))
    fin_test, fin_train = [], []
    for j, s in enumerate(SIGMAS):
        d = np.load(f"{sb.RES}/e4a_speed_sigma{s}.npz")
        steps, out = d["steps"], d["out"]
        st = np.maximum(steps, 0.8)
        c = cmap(j / len(SIGMAS))
        lab = "raw x" if s == 0 else f"σ = {s}"
        err20 = sb.freq_error(out, fy)[..., 20]
        axs[0].plot(st, err20.mean(1), color=c, label=lab)
        g = np.load(f"{sb.RES}/e4a_gen_sigma{s}.npz")["out"][-1]  # (seeds, N) after STEPS
        test_mse = ((g[:, test] - fy[test]) ** 2).mean(-1)
        train_mse = ((g[:, idx] - fy[idx]) ** 2).mean(-1)
        fin_test.append(test_mse); fin_train.append(train_mse)
        lines.append(f"sigma {s:3}: full-grid steps to k=20 err<0.1 {[sb.t_reach(steps, err20[:, i]) for i in range(SEEDS)]}; "
                     f"{NTRAIN} pts -> train MSE {train_mse.round(5).tolist()}, held-out MSE {test_mse.round(4).tolist()}")
        if s in (0, 10, 100):
            axs[2].plot(x, g[0], color=c, lw=1, label=lab)
    xs = np.arange(len(SIGMAS))
    for arr, c, lab in ((fin_train, "0.5", "train points"), (fin_test, sb.C_HIGH, "held-out points")):
        arr = np.array(arr)
        axs[1].plot(xs, arr.mean(1), "o-", color=c, label=lab)
        axs[1].plot(np.repeat(xs, SEEDS), arr.ravel(), ".", color=c, alpha=0.4)
    axs[1].set_xticks(xs, ["raw x"] + [f"σ={s}" for s in SIGMAS[1:]])
    axs[0].set_xscale("log"); axs[0].set_yscale("log"); axs[0].set_ylim(1e-3, 3)
    axs[0].set_xlabel("training step"); axs[0].set_ylabel("relative error at k = 20"); axs[0].legend(fontsize=8)
    axs[0].set_title("Speed (full grid): larger σ learns k=20 sooner")
    axs[1].set_yscale("log"); axs[1].legend(fontsize=8); axs[1].set_ylabel(f"MSE after {STEPS} steps")
    axs[1].set_title(f"Generalisation: train on {NTRAIN} random points, test on the other {sb.N - NTRAIN}")
    axs[2].plot(x, fy, color="0.75", lw=2.5, label="target", zorder=0)
    axs[2].plot(x[idx], fy[idx], "k.", ms=3, label=f"{NTRAIN} training points")
    axs[2].set_ylim(-2, 2); axs[2].legend(fontsize=7, loc="lower right"); axs[2].set_title(f"fits after {STEPS} steps, seed 0")
    fig.savefig(f"{sb.FIG}/e4a_fourier_features.png"); plt.close(fig)

    clean = np.sin(x)
    fig, axs = plt.subplots(1, 3, figsize=(16, 4.4))
    for s, c in ((0, sb.C_LOW), (10, sb.C_HIGH)):
        d = np.load(f"{sb.RES}/e4b_sigma{s}.npz")
        steps, out, noisy = d["steps"], d["out"], d["noisy"]
        st = np.maximum(steps, 0.8)
        e_clean = ((out - clean) ** 2).mean(-1)
        e_train = ((out - noisy) ** 2).mean(-1)
        lab = "raw x" if s == 0 else f"Fourier features σ={s}"
        axs[0].plot(st, e_clean.mean(1), color=c, label=f"{lab}: vs clean sin x")
        axs[0].plot(st, e_train.mean(1), color=c, ls=":", label=f"{lab}: vs noisy labels")
        best = e_clean.mean(1).argmin()
        lines.append(f"noise, {lab}: best clean MSE {e_clean.mean(1)[best]:.4f} at step {steps[best]}, "
                     f"final clean MSE {e_clean.mean(1)[-1]:.4f}, final train MSE {e_train.mean(1)[-1]:.4f}")
        if s == 0:
            # spectrum of the fit at a few moments vs spectrum of the noisy labels
            amp_noise = np.abs(sb.spectrum(noisy[0]))
            axs[1].semilogy(amp_noise[:129], color="0.75", lw=1, label="noisy labels")
            for t, a in ((steps[best], 1.0), (steps[-1], 0.5)):
                i = np.searchsorted(steps, t)
                axs[1].semilogy(np.abs(sb.spectrum(out[i, 0]))[:129], color="k", alpha=a, lw=1, label=f"net, step {t}")
            axs[2].plot(x, noisy[0], ".", color="0.7", ms=2, label="noisy labels")
            axs[2].plot(x, out[best, 0], color=sb.C_LOW, lw=1.5, label=f"raw x, step {steps[best]} (best)")
            axs[2].plot(x, out[-1, 0], color="k", lw=0.8, alpha=0.6, label=f"raw x, step {steps[-1]}")
    axs[0].axhline(NOISE ** 2, color="0.5", ls="--", lw=1, label="noise variance")
    axs[0].set_xscale("log"); axs[0].set_yscale("log"); axs[0].set_ylim(1e-3, 1); axs[0].set_xlabel("training step"); axs[0].set_ylabel("MSE")
    axs[0].legend(fontsize=7); axs[0].set_title("Spectral bias = built-in early-stopping regulariser")
    axs[1].set_xlabel("frequency k"); axs[1].set_ylabel("|c_k|"); axs[1].legend(fontsize=7)
    axs[1].set_title("Signal (k=1) first, noise (all k) later"); axs[1].set_ylim(1e-4, 2)
    axs[2].legend(fontsize=7); axs[2].set_title("seed 0")
    fig.savefig(f"{sb.FIG}/e4b_noisy_labels.png"); plt.close(fig)
    open(f"{sb.RES}/e4_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
