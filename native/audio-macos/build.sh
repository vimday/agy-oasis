#!/usr/bin/env bash
set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "[audio-macos] Skipping macOS Swift companion build on non-Darwin host ($(uname -s))."
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="${SCRIPT_DIR}/OasisAudioCompanion.swift"
PET_MODEL_SRC="${SCRIPT_DIR}/OasisDesktopPetModel.swift"
PET_PHYSICS_SRC="${SCRIPT_DIR}/OasisDesktopPetPhysics.swift"
PET_TOUCH_SRC="${SCRIPT_DIR}/OasisDesktopPetTouch.swift"
PET_WALK_SRC="${SCRIPT_DIR}/OasisDesktopPetWalk.swift"
PET_PRESENTATION_SRC="${SCRIPT_DIR}/OasisDesktopPetPresentation.swift"
PET_WALK_CLIP_SRC="${SCRIPT_DIR}/OasisDesktopPetWalkClip.swift"
PET_SLEEVES_SRC="${SCRIPT_DIR}/OasisDesktopPetSleeves.swift"
PET_INTERACTIONS_SRC="${SCRIPT_DIR}/OasisDesktopPetInteractions.swift"
PET_TRICKS_SRC="${SCRIPT_DIR}/OasisDesktopPetTricks.swift"
PET_FX_SRC="${SCRIPT_DIR}/OasisDesktopPetFX.swift"
PET_CANVAS_SRC="${SCRIPT_DIR}/OasisDesktopPetCanvas.swift"
PET_CANVAS_INPUT_SRC="${SCRIPT_DIR}/OasisDesktopPetCanvasInput.swift"
PET_SRC="${SCRIPT_DIR}/OasisDesktopPet.swift"
PET_POINTER_SRC="${SCRIPT_DIR}/OasisDesktopPetPointer.swift"
PET_LAYOUT_SRC="${SCRIPT_DIR}/OasisDesktopPetLayout.swift"
PET_RENDER_SRC="${SCRIPT_DIR}/OasisDesktopPetRenderers.swift"
PET_JOI_SRC="${SCRIPT_DIR}/OasisDesktopPetJoi.swift"
PET_LOCAL_CLIP_SRC="${SCRIPT_DIR}/OasisDesktopPetLocalClip.swift"
PET_PORTRAIT_SRC="${SCRIPT_DIR}/OasisDesktopPetPortrait.swift"
PET_HOLOGRAM_SRC="${SCRIPT_DIR}/OasisDesktopPetHologram.swift"
PET_TARS_WHALE_SRC="${SCRIPT_DIR}/OasisDesktopPetTarsWhale.swift"
PET_SPEECH_SRC="${SCRIPT_DIR}/OasisDesktopPetSpeech.swift"
PET_LIFE_SRC="${SCRIPT_DIR}/OasisDesktopPetLife.swift"
PET_DISPLAY_SRC="${SCRIPT_DIR}/OasisDesktopPetDisplayLink.swift"
PET_METAL_SRC="${SCRIPT_DIR}/OasisDesktopPetMetal.swift"
PET_SHADERS_SRC="${SCRIPT_DIR}/OasisDesktopPetShaders.swift"
PET_METAL_RIG_SRC="${SCRIPT_DIR}/OasisDesktopPetMetalRig.swift"
PET_SKELETON_SRC="${SCRIPT_DIR}/OasisDesktopPetSkeleton.swift"
PET_CHOREO_SRC="${SCRIPT_DIR}/OasisDesktopPetRigChoreography.swift"
PET_ZONES_SRC="${SCRIPT_DIR}/OasisDesktopPetZones.swift"
PET_ATLAS_SRC="${SCRIPT_DIR}/OasisDesktopPetAtlas.swift"
PET_ROAM_SRC="${SCRIPT_DIR}/OasisDesktopPetRoam.swift"
PET_SAT_SRC="${SCRIPT_DIR}/OasisDesktopPetSatellites.swift"
PET_HITMASK_SRC="${SCRIPT_DIR}/OasisDesktopPetHitMask.swift"
PET_ZHTW_SRC="${SCRIPT_DIR}/OasisDesktopPetZhTw.swift"
DIST_DIR="${SCRIPT_DIR}/dist"
BIN="${DIST_DIR}/OasisAudioCompanion"

mkdir -p "${DIST_DIR}"

