"""E20: re-recordings for the film. Same setups as E15 (ReLU + Adam, one sine) and E4a (Fourier features, sigma = 10),
but saved often enough to animate. For every k the net closest to E15's median time is kept."""
import numpy as np
import torch
import sb
from e15_powerlaw import crossing
from e4_fourier_noise import features

torch.set_num_threads(6)
SEEDS, res = 10, {}
d = np.load(f"{sb.RES}/e15_relu_adam.npz")


def record(y, inp, steps, every, seed):
    """Outputs of every net at multiples of `every`: (steps, out)."""
    net = sb.BatchMLP(len(y), inp.shape[-1], 128, 3, "relu", seed)
    opt = torch.optim.Adam(net.parameters(), lr=1e-3)
    T, out = [], []
    for t in range(steps + 1):
        f = net(inp)
        if t % every == 0:
            T.append(t); out.append(f.detach().numpy().copy())
        opt.zero_grad(); ((f - y) ** 2).mean(1).sum().backward(); opt.step()
    return np.array(T), np.array(out)


lines = []
for k, steps, every in ((1, 120, 1), (4, 400, 2), (8, 1600, 6), (16, 9000, 30)):
    y = sb.target({k: 1.0})[None].repeat(SEEDS, 1)
    T, out = record(y, sb.X[None, :, None].expand(SEEDS, -1, -1), steps, every, 3000 + k)
    e = sb.freq_error(out, y.numpy())[:, :, k]
    first = np.array([crossing(T, v) for v in e.T]); med = np.median(d["first0.1"][d["k"] == k])
    i = int(np.nanargmin(np.abs(first - med)))
    res[f"k{k}_steps"], res[f"k{k}_out"], res[f"k{k}_first"] = T, out[:, i].astype(np.float32), first[i]
    lines.append(f"k={k}: E15 median {med:.0f}, these 10 nets median {np.nanmedian(first):.0f}, kept net {i} with {first[i]:.0f}")
y = sb.target({1: 1.0, 20: 0.3})
T, out = record(y[None], features(10, 0)[None], 200, 1, 0)
e = sb.freq_error(out[:, 0], y.numpy())
res["ff_steps"], res["ff_out"] = T, out[:, 0].astype(np.float32)
lines.append(f"Fourier features sigma 10, seed 0: k=1 first < 0.1 at {sb.t_first(T, e[:, 1])}, k=20 at {sb.t_first(T, e[:, 20])}, for good from {sb.t_reach(T, e[:, 20])}")
np.savez_compressed(f"{sb.RES}/e20_film.npz", **res)
open(f"{sb.RES}/e20_summary.txt", "w").write("\n".join(lines) + "\n"); print("\n".join(lines))
