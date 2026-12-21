# v1.5 — Warehouse peer-state exchange

## Question and scope

AMRs periodically advertise their own state (e.g., position, velocity and
timestamp represented by a 256-byte payload). A nearby robot needs fresh
information for coordination. This study evaluates information delivery; it
does not simulate a controller, predict collisions, or certify operational
safety. The independent dynamic-obstruction computation remains the project's
main algorithmic contribution.

Each case uses the existing C++ event-driven MAC, not an analytical packet-loss
emulator. The indexed exact BVH and witness cache execute independently;
full logical deliveries, attempt traces where enabled, and scheduling agree
before traces are exported. Existing PHY/MAC assumptions remain unchanged.

## Controlled workload

- Fixed spacing (5 m along an aisle, 4 m across aisles) on a rectangular grid.
  Larger fleets extend the warehouse rather than packing robots into a fixed
  area. Robot radius 0.4 m. Robots move at 1 m/s on straight lanes, opposite
  directions in adjacent lanes, reversing at 2.5 s. They never collide in these
  scripted trajectories. This is a synthetic layout, not a measured facility.
- 5 s simulation: 0–1 s warmup, 1–4 s measured generation and freshness,
  4–5 s drain with no new traffic. The same source phases (seeded independently
  within each period), paths and radio parameters apply to all three policies.
- Every robot generates one state update per period (250 ms baseline, 100 ms
  fast load), with a 6 m application relevance radius and 300 ms freshness
  deadline. These are chosen illustrative application requirements, not
  industrial specifications. Receiver state from before warmup is retained.
- 6 Mb/s, 20 dBm, log-distance loss at 1 m of 40 dB, exponent 2, receiver
  sensitivity −75 dBm, effective static/mobile obstruction losses 20/15 dB,
  32 waiting packets. The material case additionally enables cumulative
  object loss with 3 dB/m. The tight-margin cases change sensitivity to
  −50 dBm solely to test the effect of insufficient link margin.
- Each case changes one relevant factor from the baseline, except
  tight_margin_open which removes shelves relative to tight_margin.
  Normal shelf strips have 1.5 m gaps; dense strips have 0.1 m gaps.
  Conditions base, stationary, open, dense, fast_updates, material,
  tight_margin, tight_margin_open are implemented.

Policies:
1. broadcast — a single application message/frame per source update.
2. local — one unacknowledged unicast per receiver within 6 m at generation.
3. local_ack — same local targets with reverse ACKs and at most three retries.

Local policy recipient selection uses the exact scripted positions at
generation; it is a controlled oracle, not a deployable neighbor discovery
protocol. Broadcast includes copies outside the application radius, because
radio reception is not the same thing as relevance. A broadcast creates
one physical data attempt regardless of the number of listeners. The
workload comparison isolates policy and reliability effects without claiming
that the oracle is a novel scheduling protocol.

## Metrics

All three policies share the **same directed application demand**: every
source epoch during [1,4) s and every recipient at distance ≤6 m at that
epoch. Local PDR counts received logical copies divided by this demand;
timely fraction includes only copies received within 300 ms of generation.
Late deliveries through drain can contribute to PDR but not timely fraction.
Missing/unsent copies count against the denominator. The current successful
runs resolve the complete demand, including explicit dropped copies.

Freshness is sampled every 20 ms in [1,4) s, at the *current* positions.
For each currently relevant directed pair, age is sample time minus the
latest received generation timestamp (not last arrival). Receipts at or
before the sample are included and out-of-order old packets cannot overwrite
newer state. Unknown pairs count as not fresh, and a pair is fresh at age
≤300 ms. The fresh fraction divides by all relevant pair-samples. The
all-peers-fresh fraction divides by receiver-samples with at least one
relevant peer, and requires all of those peers to be fresh simultaneously.
Known-only mean age is explicitly conditional; it cannot be interpreted alone.
A generation-time relevant copy and a currently-nearby fresh pair are
different populations. Even ideal delivery to all generation-time neighbors
can leave newly encountered peers temporarily unknown or stale.

Counters for whole-run generated physical logical packets, attempts, retries,
ACKs, queue losses, aggregate received-copy PDR, geometry checks and runtime
retain their original definitions. These counters cover warmup/drain too.
Do not compare global PDR across policies as if their intended recipients
were identical. CPU runtime excludes Python processing and trace export.
Completion checks are distinct from wireless delivery metrics.

## Reproduction

From a fresh build, run:

```bash
python3 scripts/application_study.py --out benchmarks/application_v15
python3 scripts/application_study.py --nodes 200 --seeds 42 --conditions base \
    --timeout 90 --out benchmarks/application_200_v15
```

