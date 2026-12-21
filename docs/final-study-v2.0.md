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

## Initial completed blocks

The binary/material ablation, sensitivity, binary 200/500 and material
500 blocks have completed; the material 200 block remains in progress.
The raw completed blocks and local independent rerun are archived under
[cloud evidence](final-study-50856279423/) and [development evidence](final-study-dev/).
Do not treat the interim summary as the full matrix.
