#!/usr/bin/env bash
# Run from the repository root. Keep failed runs for diagnosis.
set -euo pipefail
out=${1:-benchmarks/ns3-$(date +%Y%m%d-%H%M%S)}
mkdir -p "$(dirname "$out")"
mkdir "$out"
exec > >(tee "$out/run.log") 2>&1
build="$out/build"
git rev-parse HEAD || true
c++ --version
cmake --version
pkg-config --modversion ns3-wifi ns3-propagation
pkg-config --exact-version=3.41 ns3-wifi || { echo "Require ns-3.41 for this comparison"; exit 1; }
cmake -S . -B "$build" -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build "$build" -j 2
ctest --test-dir "$build" --output-on-failure --no-tests=error
for name in propagation wifi contention; do
  c++ -std=c++20 -O2 "validation/ns3/${name}_probe.cc" \
    $(pkg-config --cflags --libs ns3-wifi ns3-mobility ns3-propagation ns3-network ns3-core) \
    -o "$build/${name}_probe"
done
python3 scripts/validate_propagation.py --exe "$build/amr_scenario" \
  --ns3-probe "$build/propagation_probe" --out "$out/propagation"
python3 scripts/validate_ns3_wifi.py --exe "$build/amr_scenario" \
  --ns3-probe "$build/wifi_probe" --out "$out/wifi"
python3 scripts/audit_external.py "$out"

python3 scripts/validate_ns3_contention.py --exe "$build/amr_scenario" \
  --ns3-probe "$build/contention_probe" --out "$out/contention"
python3 scripts/audit_contention.py "$out/contention" --out "$out/contention/summary.csv"
python3 scripts/mac_model_study.py --exe "$build/amr_scenario" \
  --ns3-probe "$build/contention_probe" --baseline "$out/contention" --out "$out/mac_model"
