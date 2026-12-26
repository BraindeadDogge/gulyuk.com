"""E12 (G3): where does lam_k ~ k^-2 come from?
1. The infinite-width NTK of OUR ReLU network (PyTorch init, standard parametrisation), in closed form via the
   arc-cosine recursion. With weights U(+-1/sqrt(fan_in)) (variance 1/(3 fan_in)) the width-n kernel is
   K / n = E_L + 1/n + sum_{l=2..L} Gd_l (E_{l-1} + 1/n) + Gd_1 (x x' + 1)/n, where
   q_1 = (x x' + 1)/3,  E_l = E[relu(u) relu(v)],  D_l = E[relu'(u) relu'(v)],  q_{l+1} = E_l / 3 + 1/(3n),
   Gd_L = D_L / 3,  Gd_l = Gd_{l+1} D_l / 3.  n = None drops the 1/n (bias and first-layer) terms: the true
   infinite-width limit. Keep them for deep nets: the signal shrinks ~6x per layer, so biases dominate there.
2. The kernel has a corner (kink) on its diagonal: K(x0, x) ~ K(x0, x0) - (D/2)|x - x0|. For such a kernel the
   eigenfunction with frequency w has eigenvalue ~ N * D / (2 pi w^2) (the operator inverts -d^2/dx^2), and the
   i-th eigenvector oscillates at w ~ i/2 on [-pi, pi). Compare TRUE eigenvalues with this law: the Rayleigh
   quotient with periodic sin(kx) also picks up a 1/k^2 term from the interval's ends, so it is off by a constant.
Literature: Basri et al. NeurIPS 2019 (1-D: learning time ~ k^2), Bietti & Mairal NeurIPS 2019,
Bietti & Bach ICLR 2021 (ReLU kernel decay does not depend on depth)."""
import numpy as np
import sb
from e3_ntk import rq_batch

WIDTHS, EMP_SEEDS = [128, 512, 2048, 4096], 3
KS = np.arange(1, 129)


def arccos_terms(a, b, c):
    """For (u, v) ~ N(0, [[a, c], [c, b]]): E[relu u relu v] and E[relu' u relu' v]."""
    cos = np.clip(c / np.sqrt(a * b), -1, 1)
    th = np.arccos(cos)
    return np.sqrt(a * b) / (2 * np.pi) * (np.sin(th) + (np.pi - th) * cos), (np.pi - th) / (2 * np.pi)


def ntk_inf(xa, xb, depth=3, n=None):
    """Mean NTK / width for the ReLU net of sb.BatchMLP (depth hidden layers, width n; None = infinite)."""
    inv = 0.0 if n is None else 1.0 / n
    X1, X2 = np.meshgrid(xa, xb, indexing="ij")
    qa, qb, q = (xa[:, None] ** 2 + 1) / 3, (xb[None, :] ** 2 + 1) / 3, (X1 * X2 + 1) / 3
    E, D = [], []
    for _ in range(depth):
        e, dd = arccos_terms(qa, qb, q)
        E.append(e); D.append(dd)
        qa, qb, q = qa / 6 + inv / 3, qb / 6 + inv / 3, e / 3 + inv / 3  # diagonal: E[relu(u)^2] = q/2
    gd = [None] * depth
    gd[-1] = D[-1] / 3
    for l in range(depth - 2, -1, -1):
        gd[l] = gd[l + 1] * D[l] / 3
    return E[-1] + inv + sum((E[l - 1] + inv) * gd[l] for l in range(1, depth)) + gd[0] * (X1 * X2 + 1) * inv


def kink(depth=3, h=1e-4):
    """Jump D(x0) of the kernel's slope on the diagonal: K(x0,x0+h)+K(x0,x0-h)-2K(x0,x0) = -D h + O(h^2)."""
    x = sb.X.numpy().astype(np.float64)
    k0 = np.diag(ntk_inf(x, x, depth))
    kp = np.array([ntk_inf(np.array([v]), np.array([v + h]), depth)[0, 0] for v in x])
    km = np.array([ntk_inf(np.array([v]), np.array([v - h]), depth)[0, 0] for v in x])
    return -(kp + km - 2 * k0) / h


