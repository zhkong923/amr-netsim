#!/usr/bin/env python3
"""Measurement-informed *sensitivity*, not calibration to an industrial site."""
import argparse
import csv
import math
from pathlib import Path
from application_study import Warehouse, run_case, write_rows

ROOT = Path(__file__).resolve().parents[1]
MEASUREMENTS = ROOT/"validation/measurements/nist_tn1951_summary.csv"


def measurement_rows():
    with MEASUREMENTS.open() as f:
        rows=list(csv.DictReader(f))
    if len(rows)!=8:
        raise ValueError("unexpected measurement summary length")
    return rows


def profiles():
    measured=measurement_rows()
    # The report's second-region fit describes slope, not the reference loss
    # at 1m. Do not extrapolate its intercept or add measured NLOS loss on
    # top of the slope. These profiles vary one coefficient in a synthetic
    # scene to test sensitivity, and are NOT site-calibrated parameters.
    yield "binary_base", 2., 20., 15., 0, 0., "project baseline"
    for n in sorted({float(r["far_exponent"]) for r in measured}):
        yield f"binary_n{n:g}", n, 20., 15., 0, 0., "NIST far-region slope only"
    for loss in (0.,40.):
        yield f"binary_static{loss:g}", 2., loss, 15., 0, 0., "synthetic excess-loss sensitivity"
    for loss in (0.,30.):
        yield f"binary_mobile{loss:g}", 2., 20., loss, 0, 0., "synthetic excess-loss sensitivity"
    for per_m in (0.,3.,10.):
        yield f"material_perm{per_m:g}", 2., 20., 15., 1, per_m, "synthetic effective chord-loss sensitivity"


class ProfileWarehouse(Warehouse):
    def __init__(self,n,seed,profile):
        name,exponent,static,mobile,material,per_m,origin=profile
        super().__init__(n,seed,"material" if material else "base")
        self.profile=profile
        self.parameters=dict(exponent=exponent,static_loss_db=static,mobile_loss_db=mobile,
                             static_loss_db_per_m=per_m,mobile_loss_db_per_m=per_m)
    def scene(self,policy):
        lines=super().scene(policy).splitlines()
        seen=set()
        for i,line in enumerate(lines):
            fields=line.split()
            if len(fields)==3 and fields[0]=="set" and fields[1] in self.parameters:
                k=fields[1]
                if k in seen: raise ValueError("duplicate source parameter")
                seen.add(k)
                lines[i]=f"set {k} {self.parameters[k]}"
        return "\n".join([f"set {k} {v}" for k,v in self.parameters.items() if k not in seen]+lines)+"\n"


def run(exe,out,nodes=(48,),seeds=(42,43,44),policies=("broadcast","local_ack"),timeout=30):
    out.mkdir(parents=True,exist_ok=False)
    # Relative predicted loss for a distance doubling, only within the
    # reported second region; neither a new measurement nor fitted intercept.
    slope=[]
    for row in measurement_rows():
        exponent=float(row["far_exponent"])
        slope.append(dict(**row,measured_fit_delta_db=10*exponent*math.log10(2),
                          amr_default_delta_db=20*math.log10(2),
                          delta_difference_db=(10*exponent-20)*math.log10(2)))
    write_rows(out/"slope_comparison.csv",slope)
    results=[]
    for n in nodes:
        for seed in seeds:
            for profile in profiles():
                world=ProfileWarehouse(n,seed,profile)
                for policy in policies:
                    row=run_case(exe,world,policy,out/f"n{n}_s{seed}_{profile[0]}_{policy}",
                                 timeout,False)
                    row.update(profile=profile[0],profile_origin=profile[-1],**world.parameters)
                    results.append(row)
                    write_rows(out/"results.csv",results)
                    print(n,seed,profile[0],policy,row["status"],row.get("local_pdr",""),flush=True)
    return results


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe",type=Path,default=Path("build/amr_scenario"))
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--nodes",nargs="+",type=int,default=[48])
    p.add_argument("--seeds",nargs="+",type=int,default=[42,43,44])
    p.add_argument("--policies",nargs="+",choices=("broadcast","local","local_ack"),default=["broadcast","local_ack"])
    p.add_argument("--timeout",type=float,default=30)
    a=p.parse_args()
    if any(n<2 or n>200 for n in a.nodes) or len(set(a.seeds))!=len(a.seeds):
        p.error("use 2–200 nodes, distinct seeds")
    rows=run(a.exe,a.out,a.nodes,a.seeds,a.policies,a.timeout)
    if any(r["status"]!="pass" for r in rows): raise SystemExit(1)
