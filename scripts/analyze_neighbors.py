#!/usr/bin/env python3
"""Passive neighbor discovery and exact time-weighted age of information.

Each distinct logical packet is assumed to carry a sample timestamped at
generation. This is an application observer, independent of MAC decisions.
An intended directed pair is discovered only by a successful reception.
"""
import argparse
import csv
import json
from pathlib import Path


def analyze(rows, duration, timeout, deadline):
    if min(duration, timeout, deadline) <= 0:
        raise ValueError("duration, timeout and deadline must be positive")
    pairs = {}
    previous = -1
    for row in rows:
        src, rx = int(row["source"]), int(row["receiver"])
        g, t = int(row["generated_ns"]), int(row["completed_ns"])
        if src == rx or not 0 <= g <= t <= duration or t < previous:
            raise ValueError("invalid or unordered receiver timeline")
        previous = t
        pair = pairs.setdefault((src, rx), dict(intended=0, received=0, first=None,
            last=None, generation=None, active=0, fresh=0, age2=0, joins=0, expirations=0))
        pair["intended"] += 1
        if row["outcome"] != "received":
            continue
        pair["received"] += 1
        if pair["last"] is None:
            pair["first"] = t
            pair["joins"] += 1
            pair["generation"] = g
        else:
            advance(pair, t, timeout, deadline)
            if t >= pair["last"] + timeout:
                pair["joins"] += 1
            pair["generation"] = max(g, pair["generation"])
        pair["last"] = t

    links = []
    sum_age2 = 0
    sum_observed = 0
    sum_fresh = 0
    sum_active = 0
    for (src, rx), pair in sorted(pairs.items()):
        if pair["last"] is not None:
            advance(pair, duration, timeout, deadline)
        observed = 0 if pair["first"] is None else duration-pair["first"]
        sum_age2 += pair["age2"]
        sum_observed += observed
        sum_fresh += pair["fresh"]
        sum_active += pair["active"]
        active_end = pair["last"] is not None and duration < pair["last"]+timeout
        links.append(dict(source=src, receiver=rx, intended=pair["intended"], received=pair["received"],
            first_seen_ns=pair["first"], last_seen_ns=pair["last"],
            observed_ns=observed, unknown_ns=duration-observed,
            active_ns=pair["active"], fresh_ns=pair["fresh"],
            mean_aoi_ms=pair["age2"]/(2*observed*1e6) if observed else None,
            aoi_end_ms=(duration-pair["generation"])/1e6 if pair["generation"] is not None else None,
            active_at_end=int(active_end), discoveries=pair["joins"], expirations=pair["expirations"]))
    pair_time = duration*len(links)
    summary = dict(intended_links=len(links), discovered_links=sum(x["first_seen_ns"] is not None for x in links),
        active_links_at_end=sum(x["active_at_end"] for x in links),
        discoveries=sum(x["discoveries"] for x in links), expirations=sum(x["expirations"] for x in links),
        observed_fraction=sum_observed/pair_time if pair_time else None,
        active_fraction=sum_active/pair_time if pair_time else None,
        fresh_fraction=sum_fresh/pair_time if pair_time else None,
        mean_aoi_ms=sum_age2/(2*sum_observed*1e6) if sum_observed else None,
        timeout_ms=timeout/1e6, deadline_ms=deadline/1e6)
    return summary, links


def advance(pair, t, timeout, deadline):
    last, g = pair["last"], pair["generation"]
    if t < last:
        raise ValueError("unordered reception")
    pair["active"] += max(0, min(t, last+timeout)-last)
    pair["fresh"] += max(0, min(t, g+deadline)-last)
    pair["age2"] += (last+t-2*g)*(t-last)
    pair["expirations"] += int(t >= last+timeout)


def load(directory, timeout=None, deadline=None):
    with (directory/"manifest.csv").open(newline="") as f:
        manifest, = csv.DictReader(f)
    timeout = timeout if timeout is not None else int(manifest.get("neighbor_timeout_ns", 0))
    deadline = deadline if deadline is not None else int(manifest.get("freshness_deadline_ns", 0))
    with (directory/"deliveries.csv").open(newline="") as f:
        return analyze(csv.DictReader(f),int(manifest["duration_ns"]),timeout,deadline)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("trace",type=Path)
    p.add_argument("--timeout-ms",type=float)
    p.add_argument("--deadline-ms",type=float)
    p.add_argument("--out",type=Path,required=True)
    a=p.parse_args()
    summary,links=load(a.trace,round(a.timeout_ms*1e6) if a.timeout_ms is not None else None,
                       round(a.deadline_ms*1e6) if a.deadline_ms is not None else None)
    a.out.mkdir(parents=True,exist_ok=False)
    (a.out/"summary.json").write_text(json.dumps(summary,indent=2)+"\n")
    if links:
        with (a.out/"links.csv").open("w",newline="") as f:
            writer=csv.DictWriter(f,fieldnames=list(links[0]))
            writer.writeheader();writer.writerows(links)
    print(json.dumps(summary,indent=2))


if __name__=="__main__":
    main()
