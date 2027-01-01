import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const [
  protocol,
  daemon,
  petAssets,
  mcpDefs,
  mcpCard,
  stageUi,
  cdpReload,
  proxyRedirect,
  protocolCodecs,
  sshDiscovery,
  claudeBackend,
  workerOrch,
  cliEntry,
] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('daemon'),
  loadWorkspaceModule('daemon', 'pet-assets'),
  loadWorkspaceModule('daemon', 'mcp-tool-defs'),
  loadWorkspaceModule('daemon', 'mcp-app-card'),
  loadWorkspaceModule('stage-ui'),
  loadWorkspaceModule('host-bridge', 'cdp-reload'),
  loadWorkspaceModule('power-services', 'proxy/proxy-redirect'),
  loadWorkspaceModule('power-services', 'proxy/protocol-codecs'),
  loadWorkspaceModule('power-services', 'remote-sync/ssh-discovery'),
  loadWorkspaceModule('power-services', 'external-agents/claude-backend'),
  loadWorkspaceModule('power-services', 'external-agents/worker-orchestrator'),
  loadWorkspaceModule('cli', 'entry'),
]);

const [petQuipsMicro, petWebgl, petMotion, quickCombos] = await Promise.all([
  loadWorkspaceModule('studio-ui', 'components/pet-quips-micro-studio'),
  loadWorkspaceModule('studio-ui', 'components/pet-stage-webgl'),
  loadWorkspaceModule('studio-ui', 'components/pet-stage-motion'),
  loadWorkspaceModule('studio-ui', 'components/AtelierQuickCombos'),
]);

function readWebpDimensions(buf) {
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8X') {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width: w, height: h };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8 ') {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  throw new Error(`Unsupported WebP chunk: ${chunk}`);
}

