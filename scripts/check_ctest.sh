#!/usr/bin/env bash
# Check both CTest summary formats and count actual passes even if a test was skipped.
set -euo pipefail
if ! grep -Eq '^100% tests passed(, 0 tests failed)? out of 31[[:space:]]*$' "$1" ||
   [[ $(grep -Ec '^[[:space:]]*[0-9]+/31 Test +# *[0-9]+: .* Passed([[:space:]]|$)' "$1") != 31 ]] ||
   grep -Eq 'Skipped|Not Run|Disabled' "$1"; then
    echo '请检查 CTest 数量和跳过项，当前版本应有 31 项。' >&2
    exit 1
fi
