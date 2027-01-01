#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRCS=("${SCRIPT_DIR}/agy-oasis-hook.c" "${SCRIPT_DIR}/hook-json.c" "${SCRIPT_DIR}/hook-transport.c")
DIST_DIR="${SCRIPT_DIR}/dist"
BIN="${DIST_DIR}/agy-oasis-hook"

mkdir -p "${DIST_DIR}"

OS="$(uname -s)"
CFLAGS="-std=c11 -O2 -Wall -Wextra -Werror -fstack-protector-strong -U_FORTIFY_SOURCE -D_FORTIFY_SOURCE=2"

if [[ "${OS}" == "Darwin" ]]; then
  CFLAGS="${CFLAGS} -mmacosx-version-min=13.0"
  if clang ${CFLAGS} -arch arm64 -arch x86_64 "${SRCS[@]}" -o "${BIN}" 2>/dev/null; then
    echo "[hook-probe] Built universal macOS binary (arm64 + x86_64): ${BIN}"
  else
    clang ${CFLAGS} "${SRCS[@]}" -o "${BIN}"
    echo "[hook-probe] Built host macOS binary ($(uname -m)): ${BIN}"
  fi
  strip -x "${BIN}" 2>/dev/null || true
  codesign --force --sign - "${BIN}"
else
  CC_BIN="${CC:-$(command -v cc || command -v clang || command -v gcc || echo cc)}"
  "${CC_BIN}" ${CFLAGS} -fPIE -pie "${SRCS[@]}" -o "${BIN}"
  strip "${BIN}" 2>/dev/null || true
  echo "[hook-probe] Built ${OS} binary ($(uname -m)): ${BIN}"
fi

chmod 0755 "${BIN}"

# Verify zero heap allocation symbols linked
if command -v nm >/dev/null 2>&1; then
  if nm -u "${BIN}" 2>/dev/null | grep -qE '(^|[[:space:]_])(malloc|calloc|realloc|free)(@|$)'; then
    echo "[hook-probe] FAIL: heap allocation symbol detected in ${BIN}" >&2
    exit 1
  fi
  echo "[hook-probe] PASS: zero heap symbols (malloc/calloc/realloc/free)"
fi

echo "[hook-probe] Running --probe, depth-safety, SOCK_STREAM, SOCK_DGRAM, udp.port, spool, and latency tests..."

PROBE_OUT="$("${BIN}" --probe)"
if [[ "${PROBE_OUT}" != '{"ok":true,"version":"2.42.0"}' ]]; then
  echo "[hook-probe] FAIL: unexpected --probe output: ${PROBE_OUT}" >&2
  exit 1
fi
echo "[hook-probe] PASS: --probe -> ${PROBE_OUT}"
if ! command -v python3 >/dev/null 2>&1; then
  echo "[hook-probe] python3 not found; skipping socket/spool/latency smoke tests."
  exit 0
fi

python3 - "${BIN}" <<'PY'
import json
import os
import socket
import stat
import subprocess
import sys
import tempfile
import threading
import time

bin_path = sys.argv[1]

