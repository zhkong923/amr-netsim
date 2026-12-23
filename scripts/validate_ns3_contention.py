#!/usr/bin/env python3
"""Direct sink-reception audit of paired, controlled 3-node Wi-Fi workloads."""
import argparse
import csv
import io
import math
import statistics
import subprocess
from pathlib import Path

COUNT=200
SEEDS=tuple(range(42,52))
# Vary one condition at a time; high offered load is 8.192 Mbps payload.
CASES=(("visible_sync",False,0,5000),
       ("hidden_sync",True,0,5000),
       ("hidden_stagger",True,2500,5000),
       ("visible_heavy",False,0,500),
       ("hidden_heavy",True,0,500),
       ("visible_offset50",False,50,5000),
       ("hidden_offset50",True,50,5000),
       ("visible_stagger",False,2500,5000))
KEYS={(src,seq) for src in (0,2) for seq in range(COUNT)}
DEADLINE=5_000_000

def generation(src,seq,offset,period):
    return 1_000_000_000+1000*(seq*period+(offset if src==2 else 0))

def sec(t):
    # Interior of the integer tick's ceil interval.
    return f"{(t-.25)/1e9:.12f}"

def scene(hidden,offset,period,unicast,seed,dcf=False,retry_limit=3):
    lines=["map 14 12","duration 4","sample 0.01",f"set seed {seed}",
           "set bitrate_bps 6000000","set tx_dbm 20","set reference_db 40","set exponent 2",
           "set sensitivity_dbm -70","set cca_dbm -82","set noise_dbm -95",
           "set sinr_threshold_db 10","set slot_ns 9000","set difs_slots 4","set cw 15",
           "set waiting_capacity 1000",f"set ack_enabled {int(unicast)}",f"set retry_limit {retry_limit}",
           "set mobile_loss_db 0","set static_loss_db 65",
           "robot 0 0.1 2 2","robot 1 0.1 7 10","robot 2 0.1 12 2"]
    if dcf: lines.append("set dcf_idle_access 1")
    if hidden: lines.append("rect 6.9 1.8 7.1 2.2")
    for src in (0,2):
        lines.append(f"traffic {src} {1 if unicast else 'broadcast'} {sec(generation(src,0,offset,period))} {sec(period*1000)} {COUNT} 256")
    return "\n".join(lines)+"\n"

def decode_amr(path,offset,period):
    rows={}
    with (path/"deliveries.csv").open() as f:
        for r in csv.DictReader(f):
            if r["receiver"]!="1": continue
            src=int(r["source"]); g=int(r["generated_ns"])
            seq,rem=divmod(g-generation(src,0,offset,period),period*1000)
            k=(src,seq)
            if rem or k not in KEYS or k in rows: raise ValueError(f"bad AMR key {k}")
            ok=int(r["outcome"]=="received")
            delay=int(r["completed_ns"])-g if ok else None
            if r["power_dbm"] and not math.isclose(float(r["power_dbm"]),-20-20*math.log10(math.sqrt(89)),abs_tol=1e-8):
                raise ValueError("unexpected desired link power")
            if delay is not None and delay<0: raise ValueError("negative AMR delay")
            rows[k]=(ok,delay,r["outcome"])
    if set(rows)!=KEYS: raise ValueError("AMR unresolved/missing sink copies")
    return rows

def decode_ns3(stdout,offset,period):
    rows={}
    for r in csv.DictReader(io.StringIO(stdout)):
        k=(int(r["source"]),int(r["sequence"]))
        ok=int(r["received"]); accepted=int(r["accepted"]); dup=int(r["duplicates"])
        delay=int(r["delay_ns"]) if r["delay_ns"] else None
        if (k not in KEYS or k in rows or int(r["generated_ns"])!=generation(*k,offset,period)
            or ok not in (0,1) or accepted not in (0,1) or ok>accepted or dup<0 or (not ok and dup)
            or bool(ok)!=(delay is not None) or (delay is not None and delay<0)):
            raise ValueError(f"bad ns-3 row {r}")
        rows[k]=(ok,delay,accepted,dup)
    if set(rows)!=KEYS: raise ValueError("ns-3 missing offered copies")
    return rows

def summary(records):
    out={}
    for model in ("amr","ns3"):
        received=[r for r in records if r[f"{model}_received"]==1]
        delays=sorted(r[f"{model}_delay_ns"] for r in received)
        out.update({f"{model}_pdr":len(received)/len(records),
                    f"{model}_timely":sum(x<=DEADLINE for x in delays)/len(records),
                    f"{model}_mean_delay_ms":statistics.mean(delays)/1e6 if delays else "",
                    f"{model}_p95_delay_ms":delays[math.ceil(.95*len(delays))-1]/1e6 if delays else ""})
    return out

