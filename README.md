# AMRNetSim

面向工业移动机器人集群的动态遮挡感知无线网络仿真器。

AMRNetSim is a course project exploring packet-level wireless network simulation for autonomous mobile robots in industrial environments. Robots can act as both communication endpoints and moving occluders.

## Current status (v0.2: packet-level event core)

- Independent C++17 core: 2D moving disc robots, static disc obstacles, direct-path obstruction detection.
- Exact per-query reference and conservative clearance-based cache.
- Stateless log-distance received-power model with configurable static/mobile excess loss.
- Deterministic geometry tests and a reproducible scalability microbenchmark.
- Nanosecond discrete-event scheduler, periodic traffic, per-sender FIFO queues, single-hop unicast and broadcast.
- Reception decisions through the geometry engine, serialization and propagation delay, per-receiver delivery outcomes and network statistics.
- Identical event-by-event comparisons between the exact and cached geometry methods.

**Current channel abstraction is intentionally contention-free:** simultaneous transmissions from different radios do not interfere. Wi-Fi MAC, half-duplex, SINR, ACK/retries, validated RF propagation, routing and interactive visualization are not implemented. Network results are synthetic rather than estimates of real Wi-Fi capacity. No external simulator dependency is required. The standalone event core keeps the propagation library independent for later protocol validation and possible ns-3 integration.

## Build on Ubuntu 24.04

```bash
sudo apt install build-essential cmake
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
./build/amr_demo 200 60
./build/amr_network_demo crossing
./build/amr_network_demo fleet 200 10
```

Without CMake, a direct compiler build also works:

```bash
g++ -std=c++17 -O2 -Wall -Wextra -Wpedantic -Iinclude src/geometry.cpp tests/geometry_test.cpp -o /tmp/amr_geometry_tests
/tmp/amr_geometry_tests
g++ -std=c++17 -O2 -Iinclude src/geometry.cpp apps/demo.cpp -o /tmp/amr_demo
/tmp/amr_demo 200 60
g++ -std=c++17 -O2 -Wall -Wextra -Wpedantic -Iinclude src/geometry.cpp src/simulator.cpp src/network.cpp tests/network_test.cpp -o /tmp/amr_network_tests
/tmp/amr_network_tests
g++ -std=c++17 -O2 -Iinclude src/geometry.cpp src/simulator.cpp src/network.cpp apps/network_demo.cpp -o /tmp/amr_network_demo
/tmp/amr_network_demo crossing
/tmp/amr_network_demo fleet 200 10
```

### Geometry demo (v0.1)

The arguments to `amr_demo` are the number of robots and sample steps (0.1 s per step). It reports query count, geometry checks, cache hits, mismatches and measured compute times.

### Packet-level demos (v0.2)

- `crossing`: two stationary radios exchange one-way periodic unicast messages; a third moving robot obstructs their direct path. The reference and cache must both receive 32 of 41 packets (9 below sensitivity, no queue drops or pending copies).
- `fleet 200 10`: 200 radios emit 10 broadcasts each with phased generation times. Broadcast is one transmission with one possible receive outcome at each other node. Compares every delivery outcome, signal power and timestamp between exact and cached methods. The default horizon includes 0.1 seconds for draining.
- Both modes print CSV statistics, geometry counters, events and wall time, and exit nonzero if delivery results differ or receiver copies remain pending. The reported PDR is received/resolved receiver copies and goodput sums delivered payload at all receivers, not shared-channel capacity.

See [v0.2 event model](docs/network-v0.2.md) for definitions and test results.

## Research scope

Compare a reference that recomputes direct-path geometry at every query against a cache that reuses a clear link only during a conservative validity interval derived from endpoint and blocker motion. Keep the propagation model identical across both methods. The objective is to measure how much redundant geometry work can be removed, not to claim real-world RF accuracy or global research novelty.

Initial geometry target: 100–200 nodes; v0.2 has a 200-node contention-free traffic demonstration. Full-network scale with realistic contention remains to be measured.

See [design and validation](docs/design.md) for assumptions, derivation, limitations and planned network functionality.
