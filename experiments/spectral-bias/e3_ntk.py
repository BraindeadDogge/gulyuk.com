"""E3: why. Empirical NTK K = J J^T at init. Under full-batch GD on MSE the residual obeys (to first order)
r_{t+1} = (I - 2 eta K / N) r_t, so a component along an eigenvector with eigenvalue lam decays like
(1 - 2 eta lam / N)^t. If high frequencies have small lam, they are learned late."""
import math
import numpy as np
import torch
from torch.func import functional_call, jacrev
import sb

ETA, N = 0.1, sb.N  # must match the GD runs in e1/e2


def ntk(act, seed=0):
    return ntk_of(sb.BatchMLP(1, 1, 128, 3, act, seed))  # identical init to net 0 of the e1/e2 runs with this seed


def ntk_of(net):
    params = {k: v.detach() for k, v in net.named_parameters()}
    inp = sb.X[None, :, None]
    J = jacrev(lambda p: functional_call(net, p, (inp,))[0])(params)
    J = torch.cat([j.reshape(N, -1) for j in J.values()], 1).double()
    with torch.no_grad():
        f0 = net(inp)[0].double().numpy()
    return (J @ J.T).detach().numpy(), f0


def fourier_basis(k):
    s, c = np.sin(k * sb.X.numpy()), np.cos(k * sb.X.numpy())
    return s / np.linalg.norm(s), c / np.linalg.norm(c)


EV_SEEDS, INIT_SEEDS = 5, 10  # G1: kernel evolution was seed 0 only
BASIS = np.stack([np.stack(fourier_basis(k)) for k in range(1, 65)])  # (64, 2, N)


def rq_batch(K):
    """lam_k = b^T K b averaged over unit sin/cos at k, for a batch of kernels (B, N, N) -> (B, 64)."""
    return np.einsum("kcn,bnm,kcm->bk", BASIS, K, BASIS) / 2


def run():
    out = {}
    for act in ("relu", "tanh"):
        K, f0 = ntk(act)
        lam, V = np.linalg.eigh(K)
        lam, V = lam[::-1], V[:, ::-1]
        ks = np.arange(1, 65)
        rq = np.array([np.mean([b @ K @ b for b in fourier_basis(k)]) for k in ks])  # lam_k in Fourier basis
        out |= {f"{act}_K": K, f"{act}_f0": f0, f"{act}_lam": lam, f"{act}_V": V, f"{act}_rq": rq}
        print(act, "trace", K.trace().round(2), "top eig", lam[:3].round(2), flush=True)
    for act in ("relu", "tanh"):  # init spectrum over many seeds (fast batched NTK)
        out[f"{act}_rq_seeds"] = rq_batch(sb.ntk(sb.BatchMLP(INIT_SEEDS, 1, 128, 3, act, 0)))
    np.savez_compressed(f"{sb.RES}/e3_ntk.npz", ks=np.arange(1, 65), **out)
    # does the kernel stay frozen? snapshot lam_k along real training runs (seed 0, E1 target)
    y = sb.target({1: 1.0, 20: 0.3})[None].repeat(EV_SEEDS, 1)
    for name, opt, lr, steps in (("relu_gd", "gd", ETA, 100000), ("relu_adam", "adam", 1e-3, 30000)):
        snaps = {}
        def hook(t, net, keep=set(sb.log_steps(steps)[::3] + [steps])):  # subset of train's logged steps
            if t in keep:
                snaps[t] = rq_batch(sb.ntk(net))  # (seeds, 64)
        sb.train(y, opt=opt, lr=lr, steps=steps, hook=hook)
        ts = sorted(snaps)
        np.savez_compressed(f"{sb.RES}/e3_evolution_{name}.npz", steps=np.array(ts), rq=np.array([snaps[t] for t in ts]))
        print("done evolution", name, flush=True)


def linear_prediction(lam, V, r0, steps):
    """Residual under linearised GD at the given steps: V diag((1-2 eta lam/N)^t) V^T r0."""
    # signed: 1 < 2 eta lam/N < 2 oscillates; > 2 diverges in theory (clipped at |1|, flagged in the summary)
    decay = np.clip(1 - 2 * ETA * np.clip(lam, 0, None) / N, -1, 1)
    a0 = V.T @ r0
    return np.stack([V @ (decay ** t * a0) for t in steps])


