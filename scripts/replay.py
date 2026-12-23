#!/usr/bin/env python3
"""Build a self-contained, offline HTML replay from amr_scenario CSV output."""
import argparse
import csv
import json
import math
from collections import Counter
from pathlib import Path

OUTCOMES = ("received", "weak", "sinr_failure", "half_duplex", "queue_full")
MAX_EVENTS = 2_000_000
MAX_SAFE_NS = (1 << 53) - 1


def read_rows(directory, name):
    with (directory / name).open(newline="", encoding="utf-8") as f:
        yield from csv.DictReader(f)


def number(value):
    v = float(value)
    if not math.isfinite(v):
        raise ValueError(f"non-finite number: {value}")
    return v


def optional_number(value):
    if value == "":
        return None
    # Infinite SINR is legal when interference is absent; preserve as text.
    v = float(value)
    return v if math.isfinite(v) else value


def load_trace(directory):
    manifest, = read_rows(directory, "manifest.csv")
    n, duration = int(manifest["nodes"]), int(manifest["duration_ns"])
    width, height = number(manifest["map_width_m"]), number(manifest["map_height_m"])
    if n < 2 or n > 10000 or not 0 < duration <= MAX_SAFE_NS or min(width, height) <= 0:
        raise ValueError("invalid replay dimensions, node count or duration")
    robots = [None] * n
    for r in read_rows(directory, "robots.csv"):
        i, radius = int(r["id"]), number(r["radius_m"])
        if not 0 <= i < n or robots[i] is not None or radius < 0:
            raise ValueError("invalid or duplicate robot ID/radius")
        robots[i] = [radius, []]
    if any(r is None for r in robots):
        raise ValueError("missing robot")
    for r in read_rows(directory, "trajectories.csv"):
        i = int(r["id"])
        if not 0 <= i < n:
            raise ValueError("invalid trajectory robot ID")
        path = robots[i][1]
        t = number(r["time_s"])
        if (not path and t != 0) or (path and t <= path[-1][0]):
            raise ValueError("trajectory times must start at zero and increase")
        path.append([t, number(r["x_m"]), number(r["y_m"])])
    if any(not r[1] for r in robots):
        raise ValueError("missing robot path")
    obstacles = {}
    for r in read_rows(directory, "obstacles.csv"):
        key, kind = int(r["id"]), r["kind"]
        point = [number(r["x_m"]), number(r["y_m"])]
        if kind == "disc":
            radius = number(r["radius_m"])
            if key in obstacles or radius < 0:
                raise ValueError("invalid disc")
            obstacles[key] = ["disc", point + [radius]]
        elif kind == "polygon":
            o = obstacles.setdefault(key, ["polygon", []])
            if o[0] != kind or int(r["vertex"]) != len(o[1]):
                raise ValueError("invalid polygon vertex ordering")
            o[1].append(point)
        else:
            raise ValueError("unknown obstacle kind")
    if any(o[0] == "polygon" and len(o[1]) < 3 for o in obstacles.values()):
        raise ValueError("polygon needs at least three vertices")
    events, counts = [], Counter()
    keys = set()
    for r in read_rows(directory, "deliveries.csv"):
        if len(events) >= MAX_EVENTS:
            raise ValueError(f"replay supports at most {MAX_EVENTS} receiver events")
        src, rx = int(r["source"]), int(r["receiver"])
        pid, payload = int(r["packet_id"]), int(r["payload_bytes"])
        dest = r["destination"]
        generated, completed = int(r["generated_ns"]), int(r["completed_ns"])
        tx = int(r["tx_start_ns"]) if r["tx_start_ns"] else None
        outcome = r["outcome"]
        if (not 0 <= src < n or not 0 <= rx < n or src == rx or
            (dest != "broadcast" and int(dest) != rx) or
            not 0 <= generated <= completed <= duration or
            (tx is not None and not generated <= tx < completed) or
            outcome not in OUTCOMES or (pid, rx) in keys or
            pid < 0 or pid > MAX_SAFE_NS or payload <= 0):
            raise ValueError("invalid or duplicate receiver event")
        if (tx is None) != (outcome == "queue_full"):
            raise ValueError("transmission timestamps disagree with outcome")
        static, mobile = r["static_blocked"], r["mobile_blocked"]
        if tx is not None and (static not in ("0", "1") or mobile not in ("0", "1")):
            raise ValueError("missing blockage flags for transmitted packet")
        if tx is None and (static != "" or mobile != ""):
            raise ValueError("untransmitted packet cannot have blockage flags")
        keys.add((pid, rx))
        counts[outcome] += 1
        # Compact arrays preserve all delivery fields. Times are integer ns.
        events.append([completed, tx, generated, pid, src, rx, OUTCOMES.index(outcome),
                       optional_number(r["power_dbm"]), optional_number(r["min_sinr_db"]),
                       None if static == "" else int(static),
                       None if mobile == "" else int(mobile), payload, dest == "broadcast"])
    events.sort(key=lambda e: e[0])  # stable at tied completion times
    summary = list(read_rows(directory, "summary.csv"))
    if len(summary) != 2:
        raise ValueError("expected exactly two methods in summary")
    labels = {"received": "received_copies", "weak": "weak_copies",
              "sinr_failure": "interference_copies", "half_duplex": "half_duplex_copies",
              "queue_full": "queue_dropped_copies"}
    for r in summary:
        if any(int(r[k]) != counts[o] for o, k in labels.items()):
            raise ValueError("summary and delivery counts disagree")
        if int(r["pending_copies"]) != 0 or int(r["intended_copies"]) != len(events):
            raise ValueError("replay requires fully resolved receiver copies")
        if (int(r.get("unfinished_packets", 0)) != 0 or
                int(r["completed"]) + int(r["queue_dropped_packets"]) != int(r["generated"])):
            raise ValueError("replay requires fully resolved packets")
    reference, trace_method = summary[0]["method"], summary[1]["method"]
    if manifest.get("reference_method", reference) != reference or manifest.get("trace_method", trace_method) != trace_method:
        raise ValueError("manifest and summary method labels disagree")
    neighbor = None
    if int(manifest.get("neighbor_timeout_ns",0)) > 0:
        from analyze_neighbors import load
        neighbor, _ = load(directory)
    return dict(version=1, ack_enabled=bool(int(manifest.get("ack_enabled",0))),
                neighbor=neighbor, width=width, height=height, duration=duration, seed=int(manifest["seed"]),
                robots=robots, obstacles=list(obstacles.values()), events=events,
                outcomes=list(OUTCOMES), summary=summary, reference=reference, method=trace_method)


def build(trace, output):
    data = load_trace(trace)
    # Escaping '<' prevents an embedded value from closing the script tag.
    payload = json.dumps(data, ensure_ascii=True, allow_nan=False, separators=(",", ":")).replace("<", "\\u003c")
    template = (Path(__file__).resolve().parents[1] / "viewer" / "replay.html").read_text(encoding="utf-8")
    if template.count("/*__TRACE_JSON__*/") != 1:
        raise ValueError("invalid replay template")
    html = template.replace("/*__TRACE_JSON__*/", payload)
    output.parent.mkdir(parents=True, exist_ok=True)
    # Exclusive open avoids silently replacing an existing artifact.
    with output.open("x", encoding="utf-8") as f:
        f.write(html)
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trace", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        data = build(args.trace, args.output)
    except (OSError, ValueError, KeyError) as exc:
        parser.exit(2, f"replay: {exc}\n")
    print(f"replay={args.output},nodes={len(data['robots'])},events={len(data['events'])},method={data['method']}")


if __name__ == "__main__":
    main()
