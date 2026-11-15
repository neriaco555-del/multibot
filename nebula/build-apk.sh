#!/usr/bin/env bash
# Build the NEBULA Android APK.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
APP="$ROOT/app"
cd "$APP"

# Capacitor 8 compiles with Java 21.
if [ -z "${JAVA_HOME:-}" ]; then
  for j in "$HOME/.jdk/jdk-21.0.11" "$HOME/jdk21" /usr/lib/jvm/java-21-openjdk-amd64 /usr/lib/jvm/java-21-openjdk; do
    if [ -x "$j/bin/java" ]; then export JAVA_HOME="$j"; break; fi
  done
fi
if [ -z "${JAVA_HOME:-}" ]; then
  echo "Java 21 is required. Set JAVA_HOME to a JDK 21 installation." >&2
  exit 1
fi

export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
if [ ! -d "$ANDROID_HOME" ]; then
  echo "Android SDK not found at $ANDROID_HOME. Set ANDROID_HOME." >&2
  exit 1
fi

printf 'sdk.dir=%s\n' "$ANDROID_HOME" > android/local.properties

# ── Runtime config baked into the APK ──────────────────────────
# Chat talks to OpenCode directly from the phone (no PC needed).
KEY="${OPENCODE_API_KEY:-}"
if [ -z "$KEY" ]; then
  KEY=$(node -e "try{const fs=require('fs');const p=process.env.HOME+'/.local/share/opencode/auth.json';const a=JSON.parse(fs.readFileSync(p,'utf8'));process.stdout.write(a['opencode-go']?.key||a.opencode?.key||'')}catch(e){}")
fi
MODEL="${OPENCODE_MODEL:-deepseek-v4.1-flash}"
OPENCODE_URL="${OPENCODE_BASE_URL:-https://opencode.ai/inference/go/openai/v1}"
case "$OPENCODE_URL" in
  */chat/completions) ;;
  *) OPENCODE_URL="${OPENCODE_URL%/}/chat/completions" ;;
esac
BRIDGE_URL="${NEBULA_BRIDGE:-http://10.0.2.2:8899}"
TOKEN="${NEBULA_BRIDGE_TOKEN:-}"
if [ -z "$TOKEN" ] && [ -f "$ROOT/bridge/.env" ]; then
  TOKEN=$(grep -E '^BRIDGE_TOKEN=' "$ROOT/bridge/.env" | head -1 | cut -d= -f2- || true)
fi

node - "$KEY" "$MODEL" "$OPENCODE_URL" "$BRIDGE_URL" "$TOKEN" > www/env.js <<'NODE'
const [key, model, url, bridge, token] = process.argv.slice(2);
const cfg = {
  opencodeKey: key,
  opencodeModel: model,
  opencodeUrl: url,
  bridge,
  bridgeToken: token,
  discoveryPort: 8898,
};
process.stdout.write(`window.NEBULA_CONFIG = ${JSON.stringify(cfg, null, 2)};\n`);
NODE

echo "🔑 OpenCode key: $([ -n "$KEY" ] && echo embedded || echo 'missing (chat will use the bridge)')"

if [ ! -x node_modules/.bin/cap ]; then
  echo "Installing app dependencies…"
  npm install
fi

./node_modules/.bin/cap sync android
(cd android && ./gradlew assembleDebug)

cp android/app/build/outputs/apk/debug/app-debug.apk "$ROOT/NEBULA.apk"
echo
echo "✅ APK ready: $ROOT/NEBULA.apk"
echo "   Install: adb install -r \"$ROOT/NEBULA.apk\""
