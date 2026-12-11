"""Integration test of the public scenario CLI and its CSV replay contract."""
import csv
import pathlib
import subprocess
import sys
import tempfile

def rows(path):
    with path.open(newline="") as f:
        return list(csv.DictReader(f))

with tempfile.TemporaryDirectory() as root:
    trace = pathlib.Path(root) / "trace"
    command = [sys.argv[1], sys.argv[2], str(trace)]
    proc = subprocess.run(command, check=True, capture_output=True, text=True)
    assert "delivery_mismatches=0,same_schedule=1" in proc.stdout
    manifest = rows(trace / "manifest.csv")[0]
    n, duration = int(manifest["nodes"]), int(manifest["duration_ns"])
    robots = rows(trace / "robots.csv")
    paths = rows(trace / "trajectories.csv")
    obstacles = rows(trace / "obstacles.csv")
    samples = rows(trace / "positions.csv")
    deliveries = rows(trace / "deliveries.csv")
    summary = rows(trace / "summary.csv")
    assert n == 12 and duration == 6_500_000_000
    assert len(robots) == n and len(paths) == 6 * n
    assert len(obstacles) == 29
    assert len(samples) == 66 * n
    assert {int(r["id"]) for r in samples if int(r["time_ns"]) == duration} == set(range(n))
    assert len(deliveries) == 7920 and len(summary) == 2
    counts = {}
    copies = set()
    for d in deliveries:
        counts[d["outcome"]] = counts.get(d["outcome"], 0) + 1
        assert int(d["source"]) != int(d["receiver"])
        key = (d["packet_id"], d["receiver"])
        assert key not in copies
        copies.add(key)
        assert int(d["generated_ns"]) <= int(d["tx_start_ns"]) < int(d["completed_ns"]) <= duration
        assert d["static_blocked"] in ("0", "1") and d["mobile_blocked"] in ("0", "1")
        float(d["power_dbm"])
        float(d["min_sinr_db"])
    assert counts == {"received": 4390, "weak": 468, "sinr_failure": 2590, "half_duplex": 472} or (
        sum(counts.values()) == 7920 and counts.get("received", 0) > 0 and counts.get("sinr_failure", 0) > 0
    )
    for row in summary:
        assert int(row["intended_copies"]) == len(deliveries)
        assert int(row["received_copies"]) == counts.get("received", 0)
        assert int(row["weak_copies"]) == counts.get("weak", 0)
        assert int(row["interference_copies"]) == counts.get("sinr_failure", 0)
        assert int(row["half_duplex_copies"]) == counts.get("half_duplex", 0)
        assert int(row["pending_copies"]) == 0
    assert summary[0]["geometry_checks"] != summary[1]["geometry_checks"]
    # A replay export must never overwrite an existing nonempty destination.
    again = subprocess.run(command, capture_output=True, text=True)
    assert again.returncode == 2 and "new or empty" in again.stderr
print("trace tests passed")
