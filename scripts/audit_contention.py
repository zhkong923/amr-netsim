#!/usr/bin/env python3
"""Audit full multi-node record matrix and regenerate descriptive summaries."""
import argparse
import csv
import gzip
from collections import defaultdict
from pathlib import Path
from statistics import mean
from validate_ns3_contention import CASES, SEEDS, KEYS, generation, summary, save

def audit(root):
    cases={name:(hidden,offset,period) for name,hidden,offset,period in CASES}
    expected={(name,u,seed) for name in cases for u in (0,1) for seed in SEEDS}
    groups=defaultdict(dict)
    files=[root/"packets.csv"] if (root/"packets.csv").is_file() else sorted((root/"packets").glob("*.csv.gz"))
    for path in files:
        opener=gzip.open if path.suffix==".gz" else open
        with opener(path,"rt",newline="") as f:
            for r in csv.DictReader(f):
                group=(r["case"],int(r["unicast"]),int(r["seed"]))
                k=(int(r["source"]),int(r["sequence"]))
                if group not in expected or k not in KEYS or k in groups[group]:
                    raise ValueError("unexpected or duplicate sink packet")
                _,offset,period=cases[group[0]]
                if int(r["generated_ns"])!=generation(*k,offset,period):
                    raise ValueError("source time mismatch")
                for model in ("amr","ns3"):
                    ok=int(r[model+"_received"]);delay=int(r[model+"_delay_ns"]) if r[model+"_delay_ns"] else None
                    if ok not in (0,1) or bool(ok)!=(delay is not None) or (delay is not None and delay<0):
                        raise ValueError("invalid outcome/delay")
                    r[model+"_received"]=ok;r[model+"_delay_ns"]=delay
                if r["amr_received"]!=int(r["amr_outcome"]=="received"):
                    raise ValueError("AMR outcome mismatch")
                accepted=int(r["ns3_accepted"]);dup=int(r["ns3_duplicates"])
                if accepted not in (0,1) or r["ns3_received"]>accepted or dup<0 or (not r["ns3_received"] and dup):
                    raise ValueError("invalid ns-3 accounting")
                groups[group][k]=r
    if set(groups)!=expected or any(set(g)!=KEYS for g in groups.values()):
        raise ValueError("incomplete sink packet matrix")
    with (root/"metrics.csv").open() as f: rows=list(csv.DictReader(f))
    seen=set(); aggregate=defaultdict(list)
    for r in rows:
        group=(r["case"],int(r["unicast"]),int(r["seed"]))
        if group not in expected or group in seen or r["ns3_status"]!="run" or int(r["offered_copies"])!=len(KEYS):
            raise ValueError("invalid or missing externally run case")
        seen.add(group)
        _,offset,period=cases[group[0]]
        if (int(r["offset_us"]),int(r["period_us"]))!=(offset,period): raise ValueError("case identity mismatch")
        for model in ("amr","ns3"):
            for src in (0,2):
                if int(r[f"{model}_first_tx{src}_ns"])<generation(src,0,offset,period):
                    raise ValueError("PHY transmission before generation")
        for k,v in summary(list(groups[group].values())).items():
            if (v=="" and r[k]!="") or (v!="" and abs(float(r[k])-v)>1e-10):
                raise ValueError(f"metric disagrees with packet records: {group} {k}")
        aggregate[group[:2]].append(r)
    if seen!=expected: raise ValueError("metrics matrix incomplete")
    results=[]
    for (name,unicast),rs in aggregate.items():
        result=dict(case=name,unicast=unicast,seeds=len(rs),offered_copies=sum(int(r["offered_copies"]) for r in rs))
        for model in ("amr","ns3"):
            for metric in ("pdr","timely","mean_delay_ms","p95_delay_ms"):
                k=f"{model}_{metric}"
                values=[float(r[k]) for r in rs if r[k]]
                result[k]=mean(values) if values else ""
                if metric in ("pdr","timely"):
                    result[k+"_min"]=min(values);result[k+"_max"]=max(values)
            result[f"{model}_synchronous_first_start_seeds"]=sum(r[f"{model}_first_tx0_ns"]==r[f"{model}_first_tx2_ns"] for r in rs)
        results.append(result)
    print(f"Audited {len(seen)} cases, {sum(len(g) for g in groups.values())} offered sink copies")
    return results

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("root",type=Path);p.add_argument("--out",type=Path,required=True)
    a=p.parse_args();save(a.out,audit(a.root))
