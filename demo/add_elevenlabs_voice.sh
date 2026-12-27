#!/usr/bin/env bash
set -euo pipefail

# Adds an ElevenLabs studio voiceover synced to Opus's 20s FlowMath launch video.
# Usage:
#   export ELEVENLABS_API_KEY="your-key"
#   bash demo/add_elevenlabs_voice.sh [voice_id]

if [[ -z "${ELEVENLABS_API_KEY:-}" ]]; then
  echo "Error: ELEVENLABS_API_KEY is not set in your environment." >&2
  exit 1
fi

VOICE_ID="${1:-pNInz6obpgDQGcFmaJgB}" # Default: Adam
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
VIDEO_IN="$ROOT_DIR/demo/flowmath_out/flowmath_launch_1920x1080.mp4"
AUDIO_OUT="$ROOT_DIR/demo/flowmath_out/voiceover_elevenlabs.mp3"
VIDEO_OUT="$ROOT_DIR/demo/flowmath_out/flowmath_launch_elevenlabs.mp4"

if [[ ! -f "$VIDEO_IN" ]]; then
  echo "Error: missing $VIDEO_IN — run: swift demo/render_launch_video.swift demo/flowmath_out" >&2
  exit 1
fi

SCRIPT="Meet FlowMath. Play the countermodel — then prove the theorem in Lean 4. Hunt down dead ends in under a second: kill Euler's prime streak at n equals forty, lock residue three on the mod-four clock, and share your streak card. Then watch real Mathlib and Lean 4 seal tougher theorems — Sophie Germain, Cauchy-Schwarz, and Euler's Four-Square Identity — with zero sorry. FlowMath. Built on Convex, Mastra, and Daytona."

echo "Generating ElevenLabs voiceover (voice_id=$VOICE_ID)..."
curl -fsSL -X POST "https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}" \
  -H "xi-api-key: ${ELEVENLABS_API_KEY}" \
  -H "Content-Type: application/json" \
  -H "Accept: audio/mpeg" \
  -d "$(python3 -c 'import json, sys; print(json.dumps({"text": sys.argv[1], "model_id": "eleven_multilingual_v2", "voice_settings": {"stability": 0.45, "similarity_boost": 0.80, "style": 0.25}}))' "$SCRIPT")" \
  -o "$AUDIO_OUT"

echo "Muxing voiceover into 20s 1920x1080 FlowMath launch video..."
ffmpeg -y \
  -i "$VIDEO_IN" \
  -i "$AUDIO_OUT" \
  -c:v copy \
  -c:a aac -b:a 192k \
  -shortest \
  -movflags +faststart \
  "$VIDEO_OUT"

echo "Done! Final voiced video: $VIDEO_OUT"
