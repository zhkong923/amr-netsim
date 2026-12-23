#!/usr/bin/env python3
"""Bounded, streaming capacity experiment for the v1.5 warehouse workload.

Application denominator is independent of the network policy. No trace export
or sampling of AoI: this measures simulation capacity and timely delivery.
"""
import argparse
import csv
import io
import math
import resource
import subprocess
import time
from pathlib import Path

from application_study import Warehouse, WARM, STOP, POLICIES, CONDITIONS

METHODS = ("index", "witness_cache")
# Each scan variant disables only the material candidate traversal. The
# Boolean evaluator, MAC, traffic, and certificate settings stay identical.
VARIANTS = {m: (m, False, 0, 0) for m in ("exact", "index", "index_cache", "split_cache", "witness_cache")}
VARIANTS.update({m+"_scan": (m, True, 0, 0) for m in VARIANTS.copy()})
VARIANTS.update({
    "index_swept10": ("index",False,10,0),
    "witness_swept10": ("witness_cache",False,10,0),
    "witness_swept50": ("witness_cache",False,50,0),
    "witness_candidates50": ("witness_cache",False,0,50),
    "witness_swept10_candidates50": ("witness_cache",False,10,50),
    "witness_swept10_candidates250": ("witness_cache",False,10,250),
})
# Identical variants except for the conservative fast box predicate.
FAST_VARIANTS = {
    "index_fast": "index",
    "witness_fast": "witness_cache",
    "witness_swept10_fast": "witness_swept10",
    "witness_swept10_candidates250_fast": "witness_swept10_candidates250",
}
VARIANTS.update({name: VARIANTS[base] for name, base in FAST_VARIANTS.items()})
SHARED_VARIANTS = {
    "witness_swept10_shared": "witness_swept10",
    "witness_swept10_fast_shared": "witness_swept10_fast",
    "witness_swept10_candidates250_fast_shared": "witness_swept10_candidates250_fast",
}
VARIANTS.update({name: VARIANTS[base] for name, base in SHARED_VARIANTS.items()})
FAST_VARIANTS.update({name: base for name, base in SHARED_VARIANTS.items() if base in FAST_VARIANTS})
POWER_VARIANTS = {"witness_swept10_fast_shared_power": "witness_swept10_fast_shared"}
VARIANTS.update({name: VARIANTS[base] for name,base in POWER_VARIANTS.items()})
FAST_VARIANTS.update(POWER_VARIANTS)
SHARED_VARIANTS.update(POWER_VARIANTS)
OUTCOMES = ("received", "weak", "interference", "half_duplex", "queue_dropped")
ACK = ("unfinished_packets", "data_attempts", "unicast_failed_attempts",
       "retries", "duplicate_data", "ack_attempts", "ack_received", "ack_failed",
       "ack_suppressed", "ack_timeouts", "retry_exhausted")
LOCAL = ("r6_intended", "r6_received", "r6_weak", "r6_interference",
         "r6_half", "r6_queue", "r6_timely", "r6_mean_delay_ms")
LOGICAL = ("generated", "started", "completed", "intended", *OUTCOMES,
           "pending", "events", "fingerprint", *ACK, *LOCAL)
FIELDS = ("nodes", "seed", "condition", "policy", "method", "variant", "repeat", "status",
          "paired_status", "timeout_s", "rss_limit_mib", "process_seconds", "sim_seconds", "expected_copies",
          "expected_local", *LOGICAL, "local_pdr", "local_timely_ratio",
          "confirmed_fraction", "wall_ms", "peak_rss_kib", "sim_seconds_per_wall_second",
          "queries", "checks", "cache_hits", "certificate_replacements",
          "box_tests", "static_hits", "mobile_hits", "witness_tests", "witness_hits",
          "material_box_tests", "material_chord_tests", "index_refits", "sweep_ms", "candidate_ms",
          "material_candidate_hits", "material_candidate_misses", "material_candidate_oversize", "fast_bvh", "shared_channel_sum", "channel_sum_passes", "binary_power_cache", "power_cache_hits", "power_cache_misses")


def decode(stdout, row, code, rss_mib, expected_generated):
    data, = csv.DictReader(io.StringIO(stdout))
    return audit_metrics(data, row, code, rss_mib, expected_generated)