with tempfile.TemporaryDirectory(prefix="oasis-hook-test-") as tmp:
    env = os.environ.copy()
    env["AGY_OASIS_HOME"] = tmp
    env.pop("AGY_OASIS_UDP_PORT", None)

    # 1. Depth-safety + pure-CLI spool fallback test (no socket listening yet)
    nested_payload = {
        "hookEventName": "PostToolUse",
        "conversationId": "conv-depth-01",
        "transcriptPath": "/Users/test/.gemini/antigravity-cli/transcript.jsonl",
        "artifactDirectoryPath": "/Users/test/brain/conv-depth-01",
        "modelName": "gemini-2.5-pro",
        "cwd": "/Users/test/project",
        "stepIdx": 7,
        "invocationNum": 2,
        "error": None,
        "fullyIdle": False,
        "continuationActive": True,
        "toolCall": {
            "name": "run_command",
            "id": "tc-99",
            "input": {"error": "NESTED_ERROR_MUST_BE_IGNORED", "terminationReason": "fake"}
        },
        "toolResult": {
            "stdout": "{\"error\": \"fatal string inside output\"}",
            "error": "NESTED_RESULT_ERROR_MUST_BE_IGNORED",
            "hookEventName": "Stop"
        }
    }

    p = subprocess.run(
        [bin_path],
        input=json.dumps(nested_payload).encode("utf-8"),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env=env,
        check=True,
    )
    assert p.stdout == b"{}\n", f"bad stdout: {p.stdout!r}"
    assert p.stderr == b"", f"non-empty stderr: {p.stderr!r}"

    spool = os.path.join(tmp, "spool.jsonl")
    assert os.path.exists(spool), "spool.jsonl was not created on daemon-closed fallback"
    mode = stat.S_IMODE(os.stat(spool).st_mode)
    assert mode == 0o600, f"spool.jsonl permissions must be 0600, got {oct(mode)}"

    lines = open(spool, "r", encoding="utf-8").read().splitlines()
    assert len(lines) == 1, f"expected 1 spool line, got {len(lines)}"
    ev = json.loads(lines[0])
    assert ev["v"] == 2
    assert isinstance(ev["tsMs"], int) and ev["tsMs"] > 1_700_000_000_000
    assert ev["hookEventName"] == "PostToolUse"
    assert ev["conversationId"] == "conv-depth-01"
    assert ev["modelName"] == "gemini-2.5-pro"
    assert ev["source"] == "cli"
    assert ev["toolCall"] == {"name": "run_command", "id": "tc-99"}
    assert ev["stepIdx"] == 7
    assert ev["invocationNum"] == 2
    assert ev["fullyIdle"] is False
    assert ev["continuationActive"] is True
    assert "error" not in ev, f"FALSE POSITIVE error extracted: {ev}"
    assert "terminationReason" not in ev, f"FALSE POSITIVE nested terminationReason: {ev}"

    # 2. Ignored error values vs real top-level error
    for ignored_err in (None, False, "", "   ", {}):
        res = subprocess.run(
            [bin_path],
            input=json.dumps({"hookEventName": "PostToolUse", "error": ignored_err}).encode(),
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, check=True,
        )
        assert res.stdout == b"{}\n" and res.stderr == b""
    for ln in open(spool, "r", encoding="utf-8").read().splitlines()[1:]:
        assert "error" not in json.loads(ln), f"ignored error should be omitted: {ln}"

    subprocess.run(
        [bin_path],
        input=json.dumps({
            "hookEventName": "Stop",
            "error": 'quota exceeded "429"\\retry',
            "terminationReason": "error",
            "executionNum": 3,
            "fullyIdle": True,
        }).encode(),
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, check=True,
    )
    err_ev = json.loads(open(spool, "r", encoding="utf-8").read().splitlines()[-1])
    assert err_ev["hookEventName"] == "Stop"
    assert err_ev["error"] == 'quota exceeded "429"\\retry'
    assert err_ev["terminationReason"] == "error"
    assert err_ev["executionNum"] == 3
    assert err_ev["fullyIdle"] is True

    # 3. Primary fast path: AF_UNIX SOCK_STREAM (newline-terminated JSON, Node node:net compatible)
    sock_path = os.path.join(tmp, "hooks.sock")
    stream_srv = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    stream_srv.bind(sock_path)
    stream_srv.listen(16)
    stream_srv.settimeout(2.0)

    received_stream = []
    stop_flag = threading.Event()

    def accept_loop():
        while not stop_flag.is_set():
            try:
                conn, _ = stream_srv.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            buf = b""
            with conn:
                while True:
                    chunk = conn.recv(8192)
                    if not chunk:
                        break
                    buf += chunk
            received_stream.append(buf)

    t_srv = threading.Thread(target=accept_loop, daemon=True)
    t_srv.start()

    spool_count_before = len(open(spool, "r", encoding="utf-8").read().splitlines())
    hook_events = [
        "SessionStart",
        "PreInvocation",
        "PreToolUse",
        "PostToolUse",
        "PostInvocation",
        "Stop",
    ]
    for idx, name in enumerate(hook_events):
        payload = {
            "hookEventName": name,
            "conversationId": f"stream-conv-{idx}",
            "stepIdx": idx,
            "invocationNum": 1,
        }
        r = subprocess.run(
            [bin_path],
            input=json.dumps(payload).encode(),
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, check=True,
        )
        assert r.stdout == b"{}\n" and r.stderr == b""

    deadline = time.time() + 2.0
    while len(received_stream) < len(hook_events) and time.time() < deadline:
        time.sleep(0.01)
    assert len(received_stream) == len(hook_events), f"expected {len(hook_events)} stream messages, got {len(received_stream)}"

    for idx, raw in enumerate(received_stream):
        assert raw.endswith(b"\n"), f"SOCK_STREAM frame must end with newline: {raw!r}"
        parsed = json.loads(raw.decode("utf-8"))
        assert parsed["v"] == 2
        assert parsed["hookEventName"] == hook_events[idx]
        assert parsed["stepIdx"] == idx

    spool_count_after = len(open(spool, "r", encoding="utf-8").read().splitlines())
    assert spool_count_after == spool_count_before, "UDS SOCK_STREAM delivery must not write spool.jsonl"

    stop_flag.set()
    stream_srv.close()
    t_srv.join(timeout=1.0)
    os.unlink(sock_path)

    # 4. EPROTOTYPE fallback: AF_UNIX SOCK_DGRAM listener on hooks.sock
    dgram_srv = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
    dgram_srv.bind(sock_path)
    dgram_srv.settimeout(2.0)
    r = subprocess.run(
        [bin_path],
        input=json.dumps({"hookEventName": "PreToolUse", "conversationId": "dgram-fallback"}).encode(),
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, check=True,
    )
    assert r.stdout == b"{}\n" and r.stderr == b""
    dgram_ev = json.loads(dgram_srv.recv(8192).decode("utf-8"))
    assert dgram_ev["conversationId"] == "dgram-fallback"
    dgram_srv.close()
    os.unlink(sock_path)

    # 5. Secondary loopback UDP fallback via $AGY_OASIS_HOME/udp.port (1024..65535)
    udp_srv = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    udp_srv.bind(("127.0.0.1", 0))
    udp_port = udp_srv.getsockname()[1]
    assert udp_port >= 1024
    udp_srv.settimeout(2.0)
    udp_port_file = os.path.join(tmp, "udp.port")
    with open(udp_port_file, "w", encoding="utf-8") as f:
        f.write(f"{udp_port}\n")

    spool_before_udp = len(open(spool, "r", encoding="utf-8").read().splitlines())
    r = subprocess.run(
        [bin_path],
        input=json.dumps({"hookEventName": "PostInvocation", "conversationId": "udp-port-file"}).encode(),
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, check=True,
    )
    assert r.stdout == b"{}\n" and r.stderr == b""
    udp_ev = json.loads(udp_srv.recv(8192).decode("utf-8"))
    assert udp_ev["conversationId"] == "udp-port-file"
    assert len(open(spool, "r", encoding="utf-8").read().splitlines()) == spool_before_udp
    udp_srv.close()

    # Privileged/invalid port in udp.port (<1024) must be ignored and fall through to spool.jsonl
    with open(udp_port_file, "w", encoding="utf-8") as f:
        f.write("80\n")
    subprocess.run(
        [bin_path],
        input=json.dumps({"hookEventName": "Stop", "conversationId": "invalid-udp-port-spools"}).encode(),
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, check=True,
    )
    last_spooled = json.loads(open(spool, "r", encoding="utf-8").read().splitlines()[-1])
    assert last_spooled["conversationId"] == "invalid-udp-port-spools"

    print("[hook-probe] PASS: all 6 hooks + depth-safety + AF_UNIX SOCK_STREAM + EPROTOTYPE SOCK_DGRAM + udp.port + 0600 spool verified!")
