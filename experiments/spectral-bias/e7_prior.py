"""E7: what does the network 'prefer' when the data say nothing?
E7a extrapolation: train on [-pi, pi) (E1 target), look at the output on [-2pi, 2pi].
E7b few points: 12 points of f = sin x + 0.3 sin 20x. f itself passes through them, yet which curve does the net draw?"""
import numpy as np
import torch
import sb

SEEDS, STEPS = 5, 30000  # G1: was 3
FEW_SEEDS, NPTS = 10, 12
f = sb.target({1: 1.0, 20: 0.3})
XE = torch.linspace(-2 * np.pi, 2 * np.pi, 1024)
PER = int(round((2 * np.pi / 20) / (XE[1] - XE[0]).item()))  # points per period of sin 20x
idx = torch.as_tensor(np.sort(np.random.default_rng(3).choice(sb.N, NPTS, replace=False)))


def ff(xs, sigma, seed):
    b = torch.as_tensor(np.random.default_rng(1000 + seed).normal(0, sigma, 64), dtype=torch.float32)
    return torch.cat([torch.sin(xs[:, None] * b), torch.cos(xs[:, None] * b)], 1)


CONFIGS = {  # name: (act, input builder)
    "relu": ("relu", lambda xs, s: xs[:, None]),
    "tanh": ("tanh", lambda xs, s: xs[:, None]),
    "relu_ff10": ("relu", lambda xs, s: ff(xs, 10, s)),
}


def ripple(v):
    """RMS of what is left after removing a one-period moving average of sin 20x: the 'ripple' content."""
    w = np.ones(PER) / PER
    smooth = np.apply_along_axis(lambda r: np.convolve(r, w, "same"), -1, v)
    return v - smooth


def run():
    res = {}
    for name, (act, build) in CONFIGS.items():
        inp = torch.stack([build(sb.X, s) for s in range(SEEDS)])
        ev = torch.stack([build(XE, s) for s in range(SEEDS)])
        r = sb.train(f[None].repeat(SEEDS, 1), inp=inp, eval_inp=ev, act=act, steps=STEPS)
        res[f"ext_{name}"] = r["out"][-1]
        print("done extrapolation", name, flush=True)
    for act in ("relu", "tanh"):
        full = sb.X[None, :, None].expand(FEW_SEEDS, -1, -1)
        r = sb.train(f[idx][None].repeat(FEW_SEEDS, 1), inp=full[:, idx], eval_inp=full, act=act, steps=20000)
        res[f"few_{act}"], res[f"few_{act}_loss"] = r["out"][-1], r["loss"][-1]
        print("done few points", act, flush=True)
    np.savez_compressed(f"{sb.RES}/e7_prior.npz", **res)


def tv(v):
    """Total variation: how far a pencil travels up and down drawing the curve. Unlike a Fourier share it does not
    count the jump between the two ends of a non-periodic curve as high frequency."""
    return np.abs(np.diff(v, axis=-1)).sum(-1)


SPAN = slice(int(idx[0]), int(idx[-1]) + 1)  # between the first and the last point: outside, the polynomial only extrapolates


def polynomial():
    """The degree-11 polynomial through the 12 points. In float64: on float32 input polyfit silently drops small singular
    values and returns a curve that misses the points."""
    z = sb.X.numpy().astype(float) / np.pi
    y = np.sin(np.pi * z) + 0.3 * np.sin(20 * np.pi * z); i = idx.numpy()
    p = np.polyval(np.polyfit(z[i], y[i], NPTS - 1), z)
    assert np.abs(p[i] - y[i]).max() < 1e-6, "the polynomial must pass through the points"
    return p


def plot():
    plt = sb.style()
    d = np.load(f"{sb.RES}/e7_prior.npz")
    xe = XE.numpy()
    fe = np.sin(xe) + 0.3 * np.sin(20 * xe)
    inside = np.abs(xe) < np.pi - 0.2
    edge = PER * (xe[1] - xe[0])  # the moving average is biased within one window of the array ends
    outside = (np.abs(xe) > np.pi + 0.2) & (np.abs(xe) < 2 * np.pi - edge)
    lines = [f"target ripple RMS (0.3 sin 20x): {np.sqrt((ripple(fe)[inside] ** 2).mean()):.3f}"]
    fig, axs = plt.subplots(3, 1, figsize=(12, 8.5), sharex=True)
    for ax, name in zip(axs, CONFIGS):
        o = d[f"ext_{name}"]
        rp = ripple(o)
        ri = np.sqrt((rp[:, inside] ** 2).mean(1)); ro = np.sqrt((rp[:, outside] ** 2).mean(1))
        lines.append(f"extrapolation {name}: ripple RMS inside {ri.round(3).tolist()}, outside {ro.round(3).tolist()}")
        ax.axvspan(-np.pi, np.pi, color="0.93", zorder=0, label="training range")
        ax.plot(xe, fe, color="0.7", lw=1, label="f continued")
        for s in range(SEEDS):
            ax.plot(xe, o[s], color=sb.C_LOW if name != "relu_ff10" else sb.C_HIGH, lw=1, alpha=0.8,
                    label=f"network ({SEEDS} seeds)" if s == 0 else None)
        ax.set_ylim(-4, 4); ax.set_title(f"{name}: ripple RMS inside {ri.mean():.2f}, outside {ro.mean():.2f}", fontsize=10)
    axs[0].legend(fontsize=7, loc="upper left", ncol=3); axs[-1].set_xlabel("x")
    fig.suptitle("Outside the data no network continues the ripple: ReLU goes on in straight lines, tanh levels off, "
                 "Fourier features give noise-like wiggles")
    fig.savefig(f"{sb.FIG}/e7_extrapolation.png"); plt.close(fig)

    x, fy = sb.X.numpy(), f.numpy()
    xi, yi = x[idx.numpy()], fy[idx.numpy()]
    poly = polynomial()
    fig, axs = plt.subplots(1, 2, figsize=(14, 4.6), sharey=True)
    for ax, act in zip(axs, ("relu", "tanh")):
        o = d[f"few_{act}"]
        ax.plot(x, fy, color="0.7", lw=1.2, label="true f (also passes through every point)")
        ax.plot(x, poly, color="#7b3fbf", lw=1, ls="--", label=f"polynomial of degree {NPTS - 1}")
        for s in range(FEW_SEEDS):
            ax.plot(x, o[s], color=sb.C_LOW, lw=0.9, alpha=0.6, label=f"network, {FEW_SEEDS} seeds" if s == 0 else None)
        ax.plot(xi, yi, "ko", ms=4, label=f"{NPTS} training points")
        ax.set_ylim(-2.5, 2.5); ax.set_title(f"{act}: up-and-down path between the end points — net {tv(o[:, SPAN]).mean():.1f}, "
                                             f"true f {tv(fy[SPAN]):.1f}, polynomial {tv(poly[SPAN]):.0f}", fontsize=10)
        lines.append(f"few points {act}: train MSE per seed {d[f'few_{act}_loss'].round(6).tolist()}; "
                     f"total variation between the first and the last point: net {tv(o[:, SPAN]).round(2).tolist()}, true f {tv(fy[SPAN]):.2f}, "
                     f"polynomial {tv(poly[SPAN]):.2f} (whole interval {tv(poly):.0f}), sin x alone {tv(np.sin(x[SPAN])):.2f}")
    axs[0].legend(fontsize=7, loc="lower right")
    fig.suptitle("Infinitely many curves pass through 12 points; the network picks a smooth one")
    fig.savefig(f"{sb.FIG}/e7_few_points.png"); plt.close(fig)
    open(f"{sb.RES}/e7_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
