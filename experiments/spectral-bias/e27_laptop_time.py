"""E27: how long the laptop itself needs for the race of the film (E17, Adam): the same 7,141 steps, nothing recorded. Three runs."""
import time
import torch
import sb

torch.set_num_threads(2)
y, runs = sb.target({1: 1.0, 20: 0.3})[None], []
for _ in range(3):
    net = sb.BatchMLP(1, 1, 128, 3, "relu", 0); opt = torch.optim.Adam(net.parameters(), lr=1e-3); start = time.perf_counter()
    for _ in range(7141):
        opt.zero_grad(); ((net(sb.X[None, :, None]) - y) ** 2).mean().backward(); opt.step()
    runs.append(time.perf_counter() - start)
line = "7141 steps, seconds: " + ", ".join(f"{r:.2f}" for r in runs); open(f"{sb.RES}/e27_laptop_time.txt", "w").write(line + "\n"); print(line)
