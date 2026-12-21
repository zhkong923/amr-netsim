"""Fail closed if a cloud run contains only internal AMR controls."""
import csv
import math
import sys
from pathlib import Path
from validate_ns3_wifi import CASES, COUNT, expected


def audit(root):
    with (root/"propagation/audit.csv").open() as f:
        power = list(csv.DictReader(f))
    common = [r for r in power if float(r["distance_m"]) > 1]
    if len(power) != 69 or len(common) != 67 or any(
            not math.isclose(float(r["actual_dbm"]),float(r["ns3_composed_dbm"]),
                             rel_tol=0,abs_tol=1e-8) for r in common):
        raise ValueError("incomplete or divergent ns-3 power audit")
    with (root/"wifi/comparison.csv").open() as f:
        rows = list(csv.DictReader(f))
    targets = {(f"{name}_{mode}_s{seed}",seq): expected(d,loss,crossing,seq)[2]
               for name,d,loss,crossing in CASES for seed in (42,43,44)
               for mode in ("unicast","broadcast") for seq in range(COUNT)}
    for r in rows:
        key = (r["case"],int(r["sequence"]))
        wanted = targets.pop(key, None)
        if (wanted is None or r["status"]!="match" or
                r["ns3_received"] != r["amr_received"] or r["ns3_received"] != str(wanted)):
            raise ValueError(f"invalid or unmatched receiver copy {key}")
    if targets:
        raise ValueError("missing receiver copies")
    print(f"External checks passed: {len(common)} composed powers, {len(rows)} Wi-Fi decisions")


if __name__=="__main__":
    audit(Path(sys.argv[1]))
