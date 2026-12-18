#!/usr/bin/env python3
"""Independent analytic audit of effective object crossing losses in packet traces."""
import argparse
import csv
import math
from pathlib import Path
import subprocess

BASE = """map 20 12
duration 4.2
sample 0.1
set obstruction_model 1
set tx_dbm 20
set reference_db 40
set exponent 2
set sensitivity_dbm -60
set noise_dbm -110
set cw 0
set static_loss_db 3
set static_loss_db_per_m 2
set mobile_loss_db 5
set mobile_loss_db_per_m 4
robot 0 0.4 2 5
robot 1 0.4 12 5
"""

def cases():
    yield "clear", "", lambda t: 0
    yield "thin", "rect 4 4 4.5 6", lambda t: 4
    yield "thick", "rect 4 4 6 6", lambda t: 7
    yield "two", "rect 4 4 4.5 6\nrect 6 4 7 6", lambda t: 9
    yield "override", "rect 4 4 6 6 9 4", lambda t: 17
    yield "disc", "disc 7 5 1", lambda t: 7
    yield "disc_offset", "disc 7 5.6 1 2 5", lambda t: 10
    yield "disc_tangent", "disc 7 6 1", lambda t: 0
    yield "rect_edge", "rect 4 5 6 6", lambda t: 0
    yield "vertex_tangent", "polygon 3 4 5 5 6 3 6", lambda t: 0
    yield "clockwise", "polygon 4 4 4 4 6 6 6 6 4", lambda t: 7
    yield "diagonal_polygon", "polygon 4 4 4 6 4 7 6 5 6 2 3", lambda t: 8
    yield "endpoint_inside", "disc 2 5 1", lambda t: 5
    yield "mobile", "robot 2 0.5 7 5", lambda t: 9
    yield "mobile_override", "robot 2 0.5 7 5 8 20", lambda t: 28
    yield "mixed", "rect 4 4 6 6 9 4\nrobot 2 0.5 7 5 8 20", lambda t: 45
    yield "legacy", "rect 4 4 6 6 9 4\nrect 8 4 9 6 99 99", lambda t: 3
    def crossing(t):
        offset = abs(t-2)
        return 8 + 40*math.sqrt(0.25-offset**2) if offset < 0.5 else 0
    yield "crossing", "robot 2 0.5 7 3 8 20\nwaypoint 2 4 7 7", crossing

def run(exe, out):
    out.mkdir(parents=True, exist_ok=False)
    records = []
    for name, objects, expected_loss in cases():
        source = out / (name + ".amr")
        base = BASE.replace("obstruction_model 1", "obstruction_model 0") if name=="legacy" else BASE
        source.write_text(base + objects + "\ntraffic 0 1 0 0.1 " +
                          ("41" if name=="crossing" else "1") + " 256\n")
        for indexed in (False, True):
            trace = out / (name + ("_indexed" if indexed else "_exact"))
            subprocess.run([str(exe.resolve()), str(source), str(trace)] +
                           (["--indexed"] if indexed else []),
                           check=True, stdout=subprocess.DEVNULL, timeout=30)
            with (trace / "deliveries.csv").open() as f:
                rows = list(csv.DictReader(f))
            if len(rows) != (41 if name=="crossing" else 1):
                raise RuntimeError(f"{name}: unexpected rows")
            for row in rows:
                t = int(row["tx_start_ns"])/1e9
                loss = expected_loss(t)
                expected = -40-loss
                actual = float(row["power_dbm"])
                outcome = "weak" if expected < -60 else "received"
                if (row["source"] != "0" or row["receiver"] != "1" or
                    not math.isclose(actual,expected,rel_tol=0,abs_tol=1e-8) or
                    not math.isclose(float(row["min_sinr_db"]),expected+110,rel_tol=0,abs_tol=1e-8) or
                    row["outcome"] != outcome):
                    raise RuntimeError(f"{name}: expected {expected}, actual {row}")
                records.append(dict(case=name,indexed=int(indexed),tx_time_s=t,
                                    expected_loss_db=loss,expected_dbm=expected,actual_dbm=actual,
                                    abs_error_db=abs(expected-actual),outcome=outcome))
    with (out/"audit.csv").open("w",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(records[0]))
        writer.writeheader()
        writer.writerows(records)
    print(f"Material PASS: {len(list(cases()))} cases, {len(records)} receiver-copy checks; "
          f"max abs error {max(r['abs_error_db'] for r in records):.3g} dB")
    return records

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe",type=Path,default=Path("build/amr_scenario"))
    p.add_argument("--out",type=Path,required=True)
    args=p.parse_args()
    run(args.exe,args.out)
