# Multi-node Wi-Fi behavior reference

Predeclared design (before the external execution). This is a comparison
of receiver-level network behavior, not an equality test for collision
times or a speed benchmark.

Two sources at (2,2) and (12,2) m send 200 256-byte packets each to a
common sink at (7,10) m (in broadcast mode only this sink enters the
comparison denominator). Both desired path gains are identical:
20 dBm transmit, 40 dB reference loss at 1 m, exponent 2, desired
power about -39.49 dBm. In AMR a small rectangular obstacle intersects
only the source-to-source path and adds 65 dB loss; in ns-3 it is an
independent symmetric matrix loss instead. No physical calibration is
implied. Both models run at nominal 6 Mbps, without IP/ARP traffic.
The ns-3 reference is real fixed-rate 802.11a ad hoc Wi-Fi with RTS/CTS
disabled. AMR uses simplified slotted CSMA/CA and deterministic SINR,
its own frame time, and retry limit. Native ns-3 PHY, queue buffering,
preamble detection, contention and retry rules are retained; do not
treat these as equal MAC models.

Five conditions, both policies (broadcast and reliable unicast),
seeds 42–51, 400 offered sink copies per run, total 100 paired runs:

| Condition | Blockage | Generation period | Offset |
|---|---|---:|---:|
| visible_sync | none | 5 ms | 0 |
| hidden_sync | between senders only | 5 ms | 0 |
| hidden_stagger | between senders only | 5 ms | 2.5 ms |
| visible_heavy | none | 0.5 ms | 0 |
| hidden_heavy | between senders only | 0.5 ms | 0 |

The high-load profile offers 8.192 Mbps payload, exceeding the nominal
6 Mbps channel before overhead. All generation times and source/sequence
IDs match exactly, initial time 1 s, horizon 4 s. The drain interval
lets completed late copies contribute to PDR. Report sink PDR (unique
delivered / offered), fraction delivered within 5 ms (all offered in
denominator), and conditional mean and P95 delay. Report losses even
when no delay is observable. AMR must resolve every intended copy and
indexed/witness traces must agree; external records must cover the entire
offered cohort. No threshold is tuned after inspecting external data.

Expected qualitative checks: staggering hidden senders at light load
should alleviate overlap, inter-sender obstruction should harm
synchronous broadcast reception, and heavy visible load should hurt
timely delivery. Unicast ACK/retry can recover some collisions but may
increase delay. These are questions to evaluate for each simulator;
differences, including divergent effects or PDR, are evidence about
model limitations and are retained, not hidden by a pass threshold.
Ten independent seeds in each simulator are descriptive repeats, not
identical random sequences.

Reproduce on Ubuntu 24.04 with ns-3.41 installed:
`bash scripts/check_ns3.sh`. The script includes the previous analytic
and isolated checks. For a standalone AMR smoke run without ns-3,
`python3 scripts/validate_ns3_contention.py --seeds 42 --out benchmarks/contention_smoke`;
external fields are blank and marked not_run.

## Follow-up diagnostics (after first external run)

The initial run completed all 100 pairs. It revealed a sharp divergence
for idle, exactly synchronous, visible broadcast: AMR averaged 94.15%
delivery, ns-3 zero. Hidden synchronous unicast also diverged markedly
(49.88% vs 100%). Preserve that result. To investigate phase sensitivity
without changing MAC defaults or selecting only favorable cases, extend
the matrix with three labeled diagnostic conditions: visible and hidden
50 us offsets, plus visible 2.5 ms offset. Repeat the original five
conditions with unchanged offered workload and seeds. Capture actual first
PHY transmission times in ns-3 and first data starts in AMR; check the
source timestamps rather than inferring starts from offered packet times.
This follow-up is post-hoc, not a pre-registered confirmation. No runtime
speedup or absolute quantitative equivalence is inferred.
