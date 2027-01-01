#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v emcc >/dev/null 2>&1; then
  echo "Emscripten (emcc) is required to build the WASM core." >&2
  echo "Install the Emscripten SDK, activate it, then run: ./wasm/build.sh" >&2
  exit 1
fi

emcc wasm/echoes_core.cpp \
  -O3 \
  -s WASM=1 \
  -s MODULARIZE=1 \
  -s EXPORT_ES6=1 \
  -s ENVIRONMENT=web \
  -s ALLOW_MEMORY_GROWTH=1 \
  -s EXPORTED_FUNCTIONS='["_vanta_step_horizontal","_vanta_step_vertical","_vanta_attack_hits"]' \
  -o wasm/echoes_core.js

echo "Built wasm/echoes_core.js and wasm/echoes_core.wasm"
