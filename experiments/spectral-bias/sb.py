"""Shared core: a batch of B independent MLPs trained in one pass, with Fourier logging of their outputs."""
import math, os
import numpy as np
import torch

torch.set_default_dtype(torch.float32)  # 2x faster than float64; errors we report are >= 1e-3
ROOT = os.path.dirname(os.path.abspath(__file__))
FIG, RES = os.path.join(ROOT, "figures"), os.path.join(ROOT, "results")
os.makedirs(FIG, exist_ok=True); os.makedirs(RES, exist_ok=True)

GPU = "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu"  # our runs: an Apple M1 Max
N = 256
X = torch.linspace(-math.pi, math.pi, N + 1)[:-1]  # periodic grid: sin(kx) lands exactly in FFT bin k


def target(amps):
    """amps: {k: a} -> sum a*sin(kx) on the grid."""
    return sum(a * torch.sin(k * X) for k, a in amps.items())


def spectrum(y):
    """Complex Fourier coefficients along the last axis, scaled so a*sin(kx) has |c_k| = a."""
    return np.fft.rfft(np.asarray(y), axis=-1) / (y.shape[-1] / 2)


def freq_error(out, y):
    """Relative error of each Fourier coefficient: |c_k(out) - c_k(y)| / |c_k(y)| (phase included)."""
    co, cy = spectrum(out), spectrum(y)
    return np.abs(co - cy) / np.maximum(np.abs(cy), 1e-12)


def t_reach(steps, err, thr=0.1):
    """First logged step after which err stays below thr (nan if never). err: (L,) along steps."""
    above = np.nonzero(err >= thr)[0]
    if len(above) == 0:
        return int(steps[0])
    return int(steps[above[-1] + 1]) if above[-1] + 1 < len(steps) else float("nan")


def t_first(steps, err, thr=0.1):
    """First logged step at which err < thr (nan if never). Robust to later brief spikes, unlike t_reach."""
    below = np.nonzero(err < thr)[0]
    return int(steps[below[0]]) if len(below) else float("nan")


def style():
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    plt.rcParams.update({"figure.dpi": 130, "savefig.bbox": "tight", "axes.spines.top": False,
                         "axes.spines.right": False, "axes.grid": True, "grid.alpha": 0.25, "font.size": 10,
                         "figure.constrained_layout.use": True})
    return plt


C_LOW, C_HIGH = "#2a6fdb", "#e0533d"  # k=1 / k=20 colours used everywhere


def log_steps(steps, n=90):
    return sorted({0, *np.unique(np.geomspace(1, steps, n).astype(int)).tolist()})


class BatchMLP(torch.nn.Module):
    """B independent MLPs; weights (B, fan_in, fan_out), PyTorch default init (U(+-1/sqrt(fan_in))).
    gain: multiplies every weight matrix except the output layer (init-scale knob, N3).
    act="sin": SIREN (Sitzmann et al. 2020) with frequency w0, written with w0 absorbed into the weights:
    first layer W, b ~ U(+-w0/fan_in), hidden W ~ U(+-sqrt(6/fan_in)), b ~ U(+-w0/sqrt(fan_in)),
    output W ~ U(+-sqrt(6/fan_in)/w0). (Absorbing w0 changes Adam's effective step vs the paper's code.)"""

    def __init__(self, B, d_in, width, depth, act, seed, gain=1.0, w0=30.0):
        super().__init__()
        gs = [torch.Generator().manual_seed(seed * 100003 + j) for j in range(B)]  # net j's init ignores B
        u = lambda shape, s: torch.stack([(torch.rand(shape, generator=g) * 2 - 1) * s for g in gs])
        dims = [d_in] + [width] * depth + [1]
        self.W, self.b = torch.nn.ParameterList(), torch.nn.ParameterList()
        for i, (a, c) in enumerate(zip(dims, dims[1:])):
            last = i == len(dims) - 2
            if act == "sin":
                sw = w0 / a if i == 0 else (6 / a) ** 0.5 / (w0 if last else 1)
                sbias = w0 / a if i == 0 else (a ** -0.5 if last else w0 * a ** -0.5)
            else:
                sw, sbias = a ** -0.5 * (1 if last else gain), a ** -0.5
            self.W.append(torch.nn.Parameter(u((a, c), sw)))
            self.b.append(torch.nn.Parameter(u((1, c), sbias)))
        self.act = {"relu": torch.relu, "tanh": torch.tanh, "sin": torch.sin}[act]

    def forward(self, h):  # h: (B, n, d_in) -> (B, n)
        for i, (W, b) in enumerate(zip(self.W, self.b)):
            h = torch.baddbmm(b, h, W)
            if i < len(self.W) - 1:
                h = self.act(h)
        return h[..., 0]


