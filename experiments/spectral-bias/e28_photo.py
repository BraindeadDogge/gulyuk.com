"""E28: the painter of E23 on a photograph instead of a drawing. Same network, same rule; only the picture is different.
Question: are the slow waves of an ordinary photo also learned first, although nobody split it into layers?
The photo is generated (Gemini Nano Banana 3), so it belongs to nobody; the networks that paint it are real runs.
Usage: python e28_photo.py raw|waves seed steps [sigma]     python e28_photo.py plot   (figures/e28_photo.png from the saved runs)"""
import sys

import numpy as np
from PIL import Image

import e23_third_secret as e23
import sb

M = e23.M
PHOTO = np.asarray(Image.open(f"{sb.RES}/e28_photo.png").convert("L").resize((M, M), Image.LANCZOS), float) / 255 * 2.4 - 1.2  # the brightness scale of the faces


def ring(p, a, b):
    """The waves of a picture with more than a and at most b cycles per picture."""
    q = np.arange(M) - M // 2; r = np.hypot(*np.meshgrid(q, q)); return np.fft.ifft2(np.fft.ifftshift(np.fft.fftshift(np.fft.fft2(p)) * ((r > a) & (r <= b)))).real


e23.PIC, e23.LOW, e23.HIGH, e23.TINY = PHOTO, ring(PHOTO, -1, e23.CUT[0]), ring(PHOTO, *e23.CUT), ring(PHOTO, e23.CUT[1], 4 * M)

if __name__ == "__main__":
    assert np.abs(e23.LOW + e23.HIGH + e23.TINY - PHOTO).max() < 1e-9
    if sys.argv[1] == "plot":
        d = np.load(f"{sb.RES}/e28_raw_0.npz"); T = d["out_steps" if "out_steps" in d else "steps"]; at = [int(np.argmin(abs(T - t))) for t in (30, 300, 2000, 8000)]  # the small copy keeps some frames, as bytes
        Image.fromarray(np.hstack([d["out"][i] if d["out"].dtype == np.uint8 else e23.g(d["out"][i].astype(float)) for i in at] + [e23.g(PHOTO)])).save(f"{sb.FIG}/e28_photo.png"); print("steps", T[at], "and the photo"); sys.exit()
    kind, seed, steps = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); sigma = float(sys.argv[4]) if len(sys.argv) > 4 else 0.0; assert (kind == "waves") == (sigma > 0)
    T, out, _ = e23.paint(sigma, steps, seed); e = e23.parts(out.astype(np.float32)); name = f"e28_{kind}_{seed}"
    np.savez_compressed(f"{sb.RES}/{name}.npz", steps=T, out=out, err=e.astype(np.float32), pic=PHOTO.astype(np.float32))
    first = [[next((int(t) for t, v in zip(T, e[:, c]) if v < q), None) for c in range(3)] for q in (.5, .3)]
    line = f"{name}, {steps} steps: first below 0.5: up to {e23.CUT[0]} cycles {first[0][0]}, up to {e23.CUT[1]} {first[0][1]}, faster {first[0][2]}; below 0.3: {first[1]}; last errors {e[-1].round(3).tolist()}"
    print(line); open(f"{sb.RES}/{name}.txt", "w").write(line + "\n")
