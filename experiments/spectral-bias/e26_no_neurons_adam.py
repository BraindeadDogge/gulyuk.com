"""E26: the machine without neurons (E5, plain basis) with the film's own rule, Adam at 0.001, on the film's own target.
Closes a hole in "suspect four": E5 clears plain descent, while the race is run by Adam."""
import numpy as np
import torch

import sb
from e5_control import basis

KS = [1, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48]  # the waves of E5
Phi = torch.tensor(basis(False))


def train(waves):
    """First recorded step with an error below 0.1, for every wave of the target."""
    y = sb.target(waves).double(); th = torch.zeros(Phi.shape[1], dtype=torch.float64, requires_grad=True); opt = torch.optim.Adam([th], lr=1e-3); out = []
    for t in range(3001):
        f = Phi @ th; out.append(f.detach().numpy().copy()); opt.zero_grad(); ((f - y) ** 2).mean().backward(); opt.step()
    ks = list(waves); e = sb.freq_error(np.array(out), y.numpy())[:, ks]; return e, [int(np.argmax(e[:, i] < 0.1)) if (e[:, i] < 0.1).any() else -1 for i in range(len(ks))]


e, first = train({1: 1.0, 20: 0.3}); _, equal = train({k: 1.0 for k in KS})
line = f"no neurons, Adam 0.001, race target: big wave first below 0.1 at step {first[0]}, ripple at step {first[1]}\nequal heights, waves {KS}: first below 0.1 at steps {equal}"; print(line)
np.savez_compressed(f"{sb.RES}/e26_no_neurons_adam.npz", err=e.astype(np.float32), first=first, ks=KS, equal=equal); open(f"{sb.RES}/e26_summary.txt", "w").write(line + "\n")
