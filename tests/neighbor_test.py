"""Analytic age/expiry test and a real reliable-scenario trace audit."""
import csv
import math
import shutil
from pathlib import Path
import subprocess
import sys
import tempfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from analyze_neighbors import analyze, load
from replay import load_trace, build

ms=1_000_000
def event(src,rx,g,t,result="received"):
    return dict(source=src,receiver=rx,generated_ns=g*ms,completed_ns=t*ms,outcome=result)
# Horizon 100 ms. Link 0→1 discovered at 10, expires at 30, rediscovered at 50,
# expires at 70. Last generation times 0 and 40. Unknown first 10 ms.
rows=[event(0,1,0,10),event(1,0,0,15,"weak"),event(0,1,40,50)]
summary,links=analyze(rows,100*ms,20*ms,25*ms)
a,b=links
assert a["discoveries"]==2 and a["expirations"]==2 and a["active_at_end"]==0
assert a["active_ns"]==40*ms and a["fresh_ns"]==30*ms and a["observed_ns"]==90*ms
assert math.isclose(a["mean_aoi_ms"], (40*30+50*35)/90)
assert b["mean_aoi_ms"] is None and b["unknown_ns"]==100*ms
assert summary["discovered_links"]==1 and summary["intended_links"]==2
assert summary["fresh_fraction"]==0.15 and summary["active_fraction"]==0.2
# Exactly at timeout, old entry expires and is rediscovered; old data cannot lower AoI.
s,l=analyze([event(0,1,5,10),event(0,1,0,30)],40*ms,20*ms,10*ms)
assert l[0]["discoveries"]==2 and l[0]["expirations"]==1 and l[0]["aoi_end_ms"]==35
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    subprocess.run([sys.argv[1],sys.argv[2],str(root/"recover"),"--indexed"],check=True)
    source=Path(sys.argv[2]).read_text().replace("set ack_enabled 1","set ack_enabled 0")
    (root/"control.amr").write_text(source)
    subprocess.run([sys.argv[1],str(root/"control.amr"),str(root/"control"),"--indexed"],check=True)
    with (root/"recover/summary.csv").open() as f:
        exact,cached=csv.DictReader(f)
    with (root/"control/summary.csv").open() as f:
        control,_=csv.DictReader(f)
    assert int(cached["received_copies"])==10 and int(control["received_copies"])==0
    assert int(cached["retries"])>0 and cached["unfinished_packets"]=="0"
    assert exact["ack_received"]==cached["ack_received"]=="10"
    with (root/"recover/attempts.csv").open() as f:
        attempts=list(csv.DictReader(f))
    assert sum(a["kind"]=="ack" for a in attempts)==int(cached["ack_attempts"])
    assert sum(a["kind"]=="data" for a in attempts)==int(cached["data_attempts"])
    s,_=load(root/"recover")
    assert s["discovered_links"]==2 and s["fresh_fraction"]>0
    assert load_trace(root/"recover")["neighbor"]==s
    assert load(root/"control")[0]["discovered_links"]==0
    node=shutil.which("node")
    if node:
        replay=root/"recover.html"
        build(root/"recover",replay)
        subprocess.run([node,str(Path(__file__).resolve().parent/"replay_ui_test.js"),str(replay)],check=True)
print("neighbor analysis and reliable scenario tests passed")
