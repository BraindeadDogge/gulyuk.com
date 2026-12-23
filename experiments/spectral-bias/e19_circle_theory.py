"""E19: why does even the setup closest to the theory (circle input, plain GD, wide net) give p = 2.7 and not 2?
Hypothesis: k^-2 is the law for LARGE k; at k = 2..16 the kernel's eigenvalues still fall faster.
On the circle sin kx is an eigenvector, so frozen-kernel theory predicts T_k = ln(10) / (2 eta lam_k / N) with no free parameter."""
import numpy as np
import sb
from e15_powerlaw import CIRCLE, fit

KS = np.arange(1, 101)
S = np.sin(KS[:, None] * sb.X.numpy())
slope = lambda lam, a, b: np.polyfit(np.log(KS[a - 1:b]), np.log(lam[a - 1:b]), 1)[0]
lines = []
# two-layer kernel with bias of Basri et al. 2019, eq. 13
two = np.where(KS % 2 == 0, (KS ** 2 + 1) / (np.pi ** 2 * np.maximum(KS ** 2 - 1, 1) ** 2), 1 / (np.pi ** 2 * KS ** 2.0))
lines.append(f"two layers, first trained (eq. 13): slope k=2..10 {slope(two, 2, 10):.2f}, k=2..16 {slope(two, 2, 16):.2f}, k=30..100 {slope(two, 30, 100):.2f}")
plt = sb.style()
fig, axs = plt.subplots(1, 2, figsize=(14, 5))
for ax, (w, eta, name, seeds) in zip(axs, ((128, 0.1, "relu_gd_circle", 10), (1024, 0.01, "relu_gd_circle_w1024", 4))):
    K = sb.ntk(sb.BatchMLP(seeds, 2, w, 3, "relu", 1000), CIRCLE[None].expand(seeds, -1, -1))
    lam = np.einsum("ki,sij,kj->sk", S, K, S) / (S ** 2).sum(1)
    T = np.log(10) / (-np.log(1 - 2 * eta * lam / sb.N))
    m = lam.mean(0)
    d = np.load(f"{sb.RES}/e15_{name}.npz"); k, t = d["k"], d["first0.1"]; top = k.max()
    f = fit(k, t)
    med = {int(q): (float(np.median(t[k == q])), float(np.median(T[:, q - 1]))) for q in np.unique(k)}
    lines.append(f"width {w}: eigenvalue slope k=2..{top} {slope(m, 2, top):.2f}, k=30..100 {slope(m, 30, 100):.2f}; "
                 f"predicted p on the same k {np.polyfit(np.log([q for q in med if q > 1]), np.log([v[1] for q, v in med.items() if q > 1]), 1)[0]:.2f}, measured p {f['p']:.2f}; "
                 f"k: (measured, predicted) " + str({q: (round(a), round(b)) for q, (a, b) in med.items()}))
    ax.loglog(KS, np.median(T, 0), "k--", label="frozen-kernel theory, no fitted parameter")
    ax.loglog(k, t, "o", color="#3a9d5d", alpha=0.4, label=f"measured, p = {f['p']:.2f}")
    ax.loglog(KS[29:], np.median(T, 0)[29] * (KS[29:] / 30) ** 2.0, color=sb.C_HIGH, lw=1, label="slope exactly 2")
    ax.set_title(f"circle input, plain GD, width {w}"); ax.set_xlabel("frequency k"); ax.set_ylabel("steps until learned"); ax.legend()
fig.savefig(f"{sb.FIG}/e19_circle_theory.png"); plt.close(fig)
open(f"{sb.RES}/e19_summary.txt", "w").write("\n".join(lines) + "\n"); print("\n".join(lines))
