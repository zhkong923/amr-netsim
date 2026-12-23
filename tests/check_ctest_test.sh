#!/usr/bin/env bash
set -euo pipefail
log=$(mktemp)
trap 'rm -f "$log" "$log.changed"' EXIT
for summary in '100% tests passed, 0 tests failed out of 31' '100% tests passed out of 31'; do
    for i in {1..31}; do
        printf '%2d/31 Test #%2d: example ................   Passed    0.01 sec\n' "$i" "$i"
    done > "$log"
    echo "$summary" >> "$log"
    bash scripts/check_ctest.sh "$log"
    for change in '1d' '1s/Passed/Skipped/' '1s/Passed/Not Run (Disabled)/' 's/out of 31/out of 30/' 's/100%/97%/'; do
        if sed "$change" "$log" > "$log.changed" && bash scripts/check_ctest.sh "$log.changed" 2>/dev/null; then
            exit 1
        fi
    done
done
