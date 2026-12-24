#!/usr/bin/env python3
"""Loopback-only AMRNetSim scenario editor and verified simulation runner."""
import argparse
import errno
import sys
import json
import re
import secrets
import subprocess
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

from replay import build
from study_workbench import plan, start_state, execute

ROOT = Path(__file__).resolve().parents[1]
VERSION = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
MAX_SCENE_BYTES = 1_000_000
PRESETS = {"warehouse": ROOT / "scenarios/warehouse.amr",
           "crossing": ROOT / "scenarios/crossing.amr",
           "material_lab": ROOT / "scenarios/material_lab.amr",
           "reliable_lab": ROOT / "scenarios/reliable_lab.amr",
           "peer_warehouse": ROOT / "scenarios/peer_warehouse.amr",
           **{f"contention_{name}": ROOT / f"scenarios/contention_{name}.amr"
              for name in ("visible_sync", "hidden_sync", "hidden_stagger", "visible_heavy", "hidden_heavy", "visible_offset50", "hidden_offset50", "visible_stagger")}}


class Workbench(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, port, exe, runs, timeout=90):
        super().__init__(("127.0.0.1", port), Handler)
        self.exe = Path(exe).resolve()
        self.runs = Path(runs).resolve()
        self.runs.mkdir(parents=True, exist_ok=True)
        self.timeout = timeout
        self.token = secrets.token_hex(32)
        self.lock = threading.Lock()
        self.active_study = None
        self.origin = f"http://127.0.0.1:{self.server_port}"


