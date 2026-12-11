#!/usr/bin/env python3
"""Generate reproducible warehouse workloads and run independent processes."""
import argparse
import csv
import io
import itertools
import math
import pathlib
import random
import statistics
import subprocess

METHODS = ("exact", "cache", "index", "index_cache", "split_cache", "witness_cache")


def warehouse(n, speed, density, period, rounds, seed):
    """Fixed robot spacing; density controls shelf occupancy, not robot count."""
    cols = math.ceil(math.sqrt(n))
    rows = math.ceil(n / cols)
    spacing = 4.0
    width, height = (cols + 1) * spacing, (rows + 1) * spacing
    # A full period of staggered starts followed by a drain interval.
    duration = rounds * period + max(0.5, n * rounds * 0.001)
    rng = random.Random(seed)
    shelf_rng = random.Random(seed + 1)
    traffic_rng = random.Random(seed + 2)
    lines = [f"map {width} {height}", f"duration {duration:.9f}", "sample 0.1",
             f"set seed {seed}", "set waiting_capacity 64"]
    for i in range(n):
        x, y = (i % cols + 1) * spacing, (i // cols + 1) * spacing
        x += rng.uniform(-0.3, 0.3)
        y += rng.uniform(-0.3, 0.3)
        lines.append(f"robot {i} 0.4 {x:.9f} {y:.9f}")
        # Oscillate inside a 1.5 m aisle segment; no crossing shelf rows.
        direction = rng.choice((-1, 1))
        if speed > 0:
            leg = 0.75 / speed
            t, k = leg, 1
            while t < duration:
                offset = 0.75 * (1 if k % 4 == 1 else -1 if k % 4 == 3 else 0)
                lines.append(f"waypoint {i} {t:.9f} {x + direction * offset:.9f} {y:.9f}")
                k += 1
                t = k * leg
            # Complete the final leg (waypoints may extend beyond the run).
            offset = 0.75 * (1 if k % 4 == 1 else -1 if k % 4 == 3 else 0)
            lines.append(f"waypoint {i} {t:.9f} {x + direction * offset:.9f} {y:.9f}")
    for row in range(rows - 1):
        for col in range(cols):
            # Identical random threshold for every density at fixed seed/speed.
            if shelf_rng.random() < density:
                x, y = (col + 1) * spacing, (row + 1) * spacing + spacing / 2
                lines.append(f"rect {x-1.3} {y-.35} {x+1.3} {y+.35}")
    # Random phases are shared by all evaluation methods.
    for i in range(n):
        phase = traffic_rng.random() * period
        lines.append(f"traffic {i} broadcast {phase:.9f} {period:.9f} {rounds} 256")
    return "\n".join(lines) + "\n"


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe", type=pathlib.Path, default=pathlib.Path("build/amr_benchmark"))
    p.add_argument("--out", type=pathlib.Path, default=pathlib.Path("benchmarks/scaling"))
    p.add_argument("--nodes", type=int, nargs="+", default=[50, 100, 200, 500])
    p.add_argument("--speeds", type=float, nargs="+", default=[1.0])
    p.add_argument("--densities", type=float, nargs="+", default=[0.5])
    p.add_argument("--periods", type=float, nargs="+", default=[0.1])
    p.add_argument("--seeds", type=int, nargs="+", default=[42])
    p.add_argument("--methods", nargs="+", choices=METHODS, default=list(METHODS))
    p.add_argument("--rounds", type=int, default=3)
    p.add_argument("--repeats", type=int, default=3)
    a = p.parse_args()
    if (any(n < 2 or n > 10000 for n in a.nodes) or a.rounds < 1 or a.repeats < 1
            or any(not math.isfinite(s) or s < 0 or s > 20 for s in a.speeds)
            or any(not math.isfinite(d) or not 0 <= d <= 1 for d in a.densities)
            or any(not math.isfinite(t) or t < 0.001 for t in a.periods)
            or any(not 0 <= s <= 2**32-1 for s in a.seeds)):
        p.error("invalid workload parameters")
    if len(set(a.methods)) != len(a.methods) or "index" not in a.methods:
        p.error("methods must be unique and include index as the reference")
    methods = tuple(a.methods)
    a.out.mkdir(parents=True, exist_ok=False)
    summary = []
    exe = a.exe.resolve()
    with (a.out / "raw.csv").open("w", newline="") as raw_file:
        writer = None
        for n, speed, density, period, seed in itertools.product(
                a.nodes, a.speeds, a.densities, a.periods, a.seeds):
            name = f"n{n}_v{speed:g}_d{density:g}_p{period:g}_s{seed}_r{a.rounds}"
            scene = a.out / (name + ".amr")
            scene.write_text(warehouse(n, speed, density, period, a.rounds, seed))
            rows = {m: [] for m in methods}
            fingerprints = set()
            for rep in range(a.repeats):
                # Rotate order to reduce systematic warm-up/order bias.
                order = methods[rep % len(methods):] + methods[:rep % len(methods)]
                for m in order:
                    result = subprocess.run([str(exe), str(scene), m], check=True,
                                            capture_output=True, text=True)
                    row, = csv.DictReader(io.StringIO(result.stdout))
                    if row["pending"] != "0":
                        raise RuntimeError("unresolved receiver copies")
                    fingerprints.add(row["fingerprint"])
                    row = dict(workload=name, speed_mps=speed, shelf_density=density,
                               period_s=period, repeat=rep, **row)
                    if writer is None:
                        writer = csv.DictWriter(raw_file, fieldnames=list(row))
                        writer.writeheader()
                    writer.writerow(row)
                    raw_file.flush()
                    rows[m].append(row)
            if len(fingerprints) != 1:
                raise RuntimeError(f"fingerprint mismatch: {name}: {fingerprints}")
            medians = {m: statistics.median(float(r["wall_ms"]) for r in rs)
                       for m, rs in rows.items()}
            for m, rs in rows.items():
                summary.append(dict(workload=name, nodes=n, speed_mps=speed, shelf_density=density,
                    period_s=period, seed=seed, rounds=a.rounds, repeats=a.repeats,
                    method=m, median_wall_ms=medians[m],
                    min_wall_ms=min(float(r["wall_ms"]) for r in rs),
                    max_wall_ms=max(float(r["wall_ms"]) for r in rs),
                    median_peak_rss_kib=statistics.median(int(r["peak_rss_kib"]) for r in rs),
                    speedup_vs_exact=medians["exact"]/medians[m] if "exact" in medians else "",
                    speedup_vs_index=medians["index"]/medians[m],
                    checks=rs[0]["checks"], box_tests=rs[0]["box_tests"],
                    cache_hits=rs[0]["cache_hits"], index_refits=rs[0]["index_refits"],
                    static_hits=rs[0]["static_hits"], mobile_hits=rs[0]["mobile_hits"],
                    blocked_hits=rs[0]["blocked_hits"], witness_tests=rs[0]["witness_tests"],
                    witness_hits=rs[0]["witness_hits"],
                    pdr=rs[0]["pdr"], fingerprint=rs[0]["fingerprint"]))
            print(name, ", ".join(f"{m}={medians[m]:.1f}ms" for m in methods),
                  "fingerprints_match", flush=True)
            with (a.out / "summary.csv").open("w", newline="") as f:
                w = csv.DictWriter(f, fieldnames=list(summary[0]))
                w.writeheader()
                w.writerows(summary)


if __name__ == "__main__":
    main()
