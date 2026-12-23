# AMRNetSim

面向工业移动机器人集群的动态遮挡感知无线网络仿真器。

AMRNetSim is a course project exploring packet-level wireless network simulation for autonomous mobile robots in industrial environments. Robots can act as both communication endpoints and moving occluders.

## Current status (v2.0 final acceptance; legacy modes retained)

交付入口见[中文技术报告候选稿](docs/final-report.md)、[数据复核](docs/final-evidence.md)和[Ubuntu 验收命令](docs/final-local-acceptance.md)。

Final development handoff: [AGENTS.md](AGENTS.md), [Chinese project handoff and evidence map](docs/final-handoff.md), and [author-computer acceptance checklist](docs/final-local-acceptance.md). The [author Ubuntu run](docs/author-final-20261224_010211_LhYQIc/README.md) passed 31/31 tests and 54/54 runs of the 200-node binary workload. Browser acceptance and rehearsal remain pending. Do not infer physical RF calibration or full Wi-Fi equivalence.

The [fixed research roadmap](docs/research-roadmap.md) records the teacher's five requirements, scope and acceptance gates. See [propagation and external-reference audit](docs/validation-v1.1.md) for reproducible validation (18/18 tests, 67 ns-3 reference comparisons, up to 2000 nodes in the author's bounded CLI stress test). The [v1.2 application and mechanism study](docs/research-v1.2.md) tests nearby-peer reception and certificate capacity. The [v1.2 technical report](docs/report-v1.2.md) consolidates the course project results and limitations.

- Independent C++17 core: 2D moving disc robots, static discs and convex polygon obstacles, direct-path obstruction detection.
- Exact per-query reference and conservative clearance-based cache.
- Stateless log-distance received-power model with configurable static/mobile excess loss.
- Deterministic geometry tests and a reproducible scalability microbenchmark.
- Nanosecond discrete-event scheduler, periodic traffic, per-sender FIFO queues, single-hop unicast and broadcast.
- Reception decisions through the geometry engine, serialization and propagation delay, per-receiver delivery outcomes and network statistics.
- Identical event-by-event comparisons between the exact and cached geometry methods.
- Independent shared-channel MAC: local energy sensing, slotted DIFS/backoff, simultaneous starts, half-duplex, cumulative interference and minimum-SINR reception decisions.
- Separate loss counters for sensitivity, SINR, half-duplex and queue overflow; hidden-terminal and near/far tests.
- Immutable, continuous piecewise-linear waypoint trajectories with stop/turn/speed-change support and globally bounded cache certificates.
- Dependency-free scenario files, warehouse shelves and equipment, configurable MAC/radio/traffic, per-receiver event and geometry CSV traces.
- Static and refittable moving bounding-volume hierarchies (BVH); six geometry methods sharing the same network/MAC core.
- Reproducible workload sweeps, isolated-process timing/RSS, ordered delivery fingerprints and direct trace equality regression.
- Independent static/mobile certificates for clear and blocked states; expired blocked-state witnesses are rechecked before a full BVH query.
- Self-contained offline HTML replay: exact waypoint interpolation, packet-outcome links, playback, time scrubbing, node/outcome filters, per-delivery details, cumulative PDR and method comparison.
- Loopback-only graphical scenario workbench with editable map, drag-and-drop robot placement, obstacle creation/deletion, scenario source, radio/traffic parameters and verified C++ execution.

v1.3 adds an opt-in effective per-object attenuation model: fixed dB plus dB/m of the ray inside each obstacle, with per-object overrides. The original binary model remains the default. See [v1.3 propagation model, independent audit and limitations](docs/propagation-v1.3.md). Use the **材料遮挡实验** workbench preset to explore a moving blocker and shelves with distinct coefficients. Coefficients are synthetic, not measured metal properties.

```bash
python3 scripts/validate_material.py --out benchmarks/material_v13
```

v1.4 adds opt-in SIFS ACK frames, bounded retransmissions, binary exponential backoff, duplicate suppression, a physical-attempt trace and passive neighbor/AoI analysis. The **可靠单播实验** preset enables these mechanisms; default one-attempt behavior and broadcast remain unchanged. See [v1.4 MAC and application analysis](docs/mac-v1.4.md).

```bash
python3 scripts/validate_reliability.py --out benchmarks/reliability_v14
```

v1.5 adds controlled warehouse peer-state exchange with broadcast, local unicast and reliable local unicast under matched motion, radio, traffic and local demand. It computes nearby-peer PDR, timely delivery and sampled freshness including never-received peers, and records physical attempt overhead. See [v1.5 application study](docs/application-v1.5.md) and select **仓库近邻通信** in the workbench to replay the baseline scene.

