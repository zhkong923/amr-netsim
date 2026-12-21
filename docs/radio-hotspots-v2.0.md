# v2.0 increment 4: broad-phase and radio hot-path optimization

## Motivation and model boundary

The previous temporal BVH and cumulative material candidate reuse removed
most moving-tree refits but left the 500-node binary reliable local-unicast
workload over 30 seconds. A diagnostic `-pg` profile of the swept 150-node
seed-42 case (3,691,177 geometry queries) attributed 58.3% of the 103 sampled
10-ms self-time samples to the mobile Boolean BVH traversal. CCA aggregate
and SINR assessment also perform overlapping work. This profile is coarse,
does not fully represent time in shared libraries and is not a precise CPU
breakdown.

All changes below are independent opt-in switches (default off); the
simulated physics, frame-level timing, radio sensitivity, SINR threshold,
contention, retries and packet accounting are unchanged. No weak-signal
cutoff, distance cutoff, reduced frame set, or approximate distance bin
is introduced.

## Three mechanisms

1. **Guarded fast BVH broad phase** (`fast_bvh`). Precompute double-precision
   box centers, containing half-extents and coordinate scales at build/refit.
   For rays and boxes within the finite ordinary coordinate range
   (absolute coordinates and padding at most 1e9), use a double-precision
   separation lower bound. The box-axis bound subtracts a scale-dependent
   error allowance (512 double epsilons times operand scale); the
   segment-normal bound further subtracts an allowance proportional to
   the operand magnitudes and increases the divisor. Ambiguous results
   return zero and descend to the original narrow phase; near-degenerate
   directions do not use the normal bound. Outside the supported ordinary
   range use the original extended-precision separation predicate.
   Positive returned bounds can be used for clearance certificates; no
   obstruction is declared by the broad phase alone. This is a conservative
   numerical design tested against full scans, not a formal IEEE-754
   proof for all platforms and rounding modes. Wider guards can yield
   extra candidates or shorten cache validity.
2. **Shared channel sum** (`shared_channel_sum`). At a start batch/ACK
   start, CCA and minimum-SINR assessment previously each added every
   active frame's incident power over all radios, in the same order.
   Reuse the CCA sum for SINR at that same event, preserving long-double
   arithmetic and frame order. Recompute after active-set changes; no
   incremental subtraction or stale aggregate is used. The peak-active
   and half-duplex logic remains separate. `channel_sum_passes` counts
   aggregate passes, including an empty active set.
3. **Exact-input binary power memoization** (`binary_power_cache`).
   With fixed radio parameters, binary attenuation depends only on
   distance and the two Boolean blockage flags. Use the exact bits of
   the already-computed double distance plus both flags as the key of
   a 32,768-entry direct-mapped table. The complete key is compared on
   every hit; collisions replace entries. Cache the original double dBm
   and long-double mW values, not approximations. Every radio still
   receives a geometry query and every physical frame remains in the
   interference sum. This is useful for recurrent distances in regular
   aisle motion; it can be ineffective or slower for arbitrary motion.
   The cumulative material model bypasses this table entirely because
   object-specific chord lengths are not determined by binary flags.
   `power_cache_hits/misses` count actual reuse, not geometry hits.

Scenario source switches (0 or 1):
```
set bvh_sweep_ms 10
set fast_bvh 1
set shared_channel_sum 1
set binary_power_cache 1
```
For material mode, `set material_cache_ms 250` remains an independent
option. The workbench source editor accepts these directives via the
C++ parser; no GUI redesign or new visual acceptance is claimed here.
The benchmark exposes the same options by CLI and reports flags and
counters. As with previous temporal options, benchmark CLI settings
override scene values; standard scenario execution uses the source.

## Correctness

Additional coverage compares indexed and cached fast paths against
exhaustive obstruction and material calculations, including reversed
time, moving objects, tangency, tiny/zero ray directions, material
overlap and large translations (including extended-precision fallback).
Full delivery and physical DATA/ACK traces, including power and SINR
values, are checked against the exact full-scan method. The independent
streaming-vs-full-trace application test includes separate flag ablations,
checks for reduced channel-sum passes and verifies that binary cache
hits+misses equal the number of geometry queries in binary mode and
remain zero in cumulative mode.

## Reproduction

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
python3 scripts/application_capacity.py --nodes 50 --seeds 42 43 44 \
  --conditions base material --policies local_ack \
  --variants witness_swept10_candidates250 witness_swept10_candidates250_fast witness_swept10_candidates250_fast_shared \
  --repeats 2 --timeout 30 --out benchmarks/radio_hotspots50
