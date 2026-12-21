# v2.0 increment 2: indexed cumulative material attenuation

## Problem and scope

The v1.3 cumulative model computes direct-ray excess loss as a sum of fixed
dB and dB/m times the length inside each obstacle. A Boolean blockage
certificate cannot establish the number of crossed objects or their chord
lengths. The old implementation therefore scanned every object of a blocked
group. This was independent of whether the Boolean obstruction search
already used a BVH.

The binary model's reliable-unicast bottleneck is a separate issue. A
diagnostic GCC -pg run on 100 base-condition robots, seed 42, reliable local
unicast, witness_cache, 5 simulated seconds, reported 34.29% of sampled
self time in the moving-object BVH traversal (35 samples total, 10 ms
sampling resolution), 8.57% in position interpolation and 8.57% in
query_split. It evaluated 1,575,387 geometry queries for 7,798 logical unicast
packets, with 8,094 data and 7,819 ACK transmissions. This is not a precise
whole-program CPU breakdown: sampling is coarse, library routines can be
underrepresented and instrumentation adds overhead. It illustrates why
unicast/ACK work is much heavier than the number of intended receiver copies:
every physical frame still needs the incident power at every other radio
for sensing and interference. No distance cutoff or simplified ACK is used.

## Algorithm

In material mode, the indexed evaluator now:

1. Uses the existing Boolean query/certificates to skip a completely clear
   group. No change to that predicate.
2. Traverses the static or refitted mobile BVH exhaustively for every blocked
   group, pruning disjoint boxes with the existing conservative
   separating-axis predicate and padding. In contrast to Boolean search,
   finding one intersected leaf does not terminate this traversal.
3. Sorts the surviving object IDs in original scan order (discs, polygons,
   then mobile robots by ID). Computes the same fresh positive chord
   lengths and per-object material contribution. The same summation order
   avoids artificial floating-point differences.
4. Excludes sender and receiver bodies from their ray. Refits the moving
   hierarchy on demand at the actual ray timestamp, even when the
   Boolean cache would otherwise skip refitting. It never reuses an
   old candidate list, chord length or signal power.

Exact and unindexed cached methods retain the exhaustive chord scan.
Indexed methods default to the new traversal; --material-scan on the
benchmark restores the full scan while holding the Boolean method,
trajectory, channel, MAC and seed fixed. The same implementation is used
by the contention-free and shared-channel network cores.

For positive chord length the closed segment must intersect the object's
bounding box. In real arithmetic a separating box-axis or segment-normal
axis rules this out, and enclosing internal boxes contain all descendant
objects. Thus pruning cannot remove a positive-length contribution.
Conservative padding and a roundoff allowance from the Boolean BVH are
retained; equivalence in the supported numeric regime is tested, not
formally verified for every floating-point input. The sorted sum preserves
the original arithmetic of retained contributions. A worst-case traversal
may still visit every object, and sorting adds overhead. No universal
logarithmic bound or physical RF accuracy is claimed.

## Evidence and reproduction

Additional regression cases cover randomized moving discs and polygons with
heterogeneous coefficients, reciprocal links, reversed time, coincident
endpoints, tangency, multiple simultaneous blockers and certificate table
replacement. The existing six-method full delivery and control-frame trace
comparisons and independent analytic material audit remain in force.
All 26 directly compiled CTest-equivalent test commands passed, including
the Python capacity integration and an explicit scan/index repeated
comparison. CMake/CTest itself is still pending on the author machine.

New benchmark output and scenario summary counters:
- material_chord_tests: actual calls to the disc/polygon chord routine,
  including zero-length candidates; excludes self endpoints.
- material_box_tests: additional bounding-box tests for material candidate
  enumeration only. Index box tests and geometry_checks continue to measure
  Boolean obstruction work, not total work; the existing workbench geometry
  counters should be interpreted accordingly.

The capacity runner now supports named variants and repeated seeded runs,
rotates the starting variant between repetitions, retains timeouts, and
tests complete logical counters and ordered fingerprints both within the
same workload and across repetitions. A completed subset is also checked
for inconsistency even if another variant failed. The CSV includes actual
method, variant, repeat, budget and operation counts.