def rq_full(K):
    """lam_k for k = 1..128 (unit sin/cos on the grid)."""
    x = sb.X.numpy()
    out = []
    for k in KS:
        s, c = np.sin(k * x), np.cos(k * x)
        vs = [v / np.linalg.norm(v) for v in (s, c) if np.linalg.norm(v) > 1e-6]  # sin(128x) vanishes on the grid
        out.append(np.mean([v @ K @ v for v in vs]))
    return np.array(out)


def run():
    x = sb.X.numpy().astype(np.float64)
    Kinf = ntk_inf(x, x)
    res = {"Kinf": Kinf, "rq_inf": rq_full(Kinf), "D": kink()}
    for act in ("relu", "tanh"):
        for w in WIDTHS:
            K = sb.ntk(sb.BatchMLP(EMP_SEEDS, 1, w, 3, act, 0)) / w
            res[f"{act}_{w}_K"] = K
            res[f"{act}_{w}_rq"] = np.array([rq_full(k) for k in K])
            print("done", act, w, flush=True)
    np.savez_compressed(f"{sb.RES}/e12_theory.npz", **res)


def plot():
    plt = sb.style()
    d = np.load(f"{sb.RES}/e12_theory.npz")
    x = sb.X.numpy()
    Kinf, rq_inf, D = d["Kinf"], d["rq_inf"], d["D"]
    lines = []
    unit = lambda K: K / np.linalg.norm(K)
    for w in WIDTHS:
        diff = [np.linalg.norm(unit(k) - unit(Kinf)) for k in d[f"relu_{w}_K"]]
        lines.append(f"ReLU width {w}: |K_emp/|K_emp| - K_inf/|K_inf|| per seed {np.round(diff, 4).tolist()}")
    eig = lambda K: np.linalg.eigvalsh(K)[::-1]
    lam_inf = eig(Kinf)
    w = np.arange(1, sb.N + 1) / 2  # frequency of the i-th eigenvector
    law = sb.N * D.mean() / (2 * np.pi * w ** 2)
    lines.append(f"true eigenvalues of the analytic kernel / corner law N*D/(2 pi w^2) at i = 10, 20, 40, 80, 120: "
                 + ", ".join(f"{lam_inf[i - 1] / law[i - 1]:.3f}" for i in (10, 20, 40, 80, 120))
                 + f"; slope of eigenvalue vs index (i=5..80) {np.polyfit(np.log(w[4:80]), np.log(lam_inf[4:80]), 1)[0]:.3f}")
    sl = np.polyfit(np.log(KS[2:40]), np.log(rq_inf[2:40]), 1)[0]
    sl2 = np.polyfit(np.log(KS[40:120]), np.log(rq_inf[40:120]), 1)[0]
    lines.append(f"analytic infinite-width ReLU kernel: slope of lam_k over k=3..40 {sl:.3f}, over k=41..120 {sl2:.3f}")
    lines.append(f"kink: slope jump on the diagonal D = {D.mean():.5f} (min {D.min():.5f}, max {D.max():.5f} along x); "
                 f"Rayleigh lam_k / corner law at k = 10, 20: "
                 + ", ".join(f"{rq_inf[k - 1] / (sb.N * D.mean() / (2 * np.pi * k ** 2)):.2f}" for k in (10, 20))
                 + " (constant offset from the interval ends, see docstring)")
    for act in ("relu", "tanh"):
        q = d[f"{act}_4096_rq"].mean(0)
        lines.append(f"{act} width 4096 (empirical, /width): slope k=3..40 {np.polyfit(np.log(KS[2:40]), np.log(q[2:40]), 1)[0]:.3f}, "
                     f"k=41..120 {np.polyfit(np.log(KS[40:120]), np.log(q[40:120]), 1)[0]:.3f}")

    # control: is a Rayleigh slope of -2 on sin(kx) a property of the kernel, or of the interval's two ends?
    Dx = x[:, None].astype(np.float64) - x[None].astype(np.float64)
    tanh64 = sb.ntk(sb.BatchMLP(1, 1, 512, 3, "tanh", 0).double(), sb.X.double()[None, :, None])[0]
    for name, K in (("Gaussian exp(-d^2/2), smooth", np.exp(-Dx ** 2 / 2)),
                    ("periodic Gaussian exp(cos d - 1), smooth", np.exp(np.cos(Dx) - 1)),
                    ("Laplace exp(-|d|), corner", np.exp(-np.abs(Dx))),
                    ("ReLU NTK, infinite width, corner", Kinf), ("tanh NTK width 512 (float64)", tanh64)):
        q, ev = rq_full(K), eig(K)
        lines.append(f"control {name:42s}: Rayleigh slope k=3..40 {np.polyfit(np.log(KS[2:40]), np.log(q[2:40]), 1)[0]:.2f}; "
                     f"true eigenvalue / largest at ω = 5, 10, 20: {ev[9] / ev[0]:.1e}, {ev[19] / ev[0]:.1e}, {ev[39] / ev[0]:.1e}")

    fig, axs = plt.subplots(1, 3, figsize=(18, 4.6))
    sel = slice(0, 128)
    for wd, c in zip(WIDTHS, plt.get_cmap("Blues")(np.linspace(0.35, 0.9, len(WIDTHS)))):
        axs[0].loglog(w[sel], eig(d[f"relu_{wd}_K"][0])[sel], color=c, lw=1, label=f"ReLU, measured, width {wd}")
    axs[0].loglog(w[sel], lam_inf[sel], "k", lw=2, label="ReLU, infinite width (formula)")
    axs[0].loglog(w[sel], law[sel], "--", color=sb.C_HIGH, lw=1.5, label="corner law  N·D / (2π ω²)")
    axs[0].loglog(w[sel], eig(d["tanh_4096_K"][0])[sel], color="#7b3fbf", lw=1, label="tanh, width 4096 (flat part: float32 floor)")
    axs[0].set_xlabel("frequency ω of the eigenvector (= index / 2)"); axs[0].set_ylabel("eigenvalue / width")
    axs[0].legend(fontsize=7); axs[0].set_title("Kernel eigenvalues: formula, measurement, corner law")
    i0 = sb.N // 2  # x0 = 0
    for K, lab, c in ((Kinf, "ReLU, infinite width", "k"), (d["relu_4096_K"][0], "ReLU, width 4096", sb.C_LOW),
                      (d["tanh_4096_K"][0], "tanh, width 4096", "#7b3fbf")):
        axs[1].plot(x, K[i0] / K[i0, i0], color=c, lw=1.2, label=lab)
    axs[1].set_xlabel("x"); axs[1].set_ylabel("K(0, x) / K(0, 0)"); axs[1].legend(fontsize=7)
    axs[1].set_title("One row of the kernel: how a step at x=0 moves the output elsewhere")
    zoom = slice(i0 - 12, i0 + 13)
    for K, lab, c in ((Kinf, "ReLU, infinite width", "k"), (d["tanh_4096_K"][0], "tanh, width 4096", "#7b3fbf")):
        axs[2].plot(x[zoom], K[i0, zoom] / K[i0, i0], "o-", ms=3, color=c, lw=1, label=lab)
    axs[2].set_xlabel("x"); axs[2].legend(fontsize=7)
    axs[2].set_title("Zoom at x = 0: ReLU kernel has a corner (→ 1/k²)")
    fig.savefig(f"{sb.FIG}/e12_theory.png"); plt.close(fig)
    open(f"{sb.RES}/e12_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
