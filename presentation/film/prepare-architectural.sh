#!/usr/bin/env bash
set -euo pipefail
src=$(realpath "${1:?Path to pexels-32386624.mp4}")
cd "$(dirname "$0")"
mkdir -p public/reference
# Original 100 fps. Preserve successive frames, then hold the match pose.
"${FFMPEG:-ffmpeg}" -v error -y -r 60 -i "$src" -map 0:v:0 -an -frames:v 201 \
  -vf scale=1920:1080 -c:v libx264 -threads 5 -crf 16 -pix_fmt yuv420p \
  -write_tmcd 0 -movflags +faststart public/reference/approach.mp4
