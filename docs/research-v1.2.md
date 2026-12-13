# v1.2 — application-local quality and certificate-capacity mechanism

## Research question and scope

The v1.1 course requirements are met. This extension addresses two concrete gaps: the all-receiver broadcast PDR is not necessarily the quality relevant to nearby peers, and the observed reduction in speedup at 2000 nodes has not been explained. The same radio/MAC, geometry predicates, trajectories and scenario format are retained. No routing, closed-loop robot control or new PHY is implemented.

### Experiment G: local quality, not artificial radio filtering

A single actual broadcast still reaches every modeled receiver in the simulator. For each resolved reception attempt (including queue drops), measure sender-receiver Euclidean distance at the packet generation timestamp. For a radius r, define the cohort as all intended broadcast copies whose generation-time distance is <= r. Report success/total cohort copies and delay of successful copies from packet generation to completion; report weak, interference, half-duplex and queue failures separately. Cohorts are cumulative and nested (4, 6, 10, 20 m); they are observer-side application-interest metrics only, not communication range, modified traffic, connectivity, or a new networking algorithm. The distances are designed for the approximately 4 m robot spacing, not measured task-specific requirements.

```bash
python3 scripts/research.py local --nodes 50 200 --seeds 42 43 44 \
    --rounds 3 --out benchmarks/local_v12
```

9 conditions, each with 50/200 nodes and 3 seeds, paired index/witness_cache (54 scenario/seed instances, 108 subprocess runs). The baseline is 1 m/s, shelf occupation 0.5, 0.1 s period and 20/15 dB static/mobile loss. Change shelf occupancy to 0 or 1, speed to 0, period to 0.05 or 0.2 s, static loss to 0, mobile loss to 0, or both losses to 0. Keep 3 broadcasts per node with identical random phase seed; different periods also change the generation/drain horizon, so this is a finite-batch traffic sensitivity experiment, not a fixed-duration steady-state comparison. Two loss toggles keep the physical geometry present and change only effective attenuation (including interference paths). The simulator computes radio behavior for all receivers; the local metrics cannot affect results or fingerprint.

Development environment: AMD EPYC 9V74, Debian 13, GCC 14.2, C++17 -O3. All 54 paired fingerprints and all local outcomes/latencies match. [Raw results](v1.2-local-dev.csv). Table entries are means across 3 seeds using index rows (witness results identical), not independent packet-level confidence intervals.

| Nodes | Condition | Global PDR | 4 m PDR | 6 m PDR | 10 m PDR | 20 m PDR | 6 m successful mean delay (ms) |
|---:|---|---:|---:|---:|---:|---:|---:|
| 50 | base | 80.88% | 100.00% | 99.89% | 99.30% | 87.39% | 0.539 |
| 50 | shelves_none | 99.67% | 100.00% | 100.00% | 99.86% | 99.76% | 0.542 |
| 50 | shelves_dense | 77.74% | 100.00% | 99.93% | 99.14% | 84.69% | 0.539 |
| 50 | stationary | 81.68% | 100.00% | 99.89% | 99.04% | 87.49% | 0.535 |
| 50 | fast_updates | 79.92% | 99.73% | 99.59% | 98.04% | 85.88% | 0.606 |
| 50 | slow_updates | 80.19% | 100.00% | 100.00% | 100.00% | 87.52% | 0.513 |
| 50 | no_static_loss | 99.67% | 100.00% | 100.00% | 99.86% | 99.76% | 0.542 |
| 50 | no_mobile_loss | 99.71% | 100.00% | 99.96% | 99.87% | 99.79% | 0.542 |
| 50 | no_blockage_loss | 99.63% | 100.00% | 100.00% | 99.82% | 99.71% | 0.542 |
| 200 | base | 37.70% | 99.06% | 99.17% | 93.32% | 73.10% | 0.691 |
| 200 | shelves_none | 86.94% | 98.11% | 97.18% | 94.75% | 90.74% | 1.249 |
| 200 | shelves_dense | 33.91% | 99.54% | 99.51% | 91.75% | 68.53% | 0.678 |
| 200 | stationary | 38.28% | 99.20% | 99.31% | 93.02% | 72.98% | 0.691 |
| 200 | fast_updates | 27.00% | 97.46% | 97.16% | 84.35% | 60.01% | 1.259 |
| 200 | slow_updates | 42.40% | 99.49% | 99.58% | 97.11% | 78.61% | 0.578 |
| 200 | no_static_loss | 86.94% | 98.11% | 97.18% | 94.75% | 90.74% | 1.249 |
| 200 | no_mobile_loss | 83.95% | 97.36% | 97.16% | 94.35% | 90.32% | 1.252 |
| 200 | no_blockage_loss | 84.34% | 97.27% | 96.03% | 92.64% | 87.04% | 1.242 |

