#!/usr/bin/env bash
# Run from the repository root on the author's Ubuntu machine.
set -euo pipefail
# Keep stdout machine-readable so the caller can capture the new directory.
exec 3>&1 1>&2
status=$(git status --porcelain)
if [[ -n $status ]]; then
    echo "工作区有未提交改动，请先核对版本。" >&2
    exit 1
fi
mkdir -p benchmarks
out=$(mktemp -d "benchmarks/final_local_$(date +%Y%m%d_%H%M%S)_XXXXXX")
echo "本次记录目录 $out"
{
    date -Is
    git rev-parse HEAD
    git status --short
    uname -a
    cat /etc/os-release
    lscpu
    free -h
    g++ --version
    cmake --version
    python3 --version
    if command -v node >/dev/null; then node --version; else echo 'Node tests NOT RUN (node missing)'; fi
} 2>&1 | tee "$out/environment.txt"
cmake -S . -B "$out/build" -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON 2>&1 | tee "$out/configure.log"
cmake --build "$out/build" -j 2 2>&1 | tee "$out/build.log"
LC_ALL=C ctest --test-dir "$out/build" --output-on-failure --no-tests=error 2>&1 | tee "$out/ctest.log"
if ! grep -Eq '^100% tests passed, 0 tests failed out of 31$' "$out/ctest.log" ||
   grep -Eq 'Skipped|Not Run|Disabled' "$out/ctest.log"; then
    echo '请检查 CTest 数量和跳过项，当前版本应有 31 项。' >&2
    exit 1
fi
for scene in crossing warehouse material_lab reliable_lab; do
    "$out/build/amr_scenario" "scenarios/$scene.amr" "$out/$scene" --indexed 2>&1 | tee "$out/$scene.log"
    python3 scripts/replay.py "$out/$scene" "$out/$scene.html"
done
echo "回归和导出完成，记录目录 $out"
printf '%s\n' "$out" >&3
