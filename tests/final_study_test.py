#!/usr/bin/env python3
"""Exercise the actual benchmark, matrix audit and paired statistics."""
import csv
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"scripts"))
from final_study import BLOCKS, execute
from summarize_final_study import capacity_path, summarize

BLOCKS["test"] = (12, ("base", "material"), ("broadcast", "local_ack"),
                  ("exact", "index", "witness_cache"), 1, 30)
with tempfile.TemporaryDirectory() as tmp:
    out = Path(tmp)/"study"
    execute(Path(sys.argv[1]), out, "test")
    source = out/"runs/capacity.csv"
    assert capacity_path(out) == source
    candidates = summarize("test", source)
    assert all(r["passes"]==3 for r in candidates)
    assert all(r["pairs"]==3 for r in candidates if r["comparison"])
    with source.open() as f:
        rows = list(csv.DictReader(f))
    def changed(records):
        path = Path(tmp)/"changed.csv"
        with path.open("w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=rows[0])
            writer.writeheader()
            writer.writerows(records)
        return path
    for records in (rows[:-1], rows+[rows[0]],
                    [dict(rows[0], status="timeout")]+rows[1:],
                    [dict(rows[0], wall_ms="nan")]+rows[1:],
                    [dict(rows[0], peak_rss_kib="262145")]+rows[1:],
                    [dict(r, fingerprint="") for r in rows],
                    [dict(r, pending="1") for r in rows],
                    [dict(r, local_timely_ratio="2") for r in rows],
                    [dict(rows[0], fingerprint="invalid")]+rows[1:]):
        try:
            summarize("test", changed(records))
        except ValueError:
            pass
        else:
            raise AssertionError("accepted incomplete, duplicate or mismatched fixture")
    # Synthetic status mutation is a parser fixture ONLY. No such row enters
    # the actual experimental archive.
    group = [dict(r, paired_status="not_comparable") for r in rows[:3]]
    group[0]["status"] = "timeout"
    view = summarize("test", changed(group+rows[3:]))
    timed = [r for r in view if r["timeouts"]]
    assert timed and all(r["attempts"]==3 and r["passes"]==2 for r in timed)
    assert any(r["comparison"]=="exact" and r["pairs"]==2 for r in view)
