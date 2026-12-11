# AMRNetSim design and validation

## 1. Scope

Industrial warehouse robots with wireless peer communication; no robot dynamics or task-planning requirement. The initial v0.1 world used immutable linear trajectories and circles at the same antenna height. From v0.4, fixed obstacles also support strictly convex polygons, and continuous waypoint paths can change speed and direction; see the scene model. Coordinates use metres and simulation time uses seconds. Synthetic trajectories may overlap or leave the map: they are stress inputs, not a faithful warehouse-motion generator.

A communication link's direct ray is the closed segment between antenna positions. A robot other than its two endpoints or a static obstacle obstructs it if its disc touches that segment (with a conservative numerical margin of 1e-9 m). Static and mobile blockage flags are tracked separately. No-blockage does not imply reception, nor does blockage imply loss of all RF paths.

## 2. Conservative reuse

At time t, let g_s and g_m be the minimum clearance from the segment to static and mobile obstacle discs respectively. A missing obstacle group gives infinite clearance. Let v_e be the maximum speed of the two endpoints and v_m the maximum speed of all robots. Because a point on the segment is a convex combination of its endpoints, the segment's Hausdorff displacement over duration dt is bounded above by v_e * dt. Moving discs additionally translate by at most v_m * dt. Triangle inequality therefore bounds the maximum decrease in clearance by v_e * dt for static obstacles and (v_e + v_m) * dt for mobile obstacles.

For a wholly clear state, a conservative interval is half the minimum of (g_s - margin)/v_e and (g_m - margin)/(v_e + v_m), with an infinite horizon for an empty group or zero relative speed. Only query times inside the stored interval reuse the result. Blocked states are deliberately not cached. The world is immutable; future support for motion changes must invalidate affected certificates or enforce a valid speed bound across those changes. Distance-dependent loss is never cached. This guarantee is relative to the chosen geometric model and ordinary numeric precision, not to electromagnetic propagation.

## 3. Propagation abstraction

The current LossModel uses reference loss at 1 m + 10*n*log10(max(d,1)) and configurable excess loss for each blockage flag. Example defaults (40 dB reference, 20 dB static, 15 dB mobile) are synthetic, **not measured metal properties**. It does not represent material-specific reflection, diffraction, multipath, or antenna patterns.

## 4. Verification

Unit test: static endpoints + a moving third blocker; moving endpoints + a static obstacle; tangency; degenerate segment; reversed endpoint order; out-of-order query; empty obstacle world; loss-model arithmetic; invalid link.

Initial local C++17 -O2 geometry smoke benchmark, seed 42, 60 samples, 50 x 50 m initial placement, 1 m/s motion, 12 m candidate query filter, two static discs, 0.4 m robot radius:

| Robots | Queries | Exact checks | Cached checks | Mismatches |
|---:|---:|---:|---:|---:|
| 50 | 11100 | 514886 | 227536 | 0 |
| 100 | 43732 | 3868030 | 2133030 | 0 |
| 200 | 173153 | 27592941 | 19495541 | 0 |

These are one synthetic run, not network throughput or a demonstration of real-time simulation. The baseline has no spatial index. Running-time measurements from the CLI are environment-dependent. v0.5 implements a stronger baseline sharing spatial indexing and candidate selection with the cached method; see [indexed geometry and experiments](spatial-v0.5.md).

## 5. Milestones

1. Geometry MVP (complete in v0.1): reference implementation, conservative reuse, deterministic tests, microbenchmark.
2. Packet-level MVP (v0.2): discrete-event scheduling, configurable traffic, threshold-based reception and queues. See [event model](network-v0.2.md). v0.3 (implemented): simplified single-channel contention, interference and half-duplex, see [MAC model](mac-v0.3.md); not IEEE 802.11 compliant. Maintain independent propagation library.
3. Configurable industrial geometry (v0.4 completed): convex polygons, piecewise-linear paths, scene loader and replay traces. See [scene model](scenario-v0.4.md).
4. Strong geometry baseline (v0.5): common BVH, full-delivery regression, isolated benchmark runner and synthetic aisle-trajectory sweeps.
5. Independent blocked/clear group certificates and witness revalidation (v0.6); see [method](cache-v0.6.md).
6. Offline interactive replay (v0.7): see [replay](replay-v0.7.md).
7. Local scenario workbench (v1.0): see [guide](workbench-v1.0.md).
8. System evaluation (initial multi-seed and longer workloads complete; RF validation remains out of scope): PDR, throughput, latency, memory and runtime versus node count, offered traffic and obstacle density; scenario visualization and formal repeated-seed experiments. Define supported scale using explicit runtime/memory limits and traffic conditions. Optional comparison against ns-3 and small RF measurements to assess physical-model validity.

Core experiment: identical environment and packet configuration, only geometry evaluation method changes. No claim of novelty or speedup beyond measured conditions.
