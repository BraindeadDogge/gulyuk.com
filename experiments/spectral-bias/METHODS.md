# Methods: what exactly was trained, measured and called "learned"

Everything below is implemented in `sb.py` and shared by all experiments unless a row in the last table says otherwise.

## Task

Fit f(x) = sin x + 0.3 sin 20x (or a single sin kx) by a neural network and follow each Fourier coefficient of the network's output during training.

## Data grid

- N = 256 points x_j = −π + 2πj/N, j = 0, …, 255. The right end π is left out because it repeats −π.
- The grid covers exactly one period, so every sin kx with integer k < 128 falls into its own discrete Fourier coefficient and does not leak into the others. This makes per-frequency tracking exact rather than approximate.
- The fastest wave used in the main task, k = 20, gets 256/20 ≈ 13 points per period, far from the limit of 2.
- The network receives the bare number x, without rescaling. Training and measuring use the same points, except in the held-out tests (E4, E10, E11), where 128 random points are used for training and the other 128 for testing.

## Network

- Fully connected, 1 → 128 → 128 → 128 → 1, ReLU after each hidden layer (tanh in the comparison runs), no activation at the output. 33,409 trainable parameters.
- Initialization: PyTorch default, weights and biases uniform on ±1/√(number of inputs of the layer).
- Loss: mean squared error over all 256 points.

## Optimizers

Results for different optimizers are never pooled: each has its own fit and its own table row.

| name | update | step size |
|---|---|---|
| Adam | full batch, standard betas (0.9, 0.999) | 0.001 |
| plain gradient descent (GD) | full batch | 0.1 for ReLU; 0.05 (E15) or 0.1 (E1) for tanh |
| GD with momentum | full batch, momentum 0.9 | 0.01 (in steady motion equivalent to 0.1 without momentum) |
| mini-batch SGD | 32 random points per step | 0.1 |

"Step" always means one update of the weights. A step of Adam and a step of GD are not the same amount of movement, so step counts compare frequencies within one optimizer. Comparing absolute counts across optimizers also compares step sizes.

## Fourier coefficients

c_k = (2/N) Σ_j g(x_j) e^(−i k x_j), k = 1, 2, …

- With this scaling a·sin kx has |c_k| = a, so a coefficient reads directly as an amplitude. Computed with `numpy.fft.rfft`.
- The FFT counts points from 0 and not from −π. That multiplies c_k by (−1)^k for the network and the target alike, so the errors below do not change.
- Coefficients are complex. The modulus is the height of the wave and the argument is its position.

## When is a harmonic "learned"?

Relative error at frequency k: **E_k = |c_k(network) − c_k(target)| / |c_k(target)|**. Harmonic k is learned when **E_k < 0.1**.

- **Why relative.** The ripple is 0.3 high and the wave 1.0. An absolute threshold would be about three times more lenient to the ripple.
- **Why complex, not just the amplitude.** A wave of the right height in the wrong place is a wrong answer. Comparing only |c_k| would accept it.
- **Why 0.1.** An error of 10% in amplitude leaves 1% of the energy of that harmonic unexplained. The value itself is a convention. If the error decays as e^(−r_k t), the time to reach a threshold ε is ln(1/ε)/r_k: ε changes the constant C in T = C·k^p and leaves the exponent p alone. Real training is not exactly exponential, so on the data p does move a little: for ReLU + Adam it stays between 2.17 and 2.48 for ε from 0.03 to 0.3 (`RESULTS.md`, E15). Every p we quote is for ε = 0.1.
- **First crossing or for good?** The error of a network trained with Adam sometimes jumps up briefly. E15–E17 use the first crossing, interpolated between logged steps. E1–E14 use the first logged step after which the error stays below 0.1, unless stated otherwise. For the ReLU + Adam sweep the two rules give the same exponent, 2.12 (E13).

## Fitting T(k) = C·k^p

- Ordinary least squares on log T = log C + p·log k, one point per trained network, separately for every optimizer.
- 95% confidence interval for p: bootstrap over seeds, 2000 resamples within each k.
- A frequency enters the fit only if **every** seed learned it. Dropping only the slow seeds would make high frequencies look faster than they are.
- k = 1 is excluded. It is learned in a few dozen steps, during the warm-up of the optimizer.
- Whether one power law is enough is tested by adding a quadratic term in log k and looking at its interval ("curvature").

## What the theory assumes, and what we do

Basri, Jacobs, Kasten, Kritchman (NeurIPS 2019, arXiv:1906.00425) derive a learning time proportional to k² under these conditions. We read the main text up to section 4.1 and not the supplement.

| | theory | our main setup |
|---|---|---|
| depth | 2 layers | 4 weight layers |
| what is trained | the first layer only | all layers |
| width | extremely large | 128 |
| input | points on a circle, uniform | the number x on a segment |
| optimizer | full-batch gradient descent, very small step | Adam, or GD with a moderate step |
| initial output | close to zero | not controlled |

So the theory motivates p ≈ 2 for us and does not prove it. That is why p is measured. E15 also moves the setup towards the theory (circle input, plain GD, width 1024) to see what changes.

Even in theory the exponent is exactly 2 only for high frequencies. The paper's formula for the circle (eq. 13) has slope 2.35 over k = 2…10 and 2.22 over k = 2…16 (E19).

## Repetitions

Every configuration is run with several random initializations (4 to 10 seeds, given for each experiment). Many networks are trained in one batched pass for speed. `python sb.py` checks that they do not influence each other.
