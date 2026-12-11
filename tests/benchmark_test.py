import csv
import pathlib
import subprocess
import sys
import tempfile

root = pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as temp:
    out = pathlib.Path(temp) / "runs"
    subprocess.run([sys.executable, str(root / "scripts/benchmark.py"),
                    "--exe", sys.argv[1], "--out", str(out), "--nodes", "8",
                    "--speeds", "0", "2", "--densities", "0", "1",
                    "--rounds", "2", "--repeats", "1"], check=True)
    with (out / "summary.csv").open() as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 24
    for k in range(0, len(rows), 6):
        assert len({r["fingerprint"] for r in rows[k:k+6]}) == 1
        assert {r["method"] for r in rows[k:k+6]} == {"exact", "cache", "index", "index_cache", "split_cache", "witness_cache"}