PY

# End-to-end posix_spawn latency over live AF_UNIX SOCK_STREAM
python3 - "${BIN}" <<'PY'
import os, socket, sys, tempfile, threading, time

bin_path = sys.argv[1]
with tempfile.TemporaryDirectory(prefix="oasis-lat-") as tmp:
    sock_path = os.path.join(tmp, "hooks.sock")
    srv = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    srv.bind(sock_path)
    srv.listen(64)
    srv.settimeout(0.2)

    received = [0]
    stop = threading.Event()
    def drain():
        while not stop.is_set():
            try:
                conn, _ = srv.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            with conn:
                while conn.recv(4096):
                    pass
            received[0] += 1

    th = threading.Thread(target=drain, daemon=True)
    th.start()

    env = dict(os.environ, AGY_OASIS_HOME=tmp)
    env.pop("AGY_OASIS_UDP_PORT", None)
    payload_file = os.path.join(tmp, "in.json")
    with open(payload_file, "wb") as f:
        f.write(b'{"hookEventName":"PostToolUse","conversationId":"c1","toolCall":{"name":"edit_file","id":"1"},"stepIdx":4,"error":null}')

    devnull = os.open(os.devnull, os.O_WRONLY)
    for _ in range(5):
        infd = os.open(payload_file, os.O_RDONLY)
        pid = os.posix_spawn(bin_path, [bin_path], env, file_actions=[
            (os.POSIX_SPAWN_DUP2, infd, 0),
            (os.POSIX_SPAWN_DUP2, devnull, 1),
            (os.POSIX_SPAWN_DUP2, devnull, 2),
        ])
        os.waitpid(pid, 0)
        os.close(infd)

    iters = 50
    times = []
    for _ in range(iters):
        infd = os.open(payload_file, os.O_RDONLY)
        t0 = time.perf_counter_ns()
        pid = os.posix_spawn(bin_path, [bin_path], env, file_actions=[
            (os.POSIX_SPAWN_DUP2, infd, 0),
            (os.POSIX_SPAWN_DUP2, devnull, 1),
            (os.POSIX_SPAWN_DUP2, devnull, 2),
        ])
        os.waitpid(pid, 0)
        t1 = time.perf_counter_ns()
        os.close(infd)
        times.append((t1 - t0) / 1e6)

    deadline = time.time() + 1.0
    while received[0] < iters + 5 and time.time() < deadline:
        time.sleep(0.01)

    os.close(devnull)
    stop.set()
    srv.close()
    th.join(timeout=1.0)

    assert not os.path.exists(os.path.join(tmp, "spool.jsonl")), "zero spool expected during SOCK_STREAM bench"
    assert received[0] == iters + 5, f"expected {iters + 5} stream deliveries, got {received[0]}"
    times.sort()
    p50 = times[len(times) // 2]
    p95 = times[int(len(times) * 0.95)]
    print(f"[hook-probe] SOCK_STREAM posix_spawn latency ({iters} runs, 0 spool): median={p50:.3f}ms, p95={p95:.3f}ms, min={times[0]:.3f}ms")
PY
