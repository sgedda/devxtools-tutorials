#!/usr/bin/env bash
# Record the Maestro flows on a running emulator with `adb screenrecord`, then cut one short
# clip per journey step (timings from Maestro's commands.json) and encode mp4/webm/webp.
#
#   adb install -r android/app/build/outputs/apk/release/app-release.apk
#   bash scripts/record-android.sh [clips-dir]
#
# Clips are 1280x720: the portrait phone screen centred on a plain background, so they sit
# next to the web clips in the same layout.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT_DIR="${1:-${CLIPS_DIR:-../clips-rn}}"
# Not under test-results/: Playwright empties that folder on every run.
RAW_DIR="recordings/android"
DEBUG_DIR="$RAW_DIR/maestro-debug"
mkdir -p "$OUT_DIR" "$RAW_DIR"


record_flow() { # <raw-name> <flow-file>
  local name="$1" flow="$2"
  adb shell rm -f "/sdcard/$name.mp4"
  adb shell screenrecord --size 720x1600 --bit-rate 6000000 "/sdcard/$name.mp4" &
  local rec=$!
  sleep 1
  node -e "console.log(Date.now())" > "$RAW_DIR/$name.start"
  # Without --flatten-debug-output Maestro 2.13.0 wrote no commands.json into --debug-output.
  maestro test "$flow" --debug-output "$DEBUG_DIR/$name" --flatten-debug-output
  sleep 3
  adb shell pkill -INT screenrecord || true
  wait "$rec" || true
  sleep 1
  adb pull "/sdcard/$name.mp4" "$RAW_DIR/$name.mp4" >/dev/null
}

if [ -z "${CUT_ONLY:-}" ]; then # CUT_ONLY=1 re-cuts the last recordings without re-running
  rm -rf "$DEBUG_DIR"
  record_flow checkout .maestro/checkout.yaml
  record_flow payment-declined .maestro/payment-declined.yaml
fi

# slug | raw recording | first command (id it targets) | last command | hold after it (s) | speed
# Maestro takes 2-3 s per tap/type on an emulator, so the sign-in step (2 taps, 2 inputs, 1 tap)
# runs ~18 s in real time; that clip is played at 2x. All others are real time.
STEPS=(
  "rn-e2e-android-step-1-sign-in|checkout|email-input|catalog-screen|1.5|2"
  "rn-e2e-android-step-2-add-to-cart|checkout|add-NW-KBD-01|cart-button|1.5|1"
  "rn-e2e-android-step-3-checkout|checkout|cart-button#2|order-id|2.0|1"
  "rn-e2e-android-step-4-declined-card|payment-declined|cart-button|cart-total#2|2.0|1"
)
for step in "${STEPS[@]}"; do
  IFS='|' read -r slug raw from to hold speed <<<"$step"
  read -r ss len < <(node - "$(ls "$DEBUG_DIR/$raw"/*/commands.json)" "$(cat "$RAW_DIR/$raw.start")" "$from" "$to" "$hold" <<'JS'
const [file, start, from, to, hold] = process.argv.slice(2)
const cmds = require(require('path').resolve(file))
// "<id>#<n>" = the n-th top-level-or-nested command that targets that id.
const find = (spec, after = 0) => {
  const [id, nth = '1'] = spec.split('#')
  const hits = cmds.filter((c) => JSON.stringify(c.command).includes(`"${id}"`) && c.metadata.timestamp >= after)
  const hit = hits[Number(nth) - 1]
  if (!hit) throw new Error(`no command for ${spec}`)
  return hit.metadata
}
const a = find(from)
const b = find(to, a.timestamp)
const ss = Math.max(0, (a.timestamp - Number(start)) / 1000 - 0.6)
const end = (b.timestamp + b.duration - Number(start)) / 1000 + Number(hold)
console.log(ss.toFixed(2), (end - ss).toFixed(2))
JS
)
  echo "→ $slug from $raw.mp4 at ${ss}s for ${len}s (speed ${speed}x)"
  # screenrecord writes variable-frame-rate video (frames only when the screen changes), so
  # resample to 25 fps first and clone the last frame, then cut to the exact output length.
  # The right-most pixel column of the screenrecord output is dark, so trim 2 px per side before
  # scaling (otherwise it shows as a thin line at the phone's right edge).
  vf="fps=25,setpts=PTS/${speed},tpad=stop_mode=clone:stop_duration=3,crop=iw-4:ih:2:0,scale=-2:720:flags=lanczos,pad=1280:720:(ow-iw)/2:0:color=0xeef0f5"
  # Same frame count for mp4 and webm, so both containers report the same duration.
  frames="$(node -e "console.log(Math.round($len / $speed * 25))")"
  ffmpeg -v error -y -ss "$ss" -t "$len" -i "$RAW_DIR/$raw.mp4" -frames:v "$frames" -fps_mode cfr -an -vf "$vf" \
    -c:v libx264 -preset slow -crf 21 -pix_fmt yuv420p -movflags +faststart "$OUT_DIR/$slug.mp4"
  ffmpeg -v error -y -ss "$ss" -t "$len" -i "$RAW_DIR/$raw.mp4" -frames:v "$frames" -fps_mode cfr -an -vf "$vf" \
    -c:v libvpx-vp9 -crf 31 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 "$OUT_DIR/$slug.webm"
  # Poster: the end state of the step, taken from the encoded clip.
  ffmpeg -v error -y -sseof -0.6 -i "$OUT_DIR/$slug.mp4" -frames:v 1 -update 1 \
    -c:v libwebp -quality 88 -compression_level 6 "$OUT_DIR/$slug.webp"
done
echo "Clips written to $OUT_DIR"