class Handler(BaseHTTPRequestHandler):
    def send_bytes(self, status, body, content_type, download=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if download:
            self.send_header("Content-Disposition", f'attachment; filename="{download}"')
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def json(self, status, data):
        self.send_bytes(status, json.dumps(data, ensure_ascii=False).encode(),
                        "application/json; charset=utf-8")

    def valid_host(self):
        # Defend against DNS rebinding; never bind to an external interface.
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def do_GET(self):
        if not self.valid_host():
            self.json(403, {"error": "use the printed 127.0.0.1 URL"})
            return
        route = urlsplit(self.path).path
        if route == "/":
            preset = parse_qs(urlsplit(self.path).query).get("preset", ["warehouse"])[0]
            if preset not in PRESETS: preset = "warehouse"
            html = (ROOT / "viewer/workbench.html").read_text(encoding="utf-8")
            self.send_bytes(200, html.replace("__VERSION__", VERSION).replace("__WORKBENCH_TOKEN__", self.server.token).replace("__WORKBENCH_PRESET__", preset).encode(),
                            "text/html; charset=utf-8")
        elif route == "/experiments":
            html = (ROOT / "viewer/experiments.html").read_text(encoding="utf-8")
            self.send_bytes(200, html.replace("__VERSION__", VERSION).replace("__WORKBENCH_TOKEN__", self.server.token).encode(),
                            "text/html; charset=utf-8")
        elif route == "/contention":
            self.send_bytes(200, (ROOT / "viewer/contention.html").read_bytes(), "text/html; charset=utf-8")
        elif route == "/contention/matched.csv":
            table = ROOT / "docs/mac-study-run-51301242873/comparison.csv"
            self.send_bytes(200, table.read_bytes(), "text/csv; charset=utf-8", download="matched.csv")
        elif route in ("/contention/metrics.csv", "/contention/summary.csv"):
            name = route.rsplit("/", 1)[-1]
            self.send_bytes(200, (ROOT / "docs/contention-run-51295239744" / name).read_bytes(),
                            "text/csv; charset=utf-8", download=name)
        elif route.startswith("/api/study/"):
            self.get_study(route)
        elif route.startswith("/api/preset/") and route.rsplit("/", 1)[-1] in PRESETS:
            preset = PRESETS[route.rsplit("/", 1)[-1]]
            self.send_bytes(200, preset.read_bytes(), "text/plain; charset=utf-8")
        else:
            match = re.fullmatch(r"/runs/([0-9a-f]{32})/(replay\.html|scenario\.amr)", route)
            if not match:
                self.json(404, {"error": "not found"})
                return
            path = self.server.runs / match[1] / match[2]
            if not path.is_file() or not (path.parent / "replay.html").is_file():
                self.json(404, {"error": "completed run not found"})
                return
            is_html = path.suffix == ".html"
            self.send_bytes(200, path.read_bytes(),
                            "text/html; charset=utf-8" if is_html else "text/plain; charset=utf-8",
                            None if is_html else "scenario.amr")

    def get_study(self, route):
        match = re.fullmatch(r"/api/study/([0-9a-f]{32})(?:/(results\.csv|case[0-8]/(?:diagnostics\.json|scene\.amr|summary\.csv)))?", route)
        if not match:
            self.json(404, {"error": "not found"})
            return
        directory = self.server.runs / "studies" / match[1]
        path = directory / (match[2] or "status.json")
        if not path.is_file():
            self.json(404, {"error": "study artifact not found"})
            return
        # On-disk status is atomic. Only approved artifact names are served.
        kind = {".json": "application/json", ".csv": "text/csv", ".amr": "text/plain"}[path.suffix]
        if match[2] is None:
            state = json.loads(path.read_text(encoding="utf-8"))
            if state["state"] == "running" and self.server.active_study != match[1]:
                # A restart may leave an interrupted job on disk. Do not
                # present it as running forever or infer successful completion.
                # Re-read after observing the inactive job: the worker may
                # have just published its terminal state between the reads.
                state = json.loads(path.read_text(encoding="utf-8"))
                if state["state"] == "running":
                    state.update(state="error", current=None, error="study interrupted by server restart")
            self.json(200, state)
            return
        self.send_bytes(200, path.read_bytes(), kind+"; charset=utf-8",
                        path.name if path.suffix != ".json" else None)

    def post_study(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if self.headers.get_content_type() != "application/json" or not 0 < length <= 4096:
                raise ValueError("expected JSON <= 4 KiB")
            spec = json.loads(self.rfile.read(length))
            cases = plan(spec)
        except (ValueError, UnicodeError) as exc:
            self.json(400, {"error": str(exc)})
            return
        if not self.server.lock.acquire(blocking=False):
            self.json(409, {"error": "another simulation is running"})
            return
        try:
            ident = uuid.uuid4().hex
            directory = self.server.runs / "studies" / ident
            state = start_state(directory, spec, cases)
            self.server.active_study = ident
            worker = threading.Thread(target=execute, args=(self.server, directory, state), daemon=True)
            worker.start()
        except (OSError, RuntimeError) as exc:
            self.server.active_study = None
            self.server.lock.release()
            self.json(500, {"error": str(exc)})
            return
        self.json(202, {"id": ident, "total": len(cases)})

    def do_POST(self):
        if not self.valid_host() or self.headers.get("Origin") != self.server.origin or (
                self.headers.get("X-AMR-Token") != self.server.token):
            self.json(403, {"error": "invalid local workbench request"})
            return
        if urlsplit(self.path).path == "/api/study":
            self.post_study()
            return
        if urlsplit(self.path).path != "/api/run":
            self.json(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if self.headers.get_content_type() != "text/plain" or not 0 < length <= MAX_SCENE_BYTES:
            self.json(400, {"error": "scenario must be UTF-8 plain text, at most 1 MB"})
            return
        if not self.server.lock.acquire(blocking=False):
            self.json(409, {"error": "another simulation is running"})
            return
        try:
            scene = self.rfile.read(length).decode("utf-8")
            if not scene.strip() or "\x00" in scene:
                self.json(400, {"error": "invalid scenario text"})
                return
            ident = uuid.uuid4().hex
            directory = self.server.runs / ident
            directory.mkdir()
            path = directory / "scenario.amr"
            path.write_text(scene, encoding="utf-8")
            result = subprocess.run([str(self.server.exe), str(path), str(directory / "trace"), "--indexed"],
                                    capture_output=True, text=True, timeout=self.server.timeout)
            (directory / "run.log").write_text(result.stdout + result.stderr, encoding="utf-8")
            if result.returncode:
                self.json(422, {"error": (result.stderr or result.stdout or "simulation failed")[-6000:]})
                return
            data = build(directory / "trace", directory / "replay.html")
            self.json(200, {"run": ident, "replay": f"/runs/{ident}/replay.html",
                            "scenario": f"/runs/{ident}/scenario.amr",
                            "nodes": len(data["robots"]), "events": len(data["events"]),
                            "summary": data["summary"], "log": result.stdout})
        except subprocess.TimeoutExpired:
            self.json(408, {"error": "simulation exceeded timeout; reduce nodes/traffic/duration"})
        except (OSError, ValueError, KeyError, UnicodeError) as exc:
            self.json(400, {"error": str(exc)})
        finally:
            self.server.lock.release()


DEFAULT_PORT = 8765


def bind_workbench(port, exe, runs, timeout):
    requested = DEFAULT_PORT if port is None else port
    try:
        return Workbench(requested, exe, runs, timeout)
    except OSError as exc:
        if port is not None or exc.errno != errno.EADDRINUSE:
            raise
        print(f"默认端口 {requested} 已占用，自动改用空闲端口。请打开下方实际地址。", file=sys.stderr)
        return Workbench(0, exe, runs, timeout)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--exe", type=Path, default=ROOT / "build/amr_scenario")
    p.add_argument("--runs", type=Path, default=ROOT / "traces/workbench")
    p.add_argument("--port", type=int, help="default: 8765 or an available port if busy; 0: auto")
    p.add_argument("--timeout", type=int, default=90)
    a = p.parse_args()
    if not a.exe.is_file() or (a.port is not None and not 0 <= a.port <= 65535) or not 1 <= a.timeout <= 600:
        p.error("build amr_scenario first; invalid port/timeout")
    try:
        server = bind_workbench(a.port, a.exe, a.runs, a.timeout)
    except OSError as exc:
        if exc.errno == errno.EADDRINUSE:
            p.error(f"端口 {a.port} 已占用，请使用 --port 0 自动选择空闲端口")
        raise
    print(f"AMRNetSim workbench: {server.origin} (Ctrl+C to stop)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
