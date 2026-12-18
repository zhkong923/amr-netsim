#!/usr/bin/env python3
"""Paired synthetic MAC experiments on hidden and sensed senders."""
import argparse
import csv
from pathlib import Path
import re
import subprocess
from analyze_neighbors import load

ROOT=Path(__file__).resolve().parents[1]
def run(exe,out,seeds):
    out.mkdir(parents=True,exist_ok=False)
    base=(ROOT/"scenarios/reliable_lab.amr").read_text()
    rows=[]
    for cca in (-57,-65):
        for cw in (0,15):
            for seed in seeds:
                for enabled in (0,1):
                    name=f"cca{cca}_cw{cw}_s{seed}_ack{enabled}"
                    text=base
                    for k,v in dict(cca_dbm=cca,cw=cw,seed=seed,ack_enabled=enabled).items():
                        text,n=re.subn(rf"(?m)^set {k} \S+$",f"set {k} {v}",text)
                        if n!=1: raise RuntimeError(f"missing unique parameter {k}")
                    scene=out/(name+".amr")
                    scene.write_text(text)
                    trace=out/name
                    subprocess.run([str(exe.resolve()),str(scene),str(trace),"--indexed"],
                                   check=True,stdout=subprocess.DEVNULL,timeout=30)
                    with (trace/"summary.csv").open() as f:
                        _,r=csv.DictReader(f)
                    neighbor,_=load(trace)
                    row=dict(cca_dbm=cca,cw=cw,seed=seed,ack_enabled=enabled,
                             **{k:r[k] for k in ("intended_copies","received_copies","pdr_resolved","mean_delay_ms",
                                "data_attempts","unicast_failed_attempts","retries","duplicate_data",
                                "ack_attempts","ack_received","ack_failed","ack_suppressed","ack_timeouts",
                                "retry_exhausted","unfinished_packets")},
                             **neighbor)
                    rows.append(row)
    with (out/"summary.csv").open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
    return rows

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe",type=Path,default=ROOT/"build/amr_scenario")
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--seeds",nargs="+",type=int,default=[42,43,44])
    a=p.parse_args()
    if len(set(a.seeds))!=len(a.seeds): p.error("seeds must be distinct")
    rows=run(a.exe,a.out,a.seeds)
    print(f"{len(rows)} cases passed exact indexed/witness trace validation")
    for cca in (-57,-65):
        for cw in (0,15):
            for enabled in (0,1):
                group=[r for r in rows if (r["cca_dbm"],r["cw"],r["ack_enabled"])==(cca,cw,enabled)]
                print(cca,cw,enabled,"PDR",sum(float(r["pdr_resolved"]) for r in group)/len(group),
                      "attempts",sum(int(r["data_attempts"]) for r in group)/len(group),
                      "fresh",sum(r["fresh_fraction"] for r in group)/len(group))
