"""E22: is the network just too small? The film's target and optimizer (ReLU, Adam, lr 0.001), 1,024 neurons per layer instead of 128."""
import sys
import numpy as np
import torch
import sb

W, B, STEPS = int(sys.argv[1]), 5, 9000
y = sb.target({1: 1.0, 20: 0.3})[None].repeat(B, 1).to(sb.GPU); inp = sb.X[None, :, None].expand(B, -1, -1).to(sb.GPU)
net = sb.BatchMLP(B, 1, W, 3, "relu", 0).to(sb.GPU); opt = torch.optim.Adam(net.parameters(), lr=1e-3); T, out = [], []
for t in range(STEPS + 1):
    f = net(inp)
    if t % 10 == 0:
        T.append(t); out.append(f.detach().cpu().numpy())
    opt.zero_grad(); ((f - y) ** 2).mean(1).sum().backward(); opt.step()
e = sb.freq_error(np.array(out), y.cpu().numpy()); n = sum(p[0].numel() for p in net.parameters())
line = f"width {W}, {n} weights: first < 0.1 at k=1 {[sb.t_first(T, e[:, j, 1]) for j in range(B)]}, k=20 {[sb.t_first(T, e[:, j, 20]) for j in range(B)]}"
print(line); open(f"{sb.RES}/e22_w{W}.txt", "w").write(line + "\n"); np.savez_compressed(f"{sb.RES}/e22_w{W}.npz", steps=T, err=e[:, :, [1, 20]].astype(np.float32))
