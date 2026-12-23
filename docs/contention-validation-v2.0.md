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

## Actual external results

Both [initial run 51294604372](https://github.com/zhkong923/amr-netsim/actions/runs/51294604372)
and [follow-up 51295239744](https://github.com/zhkong923/amr-netsim/actions/runs/51295239744)
succeeded on Ubuntu 24.04 with ns-3.41, 30/30 regression tests, 67
propagation comparisons and 360 isolated Wi-Fi decisions still matching.
The follow-up has 160 paired cases and 64,000 offered sink records. Its
first 100 cases reproduce **all 40,000 initial per-packet rows exactly**.
The archived raw data (gzip CSV by case/policy), original and final
metrics, actual PHY start traces, artifact hashes and recomputable
summary are at [contention-run-51295239744](contention-run-51295239744/).
Use `python3 scripts/audit_contention.py docs/contention-run-51295239744 --out /tmp/summary.csv`
to check the full cohort and recompute the summary. A successful audit
means complete, internally consistent evidence; it does not imply
cross-model agreement.

Mean PDR and timely fraction (≤5ms, percent of offered copies), ten
seeds, rounded to two decimal places. No-delay cases omitted from latency
statistics, no loss excluded from delivery denominators.

| Condition | Policy | AMR PDR | ns-3 PDR | AMR timely | ns-3 timely |
|---|---|---:|---:|---:|---:|
| Visible sync | Broadcast | 94.15 | 0.00 | 94.15 | 0.00 |
| Visible sync | Reliable unicast | 100.00 | 100.00 | 100.00 | 100.00 |
| Hidden sync | Broadcast | 0.00 | 0.00 | 0.00 | 0.00 |
| Hidden sync | Reliable unicast | 49.88 | 100.00 | 49.88 | 99.20 |
| Hidden stagger 2.5 ms | Broadcast | 100.00 | 100.00 | 100.00 | 100.00 |
| Hidden stagger 2.5 ms | Reliable unicast | 100.00 | 100.00 | 100.00 | 100.00 |
| Visible heavy | Broadcast | 88.65 | 88.15 | 5.40 | 4.85 |
| Visible heavy | Reliable unicast | 99.98 | 100.00 | 3.75 | 3.18 |
| Hidden heavy | Broadcast | 0.20 | 14.90 | 0.20 | 14.90 |
| Hidden heavy | Reliable unicast | 36.10 | 96.75 | 0.18 | 3.93 |
| Visible offset 50 us | Broadcast | 95.45 | 100.00 | 95.45 | 100.00 |
| Visible offset 50 us | Reliable unicast | 100.00 | 100.00 | 100.00 | 100.00 |
| Hidden offset 50 us | Broadcast | 0.00 | 37.55 | 0.00 | 37.55 |
| Hidden offset 50 us | Reliable unicast | 48.10 | 100.00 | 48.10 | 99.78 |
| Visible stagger 2.5 ms | Broadcast | 100.00 | 100.00 | 100.00 | 100.00 |
| Visible stagger 2.5 ms | Reliable unicast | 100.00 | 100.00 | 100.00 | 100.00 |

### Interpretation

* **Timing disparity is real.** In all ten exactly synchronous visible
  broadcast seeds, ns-3's two first PHY transmission start timestamps
  are identical. In AMR they differ in every seed. ns-3's documented
  DCF permits access without a fresh random backoff if the medium is
  idle and the backoff timer is zero; AMR samples a backoff when arming
  a packet. This is a plausible mechanism consistent with traces,
  not proof of every downstream collision. Consult ns-3
  [Wi-Fi design documentation](https://www.nsnam.org/docs/models/html/wifi-design.html)
  (channel access section). At 50 us phase offset, visible ns-3
  broadcast becomes 100%, AMR 95.45%. Hidden broadcast remains
  more challenging; the ns-3 37.55% vs AMR 0% difference remains.
* **Retry and collision modeling differ.** Hidden synchronous and heavily
  loaded reliable unicast have much higher external PDR than AMR.
  Different native retry/EIFS/backoff, frame duration, capture and
  error modeling can contribute; these experiments do not isolate
  each cause or prove AMR has a universally pessimistic bias.
* **Common application trends.** Staggering by half a light-load period
  recovers all packets in both simulators. Visible heavy reliable
  unicast has near-total eventual delivery but 3.75% / 3.18% timely
  delivery; conditional mean seed P95s are 113.81 / 131.32 ms.
  Broadcast in visible heavy load also has very low timely fractions.
  PDR alone is inadequate for robot state exchange.
* The predeclared hidden-vs-visible synchronous broadcast PDR trend
  does **not** discriminate in ns-3 (both zero); the follow-up shows
  the inter-sender blockage effect at nonzero 50 us phase. Report the
  failed expectation explicitly. No changes were made to the core
  AMR MAC or previous algorithm experiments based on this comparison.
  The intended use is controlled comparative studies of geometry and
  traffic with transparent assumptions, not calibrated Wi-Fi prediction.

The workbench exposes the archived comparison, both CSVs and replay
presets for each broadcast condition. The replay uses seed 42 and
AMR-only execution; it does not perform another ns-3 run.
