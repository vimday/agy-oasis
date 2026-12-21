#!/usr/bin/env bash
set -euo pipefail

# agy-oasis uninstaller (macOS / Linux / WSL2)
# Gracefully stops sidecar if running, removes ~/.gemini/config/plugins/agy-oasis/
# and ~/.local/bin/agy-oasis symlink. Pass --purge to also remove ~/.gemini/oasis.

PLUGIN_DEST="${AGY_OASIS_PLUGIN_DIR:-${HOME}/.gemini/config/plugins/agy-oasis}"
OASIS_HOME="${AGY_OASIS_HOME:-${HOME}/.gemini/oasis}"
BIN_DIR="${AGY_OASIS_BIN_DIR:-${HOME}/.local/bin}"
PURGE=0

for arg in "$@"; do
  if [[ "${arg}" == "--purge" ]]; then
    PURGE=1
  fi
done

find_node() {
  local candidates=()
  if command -v node >/dev/null 2>&1; then
    candidates+=("$(command -v node)")
  fi
  candidates+=(
    "/Applications/Antigravity.app/Contents/Resources/bin/agy-node"
    "/Applications/Antigravity.app/Contents/Resources/app/bin/agy-node"
    "${HOME}/.gemini/antigravity/bin/agy-node"
    "/usr/local/bin/agy-node"
  )
  for bin in "${candidates[@]}"; do
    if [[ -x "${bin}" ]]; then
      echo "${bin}"
      return 0
    fi
  done
  return 1
}

stop_running_daemon() {
  local node_bin
  node_bin="$(find_node || true)"
  if [[ -z "${node_bin}" ]]; then
    return 0
  fi
  local info_candidates=(
    "${OASIS_HOME}/server_info.json"
    "${HOME}/.gemini/antigravity/plugin_data/agy-oasis/server_info.json"
  )
  for info in "${info_candidates[@]}"; do
    if [[ -f "${info}" ]]; then
      "${node_bin}" -e '
        (async () => {
          const fs = require("node:fs");
          const http = require("node:http");
          const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
          const isAlive = (pid) => {
            if (!Number.isInteger(pid) || pid <= 0) return false;
            try { process.kill(pid, 0); return true; } catch { return false; }
          };
          try {
            const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
            const pid = Number.isInteger(data?.pid) && data.pid > 0 ? data.pid : 0;
            if (data && data.port && data.token) {
              await new Promise((resolve) => {
                const req = http.request({
                  hostname: "127.0.0.1",
                  port: data.port,
                  path: "/api/shutdown",
                  method: "POST",
                  headers: { "X-Sidecar-Token": data.token },
                  timeout: 800
                }, (res) => { res.resume(); res.on("end", resolve); });
                req.on("timeout", () => { req.destroy(); resolve(); });
                req.on("error", () => resolve());
                req.end();
              });
              for (let i = 0; i < 12 && isAlive(pid); i++) {
                await sleep(100);
              }
            }
            if (isAlive(pid)) {
              try { process.kill(pid, "SIGTERM"); } catch {}
            }
          } catch {}
        })();
      ' "${info}" 2>/dev/null || true
    fi
  done
}

stop_running_daemon

if [[ -e "${BIN_DIR}/agy-oasis" || -L "${BIN_DIR}/agy-oasis" ]]; then
  rm -f "${BIN_DIR}/agy-oasis"
  echo "[agy-oasis] Removed CLI entry: ${BIN_DIR}/agy-oasis"
fi

if [[ -d "${PLUGIN_DEST}" ]]; then
  rm -rf "${PLUGIN_DEST}"
  echo "[agy-oasis] Removed plugin directory: ${PLUGIN_DEST}"
else
  echo "[agy-oasis] Plugin directory not present: ${PLUGIN_DEST}"
fi

if [[ "${PURGE}" -eq 1 ]]; then
  if [[ -d "${OASIS_HOME}" ]]; then
    rm -rf "${OASIS_HOME}"
    echo "[agy-oasis] Purged data directory: ${OASIS_HOME}"
  fi
else
  echo "[agy-oasis] Preserved user data & packs in ${OASIS_HOME} (pass --purge to remove)."
fi
