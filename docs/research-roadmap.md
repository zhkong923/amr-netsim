# Research roadmap — agreed project scope (2026-12-13)

## Objective and teacher feedback

The network course project is AMRNetSim: an independently implemented, scenario-specific wireless network simulator for industrial autonomous mobile robots (AMRs), originally motivated by robot swarm communication. It is not a replacement for ns-2/ns-3 or a robot planner. The five points raised by the teacher are the acceptance anchor:

| Teacher's point | Project interpretation | Evidence required |
|---|---|---|
| Focus on a specific application | Industrial warehouse AMRs, single-hop peer communication | Editable warehouse and crossing scenarios; packet traces |
| Moving metallic objects, controllable distances, wireless links | Robots are both wireless endpoints and moving occluders; configurable geometry, motion, traffic and radio parameters | Distance sweep, crossing, static/mobile blockage isolation |
| Account for metal's influence | Effective excess loss on obstructed direct paths; not a measured material penetration coefficient | Literature-supported abstraction, parameter sweep, explicit physical limitations |
| State supported node scale | Measure simulated wireless endpoints, not router count; distinguish completion, realtime, RSS and radio delivery quality | Reproducible workload and bounded capacity experiment; 200-node reference and larger stress tests |
| A distinct contribution versus mature simulators | Independent static/mobile clearance/blocked certificates and witness revalidation on a shared BVH baseline | Same-model numerical correctness, paired runtime/RSS, ablation; limited external reference comparison |

Course priorities as previously discussed: innovation, practical relevance, completeness, and presentation/defense. The original written rubric is not reproduced here; this is a project decision record, not a claim of independently verified grading weights.

## Frozen scope

C++17, continuous 2D waypoint trajectories, circular mobile bodies and static convex polygons/discs, independent static/mobile blockage flags, log-distance plus configurable effective excess loss, frame-start frozen received power, simplified single-channel CSMA/CA, SINR, half duplex, queue, periodic single-hop unicast/broadcast, event traces and local interactive workbench. No complete TCP/IP/Wi-Fi stack, routing, electromagnetic ray tracing, robot control, or new communication optimization algorithm is required.

The core contribution is computation of time-correlated dynamic obstruction, not the log-distance formula or the UI. Compare against the same BVH and collision primitives with no temporal certificates (index); also retain split_cache to isolate witness revalidation. Do not claim worldwide novelty or general superiority to ns-3.

## Milestones and evidence

- v1.0 (implemented, user confirmed Ubuntu workbench): scenario editor, discrete-event network core, six geometry methods, regression tests, replay and reproducible benchmarks. See [technical report](report-v1.0.md). Existing 50–500-node repeated results, 200-node longer sequences and 1000-node single stress run are retained, not rerun merely to produce more data.
- v1.1 A — propagation audit: independent analytic oracle, controlled distance and obstruction cases, loss sweep across receive threshold, raw per-packet results. Explain the basis of attenuation and why synthetic values are not calibrated to actual metal.
- v1.1 B — independent ns-3 reference: identical explicit log-distance parameters, distances strictly greater than 1 m, compare received power against external implementation; apply prescribed excess loss separately as a composition check, not an RF validation or comparison of dissimilar MAC stacks. Record version, commands, numeric residuals and any incompatibility. Mark pending until a real ns-3 executable is run.
- v1.1 C — capacity: explicit workload, system configuration, seeds, deadline and RSS budget; distinguish largest tested successful size from maximum supported size. Retain raw results including failures or timeouts. State PDR, pending copies and runtime/simulated time separately. Do not confuse the teacher's example of 200 routers with 200 mobile endpoints.
- v1.2 — final coursework report and demonstration: consolidate evidence, include limitations and any negative results. Freeze features unless an audit finds a correctness defect.

## Completion gates

A: analytic geometry states and received-power/outcome expectations independently agree with actual C++ packet traces. B: real ns-3 execution and numeric comparison on the shared domain (or explicitly document unavailable external validation, never substitute a mock as evidence). C: report reproducible bounded capacity with baseline correctness, memory and time. Final: course report and defense explain all five teacher points with actual results and known model limits.

Track changes against this record. New features require a reason tied to a teacher point or a failed acceptance gate rather than an arbitrary version increment.

## Recorded milestone status (2026-12-13)

v1.1 A/B/C passed on the author's Ubuntu 24.04 environment, including 18/18 CTest tests, 69 analytic and 67 real ns-3 3.41 comparisons (zero error at exported precision), and seeded bounded capacity to 2000 nodes under 30 s / 256 MiB. The independent development environment passed to 1500 and timed out at 2000. Both raw author CSVs, original development results, and limitations are archived in [v1.1 validation](validation-v1.1.md). v1.2 has a consolidated [technical report draft](report-v1.2.md); submission formatting and presentation/defense materials are not yet finalized. Core feature scope remains frozen.

## Focused v1.2 research extension