Reproduce on Ubuntu:
```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure

python3 scripts/application_capacity.py --nodes 50 100 --seeds 42 43 44 \
    --conditions material --policies broadcast local_ack \
    --variants index_scan index split_cache witness_cache_scan witness_cache \
    --repeats 2 --timeout 30 --rss-mib 256 --out benchmarks/material_index_v20
```

Compare index_scan vs index and witness_cache_scan vs witness_cache to
isolate material candidate pruning; index vs split_cache to isolate
independent certificate reuse; split_cache vs witness_cache to isolate
witness revalidation with the same indexed material traversal.

## Results: 50/100 nodes, three seeds, two repetitions

Development environment Debian 13, Intel Xeon Platinum 8573C, GCC 14.2,
C++17 -O3 -DNDEBUG, same 5-second aisle workload with cumulative
material loss. 120 attempted processes (12 distinct workloads, two repeats,
five variants). All finished inside the 30 s / 256 MiB budget and all
logical metrics and ordered fingerprints matched within and across repeats.
[Raw experiment CSV](v2.0-material-ablation-dev.csv).

The table reports medians of the six *paired* runtime ratios per cell
(reference time / candidate time), with the number of pairs faster than
1x in parentheses. Candidate-pruning chord reduction is the median fraction
relative to witness_cache_scan. Execution timing has substantial noise
(the early runs overlapped compilation and regression tests, and the VM
is shared); use author-machine repeated results for a formal timing claim.

| Nodes | Policy | index_scan / index | witness_scan / witness | index / split | split / witness | index / witness | chord reduction |
|---:|---|---:|---:|---:|---:|---:|---:|
| 50 | broadcast | 1.11x (4/6) | 1.38x (6/6) | 1.20x (6/6) | 1.12x (5/6) | 1.46x (5/6) | 95.23% |
| 50 | local_ack | 1.25x (4/6) | 1.44x (5/6) | 1.45x (6/6) | 1.10x (5/6) | 1.58x (5/6) | 95.35% |
| 100 | broadcast | 1.65x (6/6) | 1.68x (6/6) | 0.96x (3/6) | 1.08x (5/6) | 1.05x (3/6) | 96.71% |
| 100 | local_ack | 1.47x (6/6) | 1.97x (6/6) | 1.34x (4/6) | 0.95x (3/6) | 1.32x (6/6) | 96.78% |

Witness-cache median core runtime in those four cells was 0.094, 0.716,
0.697 and 5.344 s respectively. The major improvement in material mode is
candidate pruning, not a universal advantage from the witness shortcut:
at 100 nodes under ACK traffic, split/witness median paired ratio is 0.95
and only three of six pairs favor extending split with witness revalidation.
Likewise 100-node broadcast gives only three of six pairs favoring witness
over index. Report these negative/neutral cases; selecting only positive
cases would overstate the independent contribution. The material index
preserves packet results in the current deterministic direct-ray model;
it does not validate physical coefficients, multipath, or measured RF.

The large reduction in chord routine invocations does not represent the
same fraction of total CPU time: box tests, sorting, BVH refit, scheduling
and energy/SINR processing remain. The 500-node binary reliable timeout has
not been removed by this change, which targets the cumulative model.

## Additional 200-node material-mode boundary check

Same parameters, seed 42, one repetition, 30 s / 256 MiB:

| Policy | Index core s | Witness core s | Local PDR | Paired comparison |
|---|---:|---:|---:|---|
| broadcast | 4.048 | 3.472 | 99.37% | match |
| local_ack | timeout | timeout | unavailable | not comparable |

[Raw 200-node CSV](v2.0-material-capacity-dev.csv).
Reproduction:
```bash
python3 scripts/application_capacity.py --nodes 200 --seeds 42 \
    --conditions material --policies broadcast local_ack \
    --variants index witness_cache --timeout 30 --rss-mib 256 \
    --out benchmarks/material_200_v20
```
The new model's reliable capacity remains below the older binary model's
tested 200-node bound under this particular time budget; the experiment
does not establish a universal node limit or the actual PDR of timed-out
runs. This is a useful practical constraint for a factory-network simulator,
not a failed correctness test. Simulation capacity is distinct from
link-level network reliability. Larger or longer runs, real-site RF
calibration and final reporting are still outstanding.
