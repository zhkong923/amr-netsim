#!/usr/bin/env bash
# Only transcode local, credited video files. Omit audio and timecode tracks.
set -euo pipefail
src=${1:?Pass the directory of credited original clips}
src=$(realpath "$src")
cd "$(dirname "$0")"
ff=${FFMPEG:-ffmpeg}
mkdir -p public/reference
excerpt(){
  "$ff" -v error -xerror -y -threads 5 -ss "$2" -i "$src/$1" -t "$3" -map 0:v:0 -an \
    -vf "$4" -c:v libx264 -threads 5 -preset fast -crf 17 -pix_fmt yuv420p -r 30 \
    -write_tmcd 0 -movflags +faststart "public/reference/$5.mp4"
}
excerpt pexels-32386624.mp4 0 4.1 scale=1920:1080 fleet
amr=Jungheinrich_EAE_212a_autonomous_mobile_robot.webm
excerpt "$amr" 35 4 scale=608:1080 aisle
excerpt "$amr" 60 4 scale=608:1080 turn
excerpt Jungheinrich_ERC_213a_217a_Automated_Guided_Vehicle_stacking_pallet.webm 9 4 crop=608:1080:656:0 stack

# Separate vehicle studies for the broadcast chapter.
excerpt "$amr" 4 6 scale=1080:1080 forks
excerpt Jungheinrich_ERC_213a_217a_Automated_Guided_Vehicle_stacking_pallet.webm 36 6 crop=608:1080:656:0 lift
