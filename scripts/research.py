#!/usr/bin/env python3
"""Application-local quality and controlled certificate-capacity diagnostics."""
import argparse
import csv
import io
import math
import pathlib
import subprocess
from benchmark import warehouse

RADII = (4, 6, 10, 20)
LOCAL_FIELDS = ("intended", "received", "weak", "interference", "half", "queue", "pdr", "mean_delay_ms")
# One-factor changes around the base, plus a joint zero-loss control.
CONDITIONS = {
    "base": (1, .5, .1, 20, 15),
    "shelves_none": (1, 0, .1, 20, 15),
    "shelves_dense": (1, 1, .1, 20, 15),
    "stationary": (0, .5, .1, 20, 15),
    "fast_updates": (1, .5, .05, 20, 15),
    "slow_updates": (1, .5, .2, 20, 15),
    "no_static_loss": (1, .5, .1, 0, 15),
    "no_mobile_loss": (1, .5, .1, 20, 0),
    "no_blockage_loss": (1, .5, .1, 0, 0),
}

def run(exe, scene, method, timeout, extra):
    res = subprocess.run([str(exe.resolve()), str(scene), method, *extra],
                         check=True, capture_output=True, text=True, timeout=timeout)
    row, = csv.DictReader(io.StringIO(res.stdout))
    if int(row["pending"]):
        raise RuntimeError("unresolved deliveries")
    if int(row["intended"]) != sum(int(row[k]) for k in
                                    ("received","weak","interference","half_duplex","queue_dropped")):
        raise RuntimeError("outcome accounting mismatch")
    if int(row["certificate_slots"]):
        if int(row["queries"]) != sum(int(row[k]) for k in
                                       ("certificate_empty","certificate_replacements","certificate_key_hits")):
            raise RuntimeError("certificate accounting mismatch")
    return row

def append_row(file, row):
    writer = csv.DictWriter(file, fieldnames=list(row))
    if file.tell() == 0:
        writer.writeheader()
    writer.writerow(row)
    file.flush()

def validate_local(row):
    prev_intended = prev_received = 0
    for radius in RADII:
        p = f"r{radius}_"
        n, ok = int(row[p+"intended"]), int(row[p+"received"])
        if not prev_intended <= n <= int(row["intended"]) or not prev_received <= ok <= int(row["received"]):
            raise RuntimeError("non-nested local cohorts")
        if n != sum(int(row[p+k]) for k in LOCAL_FIELDS[1:6]):
            raise RuntimeError("local outcome accounting mismatch")
        if not math.isclose(float(row[p+"pdr"]), ok/n if n else 0, abs_tol=1e-12):
            raise RuntimeError("local PDR mismatch")
        prev_intended, prev_received = n, ok

def local(a):
    with (a.out/"local.csv").open("w", newline="") as f:
        for n in a.nodes:
            for condition in a.conditions:
                v,d,p,s,m=CONDITIONS[condition]
                for seed in a.seeds:
                    scene=a.out/f"n{n}_{condition}_s{seed}.amr"
                    scene.write_text(warehouse(n,v,d,p,a.rounds,seed)+
                                     f"set static_loss_db {s}\nset mobile_loss_db {m}\n")
                    pair=[]
                    for method in ("index","witness_cache"):
                        r=run(a.exe,scene,method,a.timeout,["--local"])
                        validate_local(r)
                        if int(r["intended"]) != n*(n-1)*a.rounds:
                            raise RuntimeError("unexpected broadcast copy count")
                        pair.append(r)
                        append_row(f,dict(condition=condition,speed_mps=v,shelf_density=d,
                                          period_s=p,rounds=a.rounds,static_loss_db=s,mobile_loss_db=m,**r))
                    if pair[0]["fingerprint"] != pair[1]["fingerprint"] or any(
                        pair[0][f"r{r}_{k}"]!=pair[1][f"r{r}_{k}"] for r in RADII for k in LOCAL_FIELDS):
                        raise RuntimeError("paired outcome mismatch")
                    print(n,condition,seed,"all",round(float(pair[0]["pdr"]),4),
                          "local6",round(float(pair[0]["r6_pdr"]),4),flush=True)

def profile(a):
    with (a.out/"profile.csv").open("w", newline="") as f:
        for n in a.nodes:
            for seed in a.seeds:
                scene=a.out/f"n{n}_s{seed}.amr"
                scene.write_text(warehouse(n,1,.5,.1,a.rounds,seed))
                pair_count=n*(n-1)//2
                # Same exact input, paired methods/cap values. Keep default
                # and unbounded-by-pair-size distinct; smaller cap stress optional.
                specs=[("index","baseline",None),
                       ("witness_cache","default",1048576),
                       ("witness_cache","all_pairs",pair_count)]
                if a.small_cap:
                    specs.append(("witness_cache","quarter",max(1,pair_count//4)))
                for rep in range(a.repeats):
                    fingerprint=None
                    for method,label,limit in specs[rep%len(specs):]+specs[:rep%len(specs)]:
                        extra=["--cache-slots",str(limit)] if limit is not None else []
                        r=run(a.exe,scene,method,a.timeout,extra)
                        if int(r["intended"])!=n*(n-1)*a.rounds:
                            raise RuntimeError("unexpected broadcast copy count")
                        if fingerprint is None: fingerprint=r["fingerprint"]
                        if r["fingerprint"]!=fingerprint:
                            raise RuntimeError("paired outcome mismatch")
                        append_row(f,dict(config=label,repeat=rep,rounds=a.rounds,pair_count=pair_count,**r))
                        print(n,seed,rep,label,"ms",round(float(r["wall_ms"]),1),
                              "replacements",r["certificate_replacements"],flush=True)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("mode",choices=["local","profile"])
    p.add_argument("--exe",type=pathlib.Path,default=pathlib.Path("build/amr_benchmark"))
    p.add_argument("--out",type=pathlib.Path,required=True)
    p.add_argument("--nodes",type=int,nargs="+",default=[50,200])
    p.add_argument("--seeds",type=int,nargs="+",default=[42,43,44])
    p.add_argument("--rounds",type=int,default=3)
    p.add_argument("--repeats",type=int,default=1)
    p.add_argument("--timeout",type=float,default=120)
    p.add_argument("--conditions",nargs="+",choices=CONDITIONS,default=list(CONDITIONS))
    p.add_argument("--small-cap",action="store_true")
    a=p.parse_args()
    if (any(not 2<=n<=2500 for n in a.nodes) or any(not 0<=s<=2**32-1 for s in a.seeds)
            or a.rounds<1 or a.repeats<1 or not math.isfinite(a.timeout) or a.timeout<=0):
        p.error("invalid experiment parameters")
    a.out.mkdir(parents=True,exist_ok=False)
    (local if a.mode=="local" else profile)(a)

if __name__=="__main__":
    main()
