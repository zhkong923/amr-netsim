#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p pdf svg
build="$(mktemp -d)"
trap 'rm -rf "$build"' EXIT
for src in src/*.tex; do
    name="$(basename "$src" .tex)"
    xelatex -halt-on-error -interaction=nonstopmode -output-directory="$build" "$src" > "$build/$name.console.log" || { cat "$build/$name.console.log"; exit 1; }
    cp "$build/$name.pdf" "pdf/$name.pdf"
    pdftocairo -svg "pdf/$name.pdf" "svg/$name.svg"
done
