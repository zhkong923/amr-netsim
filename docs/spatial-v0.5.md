# v0.5: indexed obstruction geometry and fair ablation

## Four treatments

| Method | BVH | Certified reuse |
|---|---|---|
| exact | No | No |
| cache | No | Yes |
| index | Yes | No |
| index_cache | Yes | Yes |

The MAC, motion, radio parameters, traffic, seed and event order are otherwise identical. The principal comparison is index vs index_cache. Exact vs cache alone overstates the benefit relative to a spatially indexed simulator.

## Index and certificate

Separate binary AABB hierarchies hold fixed discs/polygons and moving robot discs. At construction each fixed tree is split by median box-center coordinate along the longest axis. The mobile tree is first built at the first non-cached query and subsequently refitted bottom-up at distinct evaluation timestamps; all queries at the same time share the same positions and boxes. Topology remains fixed, so large motion can reduce efficiency. The endpoints are excluded as occluders.

For a segment with midpoint m and half-vector d, and an expanded AABB with center c and half-extents h, the separating axes are x, y and the segment normal. The broad phase tests the two axis gaps and the normal gap

    |(m-c) cross d| - h_x |d_y| - h_y |d_x|.

The hierarchy prunes a subtree only if a separating gap is positive. Bounds are outward-rounded for discs and expanded by twice the narrow-phase margin plus scale-dependent roundoff allowance; the test uses long doubles. This is an ordinary-precision geometric calculation, not interval arithmetic.

A positive axis gap is a lower bound on Euclidean clearance to every object in the pruned subtree. For a positive normal gap, division by |d_x|+|d_y| produces a conservative bound, since the L1 norm is no smaller than the L2 norm. The minimum over these subtree bounds and actual narrow-phase distances lower-bounds the clearance in a fully clear ray. The cached indexed evaluator uses that bound instead of scanning objects that were already ruled out. Neither the exact indexed method nor the indexed cache expands its candidate set to estimate clearance. Both use the same pruning and narrow-phase tests. For a blocked ray, traversal may terminate early in each obstacle group; blocked states are not cached.

The original speed-based certificate remains in force: for each obstacle group, subtract the numerical margin from its clearance and divide by its relative speed bound; use half the minimum horizon, never reuse outside its interval, and never cache received power. A conservative lower bound can produce shorter cache intervals than the unindexed full scan. BVH refit costs O(N) per distinct timestamp that reaches the index; cached hits can skip the traversal. The cache may require O(N²) memory in dense all-to-all workloads. Query cost is scene-dependent, not guaranteed logarithmic.

## Verification and measurement

* Direct four-way comparison on five generated moving mixed-disc/polygon worlds, including forward and backward queries, grazing rays and zero-length links.
* Complete per-delivery field equality for both crossing and warehouse scenarios, including packet identity, time, outcome, power, minimum SINR and blockage flags. Existing v0.1–0.4 tests remain.
* Scale runner checks an ordered 64-bit fingerprint across methods/repeats (including MAC counters and event count) with constant observer memory. A fingerprint match is a probabilistic regression indicator, not a substitute for direct equality. Pending receiver copies cause a failed run.
* Wall-clock measurement starts before network construction and traffic scheduling and ends after simulation; it includes tree construction/refits and the uniform fingerprint observer cost, excludes scenario parsing and CSV output.
* Each run is an independent process. Linux peak RSS is read from /proc/self/status VmHWM (getrusage fallback); other systems emit -1. RSS is whole-process memory, not just the geometry cache.
* The summary reports medians, min/max, speedup against exact and index, and the raw operation counts. Narrow-phase checks alone cannot establish speedup because index traversal/refit and cache management cost CPU time.

## Reproduction

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
python3 scripts/benchmark.py --nodes 50 100 200 --repeats 3 --out benchmarks/scaling
python3 scripts/benchmark.py --nodes 500 --repeats 1 --out benchmarks/500
python3 scripts/benchmark.py --nodes 50 --speeds 0 1 2 --densities 0 0.5 1 --periods 0.05 0.2 --seeds 42 43 44 --repeats 3 --out benchmarks/sensitivity
```

The default generator places robots 4 m apart in grid aisles, with randomized small offsets and continuous back-and-forth linear waypoint paths. Shelf density is the probability of filling each potential shelf position between aisle rows, not a fraction of the total map area. Independent seeded random streams control robot geometry, shelves and traffic phases. Map extent grows with fleet size (nominal density stays fixed). Robot count, speed, shelf density, packet period, rounds, seed and repeats can be changed; each robot broadcasts 256-byte payloads. A drain interval allows pending traffic to finish, so simulated-seconds/wall-second includes idle time and is not a sustained real-time guarantee. Broadcast goodput sums receiver copies, not physical channel capacity.

These are synthetic workloads, not measured factory RF conditions, collision-avoidance trajectories or a calibrated metal attenuation model. Long runs, dense contention, different robot motion, and other platforms can change both runtime and PDR. No global novelty claim or comparison against ns-3 is implied.

## Interpretation

A faster indexed method does not establish that our certificate is useful beyond a strong baseline. In particular, strong occlusion makes many rays blocked and therefore ineligible for caching. The certificate also uses a lower bound rather than the exact closest clearance. Cache lookup/maintenance may outweigh saved BVH traversal. Report negative and neutral results honestly and stratify by movement speed, shelf occupancy and offered load; do not select only cases with a speedup.

## Initial implementation run

AMD EPYC 9V74, GCC 14.2, C++17 -O3 -DNDEBUG, one seed (42), 1 m/s, shelf occupancy 0.5, 0.1 s broadcast period, 3 packets per node. The full run used three repetitions through 200 nodes and one complete repetition at 500 nodes (not a stable median). The timing CSV is [v0.5-initial-times.csv](v0.5-initial-times.csv); the original timing binary used getrusage rather than exec-local VmHWM, so its potentially inherited RSS samples are omitted.

| Robots | Exact ms | Cache ms | Index ms | Index + cache ms | Indexed cache speedup over index |
|---:|---:|---:|---:|---:|---:|
| 50 | 67.1 | 53.1 | 15.0 | 14.7 | 1.02x |
| 100 | 472.1 | 376.7 | 73.6 | 78.9 | 0.93x |
| 200 | 3265.8 | 2948.4 | 325.5 | 385.8 | 0.84x |
| 500 | 43981.5 | 42357.0 | 2201.3 | 2664.9 | 0.83x |

Each workload had identical ordered fingerprints across all methods and no pending copies. At 500 nodes, 1,500 generated broadcasts produced 748,500 intended receiver copies, of which 118,771 arrived (PDR 15.87%); this is not evidence of reliable communication. The 1.8 s simulated run took 2.20 s for index alone and 2.66 s for index + cache, hence neither achieved even the idle-inclusive real-time threshold on this workload. Independent reruns of the final benchmark executable reported 2,900 KiB and 3,292 KiB peak RSS for the indexed methods, respectively (one sample each); these are not maximum memory requirements.

An additional 50-node, one-repeat sweep over speeds 0, 1, 2 m/s, shelf occupancy 0, 0.5, 1 and periods 0.05, 0.2 s (18 workloads) passed the fingerprint check. Single-repeat timing is noisy and is not formal performance evidence. The initial data do not demonstrate a robust speedup from clear-ray certificates over a spatial index. The principal bottleneck for a research contribution is now to improve reuse when links are obstructed or change rapidly, rather than to add more unrelated network features.
