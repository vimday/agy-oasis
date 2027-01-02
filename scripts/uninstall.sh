#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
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

exec "${NODE_BIN}" "${SCRIPT_DIR}/plugin-transaction.mjs" uninstall "$@"
