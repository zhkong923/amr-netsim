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
