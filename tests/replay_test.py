"""CSV-to-HTML integration, including indexed trace and optional Node UI smoke."""
import csv
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from replay import build, load_trace

with tempfile.TemporaryDirectory() as root:
    root = pathlib.Path(root)
    for scene, expected, indexed in (("crossing", 41, False), ("warehouse", 7920, True)):
        trace = root / scene
        cmd = [sys.argv[1], str(ROOT / "scenarios" / (scene + ".amr")), str(trace)]
        if indexed:
            cmd.append("--indexed")
        proc = subprocess.run(cmd, check=True, capture_output=True, text=True)
        assert "delivery_mismatches=0,same_schedule=1" in proc.stdout
        out = root / (scene + ".html")
        data = build(trace, out)
        assert len(data["events"]) == expected
        assert data["method"] == ("witness_cache" if indexed else "cached")
        assert data["reference"] == ("index" if indexed else "exact")
        assert all(a[0] <= b[0] for a, b in zip(data["events"], data["events"][1:]))
        received = sum(e[6] == 0 for e in data["events"])
        assert received == int(data["summary"][0]["received_copies"])
        assert all(e[1] is not None and e[2] <= e[1] < e[0] for e in data["events"])
        html = out.read_text()
        payload = re.search(r'<script id="trace-data" type="application/json">(.*?)</script>', html, re.S)
        assert payload is not None and json.loads(payload.group(1)) == data
        assert "/*__TRACE_JSON__*/" not in html
        assert not re.search(r'<(?:script|link)[^>]+(?:src|href)=["\']https?://', html)
        try:
            build(trace, out)
        except FileExistsError:
            pass
        else:
            raise AssertionError("HTML export overwrote an existing file")
        node = shutil.which("node")
        if node:
            subprocess.run([node, str(ROOT / "tests" / "replay_ui_test.js"), str(out)], check=True)
        # Reject a corrupted summary rather than rendering misleading statistics.
        summary_path = trace / "summary.csv"
        with summary_path.open() as f:
            rows = list(csv.DictReader(f))
        rows[1]["unfinished_packets"] = "1"
        with summary_path.open("w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)
        try:
            load_trace(trace)
        except ValueError as e:
            assert "resolved packets" in str(e)
        else:
            raise AssertionError("unfinished sender accepted")
        rows[1]["unfinished_packets"] = "0"
        rows[0]["received_copies"] = str(received + 1)
        with summary_path.open("w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)
        try:
            load_trace(trace)
        except ValueError as e:
            assert "counts disagree" in str(e)
        else:
            raise AssertionError("inconsistent summary accepted")

    # Explicit queue-overflow event has no transmission, RF or blockage fields.
    queue = root / "queue.amr"
    queue.write_text("""map 10 10
duration 0.1
sample 0.01
set waiting_capacity 0
robot 0 0.4 2 2
robot 1 0.4 4 2
traffic 0 1 0 0.000001 10 256
""")
    trace = root / "queue"
    subprocess.run([sys.argv[1], str(queue), str(trace), "--indexed"], check=True, capture_output=True)
    data = build(trace, root / "queue.html")
    drops = [e for e in data["events"] if e[6] == 4]
    assert drops and all(e[1] is None and all(e[i] is None for i in (7, 8, 9, 10)) for e in drops)
print("replay integration tests passed")
