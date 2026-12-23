"""AMR-only regression of controlled fan-in fixture and cohort accounting."""
import csv
import sys
import tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from validate_ns3_contention import run, decode_ns3
with tempfile.TemporaryDirectory() as folder:
    out=Path(folder)/"result"
    run(Path(sys.argv[1]),None,out,[42])
    with (out/"metrics.csv").open() as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==10 and all(r["ns3_status"]=="not_run" and not r["ns3_pdr"] for r in rows)
    values={(r["case"],int(r["unicast"])):r for r in rows}
    def value(case,policy,key): return float(values[case,policy][key])
    for policy in (0,1):
        assert value("hidden_stagger",policy,"amr_pdr")==1
        assert value("visible_sync",policy,"amr_pdr")>value("hidden_sync",policy,"amr_pdr")
        assert value("visible_heavy",policy,"amr_timely")<value("visible_sync",policy,"amr_timely")
    assert value("hidden_sync",1,"amr_pdr")>value("hidden_sync",0,"amr_pdr")
    try:
        decode_ns3("source,sequence,generated_ns,accepted,received,duplicates,delay_ns\n",False,5000)
    except ValueError:
        pass
    else:
        raise AssertionError("accepted missing records")
