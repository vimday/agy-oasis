#!/usr/bin/env bash
set -euo pipefail

# agy-oasis installer (macOS / Linux / WSL2)
# Builds fresh bundles + native binaries, stops any running sidecar cleanly,
# installs into ~/.gemini/config/plugins/agy-oasis/, upgrades hooks.json when
# native C hook probe passes, and writes executable CLI wrapper ~/.local/bin/agy-oasis.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
PLUGIN_DEST="${AGY_OASIS_PLUGIN_DIR:-${HOME}/.gemini/config/plugins/agy-oasis}"
OASIS_HOME="${AGY_OASIS_HOME:-${HOME}/.gemini/oasis}"
BIN_DIR="${AGY_OASIS_BIN_DIR:-${HOME}/.local/bin}"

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
    echo "[agy-oasis] Error: workspace dependencies missing in ${REPO_ROOT}/node_modules." >&2
    echo "[agy-oasis] Run 'npm install' in ${REPO_ROOT} first (or set AGY_OASIS_SKIP_BUILD=1 if dist/plugin is prebuilt)." >&2
    exit 1
  fi
  if [[ -x "${REPO_ROOT}/native/hook-probe/build.sh" ]] && (command -v cc >/dev/null 2>&1 || command -v clang >/dev/null 2>&1 || command -v gcc >/dev/null 2>&1); then
    echo "[agy-oasis] Building native C hook probe..."
    (cd "${REPO_ROOT}" && bash native/hook-probe/build.sh >/dev/null) || echo "[agy-oasis] Warning: native C hook build skipped."
  fi
  if [[ "$(uname -s)" == "Darwin" && -x "${REPO_ROOT}/native/audio-macos/build.sh" ]] && command -v swiftc >/dev/null 2>&1; then
    echo "[agy-oasis] Building macOS AudioCompanion..."
    (cd "${REPO_ROOT}" && bash native/audio-macos/build.sh >/dev/null) || echo "[agy-oasis] Warning: macOS AudioCompanion build skipped."
  fi
  echo "[agy-oasis] Building agy-oasis workspace bundles (--strict)..."
  (cd "${REPO_ROOT}" && "${NODE_BIN}" scripts/build.mjs --strict >/dev/null)
fi

SOURCE_DIR="${REPO_ROOT}/dist/plugin"
if [[ ! -f "${SOURCE_DIR}/plugin.json" ]]; then
  echo "[agy-oasis] Error: ${SOURCE_DIR}/plugin.json missing after build." >&2
  exit 1
fi

stop_running_daemon() {
  local info_candidates=(
    "${OASIS_HOME}/server_info.json"
    "${HOME}/.gemini/antigravity/plugin_data/agy-oasis/server_info.json"
  )
  for info in "${info_candidates[@]}"; do
    if [[ -f "${info}" ]]; then
      "${NODE_BIN}" -e '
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
                  timeout: 600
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
  # Also retire any orphaned Oasis Sidecar daemons (e.g. previous instances whose parent exited)
  # by matching children running our plugin's OasisAudioCompanion and stopping their parent sidecars.
  "${NODE_BIN}" -e '
    const { execFileSync } = require("node:child_process");
    const dest = process.argv[1];
    try {
      const out = execFileSync("/bin/ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" });
      const rows = out.split(/\r?\n/).map((l) => {
        const m = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(l);
        return m ? { pid: Number(m[1]), ppid: Number(m[2]), cmd: m[3] } : null;
      }).filter(Boolean);
      const byPid = new Map(rows.map((r) => [r.pid, r]));
      const sidecarPids = new Set();
      for (const r of rows) {
        if (r.cmd.includes(dest + "/bin/OasisAudioCompanion")) {
          const parent = byPid.get(r.ppid);
          if (parent && /\bnode\b/.test(parent.cmd) && /\bmain\.mjs\b/.test(parent.cmd)) sidecarPids.add(parent.pid);
        } else if (r.cmd.includes(dest + "/sidecars/oasis/main.mjs")) {
          sidecarPids.add(r.pid);
        }
      }
      for (const pid of sidecarPids) {
        if (pid !== process.pid && pid !== process.ppid) {
          try { process.kill(pid, "SIGTERM"); } catch {}
        }
      }
    } catch {}
  ' "${PLUGIN_DEST}" 2>/dev/null || true
}

