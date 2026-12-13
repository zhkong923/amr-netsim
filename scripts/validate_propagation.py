#!/usr/bin/env python3
"""Audit actual packet traces against independent controlled geometry/power expectations."""
import argparse
import csv
import math
from pathlib import Path
import subprocess

def cases():
    # Horizontal link, stationary endpoints. All static/mobile states are
    # prescribed independently of the AMR geometry engine.
    for d in (0.5, 1, 2, 5, 10, 20, 40):
        yield f"distance_{d:g}", d, 0, 0, False, False, False
    for loss in (0, 5, 10, 15, 20, 25, 30, 40):
        yield f"static_{loss}", 10, loss, 0, True, False, False
        yield f"mobile_{loss}", 10, 0, loss, False, True, False
    for sl, ml in ((0, 0), (5, 5), (10, 10), (20, 15), (30, 30)):
        yield f"both_{sl}_{ml}", 10, sl, ml, True, True, False
    yield "crossing", 10, 0, 25, False, True, True

def scene(d, sl, ml, static, mobile, crossing):
    lines = ["map 45 10", "duration 4.2", "sample 0.1",
             "set tx_dbm 20", "set reference_db 40", "set exponent 2",
             "set sensitivity_dbm -60", "set noise_dbm -110",
             "set sinr_threshold_db 10", "set cw 0",
             f"set static_loss_db {sl}", f"set mobile_loss_db {ml}",
             "robot 0 0.1 2 5", f"robot 1 0.1 {2+d} 5"]
    if static:
        lines += ["rect 4 4.5 5 5.5"]
    if mobile:
        if crossing:
            lines += ["robot 2 0.4 9 3", "waypoint 2 4 9 7"]
        else:
            lines += ["robot 2 0.4 9 5"]
    lines += ["traffic 0 1 0 0.1 41 256" if crossing else "traffic 0 1 0 0.1 1 256"]
    return "\n".join(lines) + "\n"

def external_powers(probe, distances):
    ds = sorted(set(d for d in distances if d > 1))
    result = subprocess.run([str(probe.resolve())], input="".join(f"{d}\n" for d in ds),
                            text=True, capture_output=True, check=True, timeout=30)
    powers = {}
    for row in csv.reader(result.stdout.splitlines()):
        d, p = map(float, row)
        if d in powers or not math.isfinite(p):
            raise RuntimeError("invalid ns-3 probe response")
        powers[d] = p
    if set(powers) != set(ds):
        raise RuntimeError("ns-3 probe did not return exactly the requested distances")
    return powers

def run(exe, out, probe=None):
    out.mkdir(parents=True, exist_ok=False)
    specs = list(cases())
    powers = external_powers(probe, [c[1] for c in specs]) if probe else {}
    records = []
    for name, d, sl, ml, static, mobile, crossing in specs:
        source = out / (name + ".amr")
        source.write_text(scene(d, sl, ml, static, mobile, crossing))
        trace = out / name
        subprocess.run([str(exe.resolve()), str(source), str(trace), "--indexed"],
                       check=True, stdout=subprocess.DEVNULL, timeout=30)
        with (trace / "deliveries.csv").open() as f:
            rows = list(csv.DictReader(f))
        if len(rows) != (41 if crossing else 1):
            raise RuntimeError(f"{name}: unexpected delivery count")
        for row in rows:
            t = int(row["tx_start_ns"]) / 1e9
            if row["source"] != "0" or row["receiver"] != "1":
                raise RuntimeError(f"{name}: unexpected link")
            # Moving robot y=3+t, x=9 (inside horizontal segment);
            # blocked iff its center is within radius of y=5.
            mb = mobile and (not crossing or abs(3+t-5) <= 0.4+1e-9)
            attenuation = sl*static + ml*mb
            expected = 20-40-20*math.log10(max(d, 1))-attenuation
            actual = float(row["power_dbm"])
            sinr = float(row["min_sinr_db"])
            outcome = "weak" if expected < -60 else "received"
            if (int(row["static_blocked"]) != static or int(row["mobile_blocked"]) != mb
                    or not math.isclose(actual, expected, rel_tol=0, abs_tol=1e-8)
                    or not math.isclose(sinr, expected+110, rel_tol=0, abs_tol=1e-8)
                    or row["outcome"] != outcome):
                raise RuntimeError(f"{name}: analytic disagreement: {row}")
            external = powers[d]-attenuation if d in powers else None
            if external is not None and not math.isclose(actual, external, rel_tol=0, abs_tol=1e-8):
                raise RuntimeError(f"{name}: ns-3 disagreement: {actual} vs {external}")
            records.append(dict(case=name, distance_m=d, tx_time_s=t,
                                static_loss_db=sl, mobile_loss_db=ml,
                                static_blocked=int(static), mobile_blocked=int(mb),
                                expected_dbm=expected, actual_dbm=actual,
                                analytic_abs_error_db=abs(expected-actual),
                                ns3_composed_dbm=external,
                                ns3_abs_error_db=abs(actual-external) if external is not None else None,
                                outcome=outcome))
    if {r["mobile_blocked"] for r in records if r["case"] == "crossing"} != {0, 1}:
        raise RuntimeError("crossing failed to exercise both geometry states")
    with (out / "audit.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(records[0]))
        writer.writeheader()
        writer.writerows(records)
    print(f"Analytic PASS: {len(specs)} cases, {len(records)} packet copies; "
          f"max abs error {max(r['analytic_abs_error_db'] for r in records):.3g} dB")
    print(f"ns-3 PASS: {sum(r['ns3_abs_error_db'] is not None for r in records)} shared-domain copies"
          if probe else "ns-3 NOT RUN (probe not supplied)")
    return records

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe", type=Path, default=Path("build/amr_scenario"))
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--ns3-probe", type=Path)
    a = p.parse_args()
    run(a.exe, a.out, a.ns3_probe)
