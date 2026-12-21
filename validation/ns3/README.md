# Optional external ns-3 checks (Ubuntu 24.04, ns-3 3.41)

The AMRNetSim core does not depend on ns-3. The existing shared-domain
log-distance probe and the isolated Wi-Fi behavior probe are external
validation programs, not alternative implementations of AMR's full model.

## Build

```bash
sudo apt install libns3-dev libgsl-dev pkg-config
pkg-config --modversion ns3-wifi
mkdir -p build
c++ -std=c++20 -O2 validation/ns3/wifi_probe.cc \
    $(pkg-config --cflags --libs ns3-wifi ns3-mobility ns3-propagation ns3-network ns3-core) \
    -o build/ns3_wifi_probe
```

After a normal AMR CMake build:

```bash
python3 scripts/validate_ns3_wifi.py --ns3-probe build/ns3_wifi_probe \
    --out benchmarks/ns3_wifi_v20
```

This invokes a fresh ns-3 process for each of 36 combinations, including
broadcast/unicast, three seeds, and six isolated-link conditions. Each
offers ten 256-byte packets with 200 ms spacing. The output records
receiver delivery per sequence, duplicate counts and actual delay on both
sides; any delivery discrepancy is retained in comparison.csv before
the command exits nonzero. The runner does not require equal delays.
Without `--ns3-probe` it runs and audits AMR alone, explicitly reporting
`not_run` in the ns-3 status column. That mode is used in CTest so no
external dependency is needed.

The reference uses fixed-rate 802.11a ad-hoc Wi-Fi and direct NetDevice
sends, not UDP/IP traffic. It explicitly selects nominal log-distance
parameters (40 dB reference loss, exponent 2, 20 dBm TX, -70 dBm receiver
threshold), rather than relying on ns-3 defaults. This is a controlled
common abstraction, not a calibrated 5 GHz link. Excess loss is imposed
on the independent ns-3 propagation model; in the crossing case it is
scheduled over the analytically known interval. No AMR geometry output
is provided to ns-3. This comparison checks high-margin delivery and
recovery, not ns-3's ability to compute robot geometry or full Wi-Fi
equivalence. Different preambles, error models, backoffs, retransmission
schedules, propagation delay and ACK timing are intentionally retained.

Development status: source checked against the ns-3.41 headers and example
API; the execution environment lacked ns-3 development libraries. The
36 AMR controls passed. The external program still requires compilation
and execution on a machine with ns-3; no external result is claimed.
