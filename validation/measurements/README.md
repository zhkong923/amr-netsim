# Industrial measurement evidence and remaining calibration

`nist_tn1951_summary.csv` contains eight industrial-route summary rows from
NIST Technical Note 1951 (2017), Tables 4.1 and 4.2, and the breakpoint
distances in section 4.2. DOI: https://doi.org/10.6028/NIST.TN.1951.
The frequencies follow the rounded labels in the tables (2.2 and 5.4 GHz).
The slopes refer to the second segment of fitted curves. The measured
mean delay spreads are context, not simulator inputs. The outdoor
reference site in the report is deliberately excluded from this
industrial-only table.

The reported far-region exponent is not a metal penetration coefficient.
Neither the fitted intercept nor the measured delay spread is equivalent
to per-object attenuation in AMR. In particular, fitting an NLOS
site-wide distance exponent and adding generic metal losses can count
the same attenuation twice. The sensitivity script varies coefficients
within the synthetic warehouse model separately, without claiming to
reproduce NIST's sites or measurement routes.

## Practical site-specific calibration protocol

Record a real test only if the same radio hardware, antenna position and
orientation, RF frequency/channel, firmware/rate, nominal transmit
power and environment are controlled. Use a stationary endpoint pair
and the same geometry for blocked and clear trials. Repeat with several
distances, a static shelf, a stationary robot body and a moving body.
Record actual geometry and blockage times, not only successful RSSI.
Randomize trial order and repeat sessions; do not treat many packets from
one fixed setup as independent environments.

Suggested raw row schema (one attempted packet, including loss):

```text
trial_id,geometry_id,sequence,elapsed_ms,frequency_mhz,tx_dbm,distance_m,obstacle_id,obstacle_state,chord_m,received,rssi_dbm
```

Keep any device-reported RSSI for received packets, leave RSSI missing
for losses, and retain the attempted-packet denominator. RSSI may be
device-specific and censored by the receiver threshold; do not impute
a received power for loss events or infer a penetration coefficient
from measurements dominated by reflection. Measure clear-distance
baseline first, then use matched blocked-minus-clear received-power
differences as **effective excess loss**, with session-to-session
variation. A fixed+per-metre fit needs multiple controlled lengths;
otherwise report only fixed effective loss. A held-out geometry/trial
set is needed to assess prediction error and outage timing.

AMR does not represent polarization, antenna height/pattern, reflections,
diffraction, frequency selectivity, delay spread, stochastic fading or
multipath. Its 2D disc/polygon chord length is an effective modelling
proxy, not the literal thickness of a metal wall. Numerical model
verification and published propagation context do not establish physical
calibration for an actual warehouse.
