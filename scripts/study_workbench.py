"""Bounded application-study jobs for the loopback-only workbench."""
import json
import time
from pathlib import Path

from application_study import CONDITIONS, POLICIES, Warehouse, run_case, write_rows


def plan(spec):
    if not isinstance(spec, dict) or set(spec) != {"mode", "nodes", "seed", "condition", "compare"}:
        raise ValueError("invalid experiment configuration")
    mode, nodes, seed, condition, compare = (spec[k] for k in
                                            ("mode", "nodes", "seed", "condition", "compare"))
    if type(nodes) is not int or nodes not in (12, 48, 200) or type(seed) is not int or not 0 <= seed <= 2**32-1:
        raise ValueError("nodes must be 12, 48 or 200; seed must be uint32")
    if not isinstance(condition, str) or condition not in CONDITIONS or not isinstance(compare, str) or compare not in CONDITIONS:
        raise ValueError("unknown condition")
    if mode == "policy":
        pairs = [(nodes, condition)]
    elif mode == "condition":
        if condition == compare:
            raise ValueError("choose two different conditions")
        pairs = [(nodes, condition), (nodes, compare)]
    elif mode == "scale":
        pairs = [(n, condition) for n in (12, 48, 200)]
    else:
        raise ValueError("unknown experiment mode")
    return [dict(nodes=n, condition=c, seed=seed, policy=p)
            for n,c in pairs for p in POLICIES]


def save_state(directory, state):
    tmp = directory/"status.tmp"
    tmp.write_text(json.dumps(state, ensure_ascii=False, allow_nan=False), encoding="utf-8")
    tmp.replace(directory/"status.json")


def start_state(directory, spec, cases):
    directory.mkdir(parents=True)
    state = dict(spec=spec, cases=cases, state="running", current=None,
                 total=len(cases), completed=0, rows=[])
    save_state(directory, state)
    return state


def execute(server, directory, state):
    try:
        for i, case in enumerate(state["cases"]):
            key = f"case{i}"
            state["current"] = case
            save_state(directory, state)
            start = time.monotonic()
            try:
                world = Warehouse(case["nodes"], case["seed"], case["condition"])
                row = run_case(server.exe, world, case["policy"], directory/key,
                               server.timeout, False, detailed=True)
            except (RuntimeError, OSError, ValueError, KeyError) as exc:
                row = dict(case, status="error", error=str(exc)[:1000])
            row.update(case_id=key, elapsed_s=time.monotonic()-start)
            if row["status"] == "pass":
                row["realtime_factor"] = 5000/float(row["wall_ms"]) if float(row["wall_ms"]) > 0 else None
            state["rows"].append(row)
            state["completed"] += 1
            write_rows(directory/"results.tmp", state["rows"])
            (directory/"results.tmp").replace(directory/"results.csv")
            save_state(directory, state)
        state["state"] = "complete" if all(r["status"] == "pass" for r in state["rows"]) else "partial"
    except Exception as exc:
        state.update(state="error", error=str(exc)[:1000])
    finally:
        state["current"] = None
        try:
            save_state(directory, state)
        finally:
            server.active_study = None
            server.lock.release()