def audit_metrics(data, row, code, rss_mib, expected_generated):
    if any(data[k] != str(row[k]) for k in ("nodes", "seed", "method")):
        raise ValueError("row identity mismatch")
    row.update({k: data[k] for k in FIELDS if k in data and k not in
                ("nodes", "seed", "method")})
    def v(k):
        x = int(data[k])
        if x < 0:
            raise ValueError("negative counter")
        return x
    if (v("generated") != expected_generated or v("intended") != row["expected_copies"]
        or sum(v(k) for k in OUTCOMES) + v("pending") != v("intended")
        or v("r6_intended") != sum(v(k) for k in LOCAL[1:6])
        or not v("r6_timely") <= v("r6_received")
        or v("r6_intended") > row["expected_local"]
        or not v("completed") <= v("started") <= v("generated")):
        raise ValueError("copy accounting mismatch")
    if "variant" in row:
        _, _, sweep, candidate = VARIANTS[row["variant"]]
        if float(data.get("sweep_ms",0))!=sweep or float(data.get("candidate_ms",0))!=candidate:
            raise ValueError("spatial reuse interval mismatch")
        if int(data.get("fast_bvh",0)) != (row["variant"] in FAST_VARIANTS):
            raise ValueError("fast box predicate mismatch")
        if int(data.get("shared_channel_sum",0)) != (row["variant"] in SHARED_VARIANTS):
            raise ValueError("shared channel sum mismatch")
        if int(data.get("binary_power_cache",0)) != (row["variant"] in POWER_VARIANTS):
            raise ValueError("binary power cache mismatch")
        if row.get("condition")=="material" and int(data.get("power_cache_hits",0))+int(data.get("power_cache_misses",0)):
            raise ValueError("binary cache used for material attenuation")
    if row.get("condition") == "material":
        v("material_chord_tests"); v("material_box_tests")
        if row.get("variant","").endswith("_scan") and v("material_box_tests"):
            raise ValueError("material scan unexpectedly traversed spatial index")
    if row["policy"] == "local_ack":
        for k in ACK:
            v(k)
        if expected_generated:
            row["confirmed_fraction"] = v("ack_received") / expected_generated
    elif any(k in data for k in ACK):
        raise ValueError("unexpected ACK metrics")
    if row["expected_local"]:
        row["local_pdr"] = v("r6_received") / row["expected_local"]
        row["local_timely_ratio"] = v("r6_timely") / row["expected_local"]
    if code == 1 or v("pending") or int(data.get("unfinished_packets", 0)):
        return "incomplete"
    if code != 0:
        return f"exit_{code}"
    factor = row["nodes"]-1 if row["policy"] == "broadcast" else 1
    dropped, residual = divmod(v("queue_dropped"), factor)
    if residual or v("completed") + dropped != v("generated"):
        raise ValueError("terminal packet accounting mismatch")
    if row["policy"] == "local_ack" and (
            v("ack_received") + v("retry_exhausted") != v("completed")
            or v("ack_attempts") != v("ack_received") + v("ack_failed")
            or v("data_attempts") != v("started") + v("retries")
            or v("ack_received") > v("received")):
        raise ValueError("reliable packet accounting mismatch")
    if v("r6_intended") != row["expected_local"]:
        raise ValueError("resolved local cohort differs from independent demand")
    if not 0 < int(data["peak_rss_kib"]) <= rss_mib*1024:
        return "rss_exceeded_or_unknown"
    if not math.isfinite(float(data["wall_ms"])) or float(data["wall_ms"]) <= 0:
        raise ValueError("invalid timing")
    return "pass"


