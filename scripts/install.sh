#!/usr/bin/env bash
set -euo pipefail

# agy-oasis installer (macOS / Linux / WSL2)
# Builds fresh bundles + native binaries, stops any running sidecar cleanly,
# installs into ~/.gemini/config/plugins/agy-oasis/, upgrades hooks.json when
# native C hook probe passes, and writes executable CLI wrapper ~/.local/bin/agy-oasis.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
find_node() {
  local candidates=()
  local path_node=""
  if command -v node >/dev/null 2>&1; then
    path_node="$(command -v node)"
    if [[ "${path_node}" != *"fnm_multishells"* ]]; then
      candidates+=("${path_node}")
    fi
  fi
  candidates+=(
    "/Applications/Antigravity.app/Contents/Resources/bin/agy-node"
    "/Applications/Antigravity.app/Contents/Resources/app/bin/agy-node"
    "/opt/homebrew/bin/node"
    "/usr/local/bin/node"
    "/usr/share/antigravity/resources/bin/agy-node"
    "/usr/share/antigravity/resources/app/bin/agy-node"
    "/opt/Antigravity/resources/bin/agy-node"
    "/opt/Antigravity/resources/app/bin/agy-node"
    "${HOME}/.gemini/antigravity/bin/agy-node"
    "/usr/local/bin/agy-node"
  )
  if [[ -n "${path_node}" && "${path_node}" == *"fnm_multishells"* ]]; then
    candidates+=("${path_node}")
  fi
  for bin in "${candidates[@]}"; do
    if [[ -x "${bin}" ]]; then
      local ver
      ver="$("${bin}" -p "const [a,b]=process.versions.node.split('.').map(Number); (a>22||(a===22&&b>=14))?'ok':'old'" 2>/dev/null || echo "old")"
      if [[ "${ver}" == "ok" ]]; then
        echo "${bin}"
        return 0
      fi
    fi
  done
  return 1
}

NODE_BIN="$(find_node || true)"
if [[ -z "${NODE_BIN}" ]]; then
  echo "[agy-oasis] Error: Node.js >= 22.14.0 (or Antigravity agy-node) is required." >&2
  exit 1
fi
echo "[agy-oasis] Using Node runtime: ${NODE_BIN} ($("${NODE_BIN}" -v))"

if [[ "${AGY_OASIS_SKIP_BUILD:-0}" != "1" ]]; then
  if [[ ! -d "${REPO_ROOT}/node_modules/esbuild" || ! -f "${REPO_ROOT}/node_modules/typescript/bin/tsc" ]]; then
    if [[ -f "${REPO_ROOT}/plugin.json" && -f "${REPO_ROOT}/dist/stage-ui.js" && -f "${REPO_ROOT}/dist/studio-ui.js" && -f "${REPO_ROOT}/dist/agy-oasis.mjs" && -f "${REPO_ROOT}/sidecars/oasis/main.mjs" ]]; then
      echo "[agy-oasis] Using standalone prebuilt plugin bundle (no node_modules required)."
      AGY_OASIS_SKIP_BUILD=1
    elif [[ -f "${REPO_ROOT}/dist/plugin/plugin.json" && -f "${REPO_ROOT}/dist/plugin/dist/stage-ui.js" && -f "${REPO_ROOT}/dist/plugin/dist/studio-ui.js" && -f "${REPO_ROOT}/dist/plugin/dist/agy-oasis.mjs" && -f "${REPO_ROOT}/dist/plugin/sidecars/oasis/main.mjs" ]]; then
      echo "[agy-oasis] Using prebuilt dist/plugin bundle (no node_modules required)."
      AGY_OASIS_SKIP_BUILD=1
    else
      echo "[agy-oasis] Error: workspace dependencies missing in ${REPO_ROOT}/node_modules." >&2
      echo "[agy-oasis] Run 'npm install' in ${REPO_ROOT} first (or use a prebuilt release bundle)." >&2
      exit 1
    fi
  fi
fi

if [[ "${AGY_OASIS_SKIP_BUILD:-0}" != "1" ]]; then
  if [[ -f "${REPO_ROOT}/native/hook-probe/build.sh" ]] && (command -v cc >/dev/null 2>&1 || command -v clang >/dev/null 2>&1 || command -v gcc >/dev/null 2>&1); then
    echo "[agy-oasis] Building native C hook probe..."
    (cd "${REPO_ROOT}" && bash native/hook-probe/build.sh >/dev/null) || echo "[agy-oasis] Warning: native C hook build skipped."
  fi
  if [[ "$(uname -s)" == "Darwin" && -f "${REPO_ROOT}/native/audio-macos/build.sh" ]] && command -v swiftc >/dev/null 2>&1; then
    echo "[agy-oasis] Building macOS AudioCompanion..."
    (cd "${REPO_ROOT}" && bash native/audio-macos/build.sh >/dev/null) || echo "[agy-oasis] Warning: macOS AudioCompanion build skipped."
  fi
  echo "[agy-oasis] Building agy-oasis workspace bundles (--strict)..."
  (cd "${REPO_ROOT}" && "${NODE_BIN}" scripts/build.mjs --strict >/dev/null)
fi

# Stage under ${OASIS_HOME}/staging/ by default. For external data volumes,
# use a sibling of the watched plugins directory on the destination volume.
AGY_BIN="$(command -v agy || true)"
exec "${NODE_BIN}" "${SCRIPT_DIR}/plugin-transaction.mjs" install "${AGY_BIN}"
