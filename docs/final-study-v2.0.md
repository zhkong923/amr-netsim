# v2.0 controlled final study

This is the final algorithm evidence matrix for the agreed industrial AMR
scenario. The radio model, trajectories, traffic, seeds, peer demand
denominators and packet accounting are identical for paired variants.
The experiment measures simulator computational cost, not improved wireless
delivery from the optimization. All loss coefficients remain synthetic.

## Design

- Ubuntu 24.04 Release build, default compiler; one serial process at a
  time within each independent runner. Separate runner environments may
  differ. No speed ratios across runners.
- Seeds 42, 43, 44; two repetitions per variant except the explicitly
  single-repeat 500-node cumulative-material frontier.
- 5 simulated seconds, with measured source generations in [1,4) s,
  6 m local peer definition and 300 ms deadline. Use the same workload
  generator as v1.5.
- 30 s process timeout and 256 MiB measured peak RSS budget. Timeout
  rows are retained, and speedups require two completed equal-model
  runs for the same seed/repetition. Address-space safety limit is
  512 MiB; this is not equivalent to enforcing RSS during execution.
- Complete logical counters and ordered fingerprint must match all
  completed variants within and across repetitions. This is regression
  evidence, not a mathematical proof for arbitrary inputs.
- Adjacent variants isolate individual changes where possible. In the
  binary study the legacy joint cache and independent states also have
  different representations, so the change from joint to split cannot
  isolate geometry reuse from storage. Compare pure index to split, and
  split to witness for the core new mechanism. The full configuration
  also includes engineering optimizations; attribute its speedup to
  the full configuration rather than a single certificate algorithm.
- The material study uses the same original chord arithmetic; the
  scan/index pair isolates candidate pruning. The full candidate reuse
  may increase chord tests while reducing broad-phase traversal.
- Baseline propagation/isolated Wi-Fi comparison against ns-3.41 is
  separate. No common-fidelity ns-3 runtime comparison is claimed.

| Block | Nodes | Conditions | Policies | Attempts |
|---|---:|---|---|---:|
| binary_ablation | 50 | base | broadcast, local ACK | 108 |
| material_ablation | 50 | cumulative loss | broadcast, local ACK | 108 |
| sensitivity | 50 | stationary, open, dense, fast updates, tight margin | broadcast, local ACK | 180 |
| binary_200 | 200 | base | broadcast, local, local ACK | 54 |
| material_200 | 200 | cumulative loss | broadcast, local ACK | 36 |
| binary_500 | 500 | base | broadcast, local ACK | 24 |
| material_500 | 500 | cumulative loss | broadcast, local ACK | 6 |