mkdir -p "${OASIS_HOME}" "${OASIS_HOME}/packs" "${OASIS_HOME}/staging" "$(dirname "${PLUGIN_DEST}")" "${BIN_DIR}"
chmod 700 "${OASIS_HOME}" || true

# Stage strictly OUTSIDE ~/.gemini/config/plugins/ so Antigravity's plugin fs watcher
# never indexes a temporary staging directory as the sidecar working directory.
STAGE_DIR="${OASIS_HOME}/staging/stage-$$"
rm -rf "${STAGE_DIR}"
cp -R "${SOURCE_DIR}" "${STAGE_DIR}"

# Preserve executable permissions on staged binaries, hook fallback, and CLI
[[ -d "${STAGE_DIR}/bin" ]] && chmod +x "${STAGE_DIR}/bin/"* 2>/dev/null || true
[[ -f "${STAGE_DIR}/hooks/hook-fallback.mjs" ]] && chmod +x "${STAGE_DIR}/hooks/hook-fallback.mjs" || true
[[ -f "${STAGE_DIR}/dist/agy-oasis.mjs" ]] && chmod +x "${STAGE_DIR}/dist/agy-oasis.mjs" || true

# Probe native C hook binary and upgrade hooks.json if healthy
NATIVE_HOOK="${STAGE_DIR}/bin/agy-oasis-hook"
if [[ -x "${NATIVE_HOOK}" ]]; then
  if "${NATIVE_HOOK}" --probe 2>/dev/null | grep -q '"ok":true'; then
    echo "[agy-oasis] Native C hook probe passed (<0.3ms); upgrading hooks.json..."
    "${NODE_BIN}" -e '
      const fs = require("node:fs");
      const p = process.argv[1];
      const cfg = JSON.parse(fs.readFileSync(p, "utf8"));
      const upgrade = (obj) => {
        if (!obj || typeof obj !== "object") return;
        if (Array.isArray(obj)) { obj.forEach(upgrade); return; }
        if (typeof obj.command === "string" && obj.command.includes("hook-fallback.mjs")) {
          obj.command = obj.command.replace(/node\s+[^\s]*hook-fallback\.mjs/, "./bin/agy-oasis-hook");
        }
        Object.values(obj).forEach(upgrade);
      };
      upgrade(cfg);
      fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + "\n", "utf8");
    ' "${STAGE_DIR}/hooks.json"
  else
    echo "[agy-oasis] Native C hook probe failed; keeping zero-dep JS hook fallback."
  fi
fi

# Rewrite manifest runtimes from bare `node` to the detected >=22.14.0 runtime so
# Antigravity can launch the sidecar, MCP server, and JS hook fallback even when node is not on PATH.
"${NODE_BIN}" -e '
  const fs = require("node:fs");
  const bin = process.argv[1];
  const shellBin = /[^\w./:@+-]/.test(bin) ? "\x27" + bin.replace(/\x27/g, "\x27\\\x27\x27") + "\x27" : bin;
  for (const p of process.argv.slice(2)) {
    if (!fs.existsSync(p)) continue;
    const cfg = JSON.parse(fs.readFileSync(p, "utf8"));
    let changed = false;
    const fix = (o) => {
      if (!o || typeof o !== "object") return;
      if (Array.isArray(o)) { o.forEach(fix); return; }
      if (o.command === "node") {
        o.command = bin;
        changed = true;
      } else if (typeof o.command === "string" && /^node\s+/.test(o.command)) {
        o.command = o.command.replace(/^node(?=\s)/, () => shellBin);
        changed = true;
      }
      Object.values(o).forEach(fix);
    };
    fix(cfg);
    if (changed) fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + "\n", "utf8");
  }
