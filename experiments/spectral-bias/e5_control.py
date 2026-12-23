"""E5 (control): is the bias in gradient descent or in the network?
A linear model g(x) = sum_k theta_k phi_k(x) on a Fourier basis, trained by the same full-batch GD on the same MSE.
plain:    phi_k = sin kx, cos kx          -> every frequency learns at the same speed (no bias)
weighted: phi_k = (sin kx, cos kx) / k    -> NTK eigenvalue ~ 1/k^2, like the network -> bias reappears, time ~ k^2"""
import numpy as np
import sb

ETA, STEPS, KMAX = 0.1, 100000, 64
x = sb.X.numpy().astype(np.float64)
KS = [1, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48]


def basis(weighted):
    cols = [np.ones_like(x)]
    for k in range(1, KMAX + 1):
        w = 1 / k if weighted else 1.0
        cols += [w * np.sin(k * x), w * np.cos(k * x)]
    return np.stack(cols, 1)  # (N, 2*KMAX+1)


def train_linear(Phi, Y, steps=STEPS):
    """Plain GD on mean squared error for many targets at once. Y: (N, T). Returns outputs at log steps."""
    th = np.zeros((Phi.shape[1], Y.shape[1]))
    keep, outs = set(sb.log_steps(steps)), {}
    for t in range(steps + 1):
        out = Phi @ th
        if t in keep:
            outs[t] = out.T.copy()
        th -= ETA * (2 / len(x)) * Phi.T @ (out - Y)
    ts = sorted(outs)
    return np.array(ts), np.stack([outs[t] for t in ts])  # (L, T, N)


def run():
    f = sb.target({1: 1.0, 20: 0.3}).numpy().astype(np.float64)
    Ysweep = np.stack([np.sin(k * x) for k in KS], 1)
    res = {}
    for name in ("plain", "weighted"):
        Phi = basis(name == "weighted")
        steps, out = train_linear(Phi, np.concatenate([f[:, None], Ysweep], 1))
        res[name + "_steps"], res[name + "_out"] = steps, out
        print("done", name, flush=True)
    np.savez_compressed(f"{sb.RES}/e5_control.npz", **res)


def plot():
    plt = sb.style()
    d = np.load(f"{sb.RES}/e5_control.npz")
    f = sb.target({1: 1.0, 20: 0.3}).numpy()
    lines = []
    fig, axs = plt.subplots(1, 3, figsize=(16, 4.4))
    nn = np.load(f"{sb.RES}/e1_relu_gd.npz")
    panels = [("ReLU network + GD (E1, seed 0)", nn["steps"], nn["err"][:, 0])]
    for name, title in (("plain", "linear model, basis sin kx / cos kx"),
                        ("weighted", "linear model, basis (sin kx, cos kx) / k")):
        st, out = d[name + "_steps"], d[name + "_out"]
        panels.append((title, st, sb.freq_error(out[:, 0], f)))
    for ax, (title, st, err) in zip(axs, panels):
        for k, c in ((1, sb.C_LOW), (20, sb.C_HIGH)):
            ax.plot(np.maximum(st, 0.8), err[:, k], color=c, label=f"k = {k}")
            lines.append(f"{title}: k={k} learned at step {sb.t_reach(st, err[:, k])}")
        ax.set_xscale("log"); ax.set_yscale("log"); ax.set_ylim(1e-4, 3); ax.axhline(0.1, color="0.5", ls=":", lw=1)
        ax.set_title(title, fontsize=10); ax.set_xlabel("training step (plain GD, lr 0.1)")
    axs[0].set_ylabel("relative error of Fourier coefficient"); axs[0].legend()
    fig.suptitle("Same gradient descent, same target: the bias appears only when the model favours smooth shapes")
    fig.savefig(f"{sb.FIG}/e5_control_curves.png"); plt.close(fig)

    fig, ax = plt.subplots(figsize=(7, 4.5))
    sw = np.load(f"{sb.RES}/e2_sweep_relu_gd.npz")
    tr = np.array([sb.t_reach(sw["steps"], sw["err"][:, i]) for i in range(len(sw["k"]))], float)
    ax.plot(sw["k"], tr, "o", color=sb.C_HIGH, label="ReLU network + GD (E2)")
    for name, c, m in (("plain", "0.4", "s-"), ("weighted", "#7b3fbf", "^-")):
        st, out = d[name + "_steps"], d[name + "_out"]
        t = [sb.t_reach(st, np.abs(sb.spectrum(out[:, 1 + i]) - sb.spectrum(np.sin(k * sb.X.numpy())))[:, k]
                        / 1.0) for i, k in enumerate(KS)]
        ax.plot(KS, t, m, color=c, ms=4, label=f"linear model, {name} basis")
        lines.append(f"sweep {name}: " + ", ".join(f"k={k}: {v}" for k, v in zip(KS, t)))
    ax.set_xscale("log"); ax.set_yscale("log"); ax.set_xlabel("frequency k of target sin(kx)")
    ax.set_ylabel("steps until relative error < 0.1"); ax.legend(fontsize=8)
    ax.set_title("Flat for the plain basis, ~k² for the 1/k-weighted basis and the network")
    fig.savefig(f"{sb.FIG}/e5_control_sweep.png"); plt.close(fig)
    open(f"{sb.RES}/e5_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
