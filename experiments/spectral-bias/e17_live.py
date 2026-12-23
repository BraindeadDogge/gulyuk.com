"""E17: one network (E1's seed 0, ReLU) recorded at EVERY step, for the real-time clock that runs through the video.
E1 stores only ~80 log-spaced snapshots, too coarse for an animation at constant steps per second.
Usage: python e17_live.py adam|gd"""
import sys
import numpy as np
import torch
import sb

STEPS = 12000
name = sys.argv[1]
torch.set_num_threads(2)
y = sb.target({1: 1.0, 20: 0.3})[None]
net = sb.BatchMLP(1, 1, 128, 3, "relu", 0)
opt = torch.optim.Adam(net.parameters(), lr=1e-3) if name == "adam" else torch.optim.SGD(net.parameters(), lr=0.1)
out = np.empty((STEPS + 1, sb.N), np.float32)
for t in range(STEPS + 1):
    f = net(sb.X[None, :, None])
    out[t] = f.detach().numpy()[0]
    opt.zero_grad(); ((f - y) ** 2).mean().backward(); opt.step()
err = sb.freq_error(out, y.numpy()[0])[:, [1, 20]]
np.savez_compressed(f"{sb.RES}/e17_live_{name}.npz", out=out.astype(np.float16), err=err)
T = np.arange(STEPS + 1)
line = f"{name}: params {sum(p.numel() for p in net.parameters())}; " + "; ".join(
    f"k={k}: first<0.1 at {sb.t_first(T, err[:, i])}, stays<0.1 from {sb.t_reach(T, err[:, i])}, first<0.5 at {sb.t_first(T, err[:, i], .5)}"
    for i, k in enumerate((1, 20))) + f"; err20 at the end {err[-1, 1]:.3f}"
open(f"{sb.RES}/e17_summary_{name}.txt", "w").write(line + "\n"); print(line)
