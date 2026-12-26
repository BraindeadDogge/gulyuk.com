# Spectral bias of neural networks: research results

**Question.** Train a small MLP on f(x) = sin x + 0.3 sin 20x and track the Fourier spectrum of its output during training. Is the low frequency learned before the high one? Why? Can it be changed, and should it be?

**Short answer.** Yes, by a wide and repeatable margin. Learning time follows a power law T(k) = C·k^p, and p depends on the training method: 2.31 for Adam, 2.84 for plain gradient descent (ReLU, E15). Idealized theory gives p = 2 for high frequencies: the eigenvalue of the network's neural tangent kernel (NTK) then falls like k⁻². Fourier-feature inputs remove the bias, and too much of that ruins generalization. With noisy labels the bias acts as a built-in regularizer.

## Setup (shared by all experiments, `sb.py`)

The full description, with the reasons for every choice, is in `METHODS.md`. In short:

- Grid: 256 points on [-π, π), periodic, so sin(kx) lands exactly in FFT bin k.
- Network: MLP with 3 hidden layers of width 128 and PyTorch default init, trained full-batch on MSE.
- Optimizers: Adam (lr 1e-3) or plain gradient descent (GD, lr 0.1).
- Metric: per-frequency relative error |c_k(net) − c_k(f)| / |c_k(f)| with complex Fourier coefficients, so phase counts. "Learned" means this error stays below 0.1.
- Many independent networks train in one batched pass. `sb.py` self-checks that they don't interact.

Every experiment is one script; the README says how to run them.

## E1. The core effect (`e1_core.py`, 10 seeds)

Steps until each frequency is learned:

| config | k = 1 | k = 20 | ratio |
|---|---|---|---|
| ReLU + Adam | 28–40 | 5,927–8,390 | ≈ 210× |
| tanh + Adam | 36–51 | 9,420–14,972 | ≈ 290× |
| ReLU + GD | 92–136 | 100,000 (2 seeds), the other 8 not within 100k | > 700× |
| tanh + GD | 733–1,080 | none of 10 within 100k | > 90× |

- **Loss plateau = the missing high frequency.** Between about steps 100 and 3,000 the MSE sits at 0.045. That is exactly the energy of 0.3 sin 20x (0.3²/2). The net has fit sin x and has not started on the wiggles. → `figures/e1_loss_plateau.png`
- Figures: `e1_fit_snapshots.png` (the fit at steps 0, 32, 327, 3,321, 10,577, 30,000), `e1_freq_error_curves.png`, `e1_spectrum_over_training.png` (amplitude of every k vs training step).
- Side observation: in ReLU + GD, the k=1 error briefly rises around step 2·10⁴, just when k=20 starts being learned. Building the high frequency disturbs the low one a little.

## E2. How the delay depends on frequency and amplitude (`e2_sweep.py`)

**Frequency sweep.** Target is a pure sin(kx), 5 seeds per k (ReLU + GD: 4). Median steps to learn it:

| k | 1 | 2 | 4 | 8 | 12 | 16 | 20 | 24 | 32 | 40, 48 |
|---|---|---|---|---|---|---|---|---|---|---|
| ReLU + Adam | 32 | 72 | 206 | 1,042 | 1,861 | 5,278 | 5,927 | 14,972 | not within 30k | not within 30k |
| tanh + Adam | 40 | 102 | 656 | 2,089 | 4,187 | 8,390 | 10,577 | 14,972 | 23,796 | not within 30k |

Fitted log-log slopes: steps ∝ k^2.12 (ReLU + Adam), k^1.92 (tanh + Adam), k^2.22 (ReLU + GD).  E15 supersedes these numbers: more frequencies, 10 seeds, k = 1 excluded, confidence intervals. ReLU + Adam at k=32 is right at the 30k budget: 0 of 5 seeds made it (an earlier 3-seed run had a median of 26,718). → `figures/e2_frequency_sweep.png`

- Caveat: ReLU + GD is noisy at high k. Medians at k = 16, 20, 24 are 68k, 30k, 46k (not monotone). Treat its k ≥ 16 points as unreliable.

**Amplitude control.** Target is sin x + a·sin 20x, ReLU + Adam, 5 seeds. The k=20 learning time changes by at most ~2×, compared with ~200× between k=1 and k=20:

| a | 0.1 | 0.3 | 1.0 | 3.0 | 0.3 sin 20x alone |
|---|---|---|---|---|---|
| steps for k=20 | 8,390–11,876 | 5,927–8,390 | 6,655–10,577 | 9,420–18,875 | 5,278–14,972 |

So the delay comes from frequency, not from the component being small or hidden behind a large low-frequency term.

