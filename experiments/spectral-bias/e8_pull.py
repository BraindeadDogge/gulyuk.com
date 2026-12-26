"""E8: the 'pull' of one gradient step, per frequency. At init, take ONE real GD step (lr 0.1) on the E1 target and
measure which part of the error it removes at each frequency:  rho_k = -Re(dc_k * conj(r_k)) / |r_k|^2,
where r = net - f is the error before the step and dc_k the change of the output's k-th Fourier coefficient.
(a) real target: the error is mostly k=1, so the k=20 number mixes its own pull with cross-talk from fixing k=1.
(b) isolated: target = f0 + 0.3 sin(kx), so the error is a pure sinusoid at k and rho_k is that frequency's own pull.
    Theory (E3): rho_k ~ 2 eta lam_k / N."""
import numpy as np
import torch
import sb

SEEDS, ETA = 20, 0.1
KS = np.arange(1, 41)
f = sb.target({1: 1.0, 20: 0.3})


def run():
    res = {}
    for act in ("relu", "tanh"):
        net = sb.BatchMLP(SEEDS, 1, 128, 3, act, seed=0)
        inp = sb.X[None, :, None].expand(SEEDS, -1, -1)
        with torch.no_grad():
            f0 = net(inp).numpy().copy()
        opt = torch.optim.SGD(net.parameters(), lr=ETA)
        ((net(inp) - f) ** 2).mean(1).sum().backward(); opt.step()
        with torch.no_grad():
            f1 = net(inp).numpy().copy()
        res[f"{act}_f0"], res[f"{act}_f1"] = f0, f1
        iso = []
        for k in KS:
            net = sb.BatchMLP(SEEDS, 1, 128, 3, act, seed=0)  # same init as above
            yk = torch.as_tensor(f0) + 0.3 * torch.sin(k * sb.X)
            opt = torch.optim.SGD(net.parameters(), lr=ETA)
            ((net(inp) - yk) ** 2).mean(1).sum().backward(); opt.step()
            with torch.no_grad():
                dck = sb.spectrum(net(inp).numpy() - f0)[:, k]
            iso.append(np.real(dck * np.conj(sb.spectrum(-0.3 * np.sin(k * sb.X.numpy()))[k])) / 0.3 ** 2 * -1)
        res[f"{act}_iso"] = np.array(iso).T  # (seeds, len(KS))
    np.savez_compressed(f"{sb.RES}/e8_pull.npz", **res)
    print("done", flush=True)


def plot():
    plt = sb.style()
    d = np.load(f"{sb.RES}/e8_pull.npz")
    fy = f.numpy()
    lines = []
    e3 = np.load(f"{sb.RES}/e3_ntk.npz")
    fig, axs = plt.subplots(1, 3, figsize=(18, 4.5))
    for j, (act, c) in enumerate((("relu", sb.C_LOW), ("tanh", "#7b3fbf"))):
        f0, f1 = d[f"{act}_f0"], d[f"{act}_f1"]
        r, dc = sb.spectrum(f0 - fy), sb.spectrum(f1 - f0)
        rho = -np.real(dc * np.conj(r)) / np.abs(r) ** 2  # (seeds, k)
        for k in (1, 20):
            v = rho[:, k]
            lines.append(f"{act}: one GD step removes {100 * v.mean():.3f}% of the error at k={k} "
                         f"(seeds: min {100 * v.min():.3f}%, max {100 * v.max():.3f}%); "
                         f"at that rate learning (err<0.1) takes ~{np.log(10) / v.mean():.0f} steps")
        lines.append(f"{act}: pull ratio k=1 / k=20 = {rho[:, 1].mean() / rho[:, 20].mean():.0f}")
        iso = d[f"{act}_iso"]
        axs[0].plot(KS, iso.mean(0), "o-", ms=3, color=c, label=f"{act}: one real step (mean of {SEEDS} seeds)")
        axs[0].plot(KS, 2 * ETA * e3[f"{act}_rq"][:40] / sb.N, "--", color=c, lw=1, label=f"{act}: NTK 2ηλ_k/N (seed 0)")
        sl = np.polyfit(np.log(KS[2:]), np.log(iso.mean(0)[2:]), 1)[0]
        lines.append(f"{act} isolated pull: k=1 {100 * iso[:, 0].mean():.2f}%, k=20 {100 * iso[:, 19].mean():.4f}%, "
                     f"ratio {iso[:, 0].mean() / iso[:, 19].mean():.0f}; log-log slope k=3..40 {sl:.2f}; "
                     f"steps to learn k=20 at that rate ~{np.log(10) / iso[:, 19].mean():.0f}")
        axs[1].bar(np.array([0, 1]) + 0.38 * j, [rho[:, 1].mean(), rho[:, 20].mean()], 0.36, color=c,
                   yerr=[rho[:, 1].std(), rho[:, 20].std()], label=act)
        if act == "relu":
            k = np.arange(1, 41)
            axs[2].semilogy(k, np.abs(r[:, 1:41]).mean(0), color="0.6", label="error before the step |r_k|")
            axs[2].semilogy(k, np.abs(dc[:, 1:41]).mean(0), color=c, label="change made by one step |Δc_k|")
    axs[0].set_xscale("log"); axs[0].set_yscale("log"); axs[0].set_xlabel("frequency k of the error")
    axs[0].set_ylabel("share of the error removed by one step"); axs[0].legend(fontsize=7)
    axs[0].set_title("Own pull of each frequency (error = pure sin kx)")
    axs[1].axhline(0, color="k", lw=0.8); axs[1].set_yscale("symlog", linthresh=0.01)
    axs[1].set_xticks([0.19, 1.19], ["k = 1", "k = 20"]); axs[1].legend()
    axs[1].set_ylabel("share of the error removed (negative = made worse)")
    axs[1].set_title("Real target sin x + 0.3 sin 20x: fixing k=1 pushes k=20 the wrong way", fontsize=10)
    axs[2].set_xlabel("frequency k"); axs[2].legend(fontsize=8)
    axs[2].set_title("ReLU, real target: the step changes mostly low frequencies")
    fig.savefig(f"{sb.FIG}/e8_pull.png"); plt.close(fig)
    open(f"{sb.RES}/e8_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
