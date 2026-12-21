# v2.0 consolidation: cross-feature correctness and application capacity

Status: first consolidation increment, not a released v2.0. The goal is to
make the final course claims correspond to the actual new robot communication
workload. The original v1.1 2000-node result remains valid only for its original
short broadcast workload; it is not the capacity of the reliable MAC.

## Cross-feature verification

The spatial regression now compares all six geometry methods, with the
unindexed scan as reference, on crossing, warehouse, material_lab and
reliable_lab. Every case runs both in its original configuration and with
cumulative attenuation and ACK/retry enabled together. Compare every ordered
logical delivery field, every ordered physical unicast/ACK attempt field,
recovery counters, total event count, and both forms of unfinished work.
This is eight case configurations, six methods each, in addition to the
existing random, boundary, reverse-time and cache-replacement geometry tests.

The optimization's scope is deliberately narrow. The selected certificate
covers only a Boolean static/mobile direct-ray intersection predicate. For
a segment with endpoints moving at speed at most V, any fixed convex
combination of its endpoints moves at speed at most V. Relative to a moving
disc with speed bound U, distances can change by at most (V+U) times elapsed
time. A clear separation lower bound, or an interior witness depth lower
bound, therefore gives a conservative forward reuse interval with the
implementation's half-horizon factor and numerical margin. After expiration,
an old blocker must still pass the exact intersection predicate, otherwise
the index must be searched for another blocker. See the full derivation in
[cache-v0.6](cache-v0.6.md). This argument is in real arithmetic under the
scripted speed bounds; floating-point tests provide empirical evidence, not
a formally verified interval-arithmetic implementation.

Cumulative material loss cannot be inferred from a Boolean certificate:
the traversed chord length and number of objects can change without the
Boolean flag changing. The cumulative-loss mode recomputes those contributions
rather than caching the received power. Consequently speedups of the legacy
binary blockage model are not automatically valid for the cumulative model.

## Revised capacity definition

Use the actual v1.5 Warehouse generator, same source phases and script
trajectories for all three policies. Four seconds of traffic, five seconds
total including drain, 256-byte data at 250 ms period, normal aisle layout
growing with fleet size, 1 m/s, binary attenuation, one seed 42 for this
initial run. For application measurements, count generation in [1,4) s,
6 m peers at generation, deadline 300 ms including completion in the drain.
The independent demand count is identical across policies; the local unicast
target list is still an oracle from scripted positions, not discovery.

The new streaming observer in amr_benchmark --application uses the same
window and deadline as the full-trace v1.5 analysis. It keeps fixed-size
counters rather than retaining every receiver record; the core still stores
events, queues, BVH/cache and active frames as before. The new script launches
one process per method with 30 s timeout and 256 MiB measured peak-RSS
acceptance limit (512 MiB protective address-space cap). A pass additionally
requires valid copy/packet accounting, no pending copies or unfinished
packets, the independently counted local cohort fully resolved, and consistent
ACK/retry accounting when enabled. Paired passes must match all logical
counters and the ordered trace fingerprint. A timeout or error has no PDR
claim, and is retained rather than discarded. A fully drained run may still
have poor PDR. Sender-confirmed fraction is ACK-confirmed packets divided
by all generated unicast packets over the full run, not the local PDR
within the measurement window. The streaming benchmark does not estimate AoI.

## Development results (first bounded run)

Debian 13, Intel Xeon Platinum 8573C, GCC 14.2, C++17 -O3 -DNDEBUG.
Single-seed/single-repeat exploratory timing; some tests compiled/executed
concurrently, so these are not stable performance medians. The archived CSV
contains all 18 attempted processes, including three timeouts; completed
records were checked again using the final accounting rules.

| Robots | Policy | Index core s | Witness core s | Witness local PDR | Pair |
|---:|---|---:|---:|---:|---|
| 50 | broadcast | 0.065 | 0.046 | 99.93% | match |
| 50 | local | 0.291 | 0.111 | 97.78% | match |
| 50 | local_ack | 0.507 | 0.216 | 100% | match |
| 200 | broadcast | 1.353 | 0.853 | 99.88% | match |
| 200 | local | 6.608 | 3.029 | 96.74% | match |
| 200 | local_ack | 13.219 | 4.661 | 99.99% | match |
| 500 | broadcast | 9.196 | 5.693 | 99.83% | match |
| 500 | local | timeout | 18.125 | 91.30% | not comparable |
| 500 | local_ack | timeout | timeout | unavailable | not comparable |

[Raw CSV](v2.0-application-capacity-dev.csv). For 200-node reliable local
unicast, observed witness/index speed ratio is 2.84x with 5,888/4,796 KiB
peak RSS; measured application PDR is 99.9918%, sender-confirmed fraction
99.9938%. Broadcast remains extremely competitive for local delivery at
much lower simulated execution/modeling cost. These are workload-specific
observations, not a conclusion that reliable unicast is preferable.
The 500-node reliable workload exceeds the chosen budget in both methods.
Do not infer a universal maximum or a verified 500-node reliable result.
The successful 500-node local witness case has no completed index counterpart,
therefore no fingerprint-based correctness or precise speedup claim for it.
No cumulative-model scale or real-site RF validation is implied.

## Reproduction and gate status

Run on Ubuntu 24.04:
```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
python3 scripts/application_capacity.py --nodes 50 200 500 --seeds 42 \
    --timeout 30 --rss-mib 256 --out benchmarks/application_capacity_v20
```
Use a new output directory each time. The new CTest test compares streaming
metrics with the independent full-trace analysis for 12-node base,
tight-margin and cumulative-material cases, all three policies and both
indexed methods; it also tests actual timeout handling. All 26 direct
CTest-equivalent commands passed in the development environment with fresh
executables, including older regressions and HTTP workbench integration.
CMake/CTest itself and author-machine measurements have not been run for
this increment. Prior v1.6 browser acceptance remains unaffected; no UI
changes in this increment.

Remaining final gates: multi-seed/repeat application capacity and material
mode characterization, evidence/limitations of the propagation model,
consolidated algorithm ablation and final report/defense integration.