- Side effect: with a = 3, the k=1 error often rises again during the high-frequency phase. In 4 of 5 seeds k=1 was only stable after 9,420–23,796 steps.

## E3. Why: the neural tangent kernel (`e3_ntk.py`)

Theory in brief. Full-batch GD on MSE changes the network outputs, to first order, as r_{t+1} = (I − 2ηK/N) r_t. Here r is the residual (network output minus target) and K = J Jᵀ is the NTK (J is the Jacobian of the outputs with respect to the parameters). A residual component along an eigenvector of K with eigenvalue λ shrinks by the factor (1 − 2ηλ/N) each step. So small λ means slow learning.

- **The kernel at init is ordered by frequency.** Its top eigenvectors are smooth, then increasingly oscillating (peak frequencies k = 0, 1, 1, 2, 2, 2, 3, 3). → `e3_ntk_eigenvectors.png`
- **λ_k ∝ k⁻² (first-step speed).** λ_k is the NTK's quadratic form on a unit sin/cos at frequency k (Rayleigh quotient). It is how fast one GD step removes that sine. Over 10 random initializations its log-log slope over k = 3…40 is −1.982 (range −1.991 to −1.973) for ReLU and −1.973 for tanh. λ_1/λ_20 is 453–553 for ReLU and 809–900 for tanh. → `e3_ntk_spectrum.png`
  - ⚠ **Correction (found in E12).** This slope of ≈ −2 is partly a property of the interval, not the network. Any kernel that does not treat −π and π as the same point gives it, even a perfectly smooth Gaussian kernel (−2.11; the periodic Gaussian gives −10.9). Part of sin(kx), of weight ~1/k², looks like a smooth trend along the interval and is caught by the fast top modes.
  - For **ReLU** the k⁻² is also genuine: the kernel's true eigenvalues fall as ω^−2.1 because the kernel has a corner (E12).
  - For **tanh** the true eigenvalues at frequency 20 are ~10⁻¹⁷ of the largest. The init kernel essentially cannot learn sin 20x, and the tanh net learns it only because its kernel changes during training (below).
- **A frozen kernel predicts low k well, high k badly.** Linear dynamics from the initial kernel predict learning times of 50, 176, 1,381 steps for k = 1, 2, 4 (measured 71–105, 201–733, 1,229–2,063). For k ≥ 8 they are far too slow: 616k predicted vs 24–31k measured at k = 12, and 6.4M vs 52–77k at k = 16. → `e3_ntk_prediction.png`
  - ⚠ **One start is not enough for this number.** Over 12 random starts the frozen prediction at k = 16 runs from 1.05M to 61M steps (E24). The conclusion stays, the single value 6.4M should not be quoted.
- **Reason: the kernel is not frozen** (width 128 is not the "lazy" infinite-width limit). Tracking λ_k during training on f (5 seeds, range shown) gives:

  | | λ_1 growth | λ_8 | λ_20 | λ_40 |
  |---|---|---|---|---|
  | ReLU + GD (end / init) | 4.6–8.3× | 133–152× | **759–1,003×** | 152–310× |
  | ReLU + Adam (end / init) | 39–80× | 627–979× | **2,899–4,327×** | 1,082–1,673× |

  λ_20 rises exactly while k=20 is being learned (steps 10⁴ to 10⁵ for GD, 10³ to 10⁴ for Adam), and it grows the most at the target's frequency. The network reshapes its kernel toward the signal. The NTK at init explains the ordering (and, for ReLU, the k² law). Kernel adaptation explains why the high frequency is eventually learned much sooner than the frozen kernel predicts. → `e3_ntk_evolution.png`
- **Edge of stability.** For tanh at lr 0.1, 2ηλ_max/N = 2.17 > 2. Linear theory says the top mode should diverge. In practice the loss spikes (see `e1_loss_plateau.png`) and training self-stabilizes, so linear predictions for tanh + GD are not meaningful. For ReLU the value is 1.49, which is stable.

## E4. Changing the bias, and why you might not want to (`e4_fourier_noise.py`, 5 seeds)

**Random Fourier features.** The input is [sin(bx), cos(bx)] with 64 random b ~ N(0, σ²) instead of raw x.

| input | steps to learn k=20 (full grid) | held-out MSE (train on 128 random points, test on the other 128) |
|---|---|---|
| raw x | 5,880–8,211 | 0.0045–0.0058 |
| σ = 1 | 793–1,108 | 0.0031–0.0054 |
| σ = 3 | 186–233 | 0.0028–0.0050 |
| σ = 10 | 28–43 | **0.0006–0.0023** |
| σ = 30 | 20–43 | 0.14–0.31 |
| σ = 100 | 31–49 | 0.57–1.10 |

