"""E18: what ONE gradient step does when the data ask for a change at ONE point only (picture for the 'why' scene).
Target = current output everywhere except one grid point, where it is 1 higher. The change of the curve after a GD step is
the kernel column K(x, x0). Then the same for a slow and a fast request: neighbours agree or cancel. ReLU 3x128, 20 seeds."""
import numpy as np
import torch
import sb
from e15_powerlaw import CIRCLE

SEEDS, ETA = 20, 0.1
torch.set_num_threads(2)


def step(inp, request):
    """Change of the output after one GD step (lr ETA) when 'request' is added to the current output as the target."""
    net = sb.BatchMLP(SEEDS, inp.shape[-1], 128, 3, "relu", 0)
    h = inp[None].expand(SEEDS, -1, -1)
    with torch.no_grad():
        f0 = net(h).clone()
    opt = torch.optim.SGD(net.parameters(), lr=ETA)
    ((net(h) - f0 - request) ** 2).mean(1).sum().backward(); opt.step()
    with torch.no_grad():
        return (net(h) - f0).numpy()


x, res = sb.X.numpy(), {}
for name, inp in (("line", sb.X[:, None]), ("circle", CIRCLE)):
    for i in (64, 128, 192):
        r = torch.zeros(sb.N); r[i] = 1.0
        res[f"{name}_point{i}"] = step(inp, r)
    for k in (1, 20):
        res[f"{name}_wave{k}"] = step(inp, torch.sin(k * sb.X))
        res[f"{name}_ask{k}"] = step(inp, 0.3 * torch.sin(k * sb.X)) / 0.3  # the request of E8, as a share of it: the curves of the film
np.savez_compressed(f"{sb.RES}/e18_nudge.npz", **res)
plt = sb.style()
fig, axs = plt.subplots(2, 3, figsize=(16, 8))
lines = []
for row, name in zip(axs, ("line", "circle")):
    for i, c in zip((64, 128, 192), ("C0", "C1", "C2")):
        m = res[f"{name}_point{i}"]
        row[0].plot(x, m.mean(0) * 1e3, color=c); row[0].axvline(x[i], color=c, ls=":")
        lines.append(f"{name}: push at x={x[i]:+.2f}: mean change there {m.mean(0)[i]:.2e}, largest at x={x[m.mean(0).argmax()]:+.2f}, "
                     f"share of the grid moved the same way {np.mean(m.mean(0) > 0):.0%}, moved by more than half as much {np.mean(m.mean(0) > m.mean(0)[i] / 2):.0%}")
    row[0].set_title(f"{name} input: change after a push at ONE point (x1000), mean of {SEEDS} seeds")
    for a, k in zip(row[1:], (1, 20)):
        m = res[f"{name}_wave{k}"]; got = np.imag(-sb.spectrum(m)[:, k]) * (-1) ** k
        a.plot(x, np.sin(k * x), color="0.8", label="requested"); a.plot(x, m.mean(0), "k", label="obtained")
        a.set_title(f"request sin {k}x: got {got.mean():.3%} of it"); a.legend()
        lines.append(f"{name}: request sin {k}x -> obtained {got.mean():.4%} at that frequency (seeds {got.min():.4%}..{got.max():.4%})")
fig.savefig(f"{sb.FIG}/e18_nudge.png"); plt.close(fig)
open(f"{sb.RES}/e18_summary.txt", "w").write("\n".join(lines) + "\n"); print("\n".join(lines))