def ntk(net, inp=None):
    """Empirical NTK of every net in the batch, without materialising the Jacobian: (B, n, n).
    For an MLP, df/dW_l = h_{l-1} (x) g_l, so K = sum_l (G_l G_l^T) * (H_{l-1} H_{l-1}^T + 1)
    with H = layer inputs and G = d f / d(pre-activation), both (B, n, width). Exact, and cheap at any width."""
    if inp is None:
        inp = X[None, :, None].expand(len(net.W[0]), -1, -1)
    inp = inp.to(net.W[0].device)
    hs, zs, h = [], [], inp
    for i, (W, b) in enumerate(zip(net.W, net.b)):
        hs.append(h)
        z = torch.baddbmm(b, h, W); zs.append(z)
        h = net.act(z) if i < len(net.W) - 1 else z
    gs = torch.autograd.grad(h[..., 0].sum(), zs)  # nets and samples are independent, so this is per-sample
    K = 0
    for hh, g in zip(hs, gs):
        K = K + torch.bmm(g, g.transpose(1, 2)) * (torch.bmm(hh, hh.transpose(1, 2)) + 1)
    return K.detach().cpu().double().numpy()


def train(y, inp=None, eval_inp=None, act="relu", width=128, depth=3, opt="adam", lr=1e-3,
          steps=20000, seed=0, stop_rel=None, hook=None, device="cpu", momentum=0.0, batch=None, **net_kw):
    """y: (B, n_train) targets. inp/eval_inp: (B, n, d) inputs (default: the grid X for every net).
    Returns dict(steps, out=(L, B, n_eval) outputs at log steps, loss=(steps, B)).
    stop_rel: stop early once every net's per-point MSE / target power < stop_rel.
    hook(t, net): called at every logged step (e.g. to snapshot the NTK).
    momentum: for opt="gd". batch: mini-batch size, points redrawn every step and shared by all nets (None = full batch).
    device: "mps" (Apple GPU) is ~12x faster than CPU for width >= 1024; init is still drawn on CPU, so identical."""
    y = torch.as_tensor(y)
    B = y.shape[0]
    if inp is None:
        inp = X[None, :, None].expand(B, -1, -1)
    if eval_inp is None:
        eval_inp = inp
    net = BatchMLP(B, inp.shape[-1], width, depth, act, seed, **net_kw).to(device)  # net_kw: gain, w0
    y, inp, eval_inp = y.to(device), inp.to(device), eval_inp.to(device)
    o = torch.optim.Adam(net.parameters(), lr=lr) if opt == "adam" else torch.optim.SGD(net.parameters(), lr=lr, momentum=momentum)
    g = torch.Generator().manual_seed(seed + 1)  # mini-batch draws; unused when batch is None
    keep, outs, losses = set(log_steps(steps)), {}, []
    power = (y ** 2).mean(1)
    for t in range(steps + 1):
        if t in keep:
            with torch.no_grad():
                outs[t] = net(eval_inp).cpu().numpy()
            if hook:
                hook(t, net)
        if t == steps:
            break
        i = slice(None) if batch is None else torch.randperm(inp.shape[1], generator=g)[:batch].to(device)
        mse = ((net(inp[:, i]) - y[:, i]) ** 2).mean(1)  # (B,)
        o.zero_grad(); mse.sum().backward(); o.step()  # sum over nets: grads stay independent
        losses.append(mse.detach().cpu().numpy())
        if stop_rel and t % 50 == 0 and bool((mse / power < stop_rel).all()):
            outs[t + 1] = net(eval_inp).detach().cpu().numpy()
            break
    ts = sorted(outs)
    return dict(steps=np.array(ts), out=np.stack([outs[t] for t in ts]), loss=np.array(losses), net=net)


if __name__ == "__main__":  # self-check: spectrum normalisation and batch independence
    y = target({1: 1.0, 20: 0.3}).numpy()
    c = np.abs(spectrum(y))
    assert abs(c[1] - 1) < 1e-5 and abs(c[20] - 0.3) < 1e-5 and c[[0, 2, 19, 21]].max() < 1e-5
    Y = torch.as_tensor(np.stack([y, 2 * y]))
    a = train(Y, steps=50, seed=3)["out"][-1]
    b = train(Y[:1], steps=50, seed=3)["out"][-1]  # same seed -> same first net init
    assert np.allclose(a[0], b[0]), "nets in a batch must not interact"
    from torch.func import functional_call, jacrev  # fast NTK == brute-force J J^T
    net = BatchMLP(2, 1, 16, 3, "tanh", 5)
    K = ntk(net)
    p = {k: v.detach()[1:2] for k, v in net.named_parameters()}
    J = jacrev(lambda q: functional_call(net, q, (X[None, :, None],))[0])(p)
    J = torch.cat([j.reshape(N, -1) for j in J.values()], 1).double()
    assert np.allclose(K[1], (J @ J.T).numpy(), rtol=1e-3, atol=1e-3), "fast NTK disagrees with J J^T"
    print("sb.py self-check ok")
