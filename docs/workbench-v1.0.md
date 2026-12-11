# v1.0 local workbench

## Launch

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
python3 scripts/workbench.py
```

Visit http://127.0.0.1:8765. The Python standard-library HTTP server binds only to the loopback interface. Use Ctrl+C to stop. Optional arguments: --port, --exe, --runs, --timeout (default 90 seconds for the C++ simulation). If the port is occupied, choose another and open the printed URL. No browser dependencies need to be installed beyond a modern browser.

## Workflow

1. Load warehouse or crossing preset (or import .amr file). The scene text is the source of truth.
2. Choose Select/Drag, Add Robot, or Add Shelf. Moving a robot translates all its waypoints by the same offset. Two corner clicks create an axis-aligned rectangular shelf. Select an obstacle to delete it; deleting a robot explicitly confirms removal of its waypoints/associated traffic and renumbering of remaining nodes.
3. Edit map size, duration, sampling, radio parameters and periodic unicast/broadcast traffic. Arbitrary legal directives, waypoint positions and times, discs, convex polygons and individual traffic deletion can be edited in the source. Import/export preserves the current scenario. The graphical editor is a convenience, not a replacement for C++ validation.
4. Click Run. The service executes a fixed amr_scenario binary, using index and witness_cache; both run complete event traces and compare every field and schedule counters. No shell invocation, JavaScript simulation or fake results. Invalid scenarios, trace mismatches, pending copies or timeout result in an error rather than a replay.
5. Inspect the embedded replay or open it in a new tab. Download the exact scenario associated with that result. If the source changes, the old result remains explicitly associated with the previous run; rerun to obtain new results.

Each invocation has a private run directory under traces/workbench: scenario.amr, run.log, trace/*.csv and replay.html. Failed runs can leave input/logs for diagnosis. Existing results are not overwritten. The server allows at most one running simulation at a time, only fixed preset and completed-run routes, bounded 1 MB scenario input, and requires its per-session token plus matching Host/Origin for POST. It is intended as a trusted local tool, not a hardened multi-user service. Do not expose the port via tunnels or reverse proxies.

The service enforces the scene CLI's limit of 2 million intended receiver copies and 5 million sampled position rows. The offline replay also limits copy count and caps displayed lines/table items; a large file can still consume substantial RAM or be slow. Use amr_benchmark and scripts/benchmark.py for large-scale measurements. The editor does not enforce collision-free trajectories, actual robot dynamics, routing, or calibrated RF physics.

## Verification

The HTTP integration test starts a temporary local server with the compiled simulator, verifies request validation (missing token, wrong origin, invalid scenario, busy lock, unknown path), executes an actual crossing simulation, downloads the matching scenario and replay, and checks the trace and method identity. Optional Node smoke tests exercise actual editor source logic, creation, parameter and traffic changes using a DOM/Canvas stub. Real browser rendering on the target machine remains a user-side acceptance check because Chromium was not available in the development environment.