In the 200-node baseline, all-receiver PDR is 37.70%, but 6 m PDR is 99.17% with successful-packet mean delay 0.691 ms. There are on average 4,046.3 intended copies within 6 m across the three runs. The metric change does not improve the network: it changes the subset of receiver copies relevant to a hypothetical nearby-peer state exchange.

Increasing the update frequency from 10 to 20 broadcasts/s during the three-packet finite sequence reduces 6 m PDR from 99.17% to 97.16%, with delay increasing to 1.259 ms; the observed nearby interference failures increase from 32.3 to 106.7 per seed average. Removing the static excess attenuation (same geometry) increases global PDR to 86.94%, but nearby PDR decreases to 97.18%; nearby interference failures rise to 108.0. Removing both effective blockage losses produces global 84.34% and nearby 96.03%. At 200 nodes none of the 6 m baseline/loss-toggle attempts fails receiver sensitivity; nearby losses are primarily interference with some half-duplex. The model thus demonstrates a tradeoff: blockage may hurt distant links while reducing interference experienced by local peers. Neither result is universal or an empirical warehouse RF claim. In particular, a lower PDR for a larger cohort does not imply every nearby robot communicates reliably at all times. All simulations retain the original broadcast workload and default thresholds.

## Experiment H: certificate replacement intervention

The original default certificate limit (1,048,576 entries) is unchanged. For diagnostics only, `amr_benchmark --cache-slots N` allows a smaller/larger table while keeping all propagation and event semantics constant. Each Split/Witness query records exactly one key hit, first occupancy of an empty slot, or replacement of a different key. A key hit is NOT necessarily a valid certificate hit; cache_hits counts both static and mobile certificates valid, while static_hits/mobile_hits count group validity. Replacements erase old certificates and retain safe exact fallback. The forced single-slot regression checks collision safety and all counter categories.

```bash
python3 scripts/research.py profile --nodes 500 --seeds 42 43 44 \
    --small-cap --repeats 2 --out benchmarks/profile_small_v12
python3 scripts/research.py profile --nodes 2000 --seeds 42 \
    --out benchmarks/profile_large_v12
```

Profile runs omit local observer instrumentation, retain matching full-delivery fingerprints, and compare index, witness default, full unordered-pair table, and (small experiment only) quarter-sized table. Rotate run order for repeats. The diagnostic cap override is not a proposal to increase the default production limit. The large run uses a 120 s timeout instead of v1.1's 30 s acceptance budget; no claim of higher bounded capacity follows. The profile runner retains completed rows and raises on errors/timeouts rather than hiding partial results. Peak RSS is measured by the existing benchmark. Timing is development-machine-specific; use observable replacement and geometry counts to substantiate mechanism in addition to runtime.

### H1: 500-node intervention (3 seeds, 2 repetitions per configuration)

[Raw results](v1.2-profile-small-dev.csv). All 24 runs agree within each seed on event fingerprints and outcomes; baseline / default / all-pair / quarter configurations. Median of six timed runs (descriptive, not confidence intervals), median counter values:

| Configuration | Slots | Replacements | Both-valid hits | Witness successes | BVH box tests | Wall ms | Peak RSS KiB |
|---|---:|---:|---:|---:|---:|---:|---:|
| index | 0 | 0 | 0 | 0 | 43,585,442 | 2345.6 | 2918 |
| default | 124,750 | 0 | 222,328 | 429,930 | 13,682,323 | 1506.7 | 9750 |
| all-pairs | 124,750 | 0 | 222,328 | 429,930 | 13,682,323 | 1512.5 | 9748 |
| quarter | 31,187 | 615,839 | 81,141 | 12,723 | 38,162,023 | 2612.1 | 4634 |

Default and all-pairs are identical effective sizes here, a duplicate control. The quarter-sized table reduces the witness RSS by about half but produces replacement on about 82.3% of queries (615,839 / 748,500), reducing witness revalidation opportunities and increasing BVH work. Across all three seeds, median index/quarter speedups were below 1 (0.966/0.927/0.872), while index/default ratios were 1.654/1.615/1.539. This enables a controlled conclusion about cache capacity in this specific implementation and workload; it does not by itself prove the mechanism at 2000 nodes.

### H2: 2000-node default versus full pair table (seed 42, one run)

[Raw results](v1.2-profile-large-dev.csv). All 3 runs processed 11,994,000 copies, 463,999 successful, zero pending, identical fingerprint `3b82665552c84654`. All use the same instrumented build. This experiment is not a repeat of v1.1's 30 s cutoff; its 120 s subprocess timeout permits observing both slower alternatives.

