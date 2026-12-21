#!/usr/bin/env python3
"""Independent full-trace oracle for the streaming application capacity metrics."""
import csv
import math
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/"scripts"))
from application_capacity import run
from application_study import Warehouse, run_case

with tempfile.TemporaryDirectory() as tmp:
    base = Path(tmp)
    benchmark, scenario = (Path(x).resolve() for x in sys.argv[1:3])
    out = base/"capacity"
    run(benchmark, out, [12], [42], ["base", "tight_margin", "material"],
        ["broadcast", "local", "local_ack"], 20, 256)
    with (out/"capacity.csv").open() as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 18
    for r in rows:
        assert r["status"] == "pass" and r["paired_status"] == "match"
    for row in rows[::2]:
        world = Warehouse(12,42,row["condition"])
        full = run_case(scenario, world, row["policy"],
                        base/(row["condition"]+"_"+row["policy"]), 20, False)
        assert full["status"] == "pass"
        for streamed, traced in (("expected_local","local_expected"),
             ("r6_intended","local_resolved"), ("r6_received","local_received"),
             ("r6_weak","local_weak"), ("r6_interference","local_interference"),
             ("r6_half","local_half_duplex"), ("r6_queue","local_queue_full"),
             ("r6_timely","local_timely"), ("intended","intended_copies"),
             ("received","received_copies")):
            assert int(row[streamed]) == int(full[traced]), (streamed, row, full)
        assert math.isclose(float(row["local_pdr"]), full["local_pdr"])
        assert math.isclose(float(row["local_timely_ratio"]), full["timely_fraction"])
        if row["policy"] == "local_ack":
            for key in ("ack_attempts", "ack_received", "retry_exhausted", "retries"):
                assert int(row[key]) == int(full[key])
    # Timeout must be persisted, not mistaken for a successful zero-delivery run.
    run(benchmark, base/"timeout", [12], [42], ["base"], ["broadcast"], .000001, 256)
    with (base/"timeout"/"capacity.csv").open() as f:
        timed = list(csv.DictReader(f))
    assert all(r["status"] == "timeout" and r["paired_status"] == "not_comparable"
               and not r["local_pdr"] for r in timed)

    # Isolate the new candidate traversal from the Boolean certificate method;
    # all variants and repeated runs must preserve exact trace fingerprints.
    run(benchmark, base/"ablation", [12], [42], ["material"], ["local_ack"],
        20, 256, ("index_scan","index","split_cache","witness_cache_scan","witness_cache"), 2)
    with (base/"ablation"/"capacity.csv").open() as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==10
    assert all(r["status"]=="pass" and r["paired_status"]=="match" for r in rows)
    assert len({r["fingerprint"] for r in rows})==1
    for repeat in ("0","1"):
        cases={r["variant"]:r for r in rows if r["repeat"]==repeat}
        for method in ("index","witness_cache"):
            scan, opt=cases[method+"_scan"], cases[method]
            assert int(scan["material_box_tests"])==0 < int(opt["material_box_tests"])
            assert 0 < int(opt["material_chord_tests"]) < int(scan["material_chord_tests"])

    # Temporal bounding and material subset reuse are independently switchable.
    run(benchmark, base/"temporal", [12], [42], ["base","material"], ["local_ack"],
        20, 256, ("witness_cache","witness_swept10","witness_candidates50","witness_swept10_candidates50"), 1)
    with (base/"temporal"/"capacity.csv").open() as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==8
    assert all(r["status"]=="pass" and r["paired_status"]=="match" for r in rows)
    for r in rows:
        if r["condition"]=="material" and int(r["candidate_ms"]):
            assert int(r["material_candidate_hits"])>0
        if r["condition"]=="base":
            assert int(r["material_candidate_hits"])==0

    # Fast broad phase is a separate ablation, including cumulative material loss.
    run(benchmark, base/"fast", [12], [42], ["base","material"], ["local_ack"],
        20, 256, ("index","index_fast","witness_swept10_candidates250","witness_swept10_candidates250_fast"), 1)
    with (base/"fast"/"capacity.csv").open() as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==8
    assert all(r["status"]=="pass" and r["paired_status"]=="match" for r in rows)
    assert sum(int(r["fast_bvh"]) for r in rows)==4

    # Shared summation must retain ordered fingerprint and reduce passes.
    run(benchmark, base/"shared", [12], [42], ["base","material"], ["local_ack"],
        20, 256, ("witness_swept10_fast","witness_swept10_fast_shared"), 1)
    with (base/"shared"/"capacity.csv").open() as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==4
    assert all(r["status"]=="pass" and r["paired_status"]=="match" for r in rows)
    for i in (0,2):
        assert int(rows[i]["channel_sum_passes"])>int(rows[i+1]["channel_sum_passes"])

    run(benchmark, base/"power", [12], [42], ["base","material"], ["local_ack"],
        20, 256, ("witness_swept10_fast_shared","witness_swept10_fast_shared_power"), 1)
    with (base/"power"/"capacity.csv").open() as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==4
    assert all(r["status"]=="pass" and r["paired_status"]=="match" for r in rows)
    assert int(rows[1]["power_cache_hits"])>0
    assert int(rows[1]["power_cache_hits"])+int(rows[1]["power_cache_misses"])==int(rows[1]["queries"])
    assert int(rows[3]["power_cache_hits"])+int(rows[3]["power_cache_misses"])==0
