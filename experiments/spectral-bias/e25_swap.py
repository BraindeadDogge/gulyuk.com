"""E25: the control for the two faces of E21/E23. The roles are swapped: the frown is made of soft, slow shapes, the smile of thin, fast lines.
If the network likes slow waves, not smiles, it has to frown first. Usage: python e25_swap.py look out.png | python e25_swap.py seed steps"""
import sys

import numpy as np
from PIL import Image, ImageDraw

import e21_two_faces as faces
import e23_third_secret as e23
import sb

M = 192; faces.M = e23.M = M


def draw(soft):
    s = 1024; im = Image.new("L", (s, s), 0); d = ImageDraw.Draw(im)
    if soft:  # a frown of big soft shapes
        d.ellipse((130, 130, 894, 894), fill=200)
        for cx in (375, 649): d.ellipse((cx - 58, 370, cx + 58, 510), fill=0)
        d.line((255, 270, 465, 385), fill=0, width=80); d.line((769, 270, 559, 385), fill=0, width=80); d.arc((275, 600, 749, 1050), 205, 335, fill=0, width=105)
    else:  # a smile of thin lines
        w = 26
        for cx in (375, 649): d.ellipse((cx - 55, 385, cx + 55, 495), outline=255, width=w); d.ellipse((cx - 16, 424, cx + 16, 456), fill=255); d.arc((cx - 100, 265, cx + 100, 385), 200, 340, fill=255, width=w)
        d.arc((290, 400, 734, 790), 22, 158, fill=255, width=w + 4)
    return np.asarray(im.resize((M, M), Image.LANCZOS), float) / 255


LOW, HIGH = faces.band(draw(True), 0, 6.0, 0.5), faces.band(draw(False), 10, 20, 0.7)
LOW, HIGH = (LOW - LOW.mean()) / LOW.std() * 0.5, HIGH / HIGH.std() * 0.24
q = (np.arange(M) + 0.5) / M * 2 - 1
e23.PIC, e23.LOW, e23.HIGH, e23.TINY = LOW + HIGH, LOW, HIGH, 0 * LOW + 1e-9; e23.XY = np.stack(np.meshgrid(q, q), -1).reshape(-1, 2).astype(np.float32)

if __name__ == "__main__":
    if sys.argv[1] == "look":
        Image.fromarray(np.hstack([e23.g(a) for a in (LOW, HIGH, LOW + HIGH)])).resize((1800, 600), Image.LANCZOS).save(sys.argv[2]); sys.exit()
    seed, steps = int(sys.argv[1]), int(sys.argv[2]); T, out, _ = e23.paint(0, steps, seed); e = e23.parts(out.astype(np.float32))[:, :2]
    np.savez_compressed(f"{sb.RES}/e25_swap_{seed}.npz", steps=T, out=out, err=e.astype(np.float32), pic=(LOW + HIGH).astype(np.float32), low=LOW.astype(np.float32), high=HIGH.astype(np.float32))
    first = [next((int(t) for t, v in zip(T, e[:, c]) if v < .2), None) for c in (0, 1)]
    line = f"swapped faces, seed {seed}, {steps} steps: first below 0.2: soft frown {first[0]}, thin smile {first[1]}; smile error at the frown {e[list(T).index(first[0]), 1]:.2f}; last errors {e[-1].round(3).tolist()}"
    print(line); open(f"{sb.RES}/e25_swap_{seed}.txt", "w").write(line + "\n")
