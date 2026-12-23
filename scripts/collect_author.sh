#!/usr/bin/env bash
# Run once from the project root. No Git changes are staged or pushed.
set -euo pipefail
export LC_ALL=C.UTF-8
exec 3>&1 1>&2
sha=$(git rev-parse HEAD)
out=$(bash scripts/final_local.sh "$@")
if [[ $# == 0 && $(sed -n "2p" "$out/environment.txt") != "$sha" ]]; then
    echo "构建提交和采集提交不符。" >&2
    exit 1
fi
echo "原始输出保留在 $out"
python3 scripts/final_study.py --exe "$out/build/amr_benchmark" --block binary_200 \
    --out "$out/binary_200" 2>&1 | tee "$out/binary_200.log"
python3 scripts/summarize_final_study.py --root "$out" --blocks binary_200 --out "$out/summary.csv"
if [[ $(git rev-parse HEAD) != "$sha" || -n $(git status --porcelain) ]]; then
    echo '运行期间工作区或提交发生变化，请核对原始记录。'
    exit 1
fi
python3 - "$out" "$sha" <<'PY'
from collections import Counter
from pathlib import Path
import csv
import sys

out = Path(sys.argv[1])
sha = sys.argv[2]
block = out / "binary_200"
built = (out/"environment.txt").read_text().splitlines()[1]
if (block/"environment.txt").read_text().splitlines()[-2:] != [sha, "block=binary_200 smoke=False"]:
    raise SystemExit("环境记录和版本不符")
dest = Path("docs") / out.name.replace("final_local_", "author-final-")
dest.mkdir()
(dest/"binary_200").mkdir()
for source, target in [(block/"runs/capacity.csv", dest/"binary_200/capacity.csv"),
                       (out/"summary.csv", dest/"summary.csv")]:
    target.write_bytes(source.read_bytes())
for name in ("environment.txt", "configure.log", "build.log", "ctest.log", "binary_200.log",
             "binary_200/environment.txt", "crossing.log", "warehouse.log", "material_lab.log", "reliable_lab.log"):
    text = (out/name).read_text()
    if name == "environment.txt":
        lines = text.splitlines()
        # uname -a prints the host name as its second field.
        lines[2] = " ".join(lines[2].split()[:1] + ["[host]"] + lines[2].split()[2:])
        text = "\n".join(lines) + "\n"
    (dest/name).write_text(text.replace(str(Path.cwd()), "[repo]").replace(str(Path.home()), "[home]"))
with (dest/"binary_200/capacity.csv").open() as f:
    counts = Counter(r["status"] for r in csv.DictReader(f))
status = f"54 次中通过 {counts['pass']}，超时 {counts['timeout']}，RSS 超预算或未知 {counts['rss_exceeded_or_unknown']}。"
report = ["# 作者电脑仿真记录", "", f"构建与回归提交 `{built}`，采集提交 `{sha}`，开始时间 {(dest/'environment.txt').read_text().splitlines()[0]}。",
          "环境和日志副本隐去主机名及本地路径。原始文件保留在本机。",
          "200 节点二值，种子 42–44，各重复 2 次。30 秒进程超时，256 MiB RSS 预算。", status, "",
          "| 策略 | 方法 | 通过/尝试 | 核心中位 ms | index 有效对数 | index / 方法中位比 |",
          "|---|---|---:|---:|---:|---:|"]
with (dest/"summary.csv").open() as f:
    for r in csv.DictReader(f):
        if r["comparison"] not in ("", "index"):
            continue
        ms = f"{float(r['median_ms']):.3f}" if r["median_ms"] else "—"
        ratio = f"{float(r['median_speedup']):.3f}" if r["median_speedup"] else "—"
        report.append(f"| {r['policy']} | {r['variant']} | {r['passes']}/{r['attempts']} | {ms} | "
                      f"{r['pairs'] if r['comparison'] else '—'} | {ratio} |")
report += ["", "真实浏览器及彩排记录见 [browser.md](browser.md)。最终复核待完成。"]
(dest/"README.md").write_text("\n".join(report)+"\n")
template = Path("docs/final-local-acceptance.md").read_text().split("## C.")[1].split("## D.")[0]
items = template.strip().split("\n- [ ] ")[1:]
(dest/"browser.md").write_text("# 真实浏览器验收\n\n日期、浏览器版本、分辨率、异常复现与截图文件名待填。\n\n" +
                               "".join(f"- NOT RUN　{x}\n" for x in items))
print(status, dest)
PY
printf '%s\n' "$out" >&3
