#!/usr/bin/env python3
"""Independent distance cohort/forced replacement smoke test."""
import csv
import io
import pathlib
import subprocess
import sys
import tempfile

exe=pathlib.Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory() as work:
    path=pathlib.Path(work)/"case.amr"
    path.write_text("""map 20 10
duration 1
sample 0.1
robot 0 0.1 2 5
robot 1 0.1 5 5
robot 2 0.1 10 5
set static_loss_db 0
set mobile_loss_db 0
traffic 0 broadcast 0 0.1 1 256
""")
    rows=[]
    for method, opts in [("index",[]),("witness_cache",["--cache-slots","1"])]:
        out=subprocess.check_output([str(exe),str(path),method,"--local",*opts],text=True)
        row,=csv.DictReader(io.StringIO(out))
        assert row["intended"]=="2" and row["received"]=="2"
        for r,n in [(4,1),(6,1),(10,2),(20,2)]:
            assert int(row[f"r{r}_intended"])==int(row[f"r{r}_received"])==n
        rows.append(row)
    assert rows[0]["fingerprint"]==rows[1]["fingerprint"]
    assert rows[1]["certificate_slots"]=="1"
    assert rows[1]["certificate_replacements"]=="1"
    assert rows[1]["certificate_empty"]=="1"
    assert rows[1]["queries"]=="2"
