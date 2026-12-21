"""AMR control and strict parser tests; does not claim ns-3 execution."""
import sys
import tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from validate_ns3_wifi import run,decode_ns3

header="sequence,received,duplicates,delay_ns\n"
good=header+"".join(f"{i},1,0,1000\n" for i in range(10))
assert len(decode_ns3(good))==10
for bad in (good+"0,1,0,1000\n", good.replace("9,1,0,1000\n",""), good.replace("0,1,0,1000","0,0,0,1000"),
            good.replace("0,1,0,1000","0,1,0,-1")):
    try:
        decode_ns3(bad)
    except ValueError:
        pass
    else:
        raise AssertionError("invalid reference accepted")

with tempfile.TemporaryDirectory() as tmp:
    rows=run(Path(sys.argv[1]),Path(tmp)/"wifi",seeds=(42,))
    assert len(rows)==120
    assert all(r["status"]=="not_run" and r["ns3_received"] is None for r in rows)
    for u in (0,1):
        group=[r for r in rows if r["unicast"]==u and r["crossing"]]
        assert [r["amr_received"] for r in group]==[1,1,1,1,0,0,0,1,1,1]
