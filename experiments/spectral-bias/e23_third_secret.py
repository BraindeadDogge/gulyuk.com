"""E23: one picture, three layers. The two faces of E21 on a finer grid, plus three words written in the thinnest lines.
Question: when does a plain network reach the third layer, if ever, and does it see it with ready-made waves?
Usage: python e23_third_secret.py raw|waves seed steps [sigma]     python e23_third_secret.py look out.png"""
import math
import os
import sys

import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFont

import e21_two_faces as faces
import sb

M = 384; faces.M = M  # pixels per side; the drawing and the filters of E21 take M from the module
WORDS, FONT = "you missed me", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
CUT = (8, 26)  # cycles per picture that separate the three layers


def words():
    s = 8 * M; im = Image.new("L", (s, s), 0); d = ImageDraw.Draw(im); f = ImageFont.truetype(FONT, 104) if os.path.exists(FONT) else ImageFont.load_default(104); w = d.textlength(WORDS, f); d.text((s * 0.5 - w / 2, s * 0.815), WORDS, font=f, fill=255)
    return np.asarray(im.resize((M, M), Image.LANCZOS), float) / 255


LOW = faces.band(faces.draw(True), 0, 6.0, 0.5); HIGH = faces.band(faces.draw(False), 10, 20, 0.7); TINY = -faces.band(words(), 30, 4 * M, 1.0)
LOW, HIGH, TINY = (LOW - LOW.mean()) / LOW.std() * 0.5, HIGH / HIGH.std() * 0.24, TINY / np.abs(TINY).max() * 0.32
PIC = LOW + HIGH + TINY
g = lambda a: np.uint8(np.clip((a + 1.2) / 2.4, 0, 1) * 255)
q = (np.arange(M) + 0.5) / M * 2 - 1
XY = np.stack(np.meshgrid(q, q), -1).reshape(-1, 2).astype(np.float32)


def parts(out):
    """Relative error on each of the three layers, which live on separate frequencies."""
    F = np.fft.fftshift(np.fft.fft2((out - PIC).reshape(-1, M, M)), axes=(1, 2)); P = np.fft.fftshift(np.fft.fft2(PIC)); a = np.arange(M) - M // 2; r = np.hypot(*np.meshgrid(a, a))
    return np.array([np.sqrt((np.abs(F[:, m]) ** 2).sum(1) / (np.abs(P[m]) ** 2).sum()) for m in ((r <= CUT[0]) & (r > 0), (r > CUT[0]) & (r <= CUT[1]), r > CUT[1])]).T


def paint(sigma, steps, seed, width=256, depth=4, lr=1e-3, dev=sb.GPU, save=None):
    inp = torch.tensor(XY)
    if sigma:
        B = torch.tensor(np.random.default_rng(1000 + seed).normal(0, sigma, (128, 2)), dtype=torch.float32); a = math.pi * inp @ B.T; inp = torch.cat([a.sin(), a.cos()], 1)
    torch.manual_seed(seed); dims = [inp.shape[1]] + [width] * depth + [1]
    net = torch.nn.Sequential(*[m for i, (a, b) in enumerate(zip(dims, dims[1:])) for m in ([torch.nn.Linear(a, b)] + ([torch.nn.ReLU()] if i < depth else []))]).to(dev)
    inp, y = inp.to(dev), torch.tensor(PIC.reshape(-1, 1), dtype=torch.float32).to(dev); opt = torch.optim.Adam(net.parameters(), lr=lr); keep = set(np.unique(np.geomspace(1, steps, 170).astype(int)).tolist()) | {0}; T, out, W = [], [], {}
    for t in range(steps + 1):
        f = net(inp)
        if t in keep:
            T.append(t); out.append(f.detach().cpu().numpy()[:, 0].reshape(M, M).astype(np.float16))
            if len(T) % 6 == 0 or t == steps:  # weights, to look at the folds inside the network later
                for n, v in net.state_dict().items():
                    W[f"{t}|{n}"] = v.cpu().numpy().copy()
                if save and t > 500:  # a long run can be used, or stopped, before it ends
                    print(t, store(save, T, out, W)[-1].round(3).tolist(), flush=True)
        opt.zero_grad(); ((f - y) ** 2).mean().backward(); opt.step()
    return np.array(T), np.array(out), W


def store(name, T, out, W):
    e = parts(np.array(out).astype(np.float32)); np.savez_compressed(f"{sb.RES}/{name}.npz", steps=T, out=out, err=e.astype(np.float32), pic=PIC.astype(np.float32), low=LOW.astype(np.float32), high=HIGH.astype(np.float32), tiny=TINY.astype(np.float32)); np.savez_compressed(f"{sb.RES}/{name}_weights.npz", **W); return e


if __name__ == "__main__":
    if sys.argv[1] == "look":
        Image.fromarray(np.hstack([g(LOW), g(HIGH), g(TINY), g(PIC)])).resize((4 * 640, 640), Image.LANCZOS).save(sys.argv[2]); sys.exit()
    kind, seed, steps = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); sigma = float(sys.argv[4]) if len(sys.argv) > 4 else 0.0
    name = f"e23_{kind}{sigma:g}_{seed}" if sigma else f"e23_{kind}_{seed}"
    T, out, W = paint(sigma, steps, seed, save=name); e = store(name, T, out, W); first = lambda c, thr: next((int(t) for t, v in zip(T, c) if v < thr), None)
    line = f"{name}, {steps} steps: first below 0.2: smile {first(e[:, 0], .2)}, frown {first(e[:, 1], .2)}, words {first(e[:, 2], .2)}; last errors {e[-1].round(3).tolist()}; words error when the frown gets below 0.2: {next((float(v[2]) for v in e if v[1] < .2), float('nan')):.2f}"
    print(line); open(f"{sb.RES}/{name}.txt", "w").write(line + "\n")
