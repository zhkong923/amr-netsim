# v0.7: Offline interactive replay

The visualizer reads the actual simulator trace, not synthetic animation or a substitute MAC/geometry implementation. It does not change the event engine or the v0.6 algorithms.

## Trace workflow

```bash
./build/amr_scenario scenarios/warehouse.amr traces/warehouse_v07 --indexed
python3 scripts/replay.py traces/warehouse_v07 traces/warehouse_v07.html
xdg-open traces/warehouse_v07.html
```

The optional --indexed selects index as reference and witness_cache as the export method. Both complete run traces are compared field-by-field and MAC scheduling counters are checked before CSV export. Mismatches or pending receiver copies prevent export. Legacy invocation without --indexed still compares exact and cached. The manifest now records reference_method and trace_method; the viewer also accepts legacy manifests, reading labels from summary.csv.

The Python 3 script uses only the standard library. It validates IDs, timestamps, paths, event fields and summary outcome counts; refuses to overwrite an HTML output; embeds a compact JSON representation of all delivery records in a self-contained HTML template. The viewer needs a modern desktop browser supporting Canvas, requestAnimationFrame and standard JavaScript. No external assets, HTTP requests, CDN or server are required.

## Interface and semantics

- Robot positions are continuously interpolated from original waypoints, not rounded to the sampled positions grid.
- Static discs and polygons use their actual scenario coordinates. Paths and robot IDs are visible.
- Timeline scrubbing, play/pause, reset and playback speed control.
- Focus on a robot by clicking it on the map or selecting its ID. Filter recent receiver-copy records by outcome and choose a 20/100/500 ms window.
- Recent completed receiver copies are drawn as lines connecting actual **transmission-start positions**. Robot sprites are at the current playback time, so the older link's endpoints may differ from the current sprite positions. A selected event has a highlighted historical link and can jump to its start time.
- Distinguish successful reception, below-sensitivity loss, SINR failure, half-duplex conflict and queue overflow. Queue drops have no physical link, received power or blockage flags.
- Select a table row to see packet ID, source/receiver, generation/start/completion times, end-to-end queue-inclusive delivery latency, power, minimum SINR and the two direct-path blockage flags.
- Cumulative PDR = received receiver copies / resolved receiver copies whose completion time is no later than playback time. Empty denominator is displayed as unavailable. PDR and counts include all events regardless of focus/outcome filters. The graph shows the entire trace with a time cursor; it is not a forecasting curve.
- Summary panel uses actual wall times and geometry-check counts from the two verified scenario runs. This is an instrumented replay-export run, not a formal isolated-process performance benchmark.

A displayed ray with an obstacle intersection does not imply packet loss: link attenuation is modeled separately from receiver sensitivity, interference and half-duplex logic. The visualizer does not show end-to-end routing, continuous connectivity or calibrated electromagnetic propagation.

## Scale and limits

The existing scene exporter keeps both complete traces in memory and rejects more than 2 million intended receiver copies or 5 million sampled position rows. The replay builder permits up to 2 million resolved copies, but very large HTML files may be slow or memory-heavy in browsers; this is not a guarantee of interactive frame rate at 500 nodes. Rendering shows at most 150 recent matching links and 30 table rows; at most 20,000 candidates are scanned per frame, and a note indicates that limit if reached. All records are retained and global cumulative statistics remain exact. Use the benchmark executable for scaling measurements, not the visualizer.

The HTML export rejects an inconsistent trace and duration beyond exact JavaScript integer nanosecond range. It does not simulate new traffic interactively; editing a scenario requires rerunning the simulator and regenerating HTML.

## Tests

The integration test exports the crossing and warehouse scenarios (including witness-cache reference verification), checks the complete embedded JSON, event order, expected counts, no external scripts and no file overwrite; it rejects an inconsistent summary. A queue-overflow scene confirms absent RF fields for dropped packets. If Node.js is installed, a lightweight DOM/Canvas stub executes the actual viewer JS and tests seek, totals, event selection, jump and reset. This is a logic smoke test, not a browser rendering test. The local development environment had a Chromium launcher but no Chromium executable, so real-browser rendering and UI interaction must be confirmed on the target desktop.

## v0.6 independent Ubuntu reproduction

The user's Ubuntu 24.04 terminal output confirmed all 15 v0.6 CTest cases and the indexed comparison on the same workloads. Median index/witness times at 50, 100, 200 and 500 nodes were 7.8/5.4, 34.4/25.9, 159.9/100.4 and 1132.8/660.5 ms, respectively. The 500-node speedup was approximately 1.72x. Across 54 sensitivity workloads, 50 were faster, two tied and two were slower using terminal values rounded to 0.1 ms; median approximately 1.42x. Every fingerprint matched. This is cross-machine reproduction, not a universal performance guarantee; ties and small differences are limited by timing precision.
