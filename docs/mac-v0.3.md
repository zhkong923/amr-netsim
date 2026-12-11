# v0.3 — Shared-channel MAC and interference

## Fidelity and scope

The C++ `MacNetwork` is independent of the previous `Network` (v0.2) and reuses its packet, geometry, event scheduler and statistics types. It implements a simplified single-channel, one-attempt slotted CSMA/CA abstraction with deterministic threshold-based decoding. It is not a complete implementation of IEEE 802.11 or a calibrated RF simulator. The original contention-free model is retained unchanged in its behavior.

### Assumptions

- All radios share one frequency channel; no AP, multi-channel operation, virtual carrier sense, RTS/CTS, ACK, retries, contention-window growth, preamble detection or probabilistic PHY errors.
- One radio per node; sending and receiving cannot overlap.
- Transmission duration is ceil(8 * (payload + overhead bytes) / bitrate * 1e9) nanoseconds, minimum 1. Propagation time is neglected in this model (unlike v0.2); every transmission occupies [start, end) at all receivers. This simplification targets small indoor distances and slot/frame durations much greater than flight time. The inherited radio propagation-speed parameter is not used in v0.3.
- Powers (dBm) are sampled at frame start using the identical exact or certified-cache geometry evaluator and held constant until frame end. For every transmission, ALL other radios get a modeled incident power, including unintended receivers.
- No fading or multipath; static/mobile excess loss parameters are synthetic. Geometry certificates reuse only clear obstruction states, not power values.
- At each membership change, power from all active senders at a receiver is summed in linear milliwatts, not dBm.

## MAC timing

- Defaults: 9 us slots; 4 idle slots of guard time; uniformly drawn integer backoff 0..15 inclusive; CCA -82 dBm; noise -95 dBm; sensitivity -75 dBm; SINR threshold 10 dB; 6 Mbit/s, 40 overhead bytes; seed 42.
- A node reserves a head packet, with a bounded FIFO waiting queue behind it. The head contends from the next strictly later global slot boundary, even if generated on a slot boundary. FIFO capacity excludes that head, including when it is waiting for channel access.
- On each eligible slot, a contender checks whether the previous slot was busy according to local aggregate incident signal power (excluding noise and self). An occupied partial slot counts as busy. The channel keeps a conservative busy-until time based on the earliest active frame end and recomputes it whenever membership changes. This handles frames ending at or between slot boundaries.
- A busy slot resets the idle guard counter and freezes the random backoff counter. On an idle slot, first count the idle guard, then decrement any nonzero backoff; when the guard has elapsed and backoff is zero, start transmission. Idle time prior to head generation may count for the first eligible slot.
- All ready nodes at the same slot are collected before any starts. Their starts are applied together, avoiding artificial serialization by event insertion order. At exact end/start boundaries, ended frames cannot interfere with new ones. A receiver may still observe the previous slot as busy and wait for a full idle interval. This is a discrete slot convention, not the exact timing of DCF.
- Completion releases the head, resolves intended receiver copies, and arms the next FIFO item with freshly drawn backoff. Every packet has at most one transmission attempt. There is no global polling when no node is contending.

## Reception model

For wanted frame i at receiver r, the SINR in dB is

```
10 * log10(P_i,r / (N + sum_{j != i, active} P_j,r))
```

P and N are linear milliwatts. At a start batch, compute aggregate power and reassess every overlapping active intended reception; removing a transmission cannot worsen the SINR or create a new half-duplex violation. Keep the minimum SINR over the frame and record whether the receiver ever transmitted during that frame. Positive-duration overlapping intervals only; simultaneous starts are assessed as a batch.

Outcome priority (mutually exclusive):
1. Below sensitivity (signal below the receiver threshold);
2. Half-duplex violation (receiver transmitted at any point);
3. Interference/SINR failure (minimum SINR below threshold, including low SNR without interference);
4. Received.

Queue overflow resolves immediately before transmission with no power/SINR estimate. This is not a probabilistic capture or PER model. A high-power signal can survive while a weaker overlapping frame fails its SINR threshold.

## Metrics and verification

Per-copy accounting: intended = received + weak + interference + half_duplex + queue_dropped + pending. PDR is received/resolved; mean delay is successful-copy generation-to-completion time. Aggregate goodput counts received payload independently at every receiver of a broadcast; it can exceed the physical channel rate because one frame serves many receivers. MAC counters include busy/backoff/guard node-slots, simultaneous start batches, peak concurrent frames, and global slot events.

Validation covers hidden terminals, detectable senders deferring, frozen random backoff, same-slot contention, half-duplex, near/far threshold survival, exact time-boundary and sub-slot frame endings, queue overflow, and a moving blocker. Regression tests keep v0.1 and v0.2 behavior.

Initial GCC C++17 -O2 run (synthetic parameters; seed 42):

| Scenario | Frames | Intended copies | Received | Weak | SINR fail | Half duplex | Pending | Exact checks | Cached checks | Delivery mismatches |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| hidden | 2 | 2 | 0 | 0 | 2 | 0 | 0 | 4 | 4 | 0 |
| sensed | 2 | 2 | 2 | 0 | 0 | 0 | 0 | 4 | 4 | 0 |
| crossing | 41 | 41 | 33 | 8 | 0 | 0 | 0 | 82 | 23 | 0 |
| fleet 12 3 | 36 | 396 | 394 | 2 | 0 | 0 | 0 | 4654 | 1534 | 0 |
| fleet 200 10 | 2000 | 398000 | 331636 | 47706 | 18654 | 4 | 0 | 41964925 | 33410125 | 0 |

Hidden/sensed use deterministic 1-us slots, zero guard and zero backoff, 8 Mbit/s, no overhead or blockage loss, sensitivity -90 dBm, noise -100 dBm. Senders are 100 m apart and each 50 m from the receiver. Only CCA changes (-57 to -65 dBm). A starts first; the other generates 10 us later. These are isolated mechanism tests, not typical factory range settings.

Crossing sends at 0.1 s intervals; its 8 weak packets (rather than v0.2's 9) result from actual MAC start times shifting just after the generation times, including the 2.4 s geometric boundary. Fleet has 200 initial positions sampled in a 50 x 50 m square, 1 m/s linear trajectories, two fixed discs, 10 staggered broadcasts per radio, 256-byte payloads, 100 ms generation period, 1.3 s run horizon including 300 ms drain. May contain overlapping robots. Baseline/cached identical delivery and scheduling results, 49646 executed events each, 20848 busy node-slots, 14929 backoff node-slots, peak 2 active frames. Geometry checks reduced by 20.39%; PDR 83.33%. Wall time depends on host and trace collection, so these are not formal real-time/speedup measurements. A stronger spatial-indexed baseline, realistic motion and RF/protocol validation remain future work.

## Reproduction

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
./build/amr_mac_demo hidden
./build/amr_mac_demo sensed
./build/amr_mac_demo crossing
./build/amr_mac_demo fleet 200 10
```

The demo compares every receipt (outcome, time, power, minimum SINR, packet IDs and receiver), as well as MAC counters. Expected suffix: `delivery_mismatches=0,same_schedule=1`. Different standard-library random distributions may generate different model inputs; comparison within the same environment must match. Use identical configuration, topology, traffic and seed for comparisons. This model must not be used to claim real-world Wi-Fi performance without external validation.
