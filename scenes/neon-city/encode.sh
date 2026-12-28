#!/usr/bin/env bash
set -euo pipefail
input=${1:?Pass the directory of orbit frames}
mkdir -p exports
ffmpeg -v warning -nostdin -framerate 30 -start_number 0 -i "$input/%d.png" \
  -vf 'scale=iw:ih:flags=accurate_rnd:out_color_matrix=bt709:out_range=tv,format=yuv420p' \
  -frames:v 540 -an -c:v libx264 -preset slow -threads 12 -crf 15 -maxrate 19M -bufsize 30M \
  -profile:v high -level:v 4.1 -g 60 -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 \
  -movflags +faststart -map_metadata -1 exports/Neon-City-MX5-Orbit-1080.mp4