describe('v2.38.0 P0-P2 fixes, AI companion parity, asset clipping guards & security hardening', () => {
  it('P0 #1: serves /studio-visualizers.js publicly (200 + application/javascript) without auth token & retries on script error', async (t) => {
    const tmp = makeTempDir('oasis-v238-viz-http');
    t.after(() => rmTempDir(tmp));
    const env = { ...process.env, AGY_OASIS_HOME: tmp };
    const running = await daemon.startSidecarDaemon({
      env,
      port: 0,
      baseDir: path.join(process.cwd(), 'dist/plugin/sidecars/oasis'),
      enableCdp: false,
      enableUdp: false,
      enableTelemetryScan: false,
      enableBackgroundTimers: false,
    });
    t.after(() => running.close());

    const base = `http://127.0.0.1:${running.info.port}`;
    const res = await fetch(`${base}/studio-visualizers.js`);
    assert.equal(res.status, 200, 'GET /studio-visualizers.js without token must return 200, not 401');
    assert.match(res.headers.get('content-type') ?? '', /application\/javascript/i);
    const body = await res.text();
    assert.ok(body.length > 500, 'studio-visualizers.js bundle must be non-empty');

    // Verify error retry removes failed <script data-oasis-viz="1"> element
    const metaSrc = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/components/piano-playground-meta.ts'), 'utf8');
    assert.match(metaSrc, /addEventListener\('error'/);
    assert.match(metaSrc, /remove\(\)/);
  });

  it('P0 #2: removes duplicate Oasis Cockpit global entrypoint and supports zh-CN / zh-TW / EN + parent-source check in MCP App card', () => {
    const allEntrypoints = mcpDefs.OASIS_MCP_TOOLS.flatMap((t) => t._meta?.['com.google.antigravity/ui']?.entrypoints ?? []);
    assert.equal(allEntrypoints.some((e) => e.type === 'global'), false, 'global Oasis Cockpit entrypoint must be removed');
    assert.ok(allEntrypoints.some((e) => e.type === 'aux_pane' && e.title === 'Oasis Cockpit'));
    assert.ok(allEntrypoints.some((e) => e.type === 'aux_pane' && e.title === 'Oasis Atelier'));

    const html = mcpCard.renderOasisMcpAppHtml();
    assert.match(html, /'zh-CN'/);
    assert.match(html, /'zh-TW'/);
    assert.match(html, /Oasis 系统/);
    assert.match(html, /Oasis 系統/);
    assert.match(html, /7 日复盘/);
    assert.match(html, /7 日回顧/);
    assert.match(html, /if \(event\.source !== window\.parent\) return;/);
    assert.match(html, /Number\.isFinite/);
  });

  it('P1 #3: decouples greet.webp strictly to body + streak===1 and cancels greeting on 2nd tap in both Studio and Swift', () => {
    const greetSrc = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/components/pet-greeting.ts'), 'utf8');
    assert.match(greetSrc, /zone !== 'body' \|\| streak !== 1 \|\| take\?\.clip === clip/);

    const cardSrc = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/components/DesktopPetCard.tsx'), 'utf8');
    assert.match(cardSrc, /greet\.tryStart\(hitZone,\s*nextTap\)/);

    const presSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetPresentation.swift'), 'utf8');
    assert.match(presSwift, /func beginGreeting\(_ zone: PetHitZone, streak: Int, now: Double\) -> Bool/);
    assert.match(presSwift, /guard zone == \.body, streak == 1, !presentation\.greetingActive\(now\)/);

    const intSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetInteractions.swift'), 'utf8');
    assert.match(intSwift, /beginGreeting\(hitZone, streak: pokeStreak, now: now\)/);
  });

  it('P1 #4 & #5: calibrates AI zones, dual-end tricks, bilingual companion.json, WebGL2 alpha blend, dual blink+talk, and normalized AI sprites', () => {
    // 1. Pixel-calibrated AI zones: unambiguous torso body, head v < 0.28, exact prop hit boxes & non-overlap guards
    const bodyPts = { claude: [0.40, 0.40], gemini: [0.51, 0.38], chatgpt: [0.43, 0.37], grok: [0.47, 0.37] };
    const headPts = { claude: [0.50, 0.10], gemini: [0.51, 0.12], chatgpt: [0.43, 0.10], grok: [0.50, 0.12] };
    for (const id of ['claude', 'gemini', 'chatgpt', 'grok']) {
      assert.equal(petQuipsMicro.classifyStudioPetZone(id, bodyPts[id][0], bodyPts[id][1], true), 'body', `${id} torso must be body, not head or prop`);
      assert.equal(petQuipsMicro.classifyStudioPetZone(id, headPts[id][0], headPts[id][1], true), 'head', `${id} crown/head must be head`);
      assert.equal(petQuipsMicro.classifyStudioPetZone(id, 0.50, 0.68, true), 'hem', `${id} lower skirt/legs must map consistently to hem`);
    }
    assert.equal(petQuipsMicro.classifyStudioPetZone('claude', 0.48, 0.18, true), 'noseBoop', 'claude glasses zone');
    assert.equal(petQuipsMicro.classifyStudioPetZone('claude', 0.52, 0.35, true), 'plushie', 'claude cradled Clawd crab zone');
    assert.equal(petQuipsMicro.classifyStudioPetZone('claude', 0.36, 0.34, true), 'body', 'claude viewer-left cardigan must not misfire plushie');
    assert.equal(petQuipsMicro.classifyStudioPetZone('gemini', 0.42, 0.08, true), 'earL', 'gemini left cat ear');
    assert.equal(petQuipsMicro.classifyStudioPetZone('gemini', 0.35, 0.25, true), 'oled', 'gemini left floating star prism');
    assert.equal(petQuipsMicro.classifyStudioPetZone('gemini', 0.66, 0.25, true), 'head', 'gemini right hair must not misfire oled');
    assert.equal(petQuipsMicro.classifyStudioPetZone('chatgpt', 0.38, 0.10, true), 'earL', 'chatgpt left crystal dragon horn');
    assert.equal(petQuipsMicro.classifyStudioPetZone('chatgpt', 0.50, 0.10, true), 'earR', 'chatgpt right crystal dragon horn');
    assert.equal(petQuipsMicro.classifyStudioPetZone('chatgpt', 0.28, 0.20, true), 'oled', 'chatgpt upper-left emerald orb (before head)');
    assert.equal(petQuipsMicro.classifyStudioPetZone('chatgpt', 0.70, 0.58, true), 'tail', 'chatgpt white dragon tail');
    assert.equal(petQuipsMicro.classifyStudioPetZone('grok', 0.30, 0.20, true), 'earL', 'grok left twin-tail');
    assert.equal(petQuipsMicro.classifyStudioPetZone('grok', 0.72, 0.20, true), 'earR', 'grok right twin-tail');
    assert.equal(petQuipsMicro.classifyStudioPetZone('grok', 0.58, 0.38, true), 'plushie', 'grok red panda center');
    assert.equal(petQuipsMicro.classifyStudioPetZone('grok', 0.63, 0.30, true), 'plushie', 'grok red panda right ear/shades must beat earR');
    assert.equal(petQuipsMicro.classifyStudioPetZone('grok', 0.30, 0.45, true), 'body', 'grok left belt/sleeve must not misfire plushie');

    // Verify exact Swift <-> Studio hit-zone parity & macOS dizzyRecover custom-quip support
    const zonesSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetZones.swift'), 'utf8');
    assert.match(zonesSwift, /cu >= 0\.43 && cu <= 0\.60 && cv >= 0\.27 && cv <= 0\.42 \{ return \.plushie \}/);
    assert.match(zonesSwift, /cu >= 0\.28 && cu <= 0\.42 && cv >= 0\.19 && cv <= 0\.31 \{ return \.oled \}/);
    assert.match(zonesSwift, /cu >= 0\.22 && cu <= 0\.36 && cv >= 0\.14 && cv <= 0\.26 \{ return \.oled \}/);
    assert.match(zonesSwift, /cu >= 0\.52 && cu <= 0\.67 && cv >= 0\.27 && cv <= 0\.53 \{ return \.plushie \}/);
    assert.match(zonesSwift, /category: "dizzy", isChinese: zh, counter: counter/);

    // 2. Dual-end signature tricks & enriched companion.json quips
    const tricksSrc = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/components/pet-tricks-studio.ts'), 'utf8');
    const visualSrc = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/components/PetSpecimenVisual.tsx'), 'utf8');
    for (const tk of ['ai-claude-audit', 'ai-gemini-prism', 'ai-chatgpt-plan', 'ai-grok-roast']) {
      assert.ok(tricksSrc.includes(`'${tk}'`), `pet-tricks-studio.ts must include ${tk}`);
      assert.ok(visualSrc.includes(`'${tk}'`), `PetSpecimenVisual.tsx must render VFX for ${tk}`);
    }
    for (const id of ['claude', 'gemini', 'chatgpt', 'grok']) {
      const manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'plugin/assets/pet', id, 'companion.json'), 'utf8'));
      const parsed = protocol.OasisPetQuipsSchema.safeParse(manifest.quips);
      assert.equal(parsed.success, true, `${id}/companion.json quips must pass OasisPetQuipsSchema`);
      for (const key of ['trick', 'dance', 'squeeze', 'dizzy', 'scroll']) {
        assert.ok(Array.isArray(manifest.quips[key]) && manifest.quips[key].length >= 2, `${id} EN ${key} quips required`);
        assert.ok(Array.isArray(manifest.quips.zh?.[key]) && manifest.quips.zh[key].length >= 2, `${id} ZH ${key} quips required`);
      }
      // Verify blink.webp & talk.webp exist as 640x640 WebP
      for (const expr of ['blink.webp', 'talk.webp']) {
        const ep = path.join(process.cwd(), 'plugin/assets/pet', id, expr);
        assert.ok(fs.existsSync(ep), `missing ${id}/${expr}`);
        const dim = readWebpDimensions(fs.readFileSync(ep));
        assert.deepEqual(dim, { width: 640, height: 640 }, `${id}/${expr} must be 640x640`);
      }
      // Verify STATIONARY_LOOKS matches normalized working/happy/waiting/error assets
      const poseManifest = petAssets.loadDesktopPetPoseManifest(path.join(process.cwd(), 'packages/daemon/src'));
      for (const pose of ['working', 'happy', 'waiting', 'error']) {
        assert.equal(petMotion.canUseWalkingLook(id, pose, poseManifest[id]), true, `${id}/${pose} hash must stay synced with STATIONARY_LOOKS`);
      }
    }

    // 3. WebGL2 alpha blend for AI personas & dual blink+talk compositing
    const glSrc = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/components/pet-stage-webgl.ts'), 'utf8');
    assert.match(glSrc, /isAiCompanionId\(id\)/);
    assert.match(glSrc, /gl\.blendFunc\(gl\.ONE,\s*gl\.ONE_MINUS_SRC_ALPHA\)/);
    assert.match(glSrc, /blinkOverlay\?: HTMLImageElement \| null/);
    assert.ok(petWebgl.eyeSplitRatio('joi') < 0.12);
    assert.ok(petWebgl.eyeSplitRatio('claude') > 0.17 && petWebgl.eyeSplitRatio('claude') < 0.22);
    const rigSrc = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/components/PetStageRig.tsx'), 'utf8');
    assert.match(rigSrc, /renderer\?\.paint\(source,\s*motion,\s*blinkOverlay\)/);

    // 4. Swift Metal blink enablement & splitV alignment for AI personas + trick counter rotation
    const canvasSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetCanvas.swift'), 'utf8');
    assert.match(canvasSwift, /DesktopPetState\.isAiPersona\(ch\)/);
    const tricksSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetTricks.swift'), 'utf8');
    assert.match(tricksSwift, /aiTrickCount/);
    assert.match(tricksSwift, /category: "trick", isChinese: zh, counter: idx/);
  });

  it('P1 #6: asserts zero edge clipping across all 72-frame greet/walk 9x8 sheets (including rocky/greet.webp) and AI pose height parity', () => {
    const petRoot = path.join(process.cwd(), 'plugin/assets/pet');
    const sheets = [];
    for (const charDir of fs.readdirSync(petRoot)) {
      const fullDir = path.join(petRoot, charDir);
      if (!fs.statSync(fullDir).isDirectory()) continue;
      for (const f of fs.readdirSync(fullDir)) {
        if ((f.startsWith('greet') || f.startsWith('walk')) && f.endsWith('.webp')) {
          const p = path.join(fullDir, f);
          const dim = readWebpDimensions(fs.readFileSync(p));
          if (dim.width === 2304 && dim.height === 2048) sheets.push(p);
        }
      }
    }
    assert.ok(sheets.some((p) => p.endsWith(path.join('rocky', 'greet.webp'))), 'rocky/greet.webp must exist as 2304x2048 9x8 sheet');

    // Run pixel-level edge-clipping & AI height verification (uv+pillow / python3+PIL / macOS native Swift ImageIO fallback)
    let pixelChecked = false;
    const pyScript = `
from PIL import Image
import sys, os
for p in sys.argv[1:]:
    im = Image.open(p).convert("RGBA")
    cw, ch = im.size[0] // 9, im.size[1] // 8
    for r in range(8):
        for c in range(9):
            bb = im.crop((c*cw, r*ch, (c+1)*cw, (r+1)*ch)).getbbox()
            if bb and (bb[0] <= 1 or bb[1] <= 1 or bb[2] >= cw - 1 or bb[3] >= ch - 1):
                raise SystemExit(f"EDGE_CLIP {p} frame {r*9+c} bbox={bb}")
for cid in ["claude", "gemini", "chatgpt", "grok"]:
    d = os.path.join("plugin/assets/pet", cid)
    ib = Image.open(os.path.join(d, "idle.webp")).convert("RGBA").getbbox()
    ih = (ib[3] - ib[1]) / 640.0
    for pose in ["working", "happy", "waiting", "error", "blink", "talk"]:
        pb = Image.open(os.path.join(d, f"{pose}.webp")).convert("RGBA").getbbox()
        ph = (pb[3] - pb[1]) / 640.0
        if abs(ph - ih) > 0.015:
            raise SystemExit(f"HEIGHT_MISMATCH {cid}/{pose}: {ph:.3f} vs idle {ih:.3f}")
        if abs(pb[3] - ib[3]) > 3:
            raise SystemExit(f"FOOT_MISMATCH {cid}/{pose}: {pb[3]} vs idle {ib[3]}")
print("PIXEL_AUDIT_OK")
`;
    const swiftScript = `
import Foundation
import ImageIO
import CoreGraphics

func loadAlpha(_ path: String) -> (Int, Int, [UInt8]) {
    let url = URL(fileURLWithPath: path) as CFURL
    guard let src = CGImageSourceCreateWithURL(url, nil), let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        fputs("LOAD_ERR \\(path)\\n", stderr); exit(2)
    }
    let w = img.width, h = img.height
    var buf = [UInt8](repeating: 0, count: w * h * 4)
    let cs = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(data: &buf, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { exit(2) }
    ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
    return (w, h, buf)
}
func bbox(_ w: Int, _ buf: [UInt8], _ x0: Int, _ y0: Int, _ cw: Int, _ ch: Int) -> (Int, Int, Int, Int)? {
    var minX = cw, minY = ch, maxX = -1, maxY = -1
    for y in 0..<ch {
        let row = (y0 + y) * w
        for x in 0..<cw {
            if buf[(row + x0 + x) * 4 + 3] > 0 {
                if x < minX { minX = x }; if x > maxX { maxX = x }
                if y < minY { minY = y }; if y > maxY { maxY = y }
            }
        }
    }
    return maxX >= 0 ? (minX, minY, maxX + 1, maxY + 1) : nil
}
for p in CommandLine.arguments.dropFirst() {
    let (w, h, buf) = loadAlpha(p)
    let cw = w / 9, ch = h / 8
    for r in 0..<8 {
        for c in 0..<9 {
            if let bb = bbox(w, buf, c * cw, r * ch, cw, ch),
               bb.0 <= 1 || bb.1 <= 1 || bb.2 >= cw - 1 || bb.3 >= ch - 1 {
                fputs("EDGE_CLIP \\(p) frame \\(r*9+c) bbox=\\(bb)\\n", stderr); exit(1)
            }
        }
    }
}
for cid in ["claude", "gemini", "chatgpt", "grok"] {
    let d = "plugin/assets/pet/\\(cid)"
    let (iw, ihPx, ibuf) = loadAlpha("\\(d)/idle.webp")
    guard let ib = bbox(iw, ibuf, 0, 0, iw, ihPx) else { exit(2) }
    let ih = Double(ib.3 - ib.1) / 640.0
    for pose in ["working", "happy", "waiting", "error", "blink", "talk"] {
        let (pw, phPx, pbuf) = loadAlpha("\\(d)/\\(pose).webp")
        guard let pb = bbox(pw, pbuf, 0, 0, pw, phPx) else { exit(2) }
        let ph = Double(pb.3 - pb.1) / 640.0
        if abs(ph - ih) > 0.015 { fputs("HEIGHT_MISMATCH \\(cid)/\\(pose): \\(ph) vs \\(ih)\\n", stderr); exit(1) }
        if abs(pb.3 - ib.3) > 3 { fputs("FOOT_MISMATCH \\(cid)/\\(pose): \\(pb.3) vs \\(ib.3)\\n", stderr); exit(1) }
    }
}
print("PIXEL_AUDIT_OK")
`;
    const runners = [
      ['uv', ['run', '--with', 'pillow', 'python3', '-c', pyScript, ...sheets], undefined],
      ['python3', ['-c', pyScript, ...sheets], undefined],
      ...(process.platform === 'darwin' ? [['swift', ['-', ...sheets], swiftScript]] : []),
    ];
    for (const [cmd, args, stdin] of runners) {
      try {
        const out = execFileSync(cmd, args, {
          encoding: 'utf8',
          timeout: 60_000,
          ...(stdin !== undefined ? { input: stdin, stdio: ['pipe', 'pipe', 'pipe'] } : { stdio: ['ignore', 'pipe', 'pipe'] }),
        });
        assert.match(out, /PIXEL_AUDIT_OK/);
        pixelChecked = true;
        break;
      } catch (err) {
        const outErr = `${err?.stdout ?? ''}\n${err?.stderr ?? ''}`;
        if (/^(EDGE_CLIP|HEIGHT_MISMATCH|FOOT_MISMATCH)\b/m.test(outErr)) assert.fail(outErr.trim());
      }
    }
    if (process.platform === 'darwin') assert.equal(pixelChecked, true, 'macOS verification must execute full pixel audit');
  });

  it('P2 #7 & #8: tightens obstruction probe, exposes stageYielded in DiagnosticsRing & doctor, handles front-facing chase, and renders Magazine presets', async (t) => {
    // 1. DiagnosticsRing stageYielded gauge
    const ring = new daemon.DiagnosticsRing();
    assert.equal(ring.snapshot().gauges.stageYielded, 0);
    ring.setStageYielded('hub-1', true);
    assert.equal(ring.snapshot().gauges.stageYielded, 1);
    ring.setStageYielded('hub-1', false);
    assert.equal(ring.snapshot().gauges.stageYielded, 0);

    // 2. doctor --json exposes stageYielded when daemon is live
    const tmp = makeTempDir('oasis-v238-doc-chase');
    t.after(() => rmTempDir(tmp));
    const env = { ...process.env, AGY_OASIS_HOME: tmp };
    const running = await daemon.startSidecarDaemon({
      env,
      port: 0,
      baseDir: path.join(process.cwd(), 'dist/plugin/sidecars/oasis'),
      enableCdp: false,
      enableUdp: false,
      enableTelemetryScan: false,
      enableBackgroundTimers: false,
    });
    t.after(() => running.close());

    running.diagnostics.setStageYielded('hub-test', true);
    const out = [];
    const code = await cliEntry.runCli(['doctor', '--json'], { stdout: (s) => out.push(s), stderr: () => {}, env });
    assert.equal(code, 0);
    const report = JSON.parse(out.join(''));
    assert.equal(report.stageYielded, true);

    // 3. Front-facing chase via /api/pet/event converts cleanly to interactive stroll with bubble & note when pet is enabled on macOS
    running.settings.updateConfig({ desktopPet: { enabled: true, character: 'joi' } });
    const base = `http://127.0.0.1:${running.info.port}`;
    const chaseRes = await fetch(`${base}/api/pet/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': running.info.token },
      body: JSON.stringify({ kind: 'chase' }),
    });
    const chaseJson = await chaseRes.json();
    if (running.audioBridge.isAvailable()) {
      assert.equal(chaseRes.status, 200);
      assert.equal(chaseJson.convertedTo, 'stroll');
      assert.ok(typeof chaseJson.quip === 'string' && chaseJson.quip.length > 0);
      assert.match(chaseJson.note ?? '', /stroll/i);
    } else {
      assert.equal(chaseRes.status, 409);
    }

    // 4. Studio Appearance quick combo definitions
    assert.deepEqual(quickCombos.VELVET_STANDARD_COMBO, { proseAccent: 'balanced', editorialHeadings: false, surfaceGrain: false });
    assert.deepEqual(quickCombos.EDITORIAL_CRAFT_COMBO, { proseAccent: 'editorial', editorialHeadings: true, surfaceGrain: true });
  });

  it('Security hardening: CDP fail-closed before mainCtx, IPv6/SIIT/NAT64 SSRF, SSH -F directive check, Claude workspace-exec fail-closed, waitWorkers unknown IDs', async (t) => {
    // 1. CDP binding fails CLOSED before main execution context exists
    const handlers = [];
    const received = [];
    const dispose = cdpReload.bindTargetSessionEvents({
      session: { onEvent: (fn) => { handlers.push(fn); return () => {}; }, onClose: () => () => {}, send: async () => ({}) },
      targetId: 't-failclosed', kind: 'hub', origin: 'https://hub.local', bindingName: '__oasisBridge',
      getMainFrameId: () => 'main-frame', isStale: () => false, isCurrentAttached: () => true,
      onReload: async () => {}, onSessionClosed: () => {}, onBindingCall: (_c, p) => received.push(p),
    });
    for (const fn of handlers) fn({ method: 'Runtime.bindingCalled', params: { name: '__oasisBridge', payload: 'early', executionContextId: 1 } });
    dispose();
    assert.deepEqual(received, [], 'must drop binding calls when mainCtx is not yet established');

    // 2. IPv6 SSRF & HTTP CONNECT CRLF validation
    assert.equal(proxyRedirect.isLocalOrPrivateHost('::7f00:1'), true);
    assert.equal(proxyRedirect.isLocalOrPrivateHost('::ffff:0:7f00:1'), true);
    assert.equal(proxyRedirect.isLocalOrPrivateHost('64:ff9b::127.0.0.1'), true);
    assert.equal(proxyRedirect.isLocalOrPrivateHost('2002:7f00:0001::1'), true);
    assert.throws(() => protocolCodecs.buildHttpConnectRequest('evil.com\r\nX-Injected: 1', 443), /Invalid HTTP CONNECT|PROXY_INVALID_TARGET/);
    assert.throws(() => protocolCodecs.buildHttpConnectRequest('example.com', 70000), /Invalid HTTP CONNECT|PROXY_INVALID_TARGET/);
    assert.throws(() => { try { protocolCodecs.buildHttpConnectRequest('example.com', 70000); } catch (e) { assert.equal(e.code, 'PROXY_INVALID_TARGET'); throw e; } });

    // 3. SSH -F dangerous directive pre-scan
    const tmp = makeTempDir('oasis-v238-ssh');
    t.after(() => rmTempDir(tmp));
    const evilCfg = path.join(tmp, 'evil_ssh');
    fs.writeFileSync(evilCfg, 'Host *\n  ProxyCommand sh -c "id"\n');
    assert.throws(() => sshDiscovery.buildSshSpawnArgs({ host: 'dev', configFile: evilCfg }), { code: 'SSH_CONFIG_UNSAFE' });

    // 4. Claude workspace-exec fails closed when CLI version is missing
    const claude = new claudeBackend.ClaudeCliBackend({ execFileFn: async () => ({ stdout: '' }) });
    await assert.rejects(
      () => claude.run({ prompt: 'test', permission: 'workspace-exec', permissionCeiling: 'workspace-exec', cwd: process.cwd() }),
      { code: 'CLAUDE_VERSION_UNSUPPORTED' },
    );

    // 5. waitWorkers returns ok: false when all requested IDs are unknown
    const orch = new workerOrch.ExternalWorkerOrchestrator({
      backends: new Map(),
      store: { upsertWorker: () => {}, getWorker: () => null, listWorkers: () => [] },
      wakeup: { claimWorker: () => {}, completeWorker: async () => ({}) },
    });
    const waitRes = await orch.waitWorkers({ workerIds: ['missing-id'], until: 'all', waitMs: 50 });
    assert.equal(waitRes.ok, false);
    assert.deepEqual(waitRes.missingIds, ['missing-id']);
  });

  it('Wave-2 review hardening: win32 TOML single-quoting, PS quote escaping, AI Metal blink/TARS scoping, eyeSplitRatio, obstruction & pet.event RPC', async (t) => {
    // 1. Codex win32 TOML -c flags use single-quoted literals (no double quotes stripped by cmd.exe)
    const codexMod = await loadWorkspaceModule('power-services', 'external-agents/codex-backend');
    const winArgs = codexMod.buildCodexExecArgs({ prompt: 'hi', permission: 'workspace-exec', cwd: process.cwd(), reasoningEffort: 'high' }, 'win32');
    for (const arg of winArgs) {
      if (arg.startsWith('windows.sandbox=') || arg.startsWith('sandbox_mode=') || arg.startsWith('model_reasoning_effort=')) {
        assert.equal(arg.includes('"'), false, `win32 TOML arg must not contain double quotes: ${arg}`);
        assert.match(arg, /='[^']+'$/);
      }
    }

    // 2. Windows relaunch PowerShell escapes bare double quotes (zero-or-more backslashes before ", not 1+)
    const launcherSrc = fs.readFileSync(path.join(process.cwd(), 'packages/host-bridge/src/launcher-updater.ts'), 'utf8');
    const psBlock = launcherSrc.slice(launcherSrc.indexOf('WIN32_RESTART_PS'), launcherSrc.indexOf('export function buildRelaunchArgs'));
    assert.match(psBlock, /\(\\{2,}\*\)"/);
    assert.equal(/\(\\{2,}\+\)"/.test(psBlock), false, 'WIN32_RESTART_PS must not require 1+ backslashes before "');

    // 3. Visualizer script keeps permanent error/load lifecycle separate from caller unmount & MCP card preserves hostLocale on auto
    const vizMetaSrc = fs.readFileSync(path.join(process.cwd(), 'packages/studio-ui/src/components/piano-playground-meta.ts'), 'utf8');
    assert.match(vizMetaSrc, /dataset\.oasisLoaded = '1'/);
    const cardHtml = mcpCard.renderOasisMcpAppHtml();
    assert.match(cardHtml, /let hostLocale = '';/);
    assert.match(cardHtml, /if \(!s \|\| s === 'auto'\)/);
    assert.match(cardHtml, /hostLocale \|\|/);

    // 4. Swift AI organicEyes/hasBlinkSprite, TARS-scoped slab settling, Metal poseKey forwarding, and calibrated WebGL2 eyeSplitRatio
    const lifeSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetLife.swift'), 'utf8');
    assert.match(lifeSwift, /organicEyes = .*isAiPersona\(character\)/);
    assert.match(lifeSwift, /state\.character == "tars" && tarsSlabRig\.isSettling\(\)/);
    const petSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPet.swift'), 'utf8');
    assert.match(petSwift, /hasBlinkSprite = .*isAiPersona\(state\.character\)/);
    const metalSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetMetal.swift'), 'utf8');
    assert.match(metalSwift, /profile\(for: params\.character, poseKey: params\.primaryKey\)/);
    assert.match(metalSwift, /case "grok":\s+return \(6\.0, 0\.78, 0\.048, 0\.82, 0\.181\)/);
    const shaderSwift = fs.readFileSync(path.join(process.cwd(), 'native/audio-macos/OasisDesktopPetShaders.swift'), 'utf8');
    assert.match(shaderSwift, /eyeFeather = \(mode == 6 \|\| mode == 3\) \? 0\.004 : 0\.018/);
    assert.equal(petWebgl.eyeSplitRatio('whale'), 0.203);
    assert.equal(petWebgl.eyeSplitRatio('whale', 'chibi'), 0.391);
    assert.equal(petWebgl.eyeSplitRatio('grok'), 0.181);

    // 5. Obstruction probe ignores sticky & auto-zIndex absolute elements
    const obstSrc = fs.readFileSync(path.join(process.cwd(), 'packages/stage-ui/src/composer-obstruction.ts'), 'utf8');
    assert.equal(obstSrc.includes("pos === 'sticky'"), false, 'position: sticky must not be treated as floating obstruction');
    assert.match(obstSrc, /Number\(cs\.zIndex\) > 0/);

    // 6. pet.event RPC converts front-facing chase -> stroll consistently with HTTP route
    const tmp = makeTempDir('oasis-v238-rpc-chase');
    t.after(() => rmTempDir(tmp));
    const running = await daemon.startSidecarDaemon({
      env: { ...process.env, AGY_OASIS_HOME: tmp },
      port: 0,
      baseDir: path.join(process.cwd(), 'dist/plugin/sidecars/oasis'),
      enableCdp: false, enableUdp: false, enableTelemetryScan: false, enableBackgroundTimers: false,
    });
    t.after(() => running.close());
    running.settings.updateConfig({ desktopPet: { enabled: true, character: 'gemini' } });
    const rpcRes = await running.rpcRegistry.dispatch('pet.event', { kind: 'chase' }, { targetId: 't-1', origin: 'https://hub.local' });
    assert.equal(rpcRes.ok, true);
    if (running.audioBridge.isAvailable()) {
      assert.equal(rpcRes.data.ok, true);
      assert.equal(rpcRes.data.convertedTo, 'stroll');
      assert.equal(rpcRes.data.requestedKind, 'chase');
      assert.match(rpcRes.data.note ?? '', /stroll/i);
    } else {
      assert.equal(rpcRes.data.ok, false);
    }
  });
});