ARCH="$(uname -m)"
build_one() {
  local target_arch="$1"
  local out="$2"
  swiftc \
    -O \
    -target "${target_arch}-apple-macos13.0" \
    -warnings-as-errors \
    -framework AppKit \
    -framework AVFoundation \
    -framework AVKit \
    -framework AudioToolbox \
    -framework CoreGraphics \
    -framework CoreVideo \
    -framework Foundation \
    -framework ImageIO \
    -framework Metal \
    -framework QuartzCore \
    -framework UniformTypeIdentifiers \
    "${SRC}" \
    "${PET_MODEL_SRC}" \
    "${PET_PHYSICS_SRC}" \
    "${PET_TOUCH_SRC}" \
    "${PET_WALK_SRC}" \
    "${PET_WALK_CLIP_SRC}" \
    "${PET_PRESENTATION_SRC}" \
    "${PET_SLEEVES_SRC}" \
    "${PET_INTERACTIONS_SRC}" \
    "${PET_TRICKS_SRC}" \
    "${PET_FX_SRC}" \
    "${PET_CANVAS_SRC}" \
    "${PET_CANVAS_INPUT_SRC}" \
    "${PET_SRC}" \
    "${PET_POINTER_SRC}" \
    "${PET_LAYOUT_SRC}" \
    "${PET_RENDER_SRC}" \
    "${PET_JOI_SRC}" \
    "${PET_LOCAL_CLIP_SRC}" \
    "${PET_PORTRAIT_SRC}" \
    "${PET_HOLOGRAM_SRC}" \
    "${PET_TARS_WHALE_SRC}" \
    "${PET_SPEECH_SRC}" \
    "${PET_LIFE_SRC}" \
    "${PET_DISPLAY_SRC}" \
    "${PET_METAL_SRC}" \
    "${PET_SHADERS_SRC}" \
    "${PET_METAL_RIG_SRC}" \
    "${PET_SKELETON_SRC}" \
    "${PET_CHOREO_SRC}" \
    "${PET_ZONES_SRC}" \
    "${PET_ATLAS_SRC}" \
    "${PET_ROAM_SRC}" \
    "${PET_SAT_SRC}" \
    "${PET_HITMASK_SRC}" \
    "${PET_ZHTW_SRC}" \
    -o "${out}"
}
if [[ "${AGY_OASIS_SINGLE_ARCH:-0}" != "1" ]] && command -v lipo >/dev/null 2>&1; then
  OTHER_ARCH="x86_64"
  [[ "${ARCH}" == "x86_64" ]] && OTHER_ARCH="arm64"
  TMP_HOST="${DIST_DIR}/.audio-${ARCH}"
  TMP_OTHER="${DIST_DIR}/.audio-${OTHER_ARCH}"
  echo "[audio-macos] Compiling universal OasisAudioCompanion + OasisDesktopPet (arm64 + x86_64)..."
  build_one "${ARCH}" "${TMP_HOST}"
  if build_one "${OTHER_ARCH}" "${TMP_OTHER}" 2>"${DIST_DIR}/.audio-${OTHER_ARCH}.log"; then
    lipo -create "${TMP_HOST}" "${TMP_OTHER}" -output "${BIN}"
    rm -f "${TMP_HOST}" "${TMP_OTHER}" "${DIST_DIR}/.audio-${OTHER_ARCH}.log"
  elif [[ "${AGY_OASIS_REQUIRE_UNIVERSAL:-0}" == "1" ]]; then
    cat "${DIST_DIR}/.audio-${OTHER_ARCH}.log" >&2
    rm -f "${TMP_HOST}" "${TMP_OTHER}" "${DIST_DIR}/.audio-${OTHER_ARCH}.log"
    exit 1
  else
    rm -f "${TMP_OTHER}" "${DIST_DIR}/.audio-${OTHER_ARCH}.log"
    echo "[audio-macos] Secondary arch ${OTHER_ARCH} unavailable; using host arch ${ARCH}."
    mv -f "${TMP_HOST}" "${BIN}"
  fi
else
  echo "[audio-macos] Compiling OasisAudioCompanion.swift with swiftc (target ${ARCH}-apple-macos13.0)..."
  build_one "${ARCH}" "${BIN}"
fi

strip -x "${BIN}" 2>/dev/null || true
codesign --force --sign - "${BIN}"
chmod 0755 "${BIN}"
echo "[audio-macos] Built macOS audio/relay companion: ${BIN}"

PROBE_OUT="$("${BIN}" --probe)"
echo "[audio-macos] --probe -> ${PROBE_OUT}"
if ! command -v python3 >/dev/null 2>&1; then
  echo "[audio-macos] python3 not found; skipping smoke tests."
  exit 0
