#!/usr/bin/env python3
"""Controlled isolated-frame behavior audit; optional real ns-3 Wi-Fi reference."""
import argparse
import csv
import io
import math
from pathlib import Path
import subprocess

COUNT = 10
SEQUENCES = set(range(COUNT))
CASES = (
    ("near", 2, 0, False),
    ("aisle", 10, 0, False),
    ("far_clear", 40, 0, False),
    ("out_of_range", 1000, 0, False),
    ("static_loss", 10, 45, False),
    ("crossing", 10, 45, True),
)


def scenario(distance, loss, crossing, unicast, seed):
    lines = [f"map {distance+10} 10", "duration 4.2", "sample 0.1",
             f"set seed {seed}", "set bitrate_bps 6000000", "set tx_dbm 20",
             "set reference_db 40", "set exponent 2", "set sensitivity_dbm -70",
             "set noise_dbm -95", "set sinr_threshold_db 10",
             f"set ack_enabled {int(unicast)}", "set retry_limit 3",
             f"set static_loss_db {loss if not crossing else 0}",
             f"set mobile_loss_db {loss if crossing else 0}",
             "robot 0 0.1 2 5", f"robot 1 0.1 {distance+2} 5"]
    if crossing:
        lines.extend(["robot 2 0.4 7 2", "waypoint 2 4 7 8"])
    elif loss:
        lines.append("rect 5 4.5 6 5.5")
    lines.append(f"traffic 0 {1 if unicast else 'broadcast'} 1 0.2 {COUNT} 256")
    return "\n".join(lines)+"\n"


def expected(distance, loss, crossing, sequence):
    generation = 1+0.2*sequence
    blocked = (abs(2+1.5*generation-5) <= .4) if crossing else bool(loss)
    power = 20-40-20*math.log10(distance)-(loss if blocked else 0)
    return blocked, power, int(power >= -70 and power+95 >= 10)


def amr_rows(trace):
    result = {}
    with (trace/"deliveries.csv").open() as f:
        for row in csv.DictReader(f):
            if row["source"] != "0" or row["receiver"] != "1":
                continue  # silent moving blocker is not part of compared cohort
            g = int(row["generated_ns"])
            seq, error = divmod(g-1_000_000_000, 200_000_000)
            if error or seq not in SEQUENCES or seq in result:
                raise ValueError("invalid AMR sequence")
            result[seq] = row
    if set(result) != SEQUENCES:
        raise ValueError("AMR incomplete cohort")
    return result


def decode_ns3(stdout):
    result = {}
    for row in csv.DictReader(io.StringIO(stdout)):
        i, received, duplicates = (int(row[k]) for k in ("sequence","received","duplicates"))
        delay = int(row["delay_ns"]) if row["delay_ns"] else None
        if (i not in SEQUENCES or i in result or received not in (0,1) or duplicates < 0
                or (not received and duplicates) or (delay is not None) != bool(received)
                or (delay is not None and delay < 0)):
            raise ValueError("invalid ns-3 row")
        result[i] = received, duplicates, delay
    if set(result) != SEQUENCES:
        raise ValueError("ns-3 incomplete cohort")
    return result


def run(exe, out, probe=None, seeds=(42,43,44)):
    if not seeds or len(set(seeds)) != len(seeds) or any(s <= 0 or s > 2**31-1 for s in seeds):
        raise ValueError("invalid seed list")
    out.mkdir(parents=True, exist_ok=False)
    records = []
    for seed in seeds:
        for name,d,loss,crossing in CASES:
            for unicast in (False,True):
                case = f"{name}_{'unicast' if unicast else 'broadcast'}_s{seed}"
                source = out/(case+".amr")
                source.write_text(scenario(d,loss,crossing,unicast,seed))
                trace = out/case
                subprocess.run([str(exe.resolve()), str(source), str(trace), "--indexed"],
                               check=True,stdout=subprocess.DEVNULL,timeout=30)
                rows = amr_rows(trace)
                ns = {}
                if probe:
                    command = [str(probe.resolve()),f"--distance={d}",f"--extra={loss}",
                               f"--crossing={int(crossing)}",f"--unicast={int(unicast)}",f"--seed={seed}"]
                    p = subprocess.run(command, capture_output=True,text=True,timeout=30)
                    (out/(case+".ns3.log")).write_text(p.stdout+p.stderr)
                    p.check_returncode()
                    ns = decode_ns3(p.stdout)
                for seq,row in sorted(rows.items()):
                    blocked,power,wanted = expected(d,loss,crossing,seq)
                    actual=float(row["power_dbm"])
                    got=int(row["outcome"]=="received")
                    if (not math.isclose(actual,power,abs_tol=1e-8,rel_tol=0)
                            or int(row["static_blocked"]) != (blocked and not crossing)
                            or int(row["mobile_blocked"]) != (blocked and crossing)
                            or got != wanted):
                        raise RuntimeError(f"{case}/{seq}: AMR control disagrees: {row}")
                    received,dupes,delay=ns.get(seq,(None,None,None))
                    records.append(dict(case=case,seed=seed,distance_m=d,excess_loss_db=loss,
                        crossing=int(crossing),unicast=int(unicast),sequence=seq,blocked=int(blocked),
                        expected_power_dbm=power,amr_power_dbm=actual,
                        expected_received=wanted,amr_received=got,
                        amr_delay_ns=int(row["completed_ns"])-int(row["generated_ns"]) if got else None,
                        ns3_received=received,ns3_duplicates=dupes,ns3_delay_ns=delay,
                        status=("not_run" if not probe else "match" if received==got else "different")))
    with (out/"comparison.csv").open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=list(records[0]));w.writeheader();w.writerows(records)
    print(f"AMR control PASS: {len(records)} receiver copies")
    if not probe:
        print("ns-3 NOT RUN (provide actual compiled probe)")
    else:
        differences=sum(r["status"]=="different" for r in records)
        print(f"ns-3 observed delivery differences: {differences}/{len(records)}; see CSV")
        if differences: raise RuntimeError("controlled delivery comparison differed; raw CSV retained")
    return records


if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe", type=Path, default=Path("build/amr_scenario"))
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--ns3-probe", type=Path)
    p.add_argument("--seeds", nargs="+",type=int,default=[42,43,44])
    a=p.parse_args()
    run(a.exe,a.out,a.ns3_probe,a.seeds)
