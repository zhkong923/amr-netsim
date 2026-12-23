#!/usr/bin/env python3
"""Preregistered MAC sensitivity: matched attempt caps and moving warehouse."""
import argparse
import csv
import statistics
import subprocess
from pathlib import Path

from validate_ns3_contention import CASES, SEEDS, run, save, sec
from analyze_neighbors import load

ROOT=Path(__file__).resolve().parents[1]
RETRY_CASES=tuple(c for c in CASES if c[0] in
    ("hidden_sync","hidden_offset50","hidden_heavy","visible_heavy"))


def read(path):
    with path.open(newline="") as f:
        return list(csv.DictReader(f))


def aggregate(out, groups):
    rows=[]
    for label,folder,cap in groups:
        metrics=read(folder/"metrics.csv")
        keys=sorted({(m["case"],m["unicast"]) for m in metrics})
        for case,unicast in keys:
            cohort=[m for m in metrics if (m["case"],m["unicast"])==(case,unicast)]
            row=dict(model=label,attempt_cap=cap,case=case,unicast=unicast,seeds=len(cohort),
                paired_copies=sum(int(m["offered_copies"]) for m in cohort))
            for field in ("amr_pdr","ns3_pdr","amr_timely","ns3_timely","amr_p95_delay_ms","ns3_p95_delay_ms"):
                vals=[float(m[field]) for m in cohort if m[field]]
                row[field]=statistics.mean(vals) if vals else ""
            for model in ("amr","ns3"):
                starts=[m for m in cohort if m[f"{model}_first_tx0_ns"] and m[f"{model}_first_tx2_ns"]]
                row[f"{model}_sync_seeds"]=sum(m[f"{model}_first_tx0_ns"]==m[f"{model}_first_tx2_ns"] for m in starts) if starts else ""
            rows.append(row)
    save(out/"comparison.csv",rows)


def warehouse(exe,out,seeds):
    base=(ROOT/"scenarios/peer_warehouse.amr").read_text().splitlines()
    rows=[]
    for frequency in (4,20):
        interval=1_000_000_000//frequency
        for sync in (False,True):
            for seed in seeds:
                for dcf in (False,True):
                    stem=f"warehouse_{frequency}hz_{'sync' if sync else 'phase'}_s{seed}_{'dcf' if dcf else 'legacy'}"
                    lines=[f"set dcf_idle_access {int(dcf)}","set neighbor_timeout_ns 300000000",
                           "set freshness_deadline_ns 300000000"]
                    for line in base:
                        t=line.split()
                        if t[:2]==["set","seed"]: line=f"set seed {seed}"
                        elif t and t[0]=="traffic":
                            phase=0 if sync else round(float(t[3])*4*interval)
                            line=f"traffic {t[1]} {t[2]} {sec(50_000_000+phase)} {sec(interval)} {4*frequency} {t[6]}"
                        lines.append(line)
                    scene=out/(stem+".amr")
                    scene.write_text("\n".join(lines)+"\n")
                    trace=out/stem
                    p=subprocess.run([str(exe.resolve()),str(scene),str(trace),"--indexed"],
                        capture_output=True,text=True,timeout=60)
                    (out/(stem+".log")).write_text(p.stdout+p.stderr)
                    p.check_returncode()
                    if "delivery_mismatches=0,same_schedule=1" not in p.stdout: raise ValueError("different schedules")
                    first,second=read(trace/"summary.csv")
                    aoi,_=load(trace)
                    rows.append(dict(frequency_hz=frequency,synchronous=int(sync),seed=seed,dcf=int(dcf),
                        intended=second["intended_copies"],received=second["received_copies"],
                        pdr=second["pdr_resolved"],mean_delay_ms=second["mean_delay_ms"],
                        fresh_fraction=aoi["fresh_fraction"],mean_aoi_ms=aoi["mean_aoi_ms"],
                        index_checks=first["geometry_checks"],witness_checks=second["geometry_checks"],
                        index_ms=first["wall_ms"],witness_ms=second["wall_ms"],same_schedule=1))
    save(out/"warehouse.csv",rows)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe",type=Path,required=True)
    p.add_argument("--ns3-probe",type=Path)
    p.add_argument("--baseline",type=Path,required=True)
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--seeds",nargs="+",type=int,default=SEEDS)
    a=p.parse_args()
    a.out.mkdir(parents=True,exist_ok=False)
    groups=[("legacy_native",a.baseline,"AMR4_ns3native")]
    for label,dcf,cap,cases,policies in (
        ("dcf_matched4",True,4,CASES,(False,True)),
        ("legacy_matched4",False,4,RETRY_CASES,(True,)),
        ("dcf_matched7",True,7,RETRY_CASES,(True,)),
        ("legacy_matched7",False,7,RETRY_CASES,(True,))):
        folder=a.out/label
        run(a.exe,a.ns3_probe,folder,a.seeds,dcf,cap-1,cap,cases,policies)
        groups.append((label,folder,cap))
    aggregate(a.out,groups)
    warehouse(a.exe,a.out,a.seeds)
    print("MAC model study complete",flush=True)


if __name__=="__main__":
    main()
