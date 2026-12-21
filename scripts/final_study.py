#!/usr/bin/env python3
"""Fixed v2.0 experimental matrix; serial execution within each runner.

Each block holds scenario, offered traffic, radio assumptions and seed fixed.
Time budgets are process limits; RSS is checked after completion. A timeout
is a capacity result, not a sample for a runtime ratio.
"""
import argparse
import csv
import platform
import subprocess
from pathlib import Path
from application_capacity import run

SEEDS = (42, 43, 44)
BINARY_FULL = "witness_swept10_fast_shared_power"
MATERIAL_FULL = "witness_swept10_candidates250_fast_shared"
BLOCKS = {
    # Include exhaustive geometry as a reference, but use indexed baseline
    # to measure the incremental temporal/cache contribution.
    "binary_ablation": (50, ("base",), ("broadcast", "local_ack"),
        ("exact", "index", "index_cache", "split_cache", "witness_cache",
         "witness_swept10", "witness_swept10_fast",
         "witness_swept10_fast_shared", BINARY_FULL), 2, 30),
    "material_ablation": (50, ("material",), ("broadcast", "local_ack"),
        ("exact", "index_scan", "index", "split_cache", "witness_cache",
         "witness_swept10", "witness_swept10_candidates250",
         "witness_swept10_candidates250_fast", MATERIAL_FULL), 2, 30),
    "sensitivity": (50, ("stationary", "open", "dense", "fast_updates", "tight_margin"),
        ("broadcast", "local_ack"), ("index", "witness_cache", BINARY_FULL), 2, 30),
    "binary_200": (200, ("base",), ("broadcast", "local", "local_ack"),
        ("index", "witness_cache", BINARY_FULL), 2, 30),
    "material_200": (200, ("material",), ("broadcast", "local_ack"),
        ("index", "witness_cache", MATERIAL_FULL), 2, 30),
    "binary_500": (500, ("base",), ("broadcast", "local_ack"),
        ("witness_swept10_fast_shared", BINARY_FULL), 2, 30),
    # This block is deliberately allowed to time out. It tests the material
    # workload frontier, without inventing a maximum from earlier binary runs.
    "material_500": (500, ("material",), ("broadcast", "local_ack"),
        (MATERIAL_FULL,), 1, 30),
}


def execute(exe, out, block, smoke=False):
    n, conditions, policies, variants, repeats, timeout = BLOCKS[block]
    seeds = SEEDS
    if smoke:
        n, seeds, repeats = 12, (42,), 1
    out.mkdir(parents=True, exist_ok=False)
    metadata = [platform.platform(), platform.processor(),
                subprocess.getoutput("lscpu"), subprocess.getoutput("c++ --version"),
                subprocess.getoutput("git rev-parse HEAD"), f"block={block} smoke={smoke}"]
    (out/"environment.txt").write_text("\n".join(metadata)+"\n")
    run(exe, out/"runs", [n], seeds, conditions, policies, timeout, 256, variants, repeats)
    with (out/"runs/capacity.csv").open() as f:
        rows = list(csv.DictReader(f))
    targets = {(str(n), str(s), c, p, v, str(r)) for s in seeds
               for c in conditions for p in policies for v in variants for r in range(repeats)}
    for row in rows:
        key = tuple(row[k] for k in ("nodes","seed","condition","policy","variant","repeat"))
        if key not in targets:
            raise ValueError(f"unexpected/duplicate attempt: {key}")
        targets.remove(key)
        if row["status"] not in ("pass", "timeout", "rss_exceeded_or_unknown"):
            raise ValueError(f"simulation did not resolve all demand: {key} {row['status']}")
        if row["paired_status"] == "mismatch":
            raise ValueError(f"mismatch: {key}")
    if targets:
        raise ValueError(f"missing attempts: {targets}")
    if smoke and any(r["status"] != "pass" for r in rows):
        raise ValueError("smoke test failed")
    print(f"{block}: {len(rows)} attempts; {sum(r['status']=='pass' for r in rows)} pass")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe", type=Path, default=Path("build/amr_benchmark"))
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--block", choices=BLOCKS, required=True)
    p.add_argument("--smoke", action="store_true")
    a = p.parse_args()
    execute(a.exe, a.out, a.block, a.smoke)
