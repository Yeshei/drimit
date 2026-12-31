#!/usr/bin/env bash
# Run with npm run build:starter from a Linux x86-64 workspace (including WSL).
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $(uname -sm) != "Linux x86_64" || ! -f out/index.html ]]; then
  echo "Build the frontend on Linux x86-64 with npm run build:starter." >&2
  exit 1
fi

# Pinned month-end build from the FFmpeg-Builds project linked by ffmpeg.org.
release=autobuild-2026-12-31-12-43
name=ffmpeg-n8.1.4-54-gc9f829d653-linux64-gpl-8.1
url="https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/$release/$name.tar.xz"
digest=6c59f665cfd0ecb0c02bb6946464ce1f8b197899480c6de2a39073e5346a1832

mkdir -p build
work=$(mktemp -d build/starter-XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
archive="$work/ffmpeg.tar.xz"
if [[ -n ${DRIMIT_FFMPEG_ARCHIVE:-} ]]; then
  cp -- "$DRIMIT_FFMPEG_ARCHIVE" "$archive"
else
  curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 --max-time 300 -o "$archive" "$url"
fi
echo "$digest  $archive" | sha256sum --check -

# Use an allowlist instead of uploading the checkout, secrets or node_modules.
app="$work/app"
mkdir -p "$app/server"
cp server.mjs firebase-applet-config.json Procfile "$app/"
cp server/*.mjs "$app/server/"
cp -R out "$app/"
if [[ -n $(find "$app" \( -type l -o -name '.env*' -o -name '*.pem' \) -print -quit) ]]; then
  echo "Unexpected link or credential file in build output." >&2
  exit 1
fi
printf '%s\n' '{"private":true,"engines":{"node":"24.x"},"scripts":{"start":"node server.mjs"}}' > "$app/package.json"
tar -xJf "$archive" -C "$app/server" --strip-components=1 --no-same-owner \
  "$name/bin/ffmpeg" "$name/bin/ffprobe" "$name/LICENSE.txt"
rm "$archive"
chmod 755 "$app/server/bin/"{ffmpeg,ffprobe}
printf '%s\n' "$url" "SHA256 $digest" > "$app/server/bin/ORIGIN.txt"

# Exercise the packaged renderer with no system binaries on PATH.
node_path=$(command -v node)
(
  cd "$app"
  PATH=/nonexistent "$node_path" --input-type=module -e '
    import {rendererStatus} from "./server/renderer-tools.mjs";
    const result = await rendererStatus();
    if (!result.ready || result.source !== "bundled") throw Error("Bundled H.264/AAC probe failed");
  '
)
# Test the actual two-scene MP4 path without shipping test code in the app.
mkdir "$work/tests"
cp tests/{production.test.mjs,research-fixture.mjs} "$work/tests/"
ln -s app/server "$work/server"
PATH=/nonexistent "$node_path" --test "$work/tests/production.test.mjs"
rm "$work/server"
rm -r "$work/tests"
# Measure a compressed archive, including both tools, before handing it to gcloud.
tar -C "$app" -cf - . | gzip -1 > "$work/starter.tar.gz"
bytes=$(stat -c %s "$work/starter.tar.gz")
if (( bytes > 250 * 1024 * 1024 )); then
  echo "Source archive exceeds 250 MiB." >&2
  exit 1
fi
trap - EXIT
printf 'Bundled H.264/AAC check passed. Archive size %s bytes.\nDeploy only this directory with --no-build and nodejs24: %s\n' "$bytes" "$app"
