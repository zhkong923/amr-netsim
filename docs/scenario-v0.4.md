# v0.4 — Industrial scenes and replay traces

## Geometry and movement

The model is still 2D at a common antenna height. A radio robot is a disc and can obscure other robots' direct paths. Static obstacles can now be discs or strictly convex, filled polygons; rectangles are shorthand. A polygon is validated by testing every nonadjacent vertex against each directed edge, rejecting collinear/duplicate vertices, concavity and self-intersection. Clockwise input is normalized to counterclockwise. Segment-to-polygon clearance is zero for crossing, touching or containment, otherwise the minimum segment-edge separation. Polygon checks and disc checks use the same numerical margin as v0.1. Static and mobile blockage remain independent binary flags (one excess loss per category, not one per object).

A robot may follow a constant velocity (legacy C++ API) or a continuous waypoint path (new scene API), not both. The path starts at the initial point at t=0, linearly interpolates to each strictly increasing absolute waypoint time, and holds the last position thereafter. Repeating positions at different times creates a stop; direction and speed may change at waypoints. These are kinematic paths, not a dynamics model: acceleration is not continuous; robot/obstacle collision detection or planning is not performed.

### Conservative validity under turns and speed changes

Let V_i be the maximum speed of robot i over **all** its legs (or its constant speed), and V_max the global maximum. Even across a future waypoint, each trajectory is Lipschitz continuous: position displacement over an interval dt is at most V_i * dt. The segment of the two endpoints moves by at most max(V_a,V_b)*dt in Hausdorff distance. Clearance to a static polygon or disc can decrease by at most that bound; clearance to a third robot disc can decrease by at most (max(V_a,V_b)+V_max)*dt. Therefore the existing half-clearance horizon remains conservative when these global speed bounds replace current velocities. A currently stationary robot that moves later does not earn an infinite validity interval. This may be more conservative than a certificate using known upcoming waypoint times. World geometry and paths are assumed unchanged during an evaluator's lifetime. Only wholly clear states are cached.

Unit tests cover crossing, containment, tangency, corner clearance, degenerate segments, invalid polygons, invalid waypoint ordering, stop-to-motion with third robot blockage, and moving endpoints approaching a static shelf. Both evaluators are compared across turns and stops. No claim is made about arbitrary concave polygons, 3D reflection or real metal propagation.

## Scene syntax (.amr)

Whitespace-separated tokens, one directive per line. Blank lines and text after '#' are ignored. Coordinates/lengths are metres, times seconds unless explicitly tagged ns, bitrates bit/s, powers dBm, losses and thresholds dB. Integer fields are nonnegative decimal integers. Robot IDs must be contiguous from 0 and defined before their waypoints.

| Directive | Example | Meaning |
|---|---|---|
| map W H | map 30 20 | Bounds [0,W] x [0,H], used for validation/replay |
| duration T | duration 6.5 | Inclusive run horizon; include drain time |
| sample DT | sample 0.1 | Position export sampling interval |
| robot ID R X Y | robot 0 0.4 3 2 | Initial center and disc radius |
| waypoint ID T X Y | waypoint 0 2.5 5 2 | Absolute time and new position |
| disc X Y R | disc 28.5 10 0.7 | Static circular obstacle |
| rect XMIN YMIN XMAX YMAX | rect 4 4 12 6 | Closed rectangular obstacle |
| polygon N X1 Y1 ... XN YN | polygon 3 12 1 14 1 13 2 | Strictly convex footprint in boundary order |
| set KEY VALUE | set seed 42 | Override MAC/radio defaults (no duplicate keys) |
| traffic SRC DST FIRST PERIOD COUNT BYTES | traffic 0 broadcast 0 0.1 60 256 | Periodic application payload; DST is ID or broadcast |

Required: map, duration, sample, at least two robots, and at least one traffic directive. Multiple traffic directives may share a sender. All generation times must be strictly before the duration; pending copies at the horizon are reported, and the CLI returns nonzero. Robot centers and waypoint positions must lie within map bounds; static obstacles must lie within bounds. Robot radii may extend across the map boundary; the map is not a physical wall. Unknown entries, invalid numeric values, duplicate keys and invalid shapes are rejected. Radio config is validated by the MAC constructor.

Supported set keys: seed, slot_ns, difs_slots, cw, cca_dbm, noise_dbm, sinr_threshold_db, bitrate_bps, overhead_bytes, tx_dbm, sensitivity_dbm, waiting_capacity, reference_db, exponent, static_loss_db, mobile_loss_db. Defaults are those of v0.3. Scene timing is converted to integer nanoseconds for packet events; waypoint time remains a double in seconds.

## CLI and replay

```bash
./build/amr_scenario scenarios/crossing.amr
./build/amr_scenario scenarios/warehouse.amr traces/warehouse
```

Run both exact and cached methods with the same inputs, compare every resolved receiver outcome, reception timestamps and transmit start, blockage, power, minimum SINR and MAC scheduling counters. The CLI caps potential receiver copies at 2 million and exported position rows at 5 million to constrain memory/output; this is a CLI safety cap, not an engine limit. The optional output directory must be new or empty. The exported trace uses the cached run and summary records both methods.

| File | Contents |
|---|---|
| manifest.csv | map dimensions, run duration, position sample interval, seed, node count |
| robots.csv | robot ID and radius |
| trajectories.csv | each initial point and exact waypoint time/position |
| obstacles.csv | geometry type, unique obstacle ID, vertex index, position, radius for discs |
| positions.csv | regular position samples at integer-ns timestamps, including final horizon |
| deliveries.csv | packet ID, source, destination, receiver, payload, generation/transmission/completion timestamps, outcome, received power, minimum SINR, static/mobile blockage |
| summary.csv | per-method packet, receiver, MAC and geometry counters, wall time |

A broadcast has multiple receiver records with the same packet ID and start time. Queue drops have blank RF/start fields and pending copies have no resolved record. The geometry flags are those sampled at frame start; the SINR is the minimum over the frame. These are per-intended-receiver events, not a continuous network adjacency graph or a record of every interference signal. Render directed links by source/receiver and transmission time; interpolate exact waypoint trajectories rather than extrapolating sparse samples.

## Demonstrations and checks

- crossing.amr: three robots, a stationary pause followed by motion across a link and a turn. One rectangular shelf outside the ray, 41 unicasts; 37 received, 4 weak.
- warehouse.amr: a 30 x 20 m illustrative warehouse, 12 robots on four parallel lanes, 6 rectangular shelf banks, 1 angled convex footprint and 1 disc, 720 broadcasts (60 per robot, synchronized 10 Hz arrivals), 7920 intended receiver copies, 6.5 s run horizon. Paths deliberately stay in clear aisle centers; this is a hand-designed test scene, not a measured facility.

Initial GCC -O2 results:

| Scene | Copies | Received | Weak | SINR fail | Half duplex | Pending | Exact checks | Cached checks | Mismatches |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| crossing | 41 | 37 | 4 | 0 | 0 | 0 | 164 | 50 | 0 |
| warehouse | 7920 | 4390 | 468 | 2590 | 472 | 0 | 114942 | 86556 | 0 |

Warehouse PDR 55.43%, mean successful delivery delay 2.157 ms, 24396 executed events, peak four concurrent frames. The synchronized traffic intentionally exercises contention; it is not a prediction of real warehouse performance. Geometry checks decrease by 24.70% relative to the unindexed exact baseline. Different C++ library random mappings can change particular counts, but exact/cached within a run must agree. The trace integration test checks the replay schema and counters, timestamp ordering, and non-overwrite behavior. No RF calibration or strong spatial-index comparison yet.