The author approved deeper application and mechanism experiments: (G) generation-time local receiver cohorts on unchanged broadcast traces, (H) controlled certificate-capacity intervention with replacement counters, and (I) limited related-model positioning. These address scenario relevance and the observed high-scale speedup decline, without adding a new protocol or changing the default radio/geometry behavior. See [research-v1.2](research-v1.2.md).

Development evidence for G/H is now complete: 54 local paired workload cases, 500-node repeated cache-size intervention and 2000-node single-seed controlled default/full-table comparison. Default cap unchanged. The author's three targeted reproduction commands completed normally: 54 local PDR pairs agree at console precision; all 27 counter summaries match exactly; 2000-node full-table runtime falls from 20.573 to 13.062 s. Console summaries and report updated. Full author CSVs and updated-build CTest output remain to be archived; no additional experiment is required for this gate unless a discrepancy is found.


## Revised development plan (2026-12-18)

The author requested a more substantial scenario-specific network tool and explicitly authorized continued development. Retain the teacher's five original requirements, historical baseline, and scope boundaries. The previous feature freeze applies to the v1.2 reference only; new features are opt-in where feasible.

| Milestone | Scope | Verification gate |
|---|---|---|
| v1.3 | Effective per-object propagation model, distinct region loss coefficients, GUI preset | Independent analytic cases, legacy regression, exact/indexed agreement; document RF limits |
| v1.4 | MAC fidelity (unicast ACK/retry/backoff), neighbor state freshness and traffic | Protocol behavior tests, coherent counters, unchanged broadcast baseline |
| v1.5 | Warehouse peer-state exchange under different motion, layouts and offered loads | Controlled comparisons, application-oriented metrics, disaggregate completion and communication capacity |
| v1.6 | Integrated analysis workbench (diagnostics, paired experiments and scale) | Accurate results from actual simulations, clear interpretation and model assumptions |
| v2.0 | Consolidated final course deliverables | All teacher points demonstrated, acknowledged limitations, reproducible cases |

Prioritize single-hop local robot communication. Multi-hop routing remains conditional on a concrete application requirement. Full TCP/IP, electromagnetic ray tracing, full robot dynamics and industrial-grade prediction remain outside coursework scope. Do not claim that added propagation physics is novel. The principal existing contribution remains the dynamic-obstruction computation mechanism.

v1.3 implementation: [propagation model and validation](propagation-v1.3.md). New cumulative-loss mode is opt-in. Analytic and regression tests passed in the development environment; Ubuntu CMake and actual browser acceptance are pending. The new mode has not inherited the old capacity claims.

v1.4 implementation: [reliable single-hop MAC and neighbor freshness](mac-v1.4.md). The optional ACK/retry mode uses actual reverse control frames and separates application delivery from sender confirmation; broadcast semantics are unchanged. Passive receive-based neighbor expiry and AoI analysis added (no feedback into routing or control). Development: all 23 direct compiled/CTest-equivalent test commands, HTTP workbench integration, Node replay logic and 24 controlled paired MAC runs passed. Ubuntu CMake/browser acceptance pending. New-mode capacity is not inferred from v1.1. Next milestone is v1.5 application experiments with sustained offered loads and realistic local peer communication needs.

v1.5 implementation: [warehouse peer-state study](application-v1.5.md). Implemented a paired sustained-traffic generator, identical generation-time local-demand cohorts and dynamic-neighborhood sampled freshness (unknown peers count against coverage), comparative broadcast/unicast/ACK policies, and a workbench baseline preset. Development acceptance: 144 matched sweep cases plus three single-seed 200-node baseline cases, event/scheduling equality and zero unresolved demanded copies. Low-margin shelf experiment reveals persistent loss despite retries; default broadcast near-peer state exchange remains competitive despite lower global PDR. All 24 direct compiled/CTest-equivalent tests pass. Ubuntu build/browser run not yet verified; v1.6 integrates the actual application metrics and comparisons into the workbench.

v1.6 implementation: [integrated experiment workbench](workbench-v1.6.md). The workload and matched cohort from v1.5 now run from a bounded local asynchronous experiment page with policy/environment/scale comparisons, actual per-receiver and time-sampled freshness results, loss and blockage grouping, and explicit index/cache geometry and runtime comparison. Original editor/replay retained. Development: all 25 direct compiled/CTest-equivalent tests passed, HTTP six-case low-margin experiment and nine-case 12/48/200-node scale experiment passed with full consistency; JS exercised in DOM/Canvas stub against actual saved artifacts. Actual browser rendering verified on 2026-12-21 in genuine Chromium Headless Shell 156.0.8078.129: 6 environment and 9 scale runs via the actual UI, diagnostic selection, CSV download, refresh recovery and crossing replay passed; desktop and narrow-view screenshots inspected. Ubuntu CMake acceptance on the author machine remains pending. Next agreed gate is v2.0 consolidation and final course deliverables, conditional on user-side acceptance.


