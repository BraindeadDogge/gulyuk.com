"""Watch a small network learn the slow wave first.

Plain PyTorch, nothing from the other files. Under a minute on a laptop.

    python first_run.py

Change the settings below and run it again."""
import math
import torch

WAVES = {1: 1.0, 20: 0.3}  # frequency: height. The target is the sum of these sines
WIDTH, DEPTH = 128, 3      # neurons in a layer, hidden layers
STEPS, LR = 10_000, 1e-3   # updates of the weights, step size of Adam
SEED = 0                   # another number is another random start

torch.manual_seed(SEED)
N = 256
# One full period, so sin(kx) falls into Fourier coefficient k alone.
x = torch.linspace(-math.pi, math.pi, N + 1)[:-1, None]
y = sum(a * torch.sin(k * x) for k, a in WAVES.items())

layers, d = [], 1
for _ in range(DEPTH):
    layers += [torch.nn.Linear(d, WIDTH), torch.nn.ReLU()]
    d = WIDTH
net = torch.nn.Sequential(*layers, torch.nn.Linear(d, 1))
adam = torch.optim.Adam(net.parameters(), lr=LR)


def off_by(k):
    """How far wave k of the network is from wave k of the target.

    As a share of its height in the target. The position counts too."""
    c = lambda f: torch.fft.rfft(f[:, 0])[k]
    return float((c(net(x).detach()) - c(y)).abs() / c(y).abs())


learned = {}
print("   step " + "".join(f"   wave {k:>2}" for k in WAVES))
for step in range(STEPS + 1):
    if step % 10 == 0:
        error = {k: off_by(k) for k in WAVES}
        for k in WAVES:
            if error[k] < 0.1 and k not in learned:  # within 10% of its goal: learned
                learned[k] = step
        if step in (0, 30, 100, 300, 1000, 3000) or step % 5000 == 0:
            print(f"{step:>7} " + "".join(f"{error[k]:>10.0%}" for k in WAVES))
    loss = ((net(x) - y) ** 2).mean()
    adam.zero_grad(); loss.backward(); adam.step()

for k in WAVES:
    print(f"wave {k}: " + (f"learned at step {learned[k]:,}" if k in learned else f"not learned in {STEPS:,} steps"))
