#!/usr/bin/env python3
"""Run the analytic propagation audit in a disposable directory."""
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from validate_propagation import run

with tempfile.TemporaryDirectory() as tmp:
    rows = run(Path(sys.argv[1]), Path(tmp) / "audit")
    if len(rows) != 69:
        raise RuntimeError("unexpected propagation audit coverage")
