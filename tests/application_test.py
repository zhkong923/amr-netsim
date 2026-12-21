#!/usr/bin/env python3
import csv
import math
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/"scripts"))
from application_study import Warehouse, measure, WARM, STOP, DEADLINE

# Optimized aisle candidate enumeration must exactly match the brute-force
# predicate, including radius boundaries, non-full rows and motion reversal.
for n in (2, 12, 48, 200):
    for condition in ("base","stationary"):
        world = Warehouse(n,42,condition)
        for t in (0, WARM, 2_500_000_000, STOP, 5_000_000_000):
            for s in range(n):
                assert world.peers(s,t)==[r for r in range(n) if r!=s and
                    math.dist(world.position(s,t),world.position(r,t))<=6]
# Two static robots 5 m apart. One successful warmup update, a newer
# successful late update and a weak reverse update. Unknown peers count.
w = Warehouse(2, 42, "stationary")
def row(g, s, r, t, outcome):
    return dict(generated_ns=g, source=s, receiver=r, completed_ns=t, outcome=outcome)
cohort = {(WARM,0,1),(WARM,1,0),(WARM+1,0,1)}
rows = [row(WARM-100_000_000,0,1,WARM,"received"),
        row(WARM,1,0,WARM+1,"weak"),
        row(WARM,0,1,WARM+DEADLINE+1,"received")]
m = measure(w, rows, cohort)
assert m["local_pdr"] == 1/3 and m["timely_fraction"] == 0
assert m["local_unserved"] == 1 and m["local_weak"] == 1
assert m["peer_samples"] == 300 and m["known_samples"] == 150
assert m["fresh_samples"] == 11 and m["all_fresh_node_samples"] == 11
# Delivery after measurement is still counted for generation-time cohort
# but not for in-window time sampled freshness.
m = measure(w, [row(STOP-1,0,1,STOP+1,"received")], {(STOP-1,0,1)})
assert m["timely_fraction"] == 1 and m["fresh_samples"] == 0
# Paired C++ execution verifies actual trace integration and denominator.
with tempfile.TemporaryDirectory() as tmp:
    out = Path(tmp)/"run"
    subprocess.run([sys.executable, str(ROOT/"scripts/application_study.py"),
                    "--exe", str(Path(sys.argv[1]).resolve()), "--nodes","12",
                    "--seeds","42","--conditions","base","--out",str(out)], check=True)
    with (out/"application.csv").open() as f:
        a,b,c = list(csv.DictReader(f))
    assert all(x["status"]=="pass" and x["local_unserved"]=="0" for x in (a,b,c))
    for k in ("local_expected","peer_samples","updates","node_samples"):
        assert a[k]==b[k]==c[k], k
    assert int(a["generated"]) == int(a["updates"])
    assert int(b["generated"]) == int(c["generated"])
    assert int(c["ack_attempts"]) > 0 and int(b["ack_attempts"]) == 0