```bash
python3 scripts/application_study.py --out benchmarks/application_v15
python3 scripts/application_study.py --nodes 200 --seeds 42 --conditions base --timeout 90 --out benchmarks/application_200_v15
```

v1.6 integrates the v1.5 workload into the local **应用实验与诊断** page
(`http://127.0.0.1:8765/experiments`). Run matched policy, environment and
12/48/200-node comparisons, inspect freshness timelines, receiver-level
diagnostics, blockage associations and indexed/cache geometry counts, and export
actual run results. See [Chinese demonstration and interpretation guide](docs/workbench-v1.6.md).
The original scenario editor and replay remain available.

v2.0 consolidation (historical increments): [cross-feature correctness and revised capacity](docs/consolidation-v2.0.md). The reliable warehouse workload now has a bounded streaming capacity benchmark with a policy-independent nearby-peer denominator, separate ACK counters and explicit timeout evidence. The 2000-node v1.1 result is not transferable to this workload.

The second consolidation increment adds [indexed cumulative attenuation and mechanism ablation](docs/material-index-v2.0.md). In material mode, indexed geometry methods now enumerate all potentially crossed objects with the BVH, recomputing exact chord lengths in original object order. Use --material-scan to isolate that optimization; the benchmark reports separate material chord and box operation counts. No changes to RF coefficients or binary-mode behavior.

```bash
python3 scripts/application_capacity.py --nodes 50 200 500 --seeds 42 --timeout 30 --rss-mib 256 --out benchmarks/application_capacity_v20
```

The original v0.2 contention-free model remains available as a reference; the new v0.3 model shares a single channel. **The default v0.3 mode remains simplified, slotted, one-attempt CSMA/CA.** The optional v1.4 mode adds ACK/retry and exponential backoff. Both neglect propagation time for MAC and reception overlap, freeze power per frame, and omit detailed PHY/PER and routing; neither implements standards-compliant Wi-Fi. No external simulator dependency is required. RF parameters are synthetic.

## Quick start (Ubuntu 24.04)

```bash
sudo apt install build-essential cmake python3
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
python3 scripts/workbench.py
```

Open **http://127.0.0.1:8765** in your browser. Load a scene, drag/add/remove robots and shelves, edit radio parameters and periodic traffic, click Run, and inspect the verified replay. The exact .amr source is always editable and can be imported/exported. No Python packages or JavaScript build step are required. Keep the terminal running; Ctrl+C stops the local server. Output lives under `traces/workbench/<run-id>/`. The workbench is designed for the local machine only, not public deployment. See [workbench guide](docs/workbench-v1.0.md) and [course project technical report (Chinese)](docs/report-v1.0.md).

## Build on Ubuntu 24.04

```bash
sudo apt install build-essential cmake
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
./build/amr_demo 200 60
./build/amr_network_demo crossing
./build/amr_network_demo fleet 200 10
./build/amr_mac_demo hidden
./build/amr_mac_demo sensed
./build/amr_mac_demo crossing
./build/amr_mac_demo fleet 200 10
./build/amr_scenario scenarios/crossing.amr
./build/amr_scenario scenarios/warehouse.amr traces/warehouse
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
g++ -std=c++17 -O2 -Wall -Wextra -Wpedantic -Iinclude src/geometry.cpp src/simulator.cpp src/network.cpp src/mac.cpp tests/mac_test.cpp -o /tmp/amr_mac_tests
/tmp/amr_mac_tests
g++ -std=c++17 -O2 -Iinclude src/geometry.cpp src/simulator.cpp src/network.cpp src/mac.cpp apps/mac_demo.cpp -o /tmp/amr_mac_demo
/tmp/amr_mac_demo fleet 200 10
g++ -std=c++17 -O2 -Iinclude src/geometry.cpp src/simulator.cpp src/network.cpp src/mac.cpp src/scenario.cpp apps/scenario_demo.cpp -o /tmp/amr_scenario
/tmp/amr_scenario scenarios/warehouse.amr
```

### Geometry demo (v0.1)

The arguments to `amr_demo` are the number of robots and sample steps (0.1 s per step). It reports query count, geometry checks, cache hits, mismatches and measured compute times.

### Packet-level demos (v0.2)

- `crossing`: two stationary radios exchange one-way periodic unicast messages; a third moving robot obstructs their direct path. The reference and cache must both receive 32 of 41 packets (9 below sensitivity, no queue drops or pending copies).
- `fleet 200 10`: 200 radios emit 10 broadcasts each with phased generation times. Broadcast is one transmission with one possible receive outcome at each other node. Compares every delivery outcome, signal power and timestamp between exact and cached methods. The default horizon includes 0.1 seconds for draining.
- Both modes print CSV statistics, geometry counters, events and wall time, and exit nonzero if delivery results differ or receiver copies remain pending. The reported PDR is received/resolved receiver copies and goodput sums delivered payload at all receivers, not shared-channel capacity.

