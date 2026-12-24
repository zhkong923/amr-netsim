"""End-to-end HTTP test with real C++ simulation, plus optional JS logic smoke."""
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from unittest.mock import patch
import errno
from workbench import Workbench, bind_workbench


def request(url, body=None, headers=None, expected=200):
    req = urllib.request.Request(url, data=body, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            assert r.status == expected, r.status
            return r.read()
    except urllib.error.HTTPError as e:
        assert e.code == expected, (e.code, expected)
        return e.read()


with tempfile.TemporaryDirectory() as tmp:
    server = Workbench(0, sys.argv[1], tmp, timeout=10)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        # Reserve a real ephemeral port, independent of other local services.
        with patch("workbench.DEFAULT_PORT", server.server_port):
            with bind_workbench(None, sys.argv[1], tmp, 10) as fallback:
                assert fallback.server_port != server.server_port
                assert fallback.origin == f"http://127.0.0.1:{fallback.server_port}"
            try:
                bind_workbench(server.server_port, sys.argv[1], tmp, 10)
            except OSError as exc:
                assert exc.errno == errno.EADDRINUSE
            else:
                raise AssertionError("explicit port must not change silently")
        url = server.origin
        html = request(url + "/").decode()
        token = re.search(r'const TOKEN\s*=\s*"([0-9a-f]{64})"', html)[1]
        assert "__WORKBENCH_TOKEN__" not in html
        assert "v"+(ROOT/"VERSION").read_text().strip() in html
        scene = request(url + "/api/preset/crossing")
        headers = {"Content-Type": "text/plain; charset=utf-8", "X-AMR-Token": token, "Origin": url}
        request(url + "/api/run", scene, {"Content-Type": "text/plain"}, 403)
        request(url + "/api/run", scene, dict(headers, Origin="http://example.invalid"), 403)
        request(url + "/api/run", b"invalid scene", headers, 422)
        request(url + "/api/preset/missing", expected=404)
        request(url + "/runs/../scenario.amr", expected=404)
        # Concurrent run admission is bounded to one.
        server.lock.acquire()
        try:
            request(url + "/api/run", scene, headers, 409)
        finally:
            server.lock.release()
        result = json.loads(request(url + "/api/run", scene, headers))
        assert result["nodes"] == 3 and result["events"] == 41
        assert "delivery_mismatches=0,same_schedule=1" in result["log"]
        assert [s["method"] for s in result["summary"]] == ["index", "witness_cache"]
        replay = request(url + result["replay"]).decode()
        assert '"method":"witness_cache"' in replay
        assert request(url + result["scenario"]) == scene
        saved = pathlib.Path(tmp) / result["run"]
        assert (saved / "trace/deliveries.csv").is_file()
        assert (saved / "run.log").is_file()
        material = request(url + "/api/preset/material_lab")
        assert b"set obstruction_model 1" in material
        material_result = json.loads(request(url + "/api/run", material, headers))
        assert material_result["nodes"] == 3 and material_result["events"] == 41
        assert "delivery_mismatches=0,same_schedule=1" in material_result["log"]
        assert request(url + material_result["scenario"]) == material
        reliable = request(url + "/api/preset/reliable_lab")
        reliable_result = json.loads(request(url + "/api/run", reliable, headers))
        assert reliable_result["events"] == 10
        assert reliable_result["summary"][1]["ack_received"] == "10"
        reliable_replay = request(url + reliable_result["replay"]).decode()
        assert '"ack_enabled":true' in reliable_replay and '"neighbor":{' in reliable_replay
        peer = request(url + "/api/preset/peer_warehouse")
        assert 'value="peer_warehouse"' in html
        peer_result = json.loads(request(url + "/api/run", peer, headers))
        assert peer_result["nodes"] == 12 and peer_result["events"] == 2112
        assert "delivery_mismatches=0,same_schedule=1" in peer_result["log"]
        assert "ns-3 多节点对照" in html
        assert "<option>dcf_idle_access</option>" in html
        from render_contention import render
        page = request(url+"/contention").decode()
        assert "三节点受控通信" in page and page == render()
        assert "98.65% 和 100.00%" in page and "74.15% 和 99.20%" in page
        assert request(url+"/contention/matched.csv") == (ROOT/"docs/mac-study-run-51301242873/comparison.csv").read_bytes()
        assert len(request(url+"/contention/summary.csv").splitlines())==17
        assert len(request(url+"/contention/metrics.csv").splitlines())==161
        assert '$("preset").value = "contention_hidden_sync"' in request(url+"/?preset=contention_hidden_sync").decode()
        assert '$("preset").value = "warehouse"' in request(url+"/?preset=invalid").decode()
        from validate_ns3_contention import CASES, scene as contention_scene
        for name, hidden, offset, period in CASES:
            preset = "contention_"+name
            assert f'value="{preset}"' in html
            actual = request(url+"/api/preset/"+preset).decode()
            assert actual.split("\n",1)[1] == contention_scene(hidden,offset,period,False,42)
        hidden = request(url+"/api/preset/contention_hidden_sync")
        hidden_result = json.loads(request(url+"/api/run",hidden,headers))
        assert hidden_result["nodes"]==3 and "delivery_mismatches=0,same_schedule=1" in hidden_result["log"]
        import csv
        with (pathlib.Path(tmp)/hidden_result["run"]/"trace/deliveries.csv").open() as f:
            sink=[r for r in csv.DictReader(f) if r["receiver"]=="1"]
        assert len(sink)==400 and not any(r["outcome"]=="received" for r in sink)
        node = shutil.which("node")
        if node:
            test_html = pathlib.Path(tmp) / "workbench.html"
            test_html.write_text(html, encoding="utf-8")
            subprocess.run([node, str(ROOT / "tests/workbench_ui_test.js"), str(test_html),
                            str(ROOT / "scenarios/crossing.amr")], check=True)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
print("workbench integration tests passed")