Study [GitHub Actions run](https://github.com/zhkong923/amr-netsim/actions/runs/50856279423)
was started on 10499d22ec2e619ea333a824e193141ed07115e6.

## Reproduction

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
python3 scripts/final_study.py --block binary_ablation --out benchmarks/final_binary
python3 scripts/final_study.py --block material_ablation --out benchmarks/final_material
```

Choose a fresh output directory and select other blocks with
`--block`. Keep environment.txt and runs/capacity.csv, including failed
attempts. The summarizer takes a directory containing a subdirectory for
each block, each with its original capacity.csv (copied from runs/capacity.csv) and environment.txt.
It rejects missing/duplicate rows and unequal completed outcomes, and
only summarizes observed matched pairs.

## Selecting an optimization configuration

Keep the reference/default settings unchanged for backward-compatible
scenario replay. The measured configurations are available explicitly
through the benchmark variants or scenario parameters; use them for large
warehouse workloads when appropriate. For the binary loss model:

```
set bvh_sweep_ms 10
set fast_bvh 1
set shared_channel_sum 1
set binary_power_cache 1
```

For cumulative material loss, retain the model's own material parameters,
enable `bvh_sweep_ms 10`, `material_cache_ms 250`, `fast_bvh 1`,
`shared_channel_sum 1`. The binary power cache is intentionally disabled
for this model. These settings are recommended tested configurations,
not claims that all options individually improve every workload. Use the
witness-cache geometry method for the full combination.

## Completed results (Ubuntu 24.04)

All seven jobs completed successfully: **516 attempted processes, 503
passes, 13 timeouts**, zero observed mismatches among completed records
within each controlled workload (492 attempt records in fully completed
paired groups; 24 not comparable as full groups). All 13 timeouts are
retained: 200-node cumulative reliable index (6) and witness (4), and
500-node cumulative reliable full configuration (3). No RSS-budget
failures. The 200-node cumulative reliable baseline could not complete
within 30 s, so no measured full/index speedup exists for that cell.

[All raw attempts, environment metadata and summary](final-study-50856279423/).
The independently compiled development rerun of both 50-node ablations
completed 216/216 attempts with matched outcomes.
[Development raw results](final-study-dev/).
All seven downloaded cloud artifacts were checked against their GitHub
SHA-256 digests, preserved in [artifact manifest](final-study-50856279423/artifacts.json).
The data and source commit identify each run; different runner CPUs and
shared-host timing remain limitations.

### RQ1: incremental efficiency versus pure BVH

Median of six paired runtime ratios (3 seeds, 2 repetitions). Times are
median core seconds of the candidate, across those six passes.

| Nodes | Model | Policy | Witness/index speedup | Full/index speedup | Full time (s) |
|---:|---|---|---:|---:|---:|
| 50 | binary | broadcast | 1.52 | 2.32 | 0.022 |
| 50 | binary | reliable local unicast | 2.54 | 4.50 | 0.096 |
| 50 | material | broadcast | 1.24 | 2.19 | 0.059 |
| 50 | material | reliable local unicast | 1.52 | 3.11 | 0.355 |
| 200 | binary | broadcast | 1.67 | 2.75 | 0.493 |
| 200 | binary | local unicast | 3.17 | 5.91 | 1.081 |
| 200 | binary | reliable local unicast | 3.05 | 5.95 | 2.235 |
| 200 | material | broadcast | 1.20 | 2.44 | 1.685 |
| 200 | material | reliable local unicast | unavailable | unavailable | 11.212 |

For the last cell, witness completes only 2/6, while the full variant
completes 6/6 (10.964–11.686 s core range). The two completed witness/full
pairs have median speedup 2.66x; this is a selected subset only, and not a
speedup relative to the timed-out index. The full profile's local PDR
median is 98.35%, peak RSS 11,528 KiB.

### RQ2: individual mechanisms, 50-node cases

Paired medians in the cloud, policies broadcast / reliable local unicast:

| Isolated comparison | Binary | Cumulative material |
|---|---|---|
| Index vs split (independent certificates) | 1.26x / 2.31x | 1.12x / 1.47x |
| Split vs witness (blocker revalidation) | 1.21x / 1.10x | 1.11x / 1.04x |
| Witness vs swept BVH | 1.01x / 1.03x | 1.00x / 1.01x |
| Swept BVH vs material candidate reuse | n/a | 1.24x / 1.78x |
| Slow vs fast BVH on preceding configuration | 1.26x / 1.11x | 1.42x / 1.12x |
| Shared sum alone on preceding configuration | 1.00x / 1.01x | 1.01x / 1.01x |
| Binary power cache on preceding configuration | 1.20x / 1.53x | n/a |

Cumulative candidate pruning alone (index_scan/index) reduces median
chord tests by 95.2% / 95.4%, with paired speedup 1.30x / 1.31x. Candidate
reuse can *increase* chord calls relative to fresh narrower traversal, while
avoiding repeated broad-phase work. Shared summation/swept BVH speed gains
near 1x are not persuasive as isolated timing improvements at this size.
The core scientific contribution is still independent certificates and
witness revalidation; the full configuration includes separate engineering
improvements with different resource tradeoffs. Cross-host dev repeats
replicate the full/index direction (binary 2.47x / 4.04x, material
2.28x / 2.83x); do not pool the timings.

### RQ3: sensitivity and bounded scale

In the 50-node five-condition sensitivity block, the full/index paired
median speedup ranges 2.16–6.47x for broadcast and 3.51–15.55x for reliable
local unicast. Stationary geometry is the favorable case (15.55x);
moving, high-load and blocked scenarios have lower gains. The original
witness method has much smaller gains; distinguish it from the combined
profile. No universal speedup is implied.

| Nodes / model / policy | Full pass attempts | Median core s | Peak RSS KiB | Median local PDR | Timely local fraction |
|---|---:|---:|---:|---:|---:|
| 500 binary broadcast | 6/6 | 3.278 | 14,376 | 99.89% | 99.89% |
| 500 binary reliable | 6/6 | 16.050 | 20,732 | 96.92% | 82.83% |
| 500 material broadcast | 3/3 | 11.465 | 23,232 | 98.75% | 98.75% |
| 500 material reliable | 0/3 | unavailable | unavailable | unavailable | unavailable |

For 500 binary, the comparator is the otherwise identical combined
profile without power caching (not pure BVH): median speedup 1.20x
broadcast / 1.65x reliable. The 5 simulated seconds do not imply steady
real-time reliable operation. The material 500 experiments have only one
repeat per seed; no successfully completed material reliable counterpart.
The confirmed full-material reliable scale in this matrix is 200, with
500 a failed tested size under the specific budget. These are explicit
sampled workload bounds, not a general simulator limit. Historical 2000
basic broadcast results remain a separate workload.

## Scope of completion

This closes the uniform algorithm and capacity experimental matrix.
No physical calibration, cross-simulator timing superiority, academic
world-first claim or general Wi-Fi equivalence follows. Multi-node ns-3
network behavior comparison, final system release and course delivery
remain separate gates.

The subsequent [Ubuntu regression run](https://github.com/zhkong923/amr-netsim/actions/runs/50857931394)
on 5dd52cf579ee41ba55eece1dc6dc11657f1016d7 passed 29/29 CTest tests,
including the new study accounting/statistics smoke test, plus the prior
67 composed powers and 360 isolated Wi-Fi decisions against ns-3.41.