' "${NODE_BIN}" "${STAGE_DIR}/mcp_config.json" "${STAGE_DIR}/sidecars/oasis/sidecar.json" "${STAGE_DIR}/hooks.json"

stop_running_daemon

BACKUP_DIR=""
if [[ -d "${PLUGIN_DEST}" ]]; then
  BACKUP_DIR="${OASIS_HOME}/backup-$(date +%s)-$$"
  mv "${PLUGIN_DEST}" "${BACKUP_DIR}"
  # Give Antigravity's sidecar manager a clean removal edge to reset backoff before re-indexing
  sleep "${AGY_OASIS_SWAP_SLEEP:-1.5}"
fi

if mv "${STAGE_DIR}" "${PLUGIN_DEST}"; then
  if command -v agy >/dev/null 2>&1; then
    if ! agy plugin validate "${PLUGIN_DEST}" --strict --json >/dev/null 2>&1; then
      echo "[agy-oasis] Error: Plugin strict validation failed for ${PLUGIN_DEST}; rolling back..." >&2
      rm -rf "${PLUGIN_DEST}"
      [[ -n "${BACKUP_DIR}" && -d "${BACKUP_DIR}" ]] && mv "${BACKUP_DIR}" "${PLUGIN_DEST}"
      exit 1
    fi
  fi
  [[ -n "${BACKUP_DIR}" ]] && rm -rf "${BACKUP_DIR}"
  rmdir "${OASIS_HOME}/staging" 2>/dev/null || true
  if [[ -f "${PLUGIN_DEST}/sidecars/oasis/sidecar.json" ]]; then
    touch "${PLUGIN_DEST}/sidecars/oasis/sidecar.json"
  fi
  if [[ -f "${PLUGIN_DEST}/dist/agy-oasis.mjs" ]]; then
    rm -f "${BIN_DIR}/agy-oasis"
    printf '#!/usr/bin/env sh\nexec "%s" "%s" "$@"\n' "${NODE_BIN}" "${PLUGIN_DEST}/dist/agy-oasis.mjs" > "${BIN_DIR}/agy-oasis"
    chmod 0755 "${BIN_DIR}/agy-oasis"
    echo "[agy-oasis] Installed CLI wrapper: ${BIN_DIR}/agy-oasis -> ${NODE_BIN} ${PLUGIN_DEST}/dist/agy-oasis.mjs"
    if command -v agy >/dev/null 2>&1 || [[ -d "${AGY_CLI_HOME:-${HOME}/.gemini/antigravity-cli}" ]]; then
      "${NODE_BIN}" "${PLUGIN_DEST}/dist/agy-oasis.mjs" theme cli-sync >/dev/null 2>&1 && \
        echo "[agy-oasis] Synced 14 OKLCH themes + Oasis Current to agy CLI (/theme)" || true
    fi
    case ":${PATH:-}:" in
      *":${BIN_DIR}:"*) ;;
      *)
        echo "[agy-oasis] Hint: add ${BIN_DIR} to PATH (e.g. export PATH=\"${BIN_DIR}:\$PATH\") to run 'agy-oasis' globally."
        ;;
    esac
  fi
  echo "[agy-oasis] Installed cleanly to ${PLUGIN_DEST}"
  echo "[agy-oasis] Shared state directory: ${OASIS_HOME}"
else
  echo "[agy-oasis] Install swap failed; rolling back..." >&2
  [[ -n "${BACKUP_DIR}" && -d "${BACKUP_DIR}" ]] && mv "${BACKUP_DIR}" "${PLUGIN_DEST}"
  rm -rf "${STAGE_DIR}"
  exit 1
fi
