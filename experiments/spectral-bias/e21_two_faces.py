"""E21: one picture, two faces. The slow waves of the picture hold a smile, the fast ones a frown (a "hybrid image", Oliva et al. 2006).
A network that maps (x, y) to brightness paints the smile first. With ready-made waves of (x, y) as input both come together."""
import math
import sys

import numpy as np
import torch
from PIL import Image, ImageDraw

import sb

M = 128  # pixels per side


def draw(smile):
    """White on black, 1024 px, drawn from circles and arcs. Same head and eyes, a different mouth."""
    s = 1024; im = Image.new("L", (s, s), 0); d = ImageDraw.Draw(im)
    if smile:  # big soft shapes
        d.ellipse((130, 130, 894, 894), fill=200)
        for cx in (375, 649):
            d.ellipse((cx - 62, 330, cx + 62, 480), fill=0)
        d.arc((255, 300, 769, 790), 18, 162, fill=0, width=105)
    else:  # thin lines only
        w = 26
        for cx in (375, 649):
            d.ellipse((cx - 55, 375, cx + 55, 485), outline=255, width=w)
            d.ellipse((cx - 16, 414, cx + 16, 446), fill=255)
        d.line((275, 285, 455, 355), fill=255, width=w); d.line((749, 285, 569, 355), fill=255, width=w)
        d.arc((330, 600, 694, 900), 200, 340, fill=255, width=w + 4)
        d.line((490, 335, 490, 375), fill=255, width=w - 8); d.line((534, 335, 534, 375), fill=255, width=w - 8)
    return np.asarray(im.resize((M, M), Image.LANCZOS), float) / 255


def band(img, lo, hi, soft=1.0):
    """Keep only waves with lo < cycles per picture < hi (soft edges)."""
    F = np.fft.fftshift(np.fft.fft2(img)); q = np.arange(M) - M // 2; r = np.hypot(*np.meshgrid(q, q))
    keep = 1 / (1 + np.exp((lo - r) / soft)) * 1 / (1 + np.exp((r - hi) / soft)) if lo else 1 / (1 + np.exp((r - hi) / soft))
    return np.fft.ifft2(np.fft.ifftshift(F * keep)).real


LOW, HIGH = band(draw(True), 0, 6.0, 0.5), band(draw(False), 10, 20, 0.7)
LOW, HIGH = (LOW - LOW.mean()) / LOW.std() * 0.5, HIGH / HIGH.std() * 0.24
PIC = LOW + HIGH
q = (np.arange(M) + 0.5) / M * 2 - 1
XY = np.stack(np.meshgrid(q, q), -1).reshape(-1, 2).astype(np.float32)


def parts(out):
    """Relative error on the slow and on the fast part of the picture; the two parts live on different frequencies."""
    F = np.fft.fftshift(np.fft.fft2((out - PIC).reshape(-1, M, M)), axes=(1, 2)); P = np.fft.fftshift(np.fft.fft2(PIC)); a = np.arange(M) - M // 2; r = np.hypot(*np.meshgrid(a, a))
    return [np.sqrt((np.abs(F[:, m]) ** 2).sum(1) / (np.abs(P[m]) ** 2).sum()) for m in ((r <= 8) & (r > 0), r > 8)]


def paint(waves, steps, seed=0, width=256, depth=4, lr=1e-3, dev=sb.GPU):
    inp = torch.tensor(XY)
    if waves:
        B = torch.tensor(np.random.default_rng(1000 + seed).normal(0, waves, (128, 2)), dtype=torch.float32); a = math.pi * inp @ B.T; inp = torch.cat([a.sin(), a.cos()], 1)
    torch.manual_seed(seed); dims = [inp.shape[1]] + [width] * depth + [1]
    net = torch.nn.Sequential(*[m for i, (a, b) in enumerate(zip(dims, dims[1:])) for m in ([torch.nn.Linear(a, b)] + ([torch.nn.ReLU()] if i < depth else []))]).to(dev)
    inp, y = inp.to(dev), torch.tensor(PIC.reshape(-1, 1), dtype=torch.float32).to(dev); opt = torch.optim.Adam(net.parameters(), lr=lr); keep = set(np.unique(np.geomspace(1, steps, 150).astype(int)).tolist()) | {0}; T, out = [], []
    for t in range(steps + 1):
        f = net(inp)
        if t in keep:
            T.append(t); out.append(f.detach().cpu().numpy()[:, 0].reshape(M, M))
        opt.zero_grad(); ((f - y) ** 2).mean().backward(); opt.step()
    return np.array(T), np.array(out, np.float32)


if __name__ == "__main__":
    first = lambda T, e, thr: next((int(t) for t, v in zip(T, e) if v < thr), None)
    kind, seed = sys.argv[1], int(sys.argv[2])  # raw | waves, seed: runs are independent, start them side by side
    T, out = paint(10.0 if kind == "waves" else 0, 400 if kind == "waves" else 8000, seed); lo, hi = parts(out)
    line = f"{kind} seed {seed}: " + "; ".join(f"error < {thr}: slow part at step {first(T, lo, thr)}, fast part at {first(T, hi, thr)}" for thr in (0.5, 0.3, 0.2))
    i = next(j for j, v in enumerate(lo) if v < 0.2); line += f"; when the slow part gets below 0.2 (step {T[i]}), the fast part is still at {hi[i]:.2f}"
    print(line); open(f"{sb.RES}/e21_{kind}{seed}.txt", "w").write(line + "\n")
    np.savez_compressed(f"{sb.RES}/e21_{kind}{seed}.npz", steps=T, out=out, lo=lo, hi=hi, pic=PIC, low=LOW, high=HIGH)
    pick = [np.argmin(abs(T - v)) for v in np.geomspace(10, T[-1], 8)]
    row = np.hstack([out[i] for i in pick] + [PIC]); Image.fromarray(np.uint8(np.clip((row + 1.2) / 2.4, 0, 1) * 255)).resize((row.shape[1] * 2, M * 2)).save(f"{sb.FIG}/e21_{kind}{seed}.png")
