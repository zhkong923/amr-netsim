# v0.6: Independent blockage certificates and witness reuse

v0.5's joint certificate only cached links for which **both** static and moving obstacle groups were clear. In a dense metal-shelf warehouse, many rays were blocked, and even a clear group was repeatedly recomputed whenever the other group was blocked. The v0.5 strong baseline beat its cached version at 100–500 nodes; Ubuntu reproduction also showed the pure indexed method winning at every tested size.

## Independent states

A link has two Boolean flags, static and mobile blockage. Each group now owns its own timestamp, validity horizon, and witness identifier (none means clear). Invalid or expired groups are queried separately. Clear-state certificates use the same BVH lower-bound clearance as v0.5. Static clear states use the endpoint speed bound; mobile clear states use endpoint speed plus the maximum robot speed. The old geometry predicate, numerical margin and radio/MAC implementation remain unchanged.

## Blocked-state certificates

For a disc that intersects a ray, let d be the minimum center-to-segment distance and r its radius. The penetration depth is max(0,r-d). It lower-bounds displacement needed to remove the intersection. A translating mobile disc uses **its own** speed bound plus the endpoint speed, not the global maximum speed.

For a convex polygon that intersects a ray, clip the segment to the polygon's interior half-planes. If the clipped interval has positive length, take its midpoint. The minimum inward distance to the edge supporting lines is a lower bound on the distance from that point to the exterior. We divide by L1 edge length rather than L2 for a conservative bound and subtract a numerical scale guard. The midpoint is a fixed convex combination of the endpoints, so moves by no more than the maximum endpoint speed times elapsed time. If it stays inside, the ray remains blocked.

For either group the validity horizon is half of max(0,depth-margin)/relative speed. A grazing hit with zero depth must be recomputed when there is relative motion. A zero relative-speed bound allows an infinite certificate, since the segment and witness are stationary. Certificates are used only in their forward interval; out-of-order timestamps always require a fresh check when outside it. The numeric guarantee is relative to the chosen geometry and ordinary floating-point precision, not RF propagation or strict interval arithmetic.

## Witness revalidation

The full witness-cache method adds a second shortcut: when a blocked certificate expires, recheck the previously identified blocker directly using exactly the original narrow-phase predicate. If it still blocks, the Boolean group state is known, and a new certificate is issued. If not, run the full BVH query; another obstacle may still block the ray. No negative result from a single witness is treated as proof of clearance.

The mobile BVH is refitted lazily only when a mobile traversal is required. Static and mobile cache hits, or successful witness checks, can bypass that group traversal altogether. Received power is always recomputed from the current link distance and blockage flags.

## Cache implementation and controls

Unordered endpoint pairs use triangular integer keys. Up to 1,048,576 entries are allocated; above that capacity, direct-mapped replacement discards the old entry when keys collide. Collisions cannot reuse another link's certificate. This bounds cache allocations (about 56 MiB for the maximum table on the tested 64-bit ABI), but the dense table's cost may exceed that of the old sparse map for low traffic. Overall simulator memory is not bounded by this table.

| Method | Index | Joint clear cache | Independent blocked/clear certificates | Expired witness revalidation |
|---|---|---|---|---|
| exact | No | No | No | No |
| cache | No | Yes | No | No |
| index | Yes | No | No | No |
| index_cache | Yes | Yes | No | No |
| split_cache | Yes | No | Yes | No |
| witness_cache | Yes | No | Yes | Yes |

The two v0.6 methods share the same cache representation and exact narrow-phase predicates as one another; their comparison isolates witness revalidation. The comparison to index_cache changes both certificate coverage and storage layout, so it does not independently isolate the storage effect. The strongest reference for the complete method remains index, not the unindexed reference.

Counters: cache_hits counts queries where both group certificates were valid (for v0.5, joint clear hits); static_hits/mobile_hits count individual group hits, blocked_hits counts individual *blocked* group hits, witness_tests/witness_hits count attempted/successful expired-witness checks. Their sum need not equal queries. Obstacle checks count candidate or witness predicate evaluations, including certificate computation overhead where needed. Peak RSS is entire process memory.

## Verification

The spatial test directly compares all six methods against unindexed exact for randomized mixed obstacles, both chronological and backward query order, and complete delivery traces in the crossing and warehouse scenarios. Additional cases test independent static/mobile blockage transitions, grazing and endpoint-inside cases, repeated successful witnesses, and handoff to another blocker after an old witness fails. The benchmark runner compares ordered fingerprints and rejects unresolved receiver copies. Fingerprints are probabilistic evidence; direct trace checks on smaller cases remain necessary.

## Reproduction

See README for full and indexed-only sweeps. Use multiple seeds, additional traffic rounds, and sensitivity to mobility/obstacle density. Short idle-inclusive runs cannot establish sustained real-time operation. The simulator's RF losses remain synthetic; no global academic novelty or ns-3 superiority is claimed.

## Initial results

AMD EPYC 9V74, GCC 14.2, C++17 -O3 -DNDEBUG, seed 42, speed 1 m/s, shelf occupancy 0.5, period 0.1 s, three broadcasts per node. Each timing is the median of three independent runs. All matching fingerprints and pending-copy checks passed. The same narrow-phase obstacle predicate is used in every indexed method; the new cache computes extra penetration depth only for blocked results.

| Nodes | Index (ms) | Index + old cache (ms) | Split (ms) | Witness (ms) | Witness vs index |
|---:|---:|---:|---:|---:|---:|
| 50 | 15.00 | 16.07 | 12.12 | 10.93 | 1.37x |
| 100 | 68.90 | 74.31 | 56.56 | 49.72 | 1.39x |
| 200 | 312.06 | 368.56 | 270.81 | 224.14 | 1.39x |
| 500 | 2228.73 | 2723.31 | 1916.69 | 1437.38 | 1.55x |

At 500 nodes, the witness method has 587,048 blocked-group certificate hits, 429,930 successful witness checks out of 454,158 attempts (94.67%), and 13,716,100 BVH box tests vs 43,679,767 for index alone (68.60% fewer). The 1.8 s run processes all 748,500 intended copies with identical fingerprints; PDR remains 15.87% in all methods. The median process peak RSS rises from 2,912 KiB to 9,744 KiB, so the speedup has a memory cost. The simulated/wall-time ratio is about 1.25 for witness, including the drain/idle interval.

A second sweep uses 50 nodes, 3 seeds (42, 43, 44), 3 speeds (0, 1, 2 m/s), 3 shelf occupancies (0, 0.5, 1), 2 periods (0.05, 0.2 s), and 3 repetitions per method: 54 workloads and 648 runs. All fingerprints matched and pending copies were zero. Witness was faster than index on all 54 measured medians: median speedup 1.37x, range 1.04–2.18x. Witness was faster than split on 43 of 54 measured medians, median 1.08x; this demonstrates that witness revalidation is not universally beneficial. The median witness speedup vs index drops from 1.90x at 0 m/s to 1.33x at 1 m/s and 1.21x at 2 m/s. Low gains (e.g. 1.04x) should not be treated as statistically conclusive given timing variability.

Data: [raw scale runs](v0.6-scaling.csv), [all 54 sensitivity workload medians](v0.6-sensitivity.csv). These initial experiments establish feasibility on a synthetic workload, not universal performance or prior-art novelty. Sustained high traffic, more varied robot motion, memory-constrained workloads and external RF model validation remain untested.