| Configuration | Slots | Replacements | Both-valid hits | Witness successes | BVH box tests | Wall s | Peak RSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|
| index | 0 | 0 | 0 | 0 | 813,040,188 | 44.470 | 6.49 |
| default | 1,048,576 | 6,988,053 | 2,581,057 | 1,350,231 | 561,311,978 | 43.231 | 62.49 |
| all-pairs | 1,999,000 | 0 | 3,701,113 | 7,798,263 | 199,438,856 | 27.587 | 113.25 |

The full table avoids replacements (default replacement fraction 58.26% of queries). More certificates survive to subsequent queries and witness revalidation succeeds more often; BVH box work decreases 64.47% compared with the default table. Wall time improves 1.57x relative to default and 1.61x relative to index, at the cost of ~50.76 MiB additional RSS relative to default. Together with the repeated 500-node capacity intervention, this identifies certificate replacement pressure as a substantial contributor to the observed loss of speedup in this workload, not necessarily its only cause. The timing and memory results are single-seed/single-run at 2000; the author-machine console reproduction is recorded below. No default cache-size change or new production capacity guarantee is proposed. PDR remains identical because this is a computation optimization, not a communication improvement.

### Ubuntu reproduction (author machine, 2026-12-13)

The author ran all three documented commands on Ubuntu 24.04 (the i7-13650HX machine used for v1.1). All returned normally: 54 local cases/108 method runs, 24 small-profile runs and 3 large-profile runs. The scripts would raise on mismatched paired fingerprints or local outcomes. The supplied console output is archived as [local console CSV](v1.2-local-ubuntu-console.csv) and [profile console CSV](v1.2-profile-ubuntu-console.csv). All 54 pairs of printed global and 6 m PDR values match the development CSV when rounded to the console's four decimal places. All 27 profile replacement counts agree exactly with the development runs. Raw higher-precision CSVs (including RSS, fingerprints, wider cohorts, delays and geometry counters) still reside on the author's machine and are not reconstructed from console output.

500-node median runtime across two repetitions per seed (ms; based on console values):

| Seed | index | default | all-pairs | quarter | index/default speedup | index/quarter speedup |
|---:|---:|---:|---:|---:|---:|---:|
| 42 | 1135.50 | 693.05 | 701.70 | 1180.00 | 1.64x | 0.96x |
| 43 | 1128.90 | 678.95 | 682.05 | 1171.75 | 1.66x | 0.96x |
| 44 | 1120.65 | 672.15 | 671.05 | 1136.45 | 1.67x | 0.99x |

The quarter-sized table was slower than index for all three seed medians again; the 0.99x result is a small effect susceptible to timing noise. At 2000 nodes (one run, seed 42):

| Configuration | Wall s | Replacements | Speedup vs index |
|---|---:|---:|---:|
| index | 22.5360 | 0 | 1.00x |
| default | 20.5726 | 6,988,053 | 1.10x |
| all-pairs | 13.0620 | 0 | 1.73x |

Full table reduces default runtime by 36.51% (1.575x speedup vs default), similar to 36.19% on development machine; the same replacement intervention reproduces the qualitative result on both machines. The feasibility and tradeoff conclusions already established in the development runs stand; author-machine measured RSS remains to be archived. This is still a single-seed/single-run 2000-node intervention, not a statistical confidence interval. New-build full CTest output has not been supplied yet.

## Related-model positioning

- ns-3's official [Propagation model library](https://www2.nsnam.org/docs/models/html/propagation.html) provides configurable loss models and channel-condition abstractions including time-updated probabilistic channel states and building-aware conditions. Its [Buildings model library](https://www2.nsnam.org/docs/release/3.44/models/singlehtml/index.html#buildings-module) addresses building-dependent propagation. This is broader than our deliberately simple 2D binary-loss model. The earlier external probe validates only shared log-distance arithmetic; it is not an ns-3 timing or obstruction-algorithm benchmark.
- Boban, Barros & Tonguz, [Geometry-Based Vehicle-to-Vehicle Channel Modeling for Large-Scale Simulation](https://doi.org/10.1109/TVT.2014.2317803) (IEEE TVT, 2014, GEMV2) uses vehicle/building/foliage geometry to classify obstructed and clear links and incorporates stochastic small-scale variation with measurement validation. Distinguishing static and mobile blockage is therefore not novel by itself. AMRNetSim's narrower course contribution is implementing and evaluating conservative per-group temporal certificates and witness revalidation relative to the same BVH geometry predicates; no world-first or general superiority claim.
