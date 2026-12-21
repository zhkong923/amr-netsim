#!/usr/bin/env python3
"""Summarize archived final-study attempts without censoring timeouts.

Compare pair ratios within a block/run, seed, and repetition only;
cross-host or incomplete pairs never enter speedup estimates.
"""
import argparse
import csv
from collections import defaultdict
from pathlib import Path
from statistics import median
from application_capacity import LOGICAL
from final_study import BLOCKS, SEEDS

FIELDS = ("block", "nodes", "condition", "policy", "variant", "attempts",
          "passes", "timeouts", "rss_failures", "median_ms", "min_ms", "max_ms",
          "peak_rss_kib", "median_local_pdr", "median_local_timely",
          "comparison", "pairs", "median_speedup", "min_speedup", "max_speedup",
          "median_box_reduction", "median_chord_reduction", "median_refit_reduction")


def med(values):
    return median(values) if values else ""


def ratio_stats(vals):
    return (median(vals), min(vals), max(vals)) if vals else ("", "", "")


def summarize(block, path):
    n, conditions, policies, variants, repeats, timeout = BLOCKS[block]
    groups = defaultdict(dict)
    with path.open() as f:
        for r in csv.DictReader(f):
            key = (r["seed"], r["repeat"], r["condition"], r["policy"])
            if (r["nodes"] != str(n) or r["variant"] not in variants
                    or r["variant"] in groups[key]
                    or float(r["timeout_s"]) != timeout
                    or float(r["rss_limit_mib"]) != 256
                    or r["status"] not in ("pass", "timeout", "rss_exceeded_or_unknown")
                    or r["paired_status"] == "mismatch"):
                raise ValueError(f"{block}: invalid attempt {key}")
            groups[key][r["variant"]] = r
    expected = {(str(seed), str(rep), c, p) for seed in SEEDS for rep in range(repeats)
                for c in conditions for p in policies}
    if set(groups) != expected or any(set(g) != set(variants) for g in groups.values()):
        raise ValueError(f"{block}: matrix is incomplete")
    # Also independently audit complete records across repetitions, including
    # groups where a slower variant timed out.
    refs = {}
    for (seed, rep, c, p), group in groups.items():
        for row in group.values():
            if row["status"] != "pass":
                continue
            fingerprint = tuple(row[k] for k in LOGICAL)
            ref = (seed, c, p)
            if refs.setdefault(ref, fingerprint) != fingerprint:
                raise ValueError(f"{block}: different logical outcomes within workload {ref}")
    results = []
    for c in conditions:
        for p in policies:
            pairs = [g for (_, _, gc, gp), g in groups.items() if (gc,gp)==(c,p)]
            for i,v in enumerate(variants):
                attempts = [g[v] for g in pairs]
                passed = [r for r in attempts if r["status"]=="pass"]
                ms = [float(r["wall_ms"]) for r in passed]
                time_med, time_min, time_max = ratio_stats(ms)
                # Compare both adjacent mechanisms and indexed baseline.
                # The first method can be an exhaustive reference.
                comparisons = list(dict.fromkeys(([variants[i-1]] if i else []) +
                    (["index"] if "index" in variants and v!="index" and v!="exact" and i>0 else [])))
                for base in comparisons or [""]:
                    matched = [(g[base],g[v]) for g in pairs if base and
                               g[base]["status"]==g[v]["status"]=="pass"]
                    speed = [float(a["wall_ms"])/float(b["wall_ms"]) for a,b in matched]
                    speed_med, speed_min, speed_max = ratio_stats(speed)
                    def reduction(k):
                        return med([1-float(b[k])/float(a[k]) for a,b in matched if float(a[k])>0])
                    results.append(dict(block=block,nodes=n,condition=c,policy=p,variant=v,
                        attempts=len(attempts),passes=len(passed),
                        timeouts=sum(r["status"]=="timeout" for r in attempts),
                        rss_failures=sum(r["status"]=="rss_exceeded_or_unknown" for r in attempts),
                        median_ms=time_med,min_ms=time_min,max_ms=time_max,
                        peak_rss_kib=max((int(r["peak_rss_kib"]) for r in passed),default=""),
                        median_local_pdr=med([float(r["local_pdr"]) for r in passed if r["local_pdr"]]),
                        median_local_timely=med([float(r["local_timely_ratio"]) for r in passed if r["local_timely_ratio"]]),
                        comparison=base,pairs=len(matched),median_speedup=speed_med,
                        min_speedup=speed_min,max_speedup=speed_max,
                        median_box_reduction=reduction("box_tests"),
                        median_chord_reduction=reduction("material_chord_tests"),
                        median_refit_reduction=reduction("index_refits")))
    return results


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root", type=Path, required=True, help="Directory containing BLOCK/capacity.csv")
    p.add_argument("--blocks", nargs="+", choices=BLOCKS, default=list(BLOCKS))
    p.add_argument("--out", type=Path, required=True)
    a = p.parse_args()
    rows = [r for b in a.blocks for r in summarize(b, a.root/b/"capacity.csv")]
    with a.out.open("x", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)
