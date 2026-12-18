#!/usr/bin/env python3
"""Run independent object attenuation audit in a disposable directory."""
from pathlib import Path
import sys
import tempfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from validate_material import run

with tempfile.TemporaryDirectory() as root:
    rows=run(Path(sys.argv[1]),Path(root)/"audit")
    if len(rows)!=116:
        raise RuntimeError("unexpected object attenuation case coverage")