python3 scripts/application_capacity.py --nodes 100 --seeds 42 43 44 \
  --conditions base material --policies local_ack \
  --variants witness_swept10_fast_shared witness_swept10_fast_shared_power \
  --timeout 30 --out benchmarks/radio_power100
python3 scripts/application_capacity.py --nodes 500 --seeds 42 \
  --conditions base --policies local_ack \
  --variants witness_swept10 witness_swept10_fast witness_swept10_fast_shared witness_swept10_fast_shared_power \
  --timeout 90 --out benchmarks/radio_hotspots500_pair
python3 scripts/application_capacity.py --nodes 500 --seeds 42 43 44 \
  --conditions base --policies local_ack \
  --variants witness_swept10_fast_shared_power --timeout 30 \
  --out benchmarks/radio_hotspots500_budget
```

The three larger tests use the same five simulated seconds and acceptance
rules as the previous application-capacity experiments. Single-variant
runs cannot independently establish paired correctness; compare against
the same seed and workload or the archived same-seed reference, never
against a different seed. Experimental duration and timeout are separate.

## Development results

Debian/GCC 14.2, C++17 -O3 -DNDEBUG, Intel Xeon Platinum 8573C.
26 direct CTest-equivalent commands passed on fresh final executables,
including C++ full traces, independent analytic propagation/material
checks, capacity accounting and HTTP workbench integration. CMake/CTest
and visual browser acceptance on the author's Ubuntu machine are not
claimed by this development run.

The 50-node 3-seed × 2-condition × 3-variant × 2-repeat ablation
(36 processes) all passed with paired fingerprints matching. Timings
below are medians over six runs per condition/variant (ms).

| Condition | Temporal baseline | Fast BVH | Fast BVH + shared sum |
|---|---:|---:|---:|
| Binary | 238.48 | 242.66 | 234.05 |
| Material | 388.35 | 419.42 | 396.88 |

No reliable small-scene speedup was demonstrated. Shared sum did
reduce aggregation passes: median 21,999 to 14,706 for binary,
and 22,675 to 15,130 for material.

For 100 nodes three seeds per condition, comparing shared sum and
shared sum + exact-input binary power cache (12 processes):
all passed and paired fingerprints matched. Median binary runtime
945.93 to 617.21 ms; median power cache hits 978,549 and misses 597,582.
The material cache bypass counters are zero as required (median time
2566.44 vs 2479.21 ms is timing variation, not a mechanism speedup).

500-node binary reliable unicast (seed 42, exploratory 90-s runs,
before adding power memoization): swept temporal 36.29 s, + fast BVH
31.31 s, + shared sum 31.13 s. All matched fingerprint
5d27e46902cc14f6. Shared sum reduced passes from 243,562 to 171,370.
An earlier fast-BVH-only pilot completed at 29.56 s versus 34.82 s
baseline; the later run did not meet 30 s. With shared sum, single
runs for seeds 43 and 44 at the original 30 s budget timed out.

The final power-cache variant completed all three 500-node cases
inside the original budget of 30 s process timeout / 256 MiB RSS;
all intended copies resolved and no unfinished logical packets.

| Seed | Process s | Core s | Peak RSS KiB | Power hit rate | Local PDR | Sender-confirmed |
|---:|---:|---:|---:|---:|---:|---:|
| 42 | 20.558 | 20.497 | 18484 | 69.38% | 96.92% | 96.88% |
| 43 | 18.159 | 18.119 | 18480 | 69.58% | 96.85% | 96.79% |
| 44 | 17.623 | 17.583 | 18476 | 69.34% | 96.96% | 96.98% |

These are development runs (some overlapped compilation or other runs),
not a controlled speedup study; there is one repeat at 500 nodes. The
budget success is specific to five simulated seconds, binary propagation,
the scripted aisle geometry and local reliable unicast load. It does
not establish universal 500-node capacity (particularly not for
cumulative material mode), nor does it validate real RF accuracy.
All variants remain opt-in; the slower small-scene cases and timeout
rows are retained in the raw evidence.

To independently check the three successful budget runs, compare all
logical counters (including application and ACK metrics) and ordered
fingerprint against same-seed completed no-power-cache references.
All three matched exactly. The seed-42 reference was the pre-power
binary above; seeds 43 and 44 were rerun with the final binary and
90-s timeout (core times 29.44 and 28.64 s). Earlier 30-s timeouts
remain in the archive; the later references finished inside 30 s
core time, underscoring run-to-run timing variation. The actual
paired/reference evidence is recorded separately from single-variant
runner status; a fingerprint match is a regression check rather than
a formal proof. [Raw CSV: all 62 attempted processes](v2.0-radio-hotspots-dev.csv).
