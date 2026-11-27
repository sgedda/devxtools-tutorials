#!/usr/bin/env bash
# Turn the raw Playwright recordings of the @clip tests into small, web-ready clips.
#
#   npm run record:clips      # records, then runs this script
#   bash scripts/encode-clips.sh [clips-dir]
#
# For every step it writes <slug>.mp4 (H.264), <slug>.webm (VP9) and <slug>.webp (poster).
set -euo pipefail

cd "$(dirname "$0")/.."
RAW_DIR="test-results/clips"
OUT_DIR="${1:-${CLIPS_DIR:-../clips}}"
WIDTH="${CLIP_WIDTH:-1280}"   # use CLIP_WIDTH=960 for an even smaller 960x540 encode
FFMPEG="${FFMPEG:-ffmpeg}"

# Poster frame per step, as a fraction of the clip: a moment that explains the step on its own.
declare -A POSTER_AT=(
  [step-1-unmocked-baseline]=0.30
  [step-2-auth-expired-session]=0.06
  [step-3-paginated-search]=0.37
  [step-4-checkout-error-recovery]=0.40
  [step-5-runtime-override]=0.31
)

mkdir -p "$OUT_DIR"
shopt -s nullglob
raws=("$RAW_DIR"/*.webm)
if [ ${#raws[@]} -eq 0 ]; then
  echo "No recordings in $RAW_DIR. Run: RECORD_CLIPS=1 npx playwright test --workers=1" >&2
  exit 1
fi

for raw in "${raws[@]}"; do
  slug="$(basename "$raw" .webm)"
  trim="$(node -e "console.log(require('./$RAW_DIR/$slug.json').trimStart.toFixed(2))")"
  duration="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$raw")"
  length="$(node -e "console.log(($duration - $trim).toFixed(2))")"
  scale="scale=${WIDTH}:-2:flags=lanczos"
  echo "→ $slug (trim ${trim}s, ${length}s)"

  "$FFMPEG" -v error -y -ss "$trim" -i "$raw" -t "$length" -an -vf "$scale,fps=25" \
    -c:v libx264 -preset slow -crf 21 -tune stillimage -pix_fmt yuv420p -movflags +faststart \
    "$OUT_DIR/$slug.mp4"

  "$FFMPEG" -v error -y -ss "$trim" -i "$raw" -t "$length" -an -vf "$scale,fps=25" \
    -c:v libvpx-vp9 -crf 31 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 \
    "$OUT_DIR/$slug.webm"

  at="$(node -e "console.log(($trim + $length * ${POSTER_AT[$slug]:-0.4}).toFixed(2))")"
  "$FFMPEG" -v error -y -ss "$at" -i "$raw" -frames:v 1 -vf "$scale" \
    -c:v libwebp -quality 88 -compression_level 6 "$OUT_DIR/$slug.webp"
done

echo "Clips written to $OUT_DIR"
ls -la "$OUT_DIR"
