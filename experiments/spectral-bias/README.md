# Spectral bias: the experiments

These are the scripts, the results and the plots behind the article
[Neural networks learn the slow waves first](https://gulyuk.com/ideas/spectral-bias). Small neural networks learn curves and
pictures, and we record which waves they learn first.

- `RESULTS.md` has every experiment with its numbers.
- `METHODS.md` says exactly what was trained, measured and called "learned", and why.

## Run it

You need Python 3.10 or newer. A graphics card is optional.

```bash
git clone --depth 1 https://github.com/BraindeadDogge/gulyuk.com.git
cd gulyuk.com/experiments/spectral-bias
python3 -m venv .venv
source .venv/bin/activate      # on Windows: .venv\Scripts\activate
pip install -r requirements.txt
python first_run.py
```

`first_run.py` is plain PyTorch and uses none of the other files. It trains one network and prints how far each wave is
from its goal. With its default settings we got wave 1 at step 40 and wave 20 at step 4,740. Your numbers may differ a
little: rounding depends on the processor. Change the settings at the top of the file and run it again.

The versions in `requirements.txt` are the ones we used. If your Python has no such versions, install
`torch numpy matplotlib pillow` without the numbers.

## The files

`sb.py` holds the shared parts: the grid, the target, the network, the training loop and the error of each wave. Run
`python sb.py` to check it. The other files are one experiment each and carry its number in their name.

| Command | What it does |
|---|---|
| `python e1_core.py` | Trains the networks again, saves them to `results/`, draws the plots |
| `python e1_core.py plot` | Draws the plots from the saved results, without training |

The word `plot` works for E1 to E8, E10, E11, E13 and E14. `e15_powerlaw.py` and `e16_amplitude.py` draw when you give
them no arguments and train when you name a series. Scripts that need arguments list them in their first lines.

All experiments together take about 5 to 6 hours on an M1 Max laptop. Measured on its processor: E1 takes 22 minutes, E2 28,
E3 5, E4 14, E6 4 and E7 5. E9, E11, E15, E16, E21 to E25 and E28 use the graphics card if there is one.

## What is in `results/`

The full results take 471 MB, so this folder keeps a smaller copy:

- the summary (`.txt`) of every experiment, complete;
- the saved curves, with long arrays rounded to 16-bit numbers. The plots and the learning steps come out the same;
- for the pictures (E21, E23, E25, E28), the errors at every recorded step and about 27 frames of one network;
- nothing but the summary for E9 and E12, whose kernels are large. Run `e9_width.py` before `e24_tent_and_frozen.py` and
  `wall.py`, because they read its output.

## Licence

Everything in this folder (code, results and plots) is under the [MIT licence](LICENSE): use it, change it and share it,
and keep the copyright line. The rest of the repository has no licence.
