"""E16: how much does the learning time of a harmonic depend on its amplitude a?
Target sin x + a sin(Kx); fit T = C a^q, the same way E15 fits T = C k^p. Adam at K = 20, plain GD at K = 8."""
import sys
import numpy as np
import torch
import sb
from e15_powerlaw import crossing

AMPS, SEEDS = [0.03, 0.1, 0.3, 1.0, 3.0, 10.0], 10
CASES = {"adam": (dict(opt="adam", lr=1e-3), 20, 60000), "gd": (dict(opt="gd", lr=0.1), 8, 60000)}


def run(name):
    kw, K, steps = CASES[name]
    y = torch.stack([sb.target({1: 1.0, K: a}) for a in AMPS for _ in range(SEEDS)])
    r = sb.train(y, steps=steps, seed=2000, device=sb.GPU, **kw)
    e = sb.freq_error(r["out"], y.numpy())
    np.savez_compressed(f"{sb.RES}/e16_{name}.npz", steps=r["steps"], err=e[:, :, [1, K]], a=np.repeat(AMPS, SEEDS))
    print("done", name, flush=True)


def plot():
    plt = sb.style()
    fig, axs = plt.subplots(1, 2, figsize=(12, 4.5))
    lines, rng = [], np.random.default_rng(0)
    for ax, (name, (kw, K, steps)) in zip(axs, CASES.items()):
        d = np.load(f"{sb.RES}/e16_{name}.npz")
        a, T = d["a"], np.array([crossing(d["steps"], e) for e in d["err"][:, :, 1].T])
        ax.loglog(a, T, "o", alpha=0.4, color=sb.C_HIGH)
        for lo, hi in ((0.03, 10), (0.1, 3)):
            good = [v for v in AMPS if lo <= v <= hi and np.isfinite(T[a == v]).all()]
            la = np.log(np.repeat(good, SEEDS)); G = [np.log(T[a == v]) for v in good]
            q, c = np.polyfit(la, np.concatenate(G), 1)
            ci = np.percentile([np.polyfit(la, np.concatenate([rng.choice(g, SEEDS) for g in G]), 1)[0] for _ in range(2000)], [2.5, 97.5])
            lines.append(f"{name} K={K}, a in {good}: q = {q:.2f} CI[{ci[0]:.2f},{ci[1]:.2f}]")
        med = {v: f"{np.nanmedian(T[a == v]):.0f} ({np.nanmin(T[a == v]):.0f}-{np.nanmax(T[a == v]):.0f}), finished {np.isfinite(T[a == v]).sum()}/{SEEDS}"
               for v in AMPS if np.isfinite(T[a == v]).any()}
        lines.append(f"{name} medians {med}")
        ax.set_xlabel(f"amplitude a in sin x + a·sin {K}x"); ax.set_ylabel(f"steps until k = {K} is learned")
        ax.set_title(f"ReLU + {'Adam' if name == 'adam' else 'full-batch GD'}: T ∝ a^q, q = {q:.2f} [{ci[0]:.2f}, {ci[1]:.2f}] for a = {good[0]:g}…{good[-1]:g}", fontsize=10)
    fig.savefig(f"{sb.FIG}/e16_amplitude.png"); plt.close(fig)
    open(f"{sb.RES}/e16_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    for n in sys.argv[1:]:
        run(n)
    if not sys.argv[1:]:
        plot()
