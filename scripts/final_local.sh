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
if [[ $# == 2 && $1 == --resume ]]; then
    out=$2
    [[ $out =~ ^benchmarks/final_local_[a-zA-Z0-9_]+$ && -x $out/build/amr_scenario &&
       -x $out/build/amr_benchmark && -f $out/ctest.log && -f $out/environment.txt ]] ||
        { echo "请指定本次已构建的验收目录。" >&2; exit 1; }
    built=$(sed -n '2p' "$out/environment.txt")
    # Only the acceptance wrapper and its standalone test may have changed.
    if [[ ! $built =~ ^[a-f0-9]{40}$ ]] ||
       ! git diff --quiet "$built" HEAD -- . ':!scripts/final_local.sh' ':!scripts/collect_author.sh' \
           ':!scripts/check_ctest.sh' ':!tests/check_ctest_test.sh'; then
        echo '受测代码与当前版本不符，无法复用构建。' >&2
        exit 1
    fi
    for name in crossing warehouse material_lab reliable_lab binary_200; do
        if [[ -e $out/$name || -e $out/$name.log || -e $out/$name.html ]]; then
            echo '仅可从尚未导出场景的 CTest 阶段继续，保留已有数据。' >&2
            exit 1
        fi
    done
elif [[ $# == 0 ]]; then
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
else
    echo '用法 bash scripts/final_local.sh [--resume benchmarks/final_local_…]' >&2
    exit 1
fi
bash scripts/check_ctest.sh "$out/ctest.log"
for scene in crossing warehouse material_lab reliable_lab; do
    "$out/build/amr_scenario" "scenarios/$scene.amr" "$out/$scene" --indexed 2>&1 | tee "$out/$scene.log"
    python3 scripts/replay.py "$out/$scene" "$out/$scene.html"
done
echo "回归和导出完成，记录目录 $out"
printf '%s\n' "$out" >&3