σ sets the frequency scale the network finds "easy". σ near the target frequency (20) is fastest and generalizes best. When σ is well above it, the net still fits every training point but interpolates noise between them. → `figures/e4a_fourier_features.png`

**Noisy labels (spectral bias as a regularizer).** Labels are sin x + N(0, 0.3²) on the full grid. Error is measured against the clean sin x.

- Raw x: the best clean MSE is 0.0038 at step 81. Then the net slowly fits the noise (high frequencies), reaching clean MSE 0.052 by step 30k.
- Fourier features (σ=10): the best clean MSE is only 0.024 (step 45). The net memorizes the noise to train MSE ≈ 0, ending at clean MSE 0.083.
- So spectral bias means "signal first, noise later", which is why early stopping works. Removing the bias removes that protection. → `figures/e4b_noisy_labels.png`

## E5. Control: is it the network or gradient descent? (`e5_control.py`)

A linear model g(x) = Σ θ_k φ_k(x) on a Fourier basis (k ≤ 64), trained by the same plain GD (lr 0.1) on the same MSE.

- Plain basis (sin kx, cos kx): **every frequency is learned in 22 steps**, k = 1 … 48. Theory: the error shrinks by a factor of (1 − η) = 0.9 per step, and 0.9²² ≈ 0.1.
- Basis weighted by 1/k (its kernel ∝ 1/k², like the network's): 22, 92, 383, 1,593, …, 9,744 (k=20), 59,604 (k=48) steps, ≈ 22·k².
- So gradient descent itself is frequency-neutral. The bias comes from the model making smooth shapes "cheap". The 1/k-weighted linear model is a toy with the same kind of bias, not a copy of the network: its exponent is 2 by construction. → `e5_control_curves.png`, `e5_control_sweep.png`

## E6. Frequency staircase and chirp (`e6_staircase_chirp.py`)

Here "learned" means the **first** time the error drops below the threshold (`sb.t_first`). The strict "never again above" metric of E1–E2 breaks here: learning a new frequency briefly knocks older ones above 10% (cross-talk, see E8), and Adam produces global error spikes. Strict numbers are in `results/e6_summary.txt`.

- **Staircase** 0.4·Σ sin(kx), k = 1, 2, 4, 8, 16, 32 (equal amplitudes, 5 seeds). First below 10% at about steps 17, 17, 180, 1,400, 7,000–15,000, 47,000. From k = 4 upwards the order is the same in every seed. The lowest pair (k = 1 and 2) is learned almost together: k = 2 comes first in 2 of 5 seeds, k = 1 in 2, one tie. Each octave costs 4.5–8× more steps, an exponent of ≈2.7–2.9, steeper than for single sines. → `e6_staircase.png`, `e6_staircase_snapshots.png`
- **Chirp** sin φ(x), local frequency 1 → 25 from left to right (5 seeds). Error is measured locally along x. A learning front moves left to right.
  - First time local error < 10% (5 seeds): local frequency 2 at 131–269 steps, 10 at 188–433, 15 at 341–698, 20 at 4,164–17,382, 24 at 19,579–27,985 (2 of 5 seeds not within 40k).
  - Not a clean k² law: up to ~15 the chirp is learned faster than a pure sine of the same frequency, then time rises steeply.
  - Hypothesis, untested: a local oscillation is cheaper for a ReLU net than a global one. → `e6_chirp.png`

## E7. What the network assumes where data say nothing (`e7_prior.py`)

- **Extrapolation** (train on [-π, π), look at [-2π, 2π], 5 seeds). The ripple RMS of the target is 0.217. Outside the training range it is 0.004–0.015 (ReLU) and 0.007–0.039 (tanh). ReLU continues in straight lines, tanh levels off to a constant. With Fourier features (σ=10) it is 0.08–0.16, noise-like wiggles rather than sin 20x. No network continues the ripple. → `e7_extrapolation.png`
- **Few points** (12 random points of f, 10 seeds). Every net fits all points (MSE ≤ 3·10⁻⁴, one tanh seed 10⁻³). Total variation of the drawn curve between the first and the last point: ReLU nets 3.9–5.7 (mean 4.4), tanh 4.4–9.1 (mean 6.1), sin x alone 2.98. **The true f, which also passes through all 12 points: 19.4.** The degree-11 polynomial: 582, and past the last point it flies off to 10⁵. The network picks an almost-smoothest curve consistent with the data. → `e7_few_points.png`

## E8. The pull of one gradient step (`e8_pull.py`, 20 seeds)

One real GD step (lr 0.1) at initialization.

- **Own pull** (error = pure 0.3 sin kx). ReLU: one step removes 33.9% of the error at k=1 and 0.082% at k=20 (413× less). Slope k^-2.06. tanh: 142% (overshoot) vs 0.168%, slope k^-2.07. This matches the NTK prediction 2ηλ_k/N from E3: two independent measurements agree. (Both are first-step quantities; see the E3 correction.)
- **Real target** sin x + 0.3 sin 20x. The step removes 31% of the k=1 error but **increases** the k=20 error by 4.3% (ReLU, all 20 seeds between −3.1% and −5.7%). tanh: −14.9%. The update aimed at k=1 spreads over all frequencies (≈1/k tail), because the network's natural shapes are not pure sines. This is why the k=20 error in E1 first rises slightly above 1.
- Caveat: "0.082% per step" implies about 2,800 steps for k=20, an optimistic bound. Real GD needs about 100k. Part of the sin 20x direction overlaps fast modes, and the rest decays more slowly (same leakage as in E3). → `e8_pull.png`

## E9. Width sweep: does a wide network follow its initial kernel? (`e9_width.py`, 3 seeds per width)

Widths 32 … 2048, ReLU, depth 3, plain GD, 30k steps, on the Apple GPU. The step size is set per width so that 2ηλ_max/N = 1 at init (main run) or 0.2 `python e9_width.py low`. With PyTorch's default init the NTK grows with width (λ_max 618 → 19,000), so a fixed lr would diverge. Kernels are computed with an exact Jacobian-free formula (`sb.ntk`, checked against J Jᵀ to 3·10⁻⁷).

- **Spectral bias at every width.** The initial kernel's Rayleigh λ_k ∝ k^-1.97…-1.98 for all widths 32–2048 (first-step speed, see the E3 correction). → `e9_width_init_spectrum.png`
- **The frozen-kernel theory describes the start only.** For the first ~100 steps actual and predicted per-frequency errors agree at every width, including the initial rise of the k=20 error above 1 (1.08 vs 1.08). So the cross-talk of E8 is already a linear, kernel-level effect. From ~1,000 steps they diverge. Narrow nets overtake the prediction (sin 8x at width 128: final error 0.03 vs 0.13 predicted). Wide nets lag behind it (f, k=20 at width 2048: 0.95 vs 0.13).
- **No lazy regime up to width 2048.** Relative kernel change |K_end − K_init|/|K_init| falls only like width^-0.20 (main) or ^-0.30 (low lr), and is still 2.4× (main) or 6.7× (low) at width 2048. The change of the kernel's shape (scale removed) falls from 0.85 to 0.49 (main).
- **Edge of stability.** In the main run 2ηλ_max/N climbs from 0.7–0.9 to exactly 2.00 at every width: GD stiffens the network up to the stability limit, where linear theory fails ("edge of stability", Cohen et al., ICLR 2021). With the 5× smaller step, wide nets stay below it (1.19 at width 2048), but the k=20 prediction still fails (0.985 actual vs 0.58 predicted). So the edge of stability is not the (only) reason wide nets lag. **Open question.**
- **Kernel adaptation weakens with width.** λ_20 grows ×113 at width 32 vs ×4 at 2048 (main run). Wider nets learn the high frequency no faster.
→ `e9_width.png`, `e9_width_low.png`

## E10. Initial weight scale (`e10_init_scale.py`, 5 seeds)

Every weight matrix except the output layer is multiplied by `gain` ∈ {0.25 … 16} at init. Adam 1e-3, 20k steps. Generalization is held-out MSE with the same 128/128 split as E4.

- **ReLU: not a bias knob.** ReLU is homogeneous, so gain mostly rescales the output (~gain³) and barely changes its shape. The normal init (gain 0.5–2) is best: k=20 is learned in 5.3k–13k steps, held-out MSE 0.0045–0.007. At gain 0.25 and at gain ≥ 4, k=20 is not learned in 20k steps. At gain ≥ 8 even k=1 often fails: the net first has to erase a huge random function.
- **tanh: a weak bias knob.** A larger gain gives a rougher starting function (total variation / range 1.0 → 3.3–4.1 at gain 16). k=20 is then learned faster: ~18k steps at gain 0.25–0.5, 10k–14k at gain 1, 4.2k–5.9k at gain 16 (≈ 4×, versus hundreds of times for Fourier features or SIREN). Held-out MSE is best at gain 1–4 (0.001–0.01) and worse at both ends (0.02–0.04 at gain ≤ 0.5, 0.012–0.052 at gain 16).
→ `e10_init_scale.png` (its right axis, the Rayleigh slope, is not informative; see the E3 correction)

## E11. Architecture race (`e11_race.py`, 5 seeds, GPU)

Same target, same optimizer (Adam 1e-3), same width/depth (3×128), 20k steps. SIREN = sine activations with frequency ω0 (Sitzmann et al. 2020).

| architecture | k=1 learned | k=20 learned | held-out MSE (128 training points) |
|---|---|---|---|
| ReLU | 28–39 | 5,261–9,177 | 0.0045–0.0069 |
| tanh | 39–49 | 9,177–14,323 | 0.0015–0.0048 |
| ReLU + Fourier features σ=10 | 28–35 | 28–43 | 0.0006–0.0022 |
| SIREN ω0=3 | 22–25 | 325–454 | 0–0.0002 |
| SIREN ω0=10 | 25 | 39–49 | 0.0001–0.0005 |
| SIREN ω0=30 | 35 | 28–39 | 0.04–0.09 |
| SIREN ω0=100 | 35–43 | 31–54 | 0.53–0.66 |

- The activation function sets the bias. ω0 plays the same role as σ in E4: small ω0 keeps a mild low-first order (≈16× between k=1 and k=20, vs ≈230× for ReLU). Large ω0 removes it and ruins generalization (at ω0=100 the net draws fine noise between training points).
- Caveat: SIREN ω0=3–10 generalizes best here, but the target is literally a sum of sines and SIREN's activation is a sine. That is an unfair advantage on this task, not a general ranking.
→ `e11_race.png`, `e11_race_snapshots.png` (all seven nets at steps 31 / 325 / 3,016 / 20,000)

## E12. Where k⁻² comes from: the kernel has a corner (`e12_theory.py`)

- **Closed-form kernel.** The infinite-width NTK of our ReLU net (PyTorch init, arc-cosine recursion) matches real nets: normalized shape differs by 0.19–0.23 at width 128, 0.06–0.09 at 512, 0.02–0.05 at 2048–4096. Scale is within 0.8% at 4096. Keeping the 1/width (bias) terms makes it match at depths 1–8 and widths 128–2048 too (needed for deep nets: with PyTorch init the signal shrinks ~6× per layer, so biases dominate).
- **The corner.** A row of the ReLU kernel, K(x0, ·), has a sharp corner at x0 like |x − x0|, with the same slope jump D = 0.00884 everywhere. A kernel with a corner acts like the inverse of −d²/dx², so its eigenvalues are ≈ N·D/(2π ω²) for an eigenvector of frequency ω. Against the true eigenvalues this law is within 8–33% (i = 10 … 120), with no fitted parameters. **This is the simple reason for k⁻² in ReLU nets.** The tanh kernel has no corner.
- **Control: the Rayleigh slope of −2 on sin(kx) is partly an edge effect** (see the E3 correction). Gaussian kernel: −2.11. Periodic Gaussian: −10.9. Laplace (corner): −1.94. ReLU NTK: −1.98. tanh NTK (float64): −1.97, while its true eigenvalues at ω = 20 are 7·10⁻¹⁷ of the largest.
- Literature: Basri et al. (NeurIPS 2019) predict learning time ∝ k² in 1-D and measured exponents 1.93–2.15. Ours are 1.92–2.22 in E2 and 1.93–3.04 in E15.
→ `e12_theory.png`

## E13. Is the k² law an artefact of our choices? (`e13_robust.py`)

- **Threshold** (E2 runs re-read with "learned" = error below 0.03 … 0.3):
  - ReLU + Adam: exponent 2.04–2.38. tanh + Adam: 1.61–2.18. Robust.
  - ReLU + GD: 1.1–3.1, strongly threshold-dependent. At strict thresholds high k drop out of the fit (censoring), so the GD exponent should not be quoted as a precise number.
- **Adam learning rate** (ReLU, 3 seeds): exponent 1.90 / 2.04 / 2.20 / 2.57 at lr 3e-4 / 1e-3 / 3e-3 / 1e-2 (the last one is noisy). A larger step speeds up low frequencies (k=1: 81 → 36 → 18 steps), but not k=20: 8.4k steps at 1e-3, 9.4k at 3e-3, 28k at 1e-2. The high frequency cannot be forced through with a bigger step.
→ `e13_robust.png`

## E14. Depth (`e14_depth.py`, ReLU, width 128, 3 seeds)

| hidden layers | true eigenvalue slope, formula width ∞ / 128 | k=8 learned | k=20 learned | exponent p |
|---|---|---|---|---|
| 1 | −4.23 / −2.42 | 22,494 | not within 30k | (2.30, 3 points) |
| 2 | −2.06 / −2.06 | 16,322 | not within 30k | (2.77, noisy) |
| 3 | −2.06 / −2.06 | 928 | 9,420 | 2.14 |
| 4 | −2.05 | 463 | 3,729 | 1.91 |
| 6 | −2.04 | 327 | 1,861 | 2.00 |
| 8 | −2.03 / −2.04 | 327 | 2,958 | 2.07 |

- For depth ≥ 2 the kernel's k⁻² does not depend on depth (as Bietti & Bach, ICLR 2021, prove).
- One hidden layer is special in PyTorch's parametrization: the last layer's smooth kernel dominates, giving k⁻⁴ at infinite width and −2.4 at width 128. The bias is then strongest: k ≥ 12 is never learned.
- Deeper nets learn every high frequency 3–5× sooner (k=20: 9.4k steps at depth 3, 1.9k–3.7k at depth 4–8), with a similar exponent. Why is not tested. A hypothesis: composition of layers makes oscillations cheaper, so the kernel adapts faster.
→ `e14_depth.png`

## E15. The power law, one optimizer at a time (`e15_powerlaw.py`, 10 seeds)

Each network learns one sine. T(k) = C·k^p is fitted by linear regression on the log-log scale, k = 1 excluded, using only frequencies that every seed learned. Intervals are 95% bootstrap over seeds.

| setup | p | 95% interval | k used | R² | p for thresholds 0.03 … 0.3 |
|---|---|---|---|---|---|
| ReLU, Adam | **2.31** | 2.26–2.37 | 2…24 | 0.966 | 2.17 … 2.48 |
| tanh, Adam | **1.98** | 1.93–2.04 | 2…24 | 0.975 | 1.78 … 2.33 |
| ReLU, plain GD | **2.84** | 2.78–2.90 | 2…12 | 0.984 | 2.27 … 3.10 |
| tanh, plain GD | **2.95** | 2.64–3.30 | 2…6 | 0.929 | 1.99 … 3.88 |
| ReLU, GD + momentum 0.9 | 1.93 | 1.87–2.00 | 2…12 | 0.969 | 1.75 … 2.58 |
| ReLU, mini-batch SGD (32) | 3.04 | 2.93–3.17 | 2…5 | 0.978 | 2.88 … 3.52 |
| ReLU, plain GD, input on a circle | **2.54** | 2.52–2.56 | 2…16 | 0.998 | 2.52 … 2.58 |
| same, width 1024 (4 seeds) | **2.71** | 2.69–2.72 | 2…10 | 0.999 | 2.71 … 2.73 |

- **"Exactly k²" is wrong.** The exponent runs from 1.9 to 3.0 and depends on the optimizer and the activation. What holds in every row is the order: low before high.
- For ReLU + Adam a single power law is an approximation. The curvature test is clearly positive (+0.34 to +0.46): the points bend upwards.
- Intervals describe the scatter between seeds. The choice of threshold moves p more than that, most of all for tanh + GD.
- Mini-batch SGD with this step mostly fails for k ≥ 8 (1 of 10 seeds at k = 8, none above), so its row rests on four frequencies.
→ `e15_powerlaw.png`

## E16. Amplitude (`e16_amplitude.py`, 10 seeds, target sin x + a·sin Kx)

| a | 0.03 | 0.1 | 0.3 | 1 | 3 | 10 |
|---|---|---|---|---|---|---|
| Adam, K = 20, median steps | 11,437 | 7,736 | 5,886 | 6,754 | 11,231 | 30,045 |
| GD, K = 8, median steps | 14,740 | 22,435 | 8,133 | 6,920 | not within 60k | not within 60k |

- Adam: from a = 0.1 to 3 (30×) the median changes 1.9×, the same order of magnitude. The dependence is not monotonic, with the minimum near 0.3.
- GD: from 0.1 to 1 the harmonic is learned 3.2× sooner. At a = 3 and 10 no network reached the threshold and some diverged, so this step is probably too large for such targets.
→ `e16_amplitude.png`

## E17. One network at every step (`e17_live.py`)

ReLU, seed 0 of E1, output saved at each of 12,000 steps for the clock of the film and the article. Adam: k = 1 at step 28, k = 20 first below 0.1 at step 7,141 (for good from 10,942). GD: k = 1 at step 93, the error at k = 20 is still 0.96 at step 12,000.

## E18. One push (`e18_nudge.py`, 20 seeds, one GD step)

- Ask for a change at one grid point and the whole curve moves: 100% of the points go the same way. On the segment the largest change is at the nearest end, not at the pushed point.
- With the input on a circle the response is a tent with its corner exactly at the pushed point. That corner is the source of 1/k².
- Ask for sin x and one step delivers 31.8% of it. Ask for sin 20x and it delivers 0.079%.
→ `e18_nudge.png`

## E19. Why not 2 even on the circle? (`e19_circle_theory.py`)

- The k⁻² law is for high frequencies. The formula of Basri et al. for two layers (eq. 13) has slope −2.35 over k = 2…10, −2.22 over 2…16 and −2.00 over 30…100.
- Our own initial kernel, with no fitted parameter, predicts p = 2.25 (width 128) and 2.39 (width 1024) on the frequencies used. Measured: 2.54 and 2.71.
- So low frequencies explain a good part of the excess over 2. The rest, and the fact that real networks learn 1.5–4.6× sooner than the frozen kernel predicts, is not explained. The likely cause is the kernel changing during training (E3), not tested here.
→ `e19_circle_theory.png`

## E20. Re-recordings for the film (`e20_film.py`)
Same setups as E15 (one sine, ReLU + Adam) and E4a (Fourier features, σ = 10), saved often enough to animate. New random starts; for every k the net closest to the E15 median is shown. These runs are not used for any estimate.

- k=1: E15 median 33, these 10 nets median 31, kept net 1 with 34
- k=4: E15 median 174, these 10 nets median 161, kept net 6 with 166
- k=8: E15 median 763, these 10 nets median 663, kept net 3 with 707
- k=16: E15 median 5233, these 10 nets median 3811, kept net 0 with 5330
- Fourier features sigma 10, seed 0: k=1 first < 0.1 at 15, k=20 at 27, for good from 39

## E21. One picture, two faces (`e21_two_faces.py`, 3 seeds, GPU)
A network (4 × 256 ReLU, Adam, lr 0.001) maps (x, y) to the brightness of a 128 × 128 picture. The waves up to 6 cycles per picture hold a smiling face, the waves from 10 to 20 cycles hold a frowning one (a "hybrid image"). Relative error is measured separately on the two bands (split at 8 cycles).

- In all 3 seeds the smile comes first. When the slow part reaches 20% error (steps 149–158), the error of the fast part is still 0.99–1.00. The fast part gets there at steps 2,543–3,438, about 20 times later.
- With 128 random Fourier features (σ = 10) as input: slow part at steps 18–20, fast part at step 53. Both faces are there while the plain network still shows a blob (slow-part error 0.49–0.52).
- The amplitudes of the two parts were chosen by hand so that the frown wins in the finished picture.
→ `e21_raw0.png`, `e21_waves0.png`

## E22. Is the network just too small? (`e22_wider.py`, 5 seeds per width, GPU)
Same target and optimizer as E1, 1,024 neurons per layer instead of 128 (63 times more weights), same learning rate.

- width 128, 33409 weights: first < 0.1 at k=1 [40, 30, 40, 30, 40], k=20 [8080, 6870, 5190, 7850, 8630]
- width 1024, 2102273 weights: first < 0.1 at k=1 [30, 30, 30, 40, 30], k=20 [2030, 1910, 1880, 1990, 1790]
- Medians: ripple 7,850 → 1,910 steps (4.1 times sooner), wave 40 → 30. The ripple still comes 64 times later than the wave. With the same learning rate a wider network also takes larger effective steps, so this is not a pure effect of capacity.

## E23. The third secret (`e23_third_secret.py`)
One 384 × 384 picture made of three layers: a smile (slow waves), a frown (fast waves), the words "look closer" (the fastest lines). Network 4 × 256, ReLU, Adam. Errors are relative, per layer.
- **Bare x, y, network 0, 40,000 steps:** smile below 0.2 at step 160, frown at 2,873. At the end: smile 0.005, frown 0.010, words 0.956 (1.22 at step 20,068). By eye: a smudged bar where the words are at 20,000, the same bar with a few notches at 40,000, not a single letter. The words are **not** learned.
- **Bare x, y, networks 1 and 2, 10,000 steps:** smile 134 / 150, frown 2,424 / 2,560, no trace of the words.
- **Random Fourier features (σ = 10), 600 steps, 3 networks:** smile ~20, frown 42–44. The error of the words is still 0.88–0.91, yet all three pictures are readable by eye.
- **The same picture with other words** ("you missed me", the first version of this experiment): smile 160, frown 2,235, and at step 40,000 fragments of letters could be read. How far the third layer gets depends on the words; the order of the layers does not.

## E24. The tent and the frozen network (`e24_tent_and_frozen.py`)
- **How hard each wave is pushed** (first-step response on a circle, mean of 20 networks, relative to k = 1): 0.224, 0.075, 0.037, 0.022 for k = 2…5, then 0.0050 (k = 10) and 0.0012 (k = 20). Doubling the frequency makes the push 4.31 times weaker from 5 to 10 and 4.06 times from 10 to 20. The theory says 4 for high k.
- **What a network that never changes would need** (initial kernel, plain GD, 12 starts) against real networks (E15, 10 each): k = 4: 1,163–3,407 vs 720–1,263 steps; k = 8: 13,915–72,789 vs 5,240–9,289; k = 12: 252,545–3.63M vs 19,287–27,337; k = 16: 1.05M–61.1M vs 41,997–69,476 (one of ten diverged: error 18.7% at step 38,573, NaN from step 44,243).

## E25. Swapped faces: a control for E21 and E23 (`e25_swap.py`, 3 seeds, 8,000 steps)
The same faces with the layers swapped: a soft frown and a thin smile. First step with an error below 0.1: frown 193 / 183 / 183, smile 4,007 / 4,700 / 4,457. The network paints the slow layer first, whatever it shows.

## E26. No neurons, but Adam (`e26_no_neurons_adam.py`)
The control of E5 (one weight per wave) with Adam on the race target sin x + 0.3 sin 20x: the ripple is learned at step 443, the big wave at 1,452. Adam moves each weight by about the same distance per step, so the smaller amplitude arrives first. The optimizer alone does not produce the spectral bias.

With equal heights (eleven waves, k = 1…48, height 1 each) Adam learns every wave at the same step, 1,452. So the early ripple above comes from its smaller height, not from its frequency.

## E27. Laptop time of the race (`e27_laptop_time.py`)
The 7,141 Adam steps of E17 without recording: 3.46, 3.45 and 3.55 seconds on the laptop's CPU.

## E28. The painter on a photo (`e28_photo.py`, 3 seeds)
The network of E23 on an ordinary picture that nobody split into layers: a portrait of a cat, 384 × 384, grey. The photo is generated (Gemini Nano Banana 3); the networks are real runs. Errors are relative, in three bands of waves: up to 8 cycles per picture, 8–26, and faster.
- **Bare x, y:** first step with an error below 0.5: slow band 56 / 55 / 55, middle band 2,618 / 2,219 / 2,219, fast band never. At step 295 the slow band is at 0.22–0.24, the middle one still at 0.91–0.92.
- **By eye, network 0:** a grey shape with two faint ears at step 170, clear ears and the first stripes at 2,000. At step 8,000 the big stripes are there, but the eyes, the fur and all but a few whiskers are not: the fast band is still off by 0.87 (middle 0.23, slow 0.13). Networks 1 and 2 stopped at step 4,000 with 0.93 and 0.92.
- **Random Fourier features (σ = 10), one network, 600 steps:** below 0.5 at steps 18, 27 and 478. At the end 0.04, 0.03 and 0.47, with eyes and whiskers.
- The errors of a band can go up for a while: in network 0 the slow band is at 0.05 at step 4,007 and at 0.13 at step 8,000.

## Repeated runs (2026-12-23)
E1, E5, E8, E17 (Adam and GD), E18 and E20 were run again from scratch: every saved array is bit-identical. E7 and E6 differ when PyTorch gets 2 CPU threads instead of the default number: rounding depends on how the sums are split, and Adam amplifies it. With the default number E7 is identical too. Under 2 threads the chord (E6) keeps its order in all five networks, most steps stay the same, the largest move is one network at k = 16 (15,402 → 10,629). With the default number of threads E4 (30 of 30 arrays) and E6 (5 of 5) are identical as well.

## Caveats

- Seeds: 10 in E1, E7-few-points and the E3 init spectrum; 5 in E2 (4 for GD), E3 kernel evolution, E4, E6, E7-extrapolation, E10, E11; 3 per width in E9, per lr in E13, per depth in E14; 20 in E8 and E18; 10 in E15 (4 at width 1024) and E16; 1 in E17.
- 1-D inputs (pictures in E21, E23, E25 and E28), full-batch training except one series in E15. Width 128 and depth 3 unless stated (E9 widths, E14 depths).
- E9, E11, E15, E16, E21, E22, E23, E25 and E28 run on the Apple GPU (MPS), all others on CPU. Results are not bit-identical across devices (float32 rounding amplified by training), so each series stays on one device.
- The "learned" threshold (relative error < 0.1) is a choice, and so is strict vs first-crossing (E6 uses first-crossing). The ordering of frequencies doesn't depend on either; the exact step counts do. E13 measures how much: little for Adam, a lot for GD.
- Rows marked "not within budget" are censored, not infinite.

## Possible next experiments (not done)

- Why is GD on the circle steeper than its own initial kernel predicts (E19)? Track λ_k during training.
- Why do wide nets lag behind their initial kernel in mid-training (E9)? Not edge of stability.
- Why do deeper nets learn high frequencies faster (E14)? Track λ_20 during training per depth.