See [v0.2 event model](docs/network-v0.2.md) for definitions and test results.

### Shared-channel demos (v0.3)

- `hidden`: two senders cannot hear one another at the CCA threshold; they overlap at the common receiver and both fail the SINR test.
- `sensed`: identical geometry and traffic, but a more sensitive CCA threshold; the second sender defers and both succeed.
- `crossing`: dynamic blockage with random backoff (33 received, 8 weak in the provided deterministic scenario).
- `fleet 200 10`: moving radios, 2000 broadcast frames, 398000 intended receiver copies, shared-channel contention and interference.

Every model compares all exact/cached receiver outcomes, timestamps, power and minimum SINR, plus MAC event counters. Exit status is nonzero for any mismatch or pending receiver copies at the chosen horizon. Fleet goodput sums replicated broadcast payload across receivers; it is not channel bitrate. See [v0.3 MAC model](docs/mac-v0.3.md) for model details, results and limitations.

### Configurable scenes (v0.4)

```bash
./build/amr_scenario scenarios/warehouse.amr
./build/amr_scenario scenarios/warehouse.amr traces/warehouse
```

The second argument is optional; use a new or empty directory. It exports geometry, exact waypoint trajectories, sampled robot positions, receiver-copy event records (including transmission start, static/mobile blockage and minimum SINR), and exact/cached summaries. Both methods use identical traffic; the CLI returns nonzero if delivered traces or MAC scheduling differ, or if copies remain pending.

The scene format is a small text DSL using SI units, with strict validation and no external dependency. See [v0.4 scene format and validation](docs/scenario-v0.4.md) for directives and examples. The warehouse contains 12 robots on parallel aisle lanes, six rectangular shelves, one angled convex equipment obstacle and one disc. Waypoints produce physically continuous positions but not dynamically continuous velocities; it is not a collision avoidance or dynamics simulator.

### Indexed geometry and controlled benchmarks (v0.5)

```bash
./build/amr_benchmark scenarios/warehouse.amr index_cache
python3 scripts/benchmark.py --nodes 50 100 200 --repeats 3 --out benchmarks/scaling
python3 scripts/benchmark.py --nodes 500 --repeats 1 --out benchmarks/500
python3 scripts/benchmark.py --nodes 50 --speeds 0 1 2 --densities 0 0.5 1 --periods 0.05 0.2 --repeats 3 --out benchmarks/sensitivity
```

The benchmark CLI also accepts `split_cache` and `witness_cache` (v0.6). The runner generates each scenario once and gives it to all selected methods; it rejects pending copies or differing ordered event fingerprints. It saves generated scenarios, raw runs and median/min/max summaries, including wall time, peak RSS, geometry operations and cache hits. Use a new output directory. See [v0.5 benchmark design](docs/spatial-v0.5.md).

### Independent blockage certificates and witness reuse (v0.6)

```bash
python3 scripts/benchmark.py --nodes 50 100 200 500 --methods index index_cache split_cache witness_cache --repeats 3 --out benchmarks/v06_scaling
python3 scripts/benchmark.py --nodes 50 --speeds 0 1 2 --densities 0 0.5 1 --periods 0.05 0.2 --seeds 42 43 44 --methods index index_cache split_cache witness_cache --repeats 3 --out benchmarks/v06_sensitivity
```

Use `--methods exact cache index index_cache split_cache witness_cache` for the full six-way reference comparison (the default). The faster four-method comparison keeps the strong indexed reference. The result includes per-group certificate hits, blocked certificate hits, witness attempts/successes and peak memory. See [v0.6 method and limitations](docs/cache-v0.6.md).

### Interactive replay (v0.7)

```bash
./build/amr_scenario scenarios/crossing.amr traces/crossing_v07 --indexed
python3 scripts/replay.py traces/crossing_v07 traces/crossing_v07.html
xdg-open traces/crossing_v07.html

./build/amr_scenario scenarios/warehouse.amr traces/warehouse_v07 --indexed
python3 scripts/replay.py traces/warehouse_v07 traces/warehouse_v07.html
xdg-open traces/warehouse_v07.html
```

The optional `--indexed` compares the indexed exact reference against v0.6 witness cache, verifies every delivery field and MAC schedule counters, then exports the witness-cache trace. Without it, the legacy unindexed exact/cached comparison is unchanged. Trace and HTML outputs must be new (or an empty directory for the CSV trace). The HTML is self-contained; no network connection, web server or Python packages are required to view it. See [replay design and limitations](docs/replay-v0.7.md).

## Research scope

