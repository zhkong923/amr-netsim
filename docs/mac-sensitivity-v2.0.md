# MAC model sensitivity and application robustness

## Design, frozen before the full external run

The default legacy MAC remains unchanged. The experimental `set dcf_idle_access 1`
adds conditional zero-backoff access when a newly queued packet finds the
medium idle, continued DIFS observation, random backoff if the medium becomes
busy, and a post-backoff after logical frame completion (including final
failure) even with an empty queue. Arrivals during post-backoff inherit its
remaining countdown. A station's own transmission is treated as local busy
time. The global slot grid, same-time batch snapshot, ACK timeout, receive
threshold/minimum-SINR model and geometry remain in place. Post-backoff slot
counters include empty-queue work in this mode. It is a DCF-inspired variant,
not a standards-compliant MAC; EIFS, NAV, exact PHY preamble/coding and capture
are not implemented.

Basis: [ns-3 Wi-Fi channel access design](https://www.nsnam.org/docs/models/html/wifi-design.html).
Independent inspection of [ns-3.41 remote station manager](https://github.com/nsnam/ns-3-dev-git/blob/ns-3.41/src/wifi/model/wifi-remote-station-manager.cc)
shows MaxSsrc defaults to 7 and NeedRetransmission compares the failure counter
strictly below that cap. The original AMR setting of retry_limit=3 permits
4 attempts, not 7. This is a confound in the earlier native-reference study,
not a reason to discard its data. Set explicit MaxSsrc=4 or 7 and AMR
retry_limit=3 or 6 (no RTS/CTS, short MPDU); keep the native reference as
a separate baseline. These are matched configured caps, not a claim that
all retry or queue semantics match.

## Workloads

- Re-run the previous 160 native baseline cases, then 160 DCF-variant cases
  at matched 4 attempts (broadcast unaffected by cap).
- At hidden synchronized, hidden offset50, hidden heavy and visible heavy
  reliable-traffic conditions: compare legacy and DCF variant with explicit
  4 and 7 caps (legacy 4, legacy 7, DCF 7: 120 further paired cases). Ten seeds
  per case. No parameters chosen by optimization against reference PDR.
- Existing moving 12-node aisle scenario: 4 and 20 Hz updates, synchronized
  vs fixed distributed generation phases, legacy vs DCF, same 10 MAC seeds.
  80 simulations, each verifies index/witness trace and schedule equality.
  Fixed 300 ms freshness deadline and timeout are illustrative, not measured
  robot safety requirements. Warm-up/drain intervals remain in both
  denominators. Compare whole-scene PDR, pair-time freshness, conditional AoI,
  and geometry checks. No ns-3 warehouse ground truth is implied.

Primary comparisons: paired mean delivery and timely (5 ms) fractions,
conditional per-seed mean P95 delay, first-start coincidence; warehouse
PDR and fresh pair-time fraction. Missing conditional delay is undefined,
not zero. Clock phases are deliberately controlled, not randomized per seed.
Expect synchronized broadcast behavior to change; investigate whether
retry cap explains part of hidden reliable divergence; do not require all
conditions to match. The default algorithm performance evidence remains
valid for the original MAC, and the new variant must independently preserve
the exact model's outputs.

Run all with `bash scripts/check_ns3.sh evidence` on Ubuntu 24.04 with
ns-3.41. New outputs: `evidence/mac_model/comparison.csv`,
`warehouse.csv`, individual traces and packet decisions.
