# AMRNetSim

面向工业移动机器人集群的动态遮挡感知无线网络仿真器。

AMRNetSim is a course project exploring packet-level wireless network simulation for autonomous mobile robots in industrial environments. Robots can act as both communication endpoints and moving occluders.

## Current status (v0.1: geometry prototype)

- Independent C++17 core: 2D moving disc robots, static disc obstacles, direct-path obstruction detection.
- Exact per-query reference and conservative clearance-based cache.
- Stateless log-distance received-power model with configurable static/mobile excess loss.
- Deterministic geometry tests and a reproducible scalability microbenchmark.

**Not yet a complete network simulator:** no packet events, MAC contention, interference, validated RF propagation, routing, or interactive visualization are implemented in this version. No external simulator dependency is required. Network integration (including the choice between ns-3 and a narrow standalone packet engine) remains a design decision.

## Build on Ubuntu 24.04

```bash
sudo apt install build-essential cmake
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
./build/amr_demo 200 60
```

Without CMake, a direct compiler build also works:

```bash
g++ -std=c++17 -O2 -Wall -Wextra -Wpedantic -Iinclude src/geometry.cpp tests/geometry_test.cpp -o /tmp/amr_geometry_tests
/tmp/amr_geometry_tests
g++ -std=c++17 -O2 -Iinclude src/geometry.cpp apps/demo.cpp -o /tmp/amr_demo
/tmp/amr_demo 200 60
```

The arguments are the number of robots and sample steps (0.1 s per step). The program reports CSV columns for query count, geometry checks, cache hits, mismatches and measured compute times. A nonzero mismatch count causes a nonzero exit status.

## Research scope

Compare a reference that recomputes direct-path geometry at every query against a cache that reuses a clear link only during a conservative validity interval derived from endpoint and blocker motion. Keep the propagation model identical across both methods. The objective is to measure how much redundant geometry work can be removed, not to claim real-world RF accuracy or global research novelty.

Initial geometry target: 100–200 nodes; full-network scale is to be measured after packet-level functionality is added.

See [design and validation](docs/design.md) for assumptions, derivation, limitations and planned network functionality.
