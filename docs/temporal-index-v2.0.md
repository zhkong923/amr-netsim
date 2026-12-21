# v2.0 increment 3: temporal geometry reuse

## Why

Reliable unicast introduces physical DATA and ACK frames, each of which
requires sensing/interference power at all radios, not just the destination.
The previous indexed implementation refitted mobile boxes at nearly every
queried timestamp. Material attenuation also repeated broad-phase traversals
even for links whose nearby geometry changed little. This increment targets
these costs without changing the RF or MAC model.

## Mechanisms

* **Swept mobile BVH**: at anchor time t, enlarge each robot's radius by
  its global speed bound times the forward interval length. Its box then
  encloses its moving disc throughout that interval (including waypoint
  turns). Refit at expiration or when moving backward before the anchor.
  The narrow-phase predicate always uses the position at the queried
  timestamp, with independently timestamped lazy position memoization.
* **Material candidate reuse**: for each unordered endpoint pair, cache
  static and moving candidate sets separately. The maximum endpoint speed
  bounds the movement of every point on the segment; adding the maximum
  blocker speed bounds relative motion for mobile obstacles. A padded
  candidate search at the anchor therefore includes every potentially
  intersecting obstacle for the interval. Exact chord lengths and attenuation
  are recomputed in original object order for every queried timestamp.
  No received power, chord length, or MAC decision is cached. Expired,
  backward, replaced or oversized candidate sets are recomputed.
* The direct-mapped candidate table has at most 32,768 entries and at
  most 32 IDs per group per entry. Oversized groups use the full temporary
  set without truncation. This bounds retained IDs, not whole process RSS.
  Wider intervals can admit more false-positive candidates and increase chord
  work. Conservative floating-point padding is used; equivalence is tested
  for the supported scene regime, not formally proved for arbitrary doubles.

Both optimizations are opt-in, independently tunable, and default to zero.
For ordinary scenario execution, add these lines to the .amr source:
```
set bvh_sweep_ms 10
set material_cache_ms 250
```
Allowed range is 0–1000 ms, where 0 disables that mechanism. Candidate reuse
only applies to indexed cumulative material attenuation, not binary loss.
The workbench source editor can submit these directives; no new dedicated
GUI controls or browser visual acceptance are claimed for this increment.
The summary CSV gains refit and material candidate hit/miss/oversize counts.
Benchmark command-line options override scene values, including explicit zero.

## Verification and measured results

Development GCC 14.2, C++17, -O3 -DNDEBUG; all 26 directly compiled
CTest-equivalent commands passed after scenario integration. New tests
include random and reversed-time comparisons against full scans, different
intervals, a moving object entering a ray after the cache anchor, oversized
candidate sets and matched full packet and ACK traces. The capacity script
checks logical counters and ordered fingerprints, not merely average PDR.

Raw results: [v2.0-temporal-ablation-dev.csv](v2.0-temporal-ablation-dev.csv).
The 50-node cumulative material / local ACK case uses seeds 42–44 and two
repeats per variant (24 processes). All passed and paired fingerprints match.
Median simulation wall times and median refits:

| Variant | Wall ms | Refits | Chord tests |
|---|---:|---:|---:|
| witness_cache | 877.8 | 7528 | 963715 |
| swept 10 ms | 665.1 | 295 | 964294 |
| candidates 50 ms | 534.7 | 5319 | 994304 |
| swept 10 ms + candidates 250 ms | 402.9 | 295 | 1144528 |

Single-seed larger runs (5 simulated seconds; timeout 90 s; 256 MiB RSS budget):

| Workload | Baseline ms | Optimized ms | Baseline refits | Optimized refits | Fingerprint |
|---|---:|---:|---:|---:|---|
| 200 material, local ACK | 24132.2 | 14479.7 | 33225 | 392 | match |
| 500 binary, local ACK | 45405.0 | 40381.9 | 60017 | 450 | match |

200 uses both optimizations; 500 uses swept BVH alone. The 200-node
optimized run finished inside the original 30 s / 256 MiB budget in this
sample, but the baseline did as well in this run, unlike earlier runs.
The 500-node workload still exceeds 30 s, even though both processes
completed under the relaxed 90 s timeout. No revised universal capacity
limit is claimed. Some runs overlapped compilation/test activity; these
are development measurements, not controlled author-machine timings.
Refit/chord counts are deterministic more robust evidence of the
algorithmic trade-off. No real-metal calibration or full ns-3 PHY/MAC
equivalence is established by these tests.

## Reproduction

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
python3 scripts/application_capacity.py --nodes 50 --seeds 42 43 44 \
  --conditions material --policies local_ack \
  --variants witness_cache witness_swept10 witness_candidates50 witness_swept10_candidates250 \
  --repeats 2 --timeout 30 --out benchmarks/temporal50
python3 scripts/application_capacity.py --nodes 200 --seeds 42 \
  --conditions material --policies local_ack \
  --variants witness_swept10_candidates250 witness_cache --timeout 90 \
  --out benchmarks/temporal200
python3 scripts/application_capacity.py --nodes 500 --seeds 42 \
  --conditions base --policies local_ack \
  --variants witness_swept10 witness_cache --timeout 90 \
  --out benchmarks/temporal500
```

The 50-node ablation identifies the contributions, but different candidate
intervals in the candidate-only and combined variants prevent attributing
the entire difference to the BVH alone. Further controlled comparisons with
equal intervals are appropriate before selecting defaults. The release gate
remains final reproducibility on Ubuntu, capacity characterization under
the declared workloads, and honest physical/model limitations.
