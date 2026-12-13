#!/usr/bin/env python3
"""Bounded CLI capacity experiment; retain failures, do not infer a universal maximum."""
import argparse
import csv
import io
from pathlib import Path
import resource
import subprocess
import time
from benchmark import warehouse

METHODS = ("index", "witness_cache")

def run(exe, out, nodes, seeds, timeout, rss_mib, rounds):
    out.mkdir(parents=True, exist_ok=False)
    fields = ["nodes", "seed", "method", "status", "process_seconds",
              "sim_seconds", "intended", "received", "pending", "pdr",
              "wall_ms", "peak_rss_kib", "sim_seconds_per_wall_second",
              "fingerprint", "paired_status"]
    with (out / "capacity.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for n in nodes:
            for seed in seeds:
                scene = out / f"n{n}_s{seed}.amr"
                scene.write_text(warehouse(n, 1, 0.5, 0.1, rounds, seed))
                pair = []
                for method in METHODS:
                    row = dict(nodes=n, seed=seed, method=method)
                    start = time.monotonic()
                    # Protective address-space ceiling distinct from the RSS
                    # acceptance threshold. Linux only, applied to child.
                    def limit():
                        cap = 2 * rss_mib * 1024**2
                        resource.setrlimit(resource.RLIMIT_AS, (cap, cap))
                    try:
                        p = subprocess.run([str(exe.resolve()), str(scene), method],
                                           capture_output=True, text=True, timeout=timeout,
                                           preexec_fn=limit)
                        (out / f"n{n}_s{seed}_{method}.log").write_text(p.stdout+p.stderr)
                        if p.returncode:
                            row["status"] = f"exit_{p.returncode}"
                        else:
                            data, = csv.DictReader(io.StringIO(p.stdout))
                            row.update({k: data[k] for k in fields if k in data})
                            if int(data["pending"]) != 0 or int(data["intended"]) != n*(n-1)*rounds:
                                row["status"] = "incomplete"
                            elif not 0 < int(data["peak_rss_kib"]) <= rss_mib*1024:
                                row["status"] = "rss_exceeded_or_unknown"
                            else:
                                row["status"] = "pass"
                    except subprocess.TimeoutExpired as e:
                        row["status"] = "timeout"
                        def as_text(x):
                            return x.decode(errors="replace") if isinstance(x, bytes) else x or ""
                        (out / f"n{n}_s{seed}_{method}.log").write_text(
                            as_text(e.stdout)+as_text(e.stderr)+"\nTIMEOUT\n")
                    row["process_seconds"] = round(time.monotonic()-start, 6)
                    pair.append(row)
                    print(n, seed, method, row["status"], row.get("wall_ms", ""), flush=True)
                if all(r["status"] == "pass" for r in pair):
                    verdict = "match" if pair[0]["fingerprint"] == pair[1]["fingerprint"] else "mismatch"
                else:
                    verdict = "not_comparable"
                for row in pair:
                    row["paired_status"] = verdict
                    writer.writerow(row)
                f.flush()
                if verdict == "mismatch":
                    raise RuntimeError("paired event fingerprint mismatch")

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe", type=Path, default=Path("build/amr_benchmark"))
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--nodes", type=int, nargs="+", default=[200, 500, 1000, 1500])
    p.add_argument("--seeds", type=int, nargs="+", default=[42])
    p.add_argument("--timeout", type=float, default=30)
    p.add_argument("--rss-mib", type=int, default=256)
    p.add_argument("--rounds", type=int, default=3)
    a = p.parse_args()
    if (any(n < 2 or n > 10000 for n in a.nodes) or
        any(s < 0 or s > 2**32-1 for s in a.seeds) or
        a.timeout <= 0 or a.rss_mib < 16 or a.rounds < 1):
        p.error("invalid budget or workload")
    run(a.exe, a.out, a.nodes, a.seeds, a.timeout, a.rss_mib, a.rounds)