def save(path,rows):
    with path.open("w",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)

def run(exe,probe,out,seeds,dcf=False,retry_limit=3,ns3_attempt_limit=None,cases=CASES,policies=(False,True)):
    if not seeds or len(set(seeds))!=len(seeds) or any(s<=0 for s in seeds):
        raise ValueError("invalid seeds")
    out.mkdir(parents=True,exist_ok=False)
    all_rows=[]; metrics=[]
    for name,hidden,offset,period in cases:
        for unicast in policies:
            for seed in seeds:
                stem=f"{name}_{'unicast' if unicast else 'broadcast'}_s{seed}"
                source=out/(stem+".amr");source.write_text(scene(hidden,offset,period,unicast,seed,dcf,retry_limit))
                trace=out/stem
                p=subprocess.run([str(exe.resolve()),str(source),str(trace),"--indexed"],capture_output=True,text=True,timeout=60)
                (out/(stem+".amr.log")).write_text(p.stdout+p.stderr);p.check_returncode()
                amr=decode_amr(trace,offset,period)
                starts={}
                with (trace/("attempts.csv" if unicast else "deliveries.csv")).open() as f:
                    for a in csv.DictReader(f):
                        if a.get("kind","data")=="data" and a["receiver"]=="1" and a["tx_start_ns"]:
                            src=int(a["source"]);t=int(a["tx_start_ns"])
                            starts[src]=min(starts.get(src,t),t)
                if not all(i in starts for i in (0,2)): raise ValueError("missing AMR sender starts")
                ns3=None
                ns_starts={}
                if probe:
                    cmd=[str(probe.resolve()),f"--hidden={int(hidden)}",f"--offsetUs={offset}",
                        f"--unicast={int(unicast)}",f"--seed={seed}",f"--periodUs={period}"]
                    if ns3_attempt_limit is not None: cmd.append(f"--maxAttempts={ns3_attempt_limit}")
                    p=subprocess.run(cmd,capture_output=True,text=True,timeout=60)
                    (out/(stem+".ns3.log")).write_text(p.stdout+p.stderr);p.check_returncode()
                    ns3=decode_ns3(p.stdout,offset,period)
                    for line in p.stderr.splitlines():
                        if line.startswith("phy_start,"):
                            _,src,t=line.split(",")
                            ns_starts.setdefault(int(src),int(t))
                    if not all(i in ns_starts for i in (0,2)): raise ValueError("missing sender PHY starts")
                rows=[]
                for k in sorted(KEYS):
                    a,d,o=amr[k]
                    n,nd,accepted,dup=ns3[k] if ns3 else (None,None,None,None)
                    rows.append(dict(case=name,unicast=int(unicast),seed=seed,source=k[0],sequence=k[1],
                        generated_ns=generation(*k,offset,period),amr_received=a,amr_delay_ns=d,amr_outcome=o,
                        ns3_received=n,ns3_delay_ns=nd,ns3_accepted=accepted,ns3_duplicates=dup))
                all_rows.extend(rows)
                m=summary(rows)
                if not probe:
                    m={k:v if k.startswith("amr") else "" for k,v in m.items()}
                metrics.append(dict(case=name,unicast=int(unicast),seed=seed,period_us=period,offset_us=offset,
                    offered_copies=len(rows),amr_first_tx0_ns=starts.get(0),amr_first_tx2_ns=starts.get(2),
                    ns3_first_tx0_ns=ns_starts.get(0),ns3_first_tx2_ns=ns_starts.get(2),
                    **m,ns3_status="run" if probe else "not_run"))
                print(stem,m,flush=True)
    save(out/"packets.csv",all_rows);save(out/"metrics.csv",metrics)
    print(f"Completed {len(metrics)} cases, {len(all_rows)} offered sink copies; ns-3={'run' if probe else 'NOT RUN'}")

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe",type=Path,default=Path("build/amr_scenario"))
    p.add_argument("--ns3-probe",type=Path)
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--seeds",type=int,nargs="+",default=SEEDS)
    p.add_argument("--dcf",action="store_true",help="Enable experimental idle access/post-backoff")
    a=p.parse_args();run(a.exe,a.ns3_probe,a.out,a.seeds,a.dcf)
