# v1.1 — propagation audit and bounded capacity

## 1. What the metal model means

A metallic robot, shelf or machine can obstruct a direct radio path. Real received power also depends on reflections, diffraction, antenna radiation patterns, polarization and material geometry. A single fixed dB parameter is not a material-specific penetration coefficient. The model uses effective additional attenuation of the direct-link abstraction, not a claim that all energy passes through metal.

References:
- [ITU-R P.2040-4 (2025)](https://www.itu.int/rec/R-REC-P.2040-4-202509-I/en): material and structural effects on radio-wave propagation. Unlike the present abstraction, physical transmission/reflection depends on material and frequency.
- [3GPP TR 38.901 V19.1.0, §7.2 and §7.4](https://www.etsi.org/deliver/etsi_tr/138900_138999/138901/19.01.00_60/tr_138901v190100p.pdf): indoor factory channel scenarios distinguish clutter density, machinery and antenna heights. These statistical cellular models are context, not direct calibration of low-height AMR-to-AMR links.
- [Candell et al., NIST TN 1951 (2017)](https://doi.org/10.6028/NIST.TN.1951): measured industrial channel characteristics at multiple facilities, including metalworking and assembly. Site-specific measurements include path loss, delay spread, and K factor. They motivate distinguishing environment geometry and channel conditions; the default 20 dB static / 15 dB mobile values in AMRNetSim were not fitted to this study.
- [ns-3 model library, Propagation](https://www2.nsnam.org/docs/models/html/propagation.html): independent log-distance propagation reference.

For orientation only, free-space reference loss at 1 m is approximately 40.05 dB at 2.4 GHz and 46.42 dB at 5 GHz (Friis, isotropic antennas). Our synthetic default 40 dB is numerically close to the former; it does not assign a tested carrier frequency or measured warehouse propagation exponent. The sweep 0–40 dB covers no additional attenuation to strongly obstructed effective links. It is a designed sensitivity range, not a physical distribution extracted from these references.

## 2. Independent analytic oracle

Run after the normal build:

```bash
python3 scripts/validate_propagation.py --out benchmarks/propagation_v11
```

29 controlled cases: 7 distances (0.5–40 m), 8 each for static/mobile loss (0–40 dB), 5 combined-loss settings, and one crossing scene over 41 packets. All have a single sender, stationary endpoints, no competing frames, explicit 20 dBm transmit power, 40 dB reference loss, exponent 2, -60 dBm sensitivity, -110 dBm noise, 10 dB SINR threshold. The Python oracle determines geometry analytically using known horizontal-line/circle/rectangle cases, not the C++ evaluator. Crossing uses the actual transmission start time, not generation time. The C++ trace must also pass the built-in index/witness_cache full-event comparison.

Result on the development environment (Debian 13, GCC 14.2, C++17 -O3): 29 cases / 69 packet copies, maximum absolute analytic power error 0 dB at exported precision; all blockage flags, isolated-link SINR values and outcomes match. [Raw results](v1.1-propagation.csv) are included. At 10 m the clear power is -40 dBm; effective loss of 20 dB reaches the sensitivity boundary (-60 dBm), and larger additional loss causes weak-signal drops. Combined flags add the two configured losses. The mobile crossing case gives 33 received and 8 weak copies. Actual trace evidence is not physical calibration.

## 3. Independent ns-3 comparison (passed on Ubuntu 24.04)

Ubuntu 24.04 provides ns-3 3.41 via its [distribution package](https://packages.ubuntu.com/en/source/noble/all/ns3). The optional probe only links its core, mobility and propagation modules. It calls the real ns-3 LogDistancePropagationLossModel with explicit parameters; no AMR simulator code is linked.

```bash
sudo apt install libns3-dev libgsl-dev pkg-config
pkg-config --modversion ns3-propagation
c++ -std=c++20 -O2 validation/ns3/propagation_probe.cc \
    $(pkg-config --cflags --libs ns3-propagation ns3-mobility ns3-core) \
    -o build/ns3_propagation_probe
python3 scripts/validate_propagation.py --ns3-probe build/ns3_propagation_probe \
    --out benchmarks/propagation_ns3_v11
```

The script compares only distances strictly greater than 1 m; AMR clamps its path loss at 1 m, while the documented ns-3 model has a different short-distance convention. For obstructed samples, the Python oracle subtracts the prescribed effective losses from the independently computed ns-3 clear-link power. This verifies shared propagation arithmetic and loss composition, **not** ns-3 obstacle detection, Wi-Fi MAC equivalence, or real physical propagation. Residual tolerance: 1e-8 dB. Near-field cases remain analytic-only.

The original development environment did not contain ns-3; its bundled raw CSV deliberately has empty ns-3 columns. On 2026-12-13, the project author's Ubuntu 24.04 machine (`kzh`) successfully installed `libns3-dev` 3.41, compiled the probe with the command above and ran the actual linked ns-3 comparison against commit `a03114a`. Console evidence:

```text
3.41
Analytic PASS: 29 cases, 69 packet copies; max abs error 0 dB
ns-3 PASS: 67 shared-domain copies
```

The [author-machine raw audit CSV](v1.1-propagation-ns3-ubuntu.csv), transcribed from the author's complete terminal CSV output, confirms 67 shared-domain copies with maximum absolute ns-3 error **0 dB at exported numeric precision** (acceptance tolerance 1e-8 dB) and 69 analytic copies with maximum absolute error 0 dB. The remaining two copies are analytic-only (0.5 m and 1 m). The mobile crossing contains 33 received and 8 weak copies, from transmission samples 1.600038 to 2.300040 s while blocked.

## 4. Bounded capacity

```bash
python3 scripts/capacity.py --nodes 200 500 1000 1500 2000 \
    --seeds 42 --timeout 30 --rss-mib 256 --out benchmarks/capacity_v11
```

The Linux-only runner records both index and witness_cache, including failures, and uses a 30-second subprocess wall-clock deadline, 256 MiB peak RSS acceptance threshold and a protective 512 MiB address-space ceiling for each process. The workload is the existing warehouse generator: fixed approximate 4 m spacing, speed 1 m/s, shelf occupancy probability 0.5, three 256-byte broadcasts per node with 0.1 s period and seed 42. A pass requires zero pending copies, the expected number of receiver copies, measured RSS within budget and successful exit before timeout. A pair passing must also match event fingerprints. No requirement on PDR is imposed; low PDR is separately reported. Note the horizon grows with node count to permit queue drain. The test measures finite-batch CLI capacity, not perpetual realtime, routing capacity or graphical replay capacity.

Measured on AMD EPYC 9V74, Debian 13, GCC 14.2, C++17 -O3, seed 42, one independent process per method. Full [raw results](v1.1-capacity.csv):

| nodes | intended copies | index wall s | witness wall s | witness RSS MiB | PDR | paired check |
|---:|---:|---:|---:|---:|---:|---|
| 200 | 119,400 | 0.344 | 0.225 | 3.4 | 37.90% | match |
| 500 | 748,500 | 2.323 | 1.451 | 9.5 | 15.87% | match |
| 1000 | 2,997,000 | 9.498 | 6.102 | 30.6 | 8.08% | match |
| 1500 | 6,745,500 | 23.836 | 15.395 | 60.9 | 5.17% | match |
| 2000 | 11,994,000 (planned) | timeout | timeout | unobserved | unobserved | not comparable |

Both methods completed all expected copies up to 1500 nodes on the tested grid with matching fingerprints. The optimized version was 1.55x faster than index at 1500 nodes but consumed more memory (60.9 vs 4.9 MiB). It simulated 4.8 s in 15.4 s (0.312 simulated seconds per wall second), so it is not real-time there. Both methods timed out at 2000 nodes under the specified budget; a timeout does not establish an intrinsic maximum or a memory failure. The highest paired passing tested configuration is 1500 nodes, not a claim that 1501 cannot run. The previous v1.0 repeated-seed experiments remain the principal evidence for acceleration; this single-seed stress experiment characterizes the finite-budget boundary. The low delivery ratio describes this specific all-to-all receiver-copy workload, not general warehouse communications reliability.

### 4.1 Independent Ubuntu reproduction (2026-12-13)

The project author rebuilt commit `a03114a` in Release on Ubuntu 24.04, Intel Core i7-13650HX, GCC 13.3.0 (Ubuntu 13.3.0-6ubuntu2~24.04.1), 15 GiB reported usable RAM (`free -h`). CTest: 18/18 passed (2.08 s total), including propagation_audit, benchmark_smoke and workbench. The same capacity command above, with seed 42, 30 s deadline and 256 MiB peak RSS threshold, returned normally with all ten method/size runs marked pass. Reported internal wall times from the console (milliseconds converted to seconds):

| nodes | intended copies | index wall s | witness wall s | speedup | RSS MiB index / witness | PDR (both) | witness simulated s / wall s | paired check |
|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 200 | 119,400 | 0.159664 | 0.098265 | 1.62x | 4.32 / 5.35 | 37.90% | 9.159 | match |
| 500 | 748,500 | 1.119959 | 0.649074 | 1.73x | 4.80 / 11.47 | 15.87% | 2.773 | match |
| 1000 | 2,997,000 | 4.801208 | 2.723435 | 1.76x | 5.82 / 32.48 | 8.08% | 1.212 | match |
| 1500 | 6,745,500 | 11.795204 | 7.149965 | 1.65x | 6.93 / 62.93 | 5.17% | 0.671 | match |
| 2000 | 11,994,000 | 21.977196 | 19.685217 | 1.12x | 8.46 / 64.43 | 3.87% | 0.320 | match |

[Author-machine raw capacity CSV](v1.1-capacity-ubuntu.csv) transcribed from the complete terminal CSV output; all 10 runs have status pass, zero pending copies, measured RSS below budget, expected intended count and matching fingerprints within each pair. The completed 2000-node run has 463,999 received out of 11,994,000 intended copies (PDR 3.8686%); witness RSS 65,972 KiB (64.43 MiB), compared with index 8,660 KiB (8.46 MiB). Internal wall time 19.685 s, total subprocess wall time 19.702 s. Simulated horizon 6.3 s, so the witness runtime is about 3.12 times simulated time. The 1000-node witness run is faster than its simulated horizon (1.212 simulated seconds / wall second), unlike 1500/2000. This is finite-batch performance, not evidence of indefinitely sustainable realtime. Fingerprints differ between development and author builds; matching is required within a machine/method pair, not claimed across compilers. Received counts agree across both machines at the mutually completed four sizes.

The highest tested passing configuration on this machine is 2000 nodes, processing 11,994,000 intended receiver copies, whereas both methods timed out at 2000 on the development machine. This demonstrates hardware/workload-dependent bounded capacity, not a universal maximum or real-time guarantee. Speedup decreases to 1.12x at 2000 nodes; keep the negative trend instead of extrapolating the 1000–1500-node gains. The witness RSS changes little from 1500 to 2000 even as the number of possible unordered pairs grows from 1,124,250 to 1,999,000. The bounded 1,048,576-slot certificate table and potential replacement pressure are a plausible mechanism, but the stress CSV has no cache-miss/eviction breakdown; the cause has not been isolated. These are single-seed single-run stress results, not repeated-seed estimates.

## 5. Status

- A: analytic controlled model audit passed, recorded in CTest configuration.
- B: actual ns-3 3.41 execution passed on Ubuntu (67 shared-domain copies); raw residual CSV archived; maximum observed difference 0 dB at exported precision.
- C: bounded CLI capacity measured and independently reproduced on Ubuntu: 1500 and 2000 largest tested passing sizes on the development and author machines respectively. Both raw CSVs and author-machine hardware/compiler metadata are archived. All v1.1 gates satisfied; retain single-seed capacity limitations.
- No change to the core channel, MAC or geometry algorithms. No claim of calibrated metal loss or full standards conformance.
