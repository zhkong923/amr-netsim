"""Profile generation, evidence labels and actual paired simulation checks."""
import sys
import tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from industrial_sensitivity import run,profiles,measurement_rows,ProfileWarehouse

ps=list(profiles())
assert len(ps)==16  # baseline + eight measured slopes + four loss controls + three chord settings
assert len(measurement_rows())==8
a=ProfileWarehouse(12,42,ps[0])
for p in ps:
    w=ProfileWarehouse(12,42,p)
    assert a.cohort()==w.cohort()
    source=w.scene("broadcast")
    for k,v in w.parameters.items():
        assert [l for l in source.splitlines() if l.startswith(f"set {k} ")]==[f"set {k} {v}"]
with tempfile.TemporaryDirectory() as tmp:
    rows=run(Path(sys.argv[1]),Path(tmp)/"sensitivity",nodes=(12,),seeds=(42,),policies=("broadcast",))
    assert len(rows)==len(ps)
    assert all(r["status"]=="pass" and 0<=r["local_pdr"]<=1 for r in rows)
    assert len({r["local_expected"] for r in rows})==1
    assert rows[0]["profile_origin"]=="project baseline"