def run(exe, out, nodes, seeds, conditions, policies, timeout, rss_mib,
        variants=METHODS, repeats=1):
    if not variants or len(set(variants)) != len(variants) or repeats < 1:
        raise ValueError("invalid ablation variants/repeats")
    exe = exe.resolve()
    out.mkdir(parents=True, exist_ok=False)
    errors = False
    with (out/"capacity.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        writer.writeheader()
        for n in nodes:
            for seed in seeds:
                for condition in conditions:
                    world = Warehouse(n, seed, condition)
                    demand_all = demand_window = 0
                    for t, s in world.epochs:
                        count = len(world.peers(s, t))
                        demand_all += count
                        if WARM <= t < STOP:
                            demand_window += count
                    for policy in policies:
                        stem = f"n{n}_s{seed}_{condition}_{policy}"
                        scene = out/f"{stem}.amr"
                        scene.write_text(world.scene(policy))
                        broadcast = policy == "broadcast"
                        offered = len(world.epochs) if broadcast else demand_all
                        expected = offered*(n-1) if broadcast else offered
                        reference = None
                        for repeat in range(repeats):
                            offset = repeat % len(variants)
                            order = list(variants[offset:])+list(variants[:offset])
                            pair = []
                            for variant in order:
                                method, scan, sweep, candidate = VARIANTS[variant]
                                row = dict(nodes=n, seed=seed, condition=condition,
                                           policy=policy, method=method, variant=variant, repeat=repeat, expected_copies=expected,
                                           timeout_s=timeout, rss_limit_mib=rss_mib,
                                           expected_local=demand_window)
                                def limit():
                                    cap = 2*rss_mib*1024**2
                                    resource.setrlimit(resource.RLIMIT_AS, (cap, cap))
                                start = time.monotonic()
                                log = out/f"{stem}_r{repeat}_{variant}.log"
                                try:
                                    p = subprocess.run([str(exe), str(scene), method, "--application"] + (["--material-scan"] if scan else [])
                                                       + (["--swept-bvh-ms",str(sweep)] if sweep else [])
                                                       + (["--material-cache-ms",str(candidate)] if candidate else [])
                                                       + (["--fast-bvh"] if variant in FAST_VARIANTS else [])
                                                       + (["--shared-channel-sum"] if variant in SHARED_VARIANTS else [])
                                                       + (["--binary-power-cache"] if variant in POWER_VARIANTS else []),
                                                       capture_output=True, text=True, timeout=timeout,
                                                       preexec_fn=limit)
                                    log.write_text(p.stdout+p.stderr)
                                    if p.returncode in (0, 1):
                                        try:
                                            row["status"] = decode(p.stdout, row, p.returncode, rss_mib, offered)
                                        except (ValueError, KeyError, TypeError) as e:
                                            row["status"] = "invalid_metrics"
                                            with log.open("a") as l:
                                                l.write(f"\nAUDIT: {e}\n")
                                            errors = True
                                    else:
                                        row["status"] = f"exit_{p.returncode}"
                                except subprocess.TimeoutExpired as e:
                                    row["status"] = "timeout"
                                    def as_text(x):
                                        return x.decode(errors="replace") if isinstance(x, bytes) else x or ""
                                    log.write_text(as_text(e.stdout)+as_text(e.stderr)+"\nTIMEOUT\n")
                                row["process_seconds"] = round(time.monotonic()-start, 6)
                                pair.append(row)
                                print(n, seed, condition, policy, variant, repeat, row["status"],
                                      row.get("wall_ms", ""), flush=True)
                            passed = [r for r in pair if r["status"] == "pass"]
                            if reference is None and passed:
                                reference = passed[0]
                            mismatch = any(any(r.get(k) != reference.get(k) for k in LOGICAL)
                                           for r in passed)
                            errors |= mismatch
                            verdict = ("mismatch" if mismatch else "match" if len(passed) == len(pair)
                                       and len(pair) > 1 else "not_comparable")
                            for row in pair:
                                writer.writerow(dict(row, paired_status=verdict))
                            f.flush()
    if errors:
        raise RuntimeError("metric audit or paired equivalence failed; see CSV/logs")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe", type=Path, default=Path("build/amr_benchmark"))
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--nodes", type=int, nargs="+", default=[50, 200, 500])
    p.add_argument("--seeds", type=int, nargs="+", default=[42])
    p.add_argument("--conditions", nargs="+", choices=CONDITIONS, default=["base"])
    p.add_argument("--policies", nargs="+", choices=POLICIES, default=list(POLICIES))
    p.add_argument("--variants", nargs="+", choices=VARIANTS, default=list(METHODS))
    p.add_argument("--repeats", type=int, default=1)
    p.add_argument("--timeout", type=float, default=30)
    p.add_argument("--rss-mib", type=int, default=256)
    a = p.parse_args()
    if (any(not 2 <= n <= 10000 for n in a.nodes) or
        any(not 0 <= s <= 2**32-1 for s in a.seeds) or
        not math.isfinite(a.timeout) or a.timeout <= 0 or a.rss_mib < 16 or a.repeats < 1 or
        any(len(items) != len(set(items)) for items in
            (a.nodes, a.seeds, a.conditions, a.policies, a.variants))):
        p.error("invalid or duplicate workload/budget")
    run(a.exe, a.out, a.nodes, a.seeds, a.conditions, a.policies, a.timeout, a.rss_mib, a.variants, a.repeats)
