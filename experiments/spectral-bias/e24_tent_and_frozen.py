"""E24: two numbers for the film, both from kernels at the random start.
(a) The answer of the curve to one push, input on the circle, averaged over 20 networks and all 256 places of the push, and its Fourier
    coefficients: how hard every wave is pushed. (b) How many steps of plain gradient descent sin kx would need if the kernel never changed
    (the 12 starts saved by E9), against the real networks of E15."""
import numpy as np

import sb
from e15_powerlaw import CIRCLE

NETS, N, ETA = 20, sb.N, 0.1
x = sb.X.numpy().astype(float)


def frozen(K, k):
    """First step at which sin kx has a relative error below 0.1 under plain descent with a fixed kernel."""
    lam, V = np.linalg.eigh(K.astype(float)); a = V.T @ np.sin(k * x); s, c = V.T @ np.sin(k * x) * 2 / N, V.T @ np.cos(k * x) * 2 / N
    q = np.log(np.clip(1 - 2 * ETA * np.clip(lam, 0, None) / N, 1e-300, 1)); err = lambda t: np.hypot(*((np.exp(t * q) * a) @ v for v in (s, c)))
    lo, hi = 0.0, 1e10
    for _ in range(80):
        mid = (lo + hi) / 2
        if err(mid) >= 0.1: lo = mid
        else: hi = mid
    return hi


if __name__ == "__main__":
    K = sb.ntk(sb.BatchMLP(NETS, 2, 128, 3, "relu", 0), CIRCLE[None].expand(NETS, -1, -1)).mean(0)
    tent = np.mean([np.roll(K[i], N // 2 - i) for i in range(N)], 0); bars = np.real(np.fft.rfft(np.roll(tent, -N // 2)))[1:65]
    kinds = (4, 8, 12, 16); K0 = np.load(f"{sb.RES}/e9_width128.npz")["K0"]; F = np.array([[frozen(k0, k) for k0 in K0] for k in kinds])
    d = np.load(f"{sb.RES}/e15_relu_gd.npz"); np.savez(f"{sb.RES}/e24.npz", tent=tent, bars=bars, kinds=kinds, frozen=F)
    out = [f"tent, {NETS} networks: bars relative to k = 1 at 2, 3, 4, 5, 10, 20: {(bars[[1, 2, 3, 4, 9, 19]] / bars[0]).round(5).tolist()}; 5 -> 10 weaker {bars[4] / bars[9]:.2f} times, 10 -> 20 weaker {bars[9] / bars[19]:.2f} times"]
    out += [f"k = {k}: frozen kernel needs {np.sort(f).round(0).astype(int).tolist()} steps; real networks {np.sort(d['first0.1'][d['k'] == k]).round(0).tolist()}" for k, f in zip(kinds, F)]
    print("\n".join(out)); open(f"{sb.RES}/e24_summary.txt", "w").write("\n".join(out) + "\n")
