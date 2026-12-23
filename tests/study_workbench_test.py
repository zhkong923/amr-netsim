"""Real HTTP application experiment, diagnostic conservation and failure tests."""
import csv
import io
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/"scripts"))
from workbench import Workbench
from study_workbench import plan


def request(url, body=None, headers=None, expected=200):
    req = urllib.request.Request(url, data=body, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            assert r.status == expected
            return r.read()
    except urllib.error.HTTPError as e:
        assert e.code == expected, (e.code, expected)
        return e.read()


def wait(url):
    for _ in range(300):
        state = json.loads(request(url))
        if state["state"] != "running":
            return state
        time.sleep(.1)
    raise AssertionError("study did not finish")


spec = dict(mode="condition", nodes=12, seed=42, condition="tight_margin",
            compare="tight_margin_open")
assert len(plan(spec)) == 6
assert [x["nodes"] for x in plan(dict(spec, mode="scale"))] == [12]*3+[48]*3+[200]*3

with tempfile.TemporaryDirectory() as tmp:
    server = Workbench(0, sys.argv[1], tmp, timeout=15)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        url = server.origin
        assert 'href="/experiments"' in request(url+"/").decode()
        html = request(url+"/experiments").decode()
        token = re.search(r'const TOKEN\s*=\s*"([0-9a-f]{64})"', html)[1]
        assert "__WORKBENCH_TOKEN__" not in html
        assert "v"+(ROOT/"VERSION").read_text().strip() in html
        headers = {"Content-Type":"application/json", "Origin":url, "X-AMR-Token":token}
        endpoint = url+"/api/study"
        body = json.dumps(spec).encode()
        request(endpoint, body, dict(headers, Origin="http://invalid"), 403)
        for invalid in [dict(spec, nodes=201), dict(spec, seed=True), dict(spec, compare="tight_margin"),
                        dict(spec, condition=[]), dict(spec, mode="unknown"), []]:
            request(endpoint, json.dumps(invalid).encode(), headers, 400)
        server.lock.acquire()
        try:
            request(endpoint, body, headers, 409)
        finally:
            server.lock.release()
        job = json.loads(request(endpoint, body, headers, 202))
        assert job["total"] == 6
        path = endpoint+"/"+job["id"]
        state = wait(path)
        assert state["state"] == "complete" and state["completed"] == 6
        rows = state["rows"]
        for group in (rows[:3],rows[3:]):
            for key in ("local_expected","peer_samples","node_samples"):
                assert len({r[key] for r in group}) == 1
        assert rows[0]["local_pdr"] < rows[3]["local_pdr"]
        assert int(rows[2]["retries"]) > int(rows[5]["retries"])
        for row in rows:
            artifact = path+"/"+row["case_id"]
            d = json.loads(request(artifact+"/diagnostics.json"))
            assert len(d["timeline"])==150 and len(d["nodes"])==12
            assert sum(n.get("expected",0) for n in d["nodes"])==row["local_expected"]
            assert sum(n.get("received",0) for n in d["nodes"])==row["local_received"]
            assert sum(n.get("timely",0) for n in d["nodes"])==row["local_timely"]
            assert sum(n.get("samples",0) for n in d["nodes"])==row["peer_samples"]
            assert sum(n.get("fresh",0) for n in d["nodes"])==row["fresh_samples"]
            for a,b in [("samples","peer_samples"),("known","known_samples"),("fresh","fresh_samples"),
                        ("complete","all_fresh_node_samples"),("node_samples","node_samples")]:
                assert sum(x[a] for x in d["timeline"])==row[b]
            assert sum(sum(g.values()) for g in d["blockage"].values())==row["local_resolved"]
            assert sum(g.get("received",0) for g in d["blockage"].values())==row["local_received"]
            assert b"robot 0" in request(artifact+"/scene.amr")
            assert b"witness_cache" in request(artifact+"/summary.csv")
        assert len(list(csv.DictReader(io.StringIO(request(path+"/results.csv").decode()))))==6
        request(path+"/case0/../../status.json",expected=404)
        node = shutil.which("node")
        if node:
            html_path=pathlib.Path(tmp)/"experiment.html"
            html_path.write_text(html,encoding="utf-8")
            subprocess.run([node, str(ROOT/"tests/study_ui_test.js"), str(html_path),
                            str(pathlib.Path(tmp)/"studies"/job["id"])], check=True)
        # Simulated interruption must not remain a perpetual running job.
        fake=pathlib.Path(tmp)/"studies"/("f"*32)
        fake.mkdir()
        (fake/"status.json").write_text(json.dumps(dict(state="running",current={"case":0})))
        assert json.loads(request(endpoint+"/"+"f"*32))["state"]=="error"
        # Real subprocess failure/timeout must not become a valid numerical result.
        server.timeout=.0001
        failed=json.loads(request(endpoint,json.dumps(dict(spec, mode="policy")).encode(),headers,202))
        failure=wait(endpoint+"/"+failed["id"])
        assert failure["state"]=="partial" and len(failure["rows"])==3
        assert all(r["status"]=="timeout" and "local_pdr" not in r for r in failure["rows"])
        request(endpoint+"/"+failed["id"]+"/case0/diagnostics.json",expected=404)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
print("study HTTP, diagnostic conservation and timeout tests passed")