v2.0 consolidation increment 1: [cross-feature correctness and revised application capacity](consolidation-v2.0.md). All 26 direct CTest-equivalent commands passed; full-trace/streaming cross-check passed for 9 workload configurations. 200-node all-policy paired passes; at 500 nodes, local index timed out and reliable local unicast timed out in both methods under 30 s / 256 MiB. Single seed/repetition, development environment only. No v2.0 release yet; remaining gates listed in the consolidation document.

v2.0 consolidation increment 2: [indexed cumulative material attenuation](material-index-v2.0.md). The new exhaustive candidate traversal avoids scanning disjoint obstacles, preserving original chord arithmetic and sorted sum. All 26 direct CTest-equivalent commands passed; 120 multi-seed/repeat material ablation processes passed with identical logical fingerprints; median chord-test reduction 95.2–96.8%. Witness revalidation has mixed incremental timing benefit; no universal speedup claim. At 200 nodes material broadcast passed, reliable local unicast timed out in both indexed variants under 30 s / 256 MiB. The 500-node binary reliable limit has not been resolved by this material-specific change. Timing and Ubuntu reproduction, RF evidence and final deliverables remain open.

v2.0 consolidation increment 3: [temporal geometry reuse](temporal-index-v2.0.md), opt-in swept mobile BVH and bounded material candidate-set reuse. All 26 direct CTest-equivalent commands passed; 24 small ablation and 4 large development processes matched their paired fingerprints. 200 material reliable local unicast finished in 14.48 s with both optimizations; 500 binary reliable local unicast remains above 30 s. Default intervals stay disabled pending controlled author-machine benchmarking. No release claim.

v2.0 consolidation increment 4: [radio and BVH hot paths](radio-hotspots-v2.0.md). Fresh final executables passed all 26 direct CTest-equivalent commands. All three 500-node binary local-ACK seeds pass the original 30 s / 256 MiB budget with the opt-in combined variant (17.62–20.56 s process time); same-seed no-power references match all logical counters and fingerprints. Raw archive retains 62 attempts including two timeouts. Cumulative material attenuation intentionally bypasses the binary-power memo. These are workload-specific development runs, not a verified general scale limit or calibrated RF model. Release acceptance still includes author-machine reproducibility, evidence/limitations and final deliverables.

v2.0 consolidation increment 5: [external propagation evidence and isolated Wi-Fi controls](external-evidence-v2.0.md). 28 direct CTest-equivalent commands passed; 36 AMR isolated cases/360 copies matched analytic expectations. The optional ns-3.41 Wi-Fi probe has source/API review only (no library in development), so actual ns-3 Wi-Fi execution remains pending. NIST TN 1951 reported industrial far-region slopes contextualize 96 completed 48-node sensitivity runs, not physical calibration. Raw evidence and a concrete matched clear/blocked measurement protocol are archived. No head-to-head ns-3 speedup claim.

### Course scope without site access

Field measurements remain optional future calibration. Report imposed attenuation, published industrial context and simulated sensitivity separately. Use `bash scripts/check_ns3.sh` for a fresh Ubuntu 24.04 reference run. Preserve the commit, log, propagation/audit.csv and wifi/comparison.csv. Record missing probes or disagreement explicitly. A passing run covers composed power and isolated receive decisions only.

Ubuntu 24.04 [run 50797956872](https://github.com/zhkong923/amr-netsim/actions/runs/50797956872) completed the pending ns-3.41 isolated reference. All 28 tests passed, 67 shared powers matched and no delivery differences occurred across 360 copies. See [archived evidence](external-evidence-v2.0.md).

v2.0 final algorithm/capacity consolidation: [controlled study](final-study-v2.0.md), 516 cloud attempts (503 pass and 13 timeout), 216 independent development rerun attempts passed. All completed equal-workload records agree. Full binary profiles completed 500 reliable nodes repeatedly; cumulative material profiles completed 200 reliable nodes repeatedly, with 500 reliable timeouts retained. Multi-node external behavior and final delivery remain open. Original model defaults preserved; recommended large-workload profiles documented.

v2.0 multi-node reference: [contention study](contention-validation-v2.0.md).
160 paired runs with complete 64,000 sink copies, 40,000 initial records
reproduced exactly in the diagnostic follow-up. Strong quantitative
differences in synchronized broadcast and hidden unicast retained and
diagnosed with PHY starts; stagger/visible overload trends align.
This closes the scoped external behavior evidence gate, not full
802.11 equivalence. Workbench archived comparison and replay presets
added; final release/course delivery remains separate.

MAC model sensitivity follow-up: [study design](mac-sensitivity-v2.0.md).
Keep the legacy MAC and previous evidence; add an opt-in DCF-inspired
access variant, explicit attempt-cap controls and warehouse freshness
sensitivity. The geometry innovation and its primary baseline remain frozen.