Compare per-query geometry against a cache that reuses a clear link only during a conservative validity interval derived from endpoint and blocker motion. In v0.5 the primary comparison is indexed exact versus indexed cache; the original unindexed pair is an ablation. Keep the propagation model identical across both methods. v0.6 further compares independent blocked/clear certificates and direct witness revalidation against the same indexed baseline. The objective is to measure how much redundant geometry work can be removed, not to claim real-world RF accuracy or global research novelty.

The scale benchmark covers 50–500 nodes under explicit synthetic traffic assumptions; completion does not imply real-time operation, a maximum supported node count, or reliable communication. Final scale and real-world fidelity remain to be established.

See [design and validation](docs/design.md) for assumptions, derivation, limitations and planned network functionality.


The third v2.0 consolidation increment adds [temporal geometry reuse](docs/temporal-index-v2.0.md): opt-in swept mobile BVH bounds and bounded material candidate sets. Narrow-phase motion and chord lengths remain fresh. At 200 nodes the material reliable-unicast development run decreased from 24.13 to 14.48 seconds with matching event fingerprints; 500-node binary reliable unicast still exceeds 30 seconds. See the linked report for ablation, limitations and reproduction.

The fourth v2.0 consolidation increment implements [guarded fast BVH, shared channel sums and exact-input binary-power memoization](docs/radio-hotspots-v2.0.md). The final opt-in combination passed the 500-node binary reliable-unicast workload for seeds 42–44 within 30 s / 256 MiB (17.62–20.56 s process time, about 18 MiB peak RSS), with all logical counters and fingerprints matching same-seed no-power references. This is not a universal capacity claim: small-scene timing benefits are mixed, material mode bypasses the power memo, and the author-machine run covers only the 200-node binary workload.

The fifth v2.0 consolidation increment adds [external propagation evidence and controlled Wi-Fi reference](docs/external-evidence-v2.0.md). The new isolated AMR delivery audit passed 360 copies; the [Ubuntu ns-3.41 run](https://github.com/zhkong923/amr-netsim/actions/runs/50797956872) confirmed all 360 isolated delivery decisions. The NIST TN 1951 slope context and 96 matched 48-node synthetic sensitivity runs expose how strongly uncertain propagation parameters affect local delivery. This is not physical calibration or a cross-simulator speed claim.

## 无现场测量条件下的课程验证

本项目用仿真研究给定遮挡条件下的通信变化。固定损耗和单位长度损耗均为假设参数。现场测量协议留作后续研究，本次项目不估计真实金属的穿透率，也不预测具体仓库的覆盖范围。

在 Ubuntu 24.04 安装 build-essential、cmake、pkg-config、libns3-dev、libgsl-dev 和 python3-dev 后，从仓库根目录运行 `bash scripts/check_ns3.sh`。脚本在 benchmarks 下新建目录，记录版本和测试日志，检查 67 条共同距离域内的组合功率与 360 条独立链路收包判定。External checks passed 仅表示这两项通过。脚本还会继续运行多节点竞争和 MAC 敏感性实验，完整执行状态以最终退出码为准。作者收尾无需重跑该矩阵。缺少 ns-3、未运行或记录不完整均视作失败。详细范围见[外部验证说明](docs/external-evidence-v2.0.md)。

对照中的附加损耗由实验预设。即使全部通过，结论也只覆盖这些受控条件，不代表多节点竞争、时延分布或材料参数得到验证。

### v2.0 unified algorithm and capacity study
See [final study](docs/final-study-v2.0.md) for the seven Ubuntu 24.04
blocks: 516 attempts, 503 passes, 13 retained timeouts and no observed
completed-pair mismatches. The full binary profile gives 5.95x median
speedup against pure BVH at 200-node reliable local unicast; cumulative
material reliable completes 6/6 at 200 nodes but 0/3 at 500 nodes within
30 s / 256 MiB. These bounds apply to the specified workload.

### v2.0 multi-node external behavior
The [multi-node comparison](docs/contention-validation-v2.0.md) covers
160 controlled paired ns-3.41 runs, 64,000 offered copies and explicitly
reports divergences in hidden-terminal and synchronous contention
behavior. Both models recover on 2.5 ms staggering and exhibit severe
timeliness degradation in visible heavy traffic. The workbench links
to archived external comparison tables and eight editable broadcast
presets; it never labels AMR replay as a live ns-3 result. Current
AMR MAC remains a simplified model.

Experimental MAC sensitivity: set `dcf_idle_access 1` to enable conditional
idle access and empty-queue post-backoff (legacy remains the default).
The [MAC sensitivity study](docs/mac-sensitivity-v2.0.md) matches explicit
attempt caps against ns-3.41 and studies the effect on moving robot update
freshness. Neither mode is a full 802.11 implementation.
