# v2.0 increment 5: external propagation evidence and controlled Wi-Fi reference

## What is verified and what is not

| Question | Evidence | Status |
|---|---|---|
| Is common log-distance arithmetic correct? | Previous ns-3 3.41 probe, analytic 29 cases/69 copies | Prior verified shared-domain probe (67 copies); see validation-v1.1.md |
| Are dynamic blockage, recovery and isolated delivery computed correctly? | New AMR control cases against independent analytic expectations | 36 cases / 360 compared receiver copies passed |
| Does real ns-3 Wi-Fi behavior give the same high-margin isolated delivery decisions? | New optional executable, real ns-3 receiver callback | **0 differences in 360 decisions**, Ubuntu 24.04, ns-3.41 |
| How sensitive are conclusions to uncertain industrial parameters? | Published measured slope context + matched 48-node synthetic cases | 96 cases passed; strong variation in local PDR |
| Are per-object metal loss coefficients physically calibrated? | Matched clear/blocked hardware measurements, held-out trials | **Not done** |
| Is AMR faster than ns-3 on a common-fidelity workload? | Same scene, traffic and equivalent model semantics with timing | **Not established** |

The isolated Wi-Fi experiment is not a head-to-head runtime benchmark.
AMR uses simplified deterministic sensitivity/SINR decisions and idealized
CSMA/CA; ns-3 uses actual frame timings, preamble, PHY error models,
contention and retransmissions. Do not compare their execution times as
an algorithmic speedup without aligning these modeling costs.

## Controlled Wi-Fi experiment

Six conditions: clear at 2, 10 and 40 m; out of range at 1000 m;
an imposed 45 dB loss at 10 m; a moving disc that imposes 45 dB
while crossing a 10 m ray. Both broadcast and reliable unicast are
tested with seeds 42,43,44; in each, ten 256-byte offered packets at
200 ms spacing. Only the intended comparison receiver is counted.
The AMR moving blocker is silent. All cases deliberately avoid marginal
signal powers or overlaps so receiver delivery is a meaningful common
property. The crossing interval is determined analytically from the
disc coordinates and supplied to ns-3 independently (not inferred
from AMR output). The strong/weak control decisions, not exact frame
timing, are the declared comparison.

Actual development result: 360 AMR receiver copies passed, including
the crossing pattern 1,1,1,1,0,0,0,1,1,1 for every seed and policy.
For each policy there are 111 received and 69 weak copies over the
six cases and three seeds. The receiver times and powers are archived
in [v2.0-wifi-controls-dev.csv](v2.0-wifi-controls-dev.csv). The external
columns are intentionally empty with status not_run; no simulated
or placeholder ns-3 output was substituted.

The reference uses fixed-rate 802.11a ad hoc Wi-Fi with direct NetDevice
sends, controlled log-distance parameters and the prescribed excess-loss
schedule. See [build/run instructions](../validation/ns3/README.md).
The [Ubuntu 24.04 workflow](https://github.com/zhkong923/amr-netsim/actions/runs/50797956872)
compiled and ran both probes on commit 4ec98f631048f247a54e9bc90f642f130529f93c.
All 28 tests passed. The [power audit](ns3-run-50797956872/propagation/audit.csv)
matched 67 shared-domain copies. The [Wi-Fi comparison](ns3-run-50797956872/wifi/comparison.csv)
matched all 360 decisions across six cases, two delivery modes and three seeds.
Recheck both archived CSVs with
`python3 scripts/audit_external.py docs/ns3-run-50797956872`.
The source artifact ZIP SHA-256 was
`bee0c2c5667cc99faa8ca83865f094aa69cb6d7d41b9bc165394ae133c762901`.
Delays were logged but equality was not required. These isolated cases
cannot establish contention fidelity or validate real metal losses.

## Published industrial channel measurements

NIST Technical Note 1951 (2017), DOI
[10.6028/NIST.TN.1951](https://doi.org/10.6028/NIST.TN.1951),
Tables 4.1 and 4.2 and section 4.2: eight industrial-route summary rows
show second-region path loss exponents from 1.6 to 5.9 and mean delay
spread from 36.1 to 162.1 ns. See the source-labelled
[measurement table](../validation/measurements/nist_tn1951_summary.csv).
The report used a two-region fit. The relative fitted loss for a
distance doubling within the second region is 10 n log10(2), i.e.
4.82–17.76 dB; the AMR default n=2 gives 6.02 dB.
This is a mathematical comparison of slopes, not a comparison of
absolute measured power at the AMR reference distance.
[Derived slope comparison](v2.0-industrial-slope-comparison.csv).

The NIST deployment guide (AMS 300-4, 2018,
[DOI 10.6028/NIST.AMS.300-4](https://doi.org/10.6028/NIST.AMS.300-4))
discusses how multipath, LOS/NLOS conditions and delay spread can limit
link quality beyond received signal magnitude. AMR has no frequency
selectivity, fading, antenna patterns or multipath and therefore cannot
validate these effects. Its fixed and chord loss terms are **effective**
attenuation, not physical metal penetration coefficients. The source
parameters must remain configurable rather than claiming one universal
metal loss constant.

## Sensitivity in the synthetic warehouse

48 nodes, seeds 42–44, identical motion and target cohort per seed,
two policies (broadcast and reliable local unicast). Sixteen profiles:
baseline, the eight distinct NIST far-region slope values used only as
synthetic one-slope stress parameters, four independently varied binary
loss controls, and three cumulative chord-loss profiles. Fixed baseline
reference loss 40 dB is not estimated from NIST; no measured NLOS
intercept is applied. 96 cases passed exact indexed/witness trace
agreement and packet accounting.

| Profile | Broadcast local PDR (%) | Reliable local unicast local PDR (%) |
|---|---:|---:|
| Binary n=2 baseline | 99.86 | 100.00 |
| Binary n=1.6 | 99.86 | 100.00 |
| Binary n=2.8 | 99.81 | 99.49 |
| Binary n=4.3 | 99.47 | 99.11 |
| Binary n=5.8 | 40.49 | 39.91 |
| Binary n=5.9 | 36.97 | 36.42 |
| Binary static excess 40 dB (baseline 20) | 92.22 | 89.92 |
| Binary mobile excess 30 dB (baseline 15) | 99.66 | 98.53 |
| Cumulative fixed loss + 0 dB/m | 99.34 | 98.72 |
| Cumulative fixed loss + 10 dB/m | 99.46 | 99.08 |

These are unweighted means over three independent seeds with the same
6 m generation-time peer definition and local PDR denominator used in
application_study.py. No result maps to a specific measured NIST site.
Increasing losses can decrease both desired received power and competing
energy; local PDR need not be monotonic. The high-exponent drop is not a
prediction for a real facility, but demonstrates why parameter uncertainty
must be reported before selecting a communication policy.
[Raw 96-case CSV](v2.0-industrial-sensitivity-dev.csv).

## Reproduce

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
python3 scripts/industrial_sensitivity.py --out benchmarks/industrial_sensitivity_v20
python3 scripts/validate_ns3_wifi.py --out benchmarks/wifi_controls_v20
```

For the real ns-3 reference, compile the optional program and supply the
probe per the ns-3 README. For site-specific measurements, follow
[the measurement protocol](../validation/measurements/README.md) and
retain losses in the denominator. No raw measurement data from the
target warehouse is currently available; no calibrated metal coefficient
or external runtime-speedup claim is made here.