fi
echo "[audio-macos] Running --probe, stdin JSON protocol, and UDS smoke tests..."

python3 - "${BIN}" <<'PY'
import json
import os
import socket
import stat
import subprocess
import sys
import tempfile
import time

bin_path = sys.argv[1]

# 1. Verify --probe (soundBankAvailable is optional on headless macOS CI)
probe = json.loads(subprocess.check_output([bin_path, "--probe"]).decode("utf-8"))
assert probe["ok"] is True
assert probe["version"] == "2.41.1"
assert probe["hitMaskSelfTest"] is True, f"hitMaskSelfTest failed: {probe}"
assert isinstance(probe["soundBankAvailable"], bool), f"bad soundBankAvailable: {probe}"
assert isinstance(probe["mirrored"], bool)
assert isinstance(probe["activeDisplayCount"], int) and probe["activeDisplayCount"] >= 1

# 2. Verify stdin line-delimited JSON protocol (ping, screenMirrorStatus, relay hide, stopAudio, invalid JSON, quit)
with tempfile.TemporaryDirectory(prefix="oasis-audio-test-") as tmp:
    sock_path = os.path.join(tmp, "audio.sock")
    proc = subprocess.Popen(
        [bin_path, "--socket", sock_path],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    emitted_events = []

    def send_cmd(obj):
        proc.stdin.write((json.dumps(obj) + "\n").encode("utf-8"))
        proc.stdin.flush()
        target_id = obj.get("id")
        while True:
            line = proc.stdout.readline().decode("utf-8")
            assert line, "companion exited unexpectedly"
            msg = json.loads(line)
            if "event" in msg and "id" not in msg:
                emitted_events.append(msg)
                continue
            if target_id is None or msg.get("id") == target_id:
                return msg
            emitted_events.append(msg)

    r1 = send_cmd({"id": 1, "cmd": "ping"})
    assert r1 == {"cmd": "ping", "id": 1, "ok": True, "version": "2.41.1"}, r1

    r_probe = send_cmd({"id": "probe-1", "cmd": "probe"})
    assert r_probe["ok"] is True and r_probe["cmd"] == "probe" and r_probe["id"] == "probe-1"
    assert isinstance(r_probe["soundBankAvailable"], bool) and isinstance(r_probe["mirrored"], bool)

    r2 = send_cmd({"id": "mirror-2", "cmd": "screenMirrorStatus"})
    assert r2["ok"] is True and r2["cmd"] == "screenMirrorStatus" and r2["id"] == "mirror-2"
    assert isinstance(r2["mirrored"], bool) and isinstance(r2["autoZenRecommended"], bool)

    r_piano = send_cmd({"id": "piano-3", "cmd": "pianoNotes", "notes": [[60, 1, 0, 60]], "volume": 0.0})
    assert r_piano["ok"] is True and r_piano["cmd"] == "pianoNotes" and r_piano["id"] == "piano-3" and r_piano["scheduled"] == 1

    # Silent chords keep their acknowledgement counts without opening CoreAudio.
    r_chord1 = send_cmd({"id": "chord-1", "cmd": "pianoNotes", "notes": [[60, 40, 0, 80], [64, 36, 0, 80], [67, 34, 0, 80]], "volume": 0.0})
    r_chord2 = send_cmd({"id": "chord-2", "cmd": "pianoNotes", "notes": [[62, 42, 0, 80], [65, 38, 0, 80], [69, 36, 0, 80]], "volume": 0.0})
    assert r_chord1["ok"] is True and r_chord1["scheduled"] == 3
    assert r_chord2["ok"] is True and r_chord2["scheduled"] == 3
    assert send_cmd({"id": "silent", "cmd": "probe"})["audioEngineInitialized"] is False

    r3 = send_cmd({"id": "relay-4", "cmd": "relay", "visible": False, "mood": "idle", "label": "Oasis", "ctxPct": 24})
    assert r3["ok"] is True and r3["cmd"] == "relay" and r3["id"] == "relay-4" and r3["visible"] is False

    # Headless desktop pet protocol checks (must remain lazy-allocated with zero unsolicited events)
    r_pet_off = send_cmd({
        "id": "pet-off-1",
        "cmd": "pet.update",
        "visible": False,
        "character": "pup",
        "size": "md",
        "mood": "idle",
        "locale": "en",
    })
    assert r_pet_off == {"cmd": "pet.update", "id": "pet-off-1", "ok": True, "visible": False}, r_pet_off

    r_pet_mirror = send_cmd({
        "id": "pet-mirror-2",
        "cmd": "pet.update",
        "visible": True,
        "mirrored": True,
        "autoHideOnMirror": True,
        "character": "rocky",
        "size": "lg",
        "mood": "working",
        "tps": 142,
        "ctxPct": 42,
    })
    assert r_pet_mirror == {"cmd": "pet.update", "id": "pet-mirror-2", "ok": True, "visible": False}, r_pet_mirror

    r_pet_ev = send_cmd({
        "id": "pet-ev-3",
        "cmd": "pet.event",
        "kind": "poke",
        "quip": "Amaze!\nLine 2",
        "durationMs": 1e30,
    })
    assert r_pet_ev == {"cmd": "pet.event", "handled": False, "id": "pet-ev-3", "ok": True}, r_pet_ev

    # Extreme finite JSON floats & JSON booleans as numeric fields must never crash Swift (SIGTRAP guard)
    r_pet_huge = send_cmd({
        "id": "pet-huge-3b",
        "cmd": "pet.update",
        "visible": False,
        "x": True,
        "y": 1e30,
        "ctxPct": 1e30,
        "tps": 1e30,
        "statusLabel": "Line1\nLine2",
    })
    assert r_pet_huge == {"cmd": "pet.update", "id": "pet-huge-3b", "ok": True, "visible": False}, r_pet_huge

    r_relay_huge = send_cmd({"id": "relay-huge-3c", "cmd": "relay", "visible": False, "ctxPct": 1e30})
    assert r_relay_huge == {"cmd": "relay", "id": "relay-huge-3c", "ok": True, "visible": False}, r_relay_huge

    # Verify all 10 built-in companions + bondLevel + humorPct + all play event kinds cleanly handle hidden state
    for idx, ch in enumerate(["pup", "golden", "whale", "rocky", "joi", "tars", "claude", "gemini", "chatgpt", "grok"]):
        r_ch = send_cmd({
            "id": f"pet-char-{idx}",
            "cmd": "pet.update",
            "visible": False,
            "character": ch,
            "style": "auto",
            "bondLevel": (idx % 5) + 1,
            "humorPct": 90 if ch == "tars" else 75,
            "mood": "idle",
        })
        assert r_ch == {"cmd": "pet.update", "id": f"pet-char-{idx}", "ok": True, "visible": False}, r_ch

    for ev_kind in ["poke", "speech", "tool", "waiting", "error", "done", "treat", "spin", "stroll", "chase", "trick", "dance"]:
        r_ev = send_cmd({
            "id": f"pet-ev-{ev_kind}",
            "cmd": "pet.event",
            "kind": ev_kind,
            "quip": f"Smoke {ev_kind}",
            "durationMs": 1200,
        })
        assert r_ev == {"cmd": "pet.event", "handled": False, "id": f"pet-ev-{ev_kind}", "ok": True}, r_ev

    # Opt-in live GUI panel smoke test (AGY_OASIS_PET_GUI_SMOKE=1) on interactive macOS desktop
    if os.environ.get("AGY_OASIS_PET_GUI_SMOKE") == "1":
        for ch in ["pup", "golden", "whale", "rocky", "joi", "tars", "claude", "gemini", "chatgpt", "grok"]:
            r_vis = send_cmd({
                "id": f"gui-vis-{ch}",
                "cmd": "pet.update",
                "visible": True,
                "mirrored": False,
                "autoHideOnMirror": False,
                "character": ch,
                "style": "auto",
                "size": "xl" if ch in ("joi", "whale") else "md",
                "anchor": "bottomRight",
                "mood": "idle",
                "bondLevel": 3,
                "humorPct": 75,
                "showMarketTicker": ch == "whale" or ch == "tars",
                "marketPriceOnly": ch == "tars",
                "marketItems": [
                    {"symbol": "SSE", "label": "上证", "price": "3,604", "barePrice": "3,604", "delta": "+0.42%", "dir": "up"},
                    {"symbol": "BTC", "label": "BTC", "price": "$97.4k", "barePrice": "97.4k", "delta": "-0.85%", "dir": "down"},
                ],
                "locale": "zh-CN",
            })
            assert r_vis["ok"] is True and r_vis["visible"] is True, r_vis
            for play_kind in ["chat", "trick", "dance", "spin"]:
                r_pl = send_cmd({"id": f"gui-{ch}-{play_kind}", "cmd": "pet.event", "kind": play_kind, "durationMs": 800})
                assert r_pl["ok"] is True and r_pl["handled"] is True, r_pl
            time.sleep(0.08)
        time.sleep(0.15)
        r_gui_hide = send_cmd({"id": "gui-hide-end", "cmd": "pet.hide"})
        assert r_gui_hide == {"cmd": "pet.hide", "id": "gui-hide-end", "ok": True, "visible": False}, r_gui_hide
        # Verify emitted pet.action events carry chimeOnly=True & trick/dance motifs
        assert any(e.get("event") == "pet.action" and e.get("motif") == "trick" and e.get("chimeOnly") is True for e in emitted_events), emitted_events
        assert any(e.get("event") == "pet.action" and e.get("motif") == "dance" and e.get("chimeOnly") is True for e in emitted_events), emitted_events
        assert any(e.get("event") == "pet.action" and isinstance(e.get("humorPct"), int) for e in emitted_events), emitted_events

    r_pet_hide = send_cmd({"id": "pet-hide-4", "cmd": "pet.hide"})
    assert r_pet_hide == {"cmd": "pet.hide", "id": "pet-hide-4", "ok": True, "visible": False}, r_pet_hide

    # Dash-prefixed title must never inject osascript flags (protected by `--` separator)
    r_notify = send_cmd({"id": "notify-5", "cmd": "notify", "title": "-e", "body": "Smoke check", "sound": "none"})
    assert r_notify["ok"] is True and r_notify["cmd"] == "notify" and r_notify["id"] == "notify-5"

    r4 = send_cmd({"id": 6, "cmd": "stopAudio"})
    assert r4["ok"] is True and r4["cmd"] == "stopAudio" and r4["id"] == 6

    r_missing = send_cmd({"id": "err-7"})
    assert r_missing["ok"] is False and r_missing["id"] == "err-7"

    # Malformed line must fail gracefully without crashing
    proc.stdin.write(b"{not-valid-json\n")
    proc.stdin.flush()
    r_bad = json.loads(proc.stdout.readline().decode("utf-8"))
    assert r_bad["ok"] is False

    # 3. Verify UDS SOCK_STREAM listener + 0600 permissions + zero BrokenPipeError after delayed send
    for _ in range(20):
        if os.path.exists(sock_path):
            break
        time.sleep(0.05)
    assert os.path.exists(sock_path), "UDS socket not created"
    mode = stat.S_IMODE(os.stat(sock_path).st_mode)
    assert mode == 0o600, f"expected 0600 on audio UDS, got {oct(mode)}"

    for trial in range(5):
        cli = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        cli.settimeout(2.0)
        cli.connect(sock_path)
        # Deliberately pause before writing to prove accepted fd cleared inherited O_NONBLOCK
        time.sleep(0.03)
        cli.sendall(f'{{"id":"uds-{trial}","cmd":"screenMirrorStatus"}}\n'.encode("utf-8"))
        uds_resp = json.loads(cli.recv(4096).decode("utf-8"))
        assert uds_resp["ok"] is True and uds_resp["id"] == f"uds-{trial}" and uds_resp["cmd"] == "screenMirrorStatus"
        # Oversized line (>65536B) must be discarded cleanly until newline, followed by valid command
        if trial == 0:
            cli.sendall((b"x" * 70000) + b'\n{"id":"uds-after-oversize","cmd":"ping"}\n')
            after_resp = json.loads(cli.recv(4096).decode("utf-8"))
            assert after_resp["ok"] is True and after_resp["id"] == "uds-after-oversize" and after_resp["cmd"] == "ping"
        elif trial == 1:
            cli.sendall(b'{"id":"uds-pet-hide","cmd":"pet.hide"}\n')
            pet_uds_resp = json.loads(cli.recv(4096).decode("utf-8"))
            assert pet_uds_resp == {"cmd": "pet.hide", "id": "uds-pet-hide", "ok": True, "visible": False}, pet_uds_resp
        cli.close()

    # 4. Graceful exit on stdin EOF
    proc.stdin.close()
    rc = proc.wait(timeout=3.0)
    stderr_out = proc.stderr.read().decode("utf-8")
    assert rc == 0, f"expected exit 0 on stdin EOF, got {rc}, stderr={stderr_out}"
    assert stderr_out == "", f"unexpected stderr: {stderr_out}"

print(f"[audio-macos] PASS: --probe (soundBankAvailable={probe['soundBankAvailable']}), stdin JSON, UDS (0600, 0 BrokenPipeError), oversized discard, and clean EOF shutdown!")
PY