Default sweep: 12 and 48 nodes × 8 conditions × seeds 42/43/44 × 3 policies
= 144 cases. The 200-node case uses the same density/geometry and baseline
workload, one seed, three policies. Each output directory must be new.
Every case preserves its scene, CLI output, summary and application metrics;
the consolidated application.csv is updated after each case. Add
`--keep-traces` to keep actual packet/attempt traces as well. Timeout or
CLI failure is reported as such, not filled in with successful values.
The comparison CLI still enforces its existing trace-size limits.

A new **仓库近邻通信** workbench preset loads the seed-42 12-node baseline
broadcast scene for interactive replay. The fair, dynamic-cohort application
metrics are in the batch CSV; replay still presents its existing generic
metrics. Integrated comparison/diagnostic UI is v1.6.

## Development results

[Raw CSV](v1.5-application-dev.csv), 147 completed cases (49 matched
three-policy configurations); each C++ baseline/cache comparison agrees,
all demanded copies resolved, including failed receptions. Development
host Intel Xeon Platinum 8573C, g++ 14.2.0 Debian, -O2 C++17. Timings are
single-run and some jobs overlapped; do not treat them as a formal speed
benchmark. All 24 CTest-equivalent commands using freshly compiled
executables pass, including analytic metric tests, real trace integration
and HTTP/Node workbench preset regression. CMake itself and an actual
Ubuntu browser session were not available in this environment.

Selected 48-node results, arithmetic mean of three seeds, percent:

| Condition | Broadcast local PDR / fresh | Local unicast PDR / fresh | Reliable local PDR / fresh |
|---|---:|---:|---:|
| Base | 99.86 / 99.90 | 98.33 / 97.16 | 100.00 / 98.60 |
| Stationary | 99.93 / 99.95 | 99.27 / 99.44 | 100.00 / 100.00 |
| Open | 99.76 / 99.83 | 97.36 / 96.36 | 100.00 / 98.60 |
| Dense | 99.86 / 99.90 | 98.45 / 97.24 | 100.00 / 98.60 |
| Fast updates | 99.53 / 100.00 | 90.19 / 98.38 | 99.59 / 99.35 |
| Material | 99.37 / 99.47 | 96.84 / 95.69 | 98.82 / 97.54 |
| Tight margin | 36.97 / 37.06 | 36.91 / 37.02 | 36.97 / 36.92 |
| Tight margin, open | 99.76 / 99.83 | 97.36 / 96.36 | 100.00 / 98.60 |

For baseline (−75 dBm) nearby links usually have enough power; shelf changes
may even alter contention favorably. In the low-margin controlled case,
the shelf layout instead limits near-neighbor reception severely.
Retransmissions do not restore a persistently blocked path. In 48-node
tight-margin reliable runs the mean data attempts rise to 10,196, versus
3,645 when shelves are removed, while local PDR is only 36.97%. This is
a synthetic threshold experiment, not evidence for a physical metal
penetration coefficient. The fast load has a different effect on PDR and
freshness: frequent updates can mask individual missed samples.

200-node base, seed 42, percent:

| Policy | All intended-copy PDR | Local PDR | Fresh fraction | All peers fresh | Data attempts | ACK attempts | Cache core ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| Broadcast | 44.73 | 99.88 | 99.93 | 99.65 | 3200 | 0 | 2101 |
| Local | 96.77 | 96.74 | 95.95 | 83.01 | 16240 | 0 | 2845 |
| Local ACK | 99.99 | 99.99 | 98.52 | 94.69 | 17271 | 16313 | 6993 |

Broadcast is competitive for short periodic neighborhood updates because
it can serve multiple receivers at once. Reliable unicast improves local
logical delivery but has physical overhead and cannot guarantee freshest
state for a moving neighborhood. It is not always preferable. At 200 nodes,
the workload completes for all policies; reliable cached core time exceeds
5 s of simulated time (not real time in this test). No maximum supported
size, reliable workload ceiling, or cross-simulator speed claim is implied.
The original v1.1 capacity evidence used a different workload.

## Limits and next gate

Model boundaries remain 2D, synthetic effective loss, scripted movement,
single channel, simplified CSMA/CA and no detailed Wi-Fi PHY, multipath,
routing or closed-loop robot behavior. A short workload with three seeds
is insufficient for field guarantees, and AoI grid sampling is approximate.
The next agreed v1.6 milestone should surface the local demand, freshness,
failure causes, communication overhead and paired policy results directly
in the workbench, using actual simulation results and clear denominators.