def plot():
    plt = sb.style()
    d = np.load(f"{sb.RES}/e3_ntk.npz")
    x, ks = sb.X.numpy(), d["ks"]
    lines = []

    # 1. top eigenvectors of the ReLU NTK
    lam, V = d["relu_lam"], d["relu_V"]
    fig, axs = plt.subplots(2, 4, figsize=(13, 4.8), sharex=True)
    for i, ax in enumerate(axs.flat):
        v = V[:, i]
        kdom = int(np.argmax(np.abs(np.fft.rfft(v))))
        ax.plot(x, v, color="k", lw=1.2)
        ax.set_title(f"#{i + 1}: λ={lam[i]:.3g}, peak k={kdom}", fontsize=9)
        ax.set_yticks([])
    fig.suptitle("Top eigenvectors of the ReLU network's NTK at initialisation: smooth, then gradually oscillating")
    fig.savefig(f"{sb.FIG}/e3_ntk_eigenvectors.png"); plt.close(fig)

    # 2. NTK eigenvalue per Fourier frequency, and dominant frequency of the i-th eigenvector
    fig, axs = plt.subplots(1, 2, figsize=(12, 4.3))
    for act, c in (("relu", sb.C_LOW), ("tanh", "#7b3fbf")):
        rq = d[f"{act}_rq"]
        axs[0].plot(ks, rq, "o-", ms=3, color=c, label=f"{act}")
        sl = np.polyfit(np.log(ks[2:40]), np.log(rq[2:40]), 1)[0]
        lines.append(f"{act}: lam_k = b^T K b for unit sin/cos at k; k=1 {rq[0]:.3g}, k=20 {rq[19]:.3g}, "
                     f"ratio {rq[0] / rq[19]:.1f}; log-log slope over k=3..40: {sl:.2f}")
        Vd = d[f"{act}_V"]
        kdom = [int(np.argmax(np.abs(np.fft.rfft(Vd[:, i])))) for i in range(60)]
        axs[1].plot(np.arange(1, 61), kdom, "o", ms=3, color=c, label=act)
    axs[0].set_xscale("log"); axs[0].set_yscale("log")
    axs[0].set_xlabel("frequency k"); axs[0].set_ylabel("λ_k = bᵀ K b  (b = unit sin/cos at k)")
    axs[0].set_title("NTK 'speed' per frequency decays with k"); axs[0].legend()
    axs[1].set_xlabel("eigenvector index (sorted by eigenvalue, largest first)")
    axs[1].set_ylabel("dominant frequency of eigenvector"); axs[1].legend()
    axs[1].set_title("Larger eigenvalue <-> lower frequency")
    fig.savefig(f"{sb.FIG}/e3_ntk_spectrum.png"); plt.close(fig)

    # 3. does the linear (NTK) theory predict the real GD runs?
    fig, axs = plt.subplots(1, 3, figsize=(15, 4.3))
    y = sb.target({1: 1.0, 20: 0.3}).numpy()
    for ax, act in zip(axs[:2], ("relu", "tanh")):
        e1 = np.load(f"{sb.RES}/e1_{act}_gd.npz")
        steps = e1["steps"]
        pred = linear_prediction(d[f"{act}_lam"], d[f"{act}_V"], d[f"{act}_f0"] - y, steps)
        perr = sb.freq_error(pred + y, y)
        st = np.maximum(steps, 0.8)
        for k, c in ((1, sb.C_LOW), (20, sb.C_HIGH)):
            ax.plot(st, e1["err"][:, 0, k], color=c, label=f"k={k} actual GD")
            ax.plot(st, perr[:, k], color=c, ls="--", label=f"k={k} NTK prediction")
            lines.append(f"{act} GD, k={k}: steps to err<0.1 actual {sb.t_reach(steps, e1['err'][:, 0, k])}, "
                         f"NTK-predicted {sb.t_reach(steps, perr[:, k])}")
        ax.set_xscale("log"); ax.set_yscale("log"); ax.set_ylim(1e-3, 3)
        ax.set_title(f"{act} + GD (lr {ETA}), seed 0: theory vs experiment"); ax.set_xlabel("training step")
        ax.legend(fontsize=7)
    axs[0].set_ylabel("relative error of Fourier coefficient")
    # predicted vs measured time for pure sin(kx), ReLU + GD
    sw = np.load(f"{sb.RES}/e2_sweep_relu_gd.npz")
    kk, err, steps = sw["k"], sw["err"], sw["steps"]
    meas = np.array([sb.t_reach(steps, err[:, i]) for i in range(len(kk))], float)
    # full linearised dynamics from the seed-0 kernel (sweep nets have their own inits: a typical-init estimate)
    ku = np.unique(kk)
    long = np.unique(np.geomspace(1, 1e7, 400).astype(int))
    pred_t, simple_t = [], []
    for k in ku:
        yk = np.sin(k * x)
        p = linear_prediction(d["relu_lam"], d["relu_V"], d["relu_f0"] - yk, long)
        pred_t.append(sb.t_reach(long, sb.freq_error(p + yk, yk)[:, k]))
        simple_t.append(math.log(10) / (2 * ETA * d["relu_rq"][k - 1] / N))  # one-number estimate 1/lam_k
    axs[2].loglog(kk, meas, "o", color=sb.C_HIGH, label="measured (pure sin kx, GD)")
    axs[2].loglog(ku, pred_t, "k--", label="NTK linear dynamics (init kernel)")
    axs[2].loglog(ku, simple_t, ":", color="0.5", label="ln10 · N / (2ηλ_k)")
    axs[2].set_xlabel("frequency k"); axs[2].set_ylabel("steps until error < 0.1"); axs[2].legend(fontsize=8)
    axs[2].set_title("Learning time grows like 1/λ_k ~ k²")
    for k, pt, s in zip(ku, pred_t, simple_t):
        lines.append(f"sweep relu GD k={k}: measured {meas[kk == k].tolist()}, "
                     f"NTK linear-dynamics {pt}, 1/lam_k estimate {s:.0f}")
    fig.savefig(f"{sb.FIG}/e3_ntk_prediction.png"); plt.close(fig)
    fig, axs = plt.subplots(1, 2, figsize=(12, 4.3))
    for ax, name in zip(axs, ("relu_gd", "relu_adam")):
        ev = np.load(f"{sb.RES}/e3_evolution_{name}.npz")
        st = np.maximum(ev["steps"], 0.8)
        for k, c in ((1, sb.C_LOW), (8, "#7b3fbf"), (20, sb.C_HIGH), (40, "0.4")):
            r = ev["rq"][:, :, k - 1] / ev["rq"][:1, :, k - 1]  # (T, seeds) growth vs init
            ax.plot(st, np.exp(np.log(r).mean(1)), color=c, label=f"k = {k}")
            ax.fill_between(st, r.min(1), r.max(1), color=c, alpha=0.15)
            lines.append(f"kernel evolution {name} k={k}: lam_k(end)/lam_k(init) per seed {r[-1].round(1).tolist()}")
        ax.set_xscale("log"); ax.set_yscale("log"); ax.set_xlabel("training step")
        ax.set_ylabel("λ_k(t) / λ_k(0)"); ax.legend(fontsize=8)
        ax.set_title(f"NTK is not frozen: {name.replace('_', ' + ')}, {ev['rq'].shape[1]} seeds (band = min..max)")
    fig.savefig(f"{sb.FIG}/e3_ntk_evolution.png"); plt.close(fig)
    for act in ("relu", "tanh"):
        q = d[f"{act}_rq_seeds"]
        sl = [np.polyfit(np.log(ks[2:40]), np.log(r[2:40]), 1)[0] for r in q]
        lines.append(f"{act} init, {len(q)} seeds: slope of lam_k over k=3..40 {np.mean(sl):.3f} "
                     f"(min {min(sl):.3f}, max {max(sl):.3f}); lam_1/lam_20 {np.round(q[:, 0] / q[:, 19]).tolist()}")
        lines.append(f"{act}: largest NTK eig {d[f'{act}_lam'][0]:.0f}, 2*eta*lam_max/N = "
                     f"{2 * ETA * d[f'{act}_lam'][0] / N:.2f} (linear GD stable only if < 2)")
    open(f"{sb.RES}/e3_summary.txt", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    import sys
    if "plot" not in sys.argv:
        run()
    plot()
