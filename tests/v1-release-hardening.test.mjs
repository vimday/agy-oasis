import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const store = await loadWorkspaceModule('store');
const sessionStateMod = await loadWorkspaceModule('daemon', 'session-state');
const localHtmlJailMod = await loadWorkspaceModule('daemon', 'local-html-jail');
const sidebarRowMod = await loadWorkspaceModule('stage-ui', 'modules/sidebar-row-state');
const floatingMod = await loadWorkspaceModule('stage-ui', 'floating-layer');
const autoAllowMod = await loadWorkspaceModule('stage-ui', 'modules/auto-allow-guard');
const sidebarBeamMod = await loadWorkspaceModule('sensory-engine', 'sidebar-beam');
const polarityMod = await loadWorkspaceModule('theme-engine', 'polarity');
const cdpTypesMod = await loadWorkspaceModule('host-bridge', 'cdp-types');
const sshDiscoveryMod = await loadWorkspaceModule('power-services', 'remote-sync/ssh-discovery');
const sshVaultMod = await loadWorkspaceModule('power-services', 'accounts/ssh-envelope-vault');
const orchestratorMod = await loadWorkspaceModule('power-services', 'external-agents/worker-orchestrator');
const wakeupMod = await loadWorkspaceModule('power-services', 'external-agents/wakeup-coordinator');
const llmProtoMod = await loadWorkspaceModule('power-services', 'ai-assist/llm-protocols');
const officeMod = await loadWorkspaceModule('power-services', 'preview/office-preview');
const customApiMod = await loadWorkspaceModule('power-services', 'external-agents/custom-api-backend');

function buildTinyZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[i] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  for (const [name, content] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = Buffer.from(content, 'utf8');
    const crc = crc32(dataBuf);
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    localParts.push(local, dataBuf);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centralParts.push(central);
    offset += local.length + dataBuf.length;
  }
  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(entries).length, 8);
  eocd.writeUInt16LE(Object.keys(entries).length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function createMiniDom() {
  class MiniEl {
    constructor(tag) {
      this.nodeType = 1;
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.children = [];
      this.parentElement = null;
      this.isConnected = false;
      this.disabled = false;
      this.id = '';
      this.listeners = new Map();
      this.style = { getPropertyValue: () => '', setProperty: () => {}, removeProperty: () => {} };
    }
    get firstChild() { return this.children[0] ?? null; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'id') this.id = String(v); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    appendChild(child) {
      child.parentElement = this;
      child.isConnected = this.isConnected;
      const syncConn = (n, c) => { n.isConnected = c; for (const ch of n.children) syncConn(ch, c); };
      syncConn(child, this.isConnected);
      this.children.push(child);
      return child;
    }
    insertBefore(child, ref) {
      child.parentElement = this;
      const syncConn = (n, c) => { n.isConnected = c; for (const ch of n.children) syncConn(ch, c); };
      syncConn(child, this.isConnected);
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx >= 0) this.children.splice(idx, 0, child); else this.children.push(child);
      return child;
    }
    remove() {
      if (this.parentElement) {
        const idx = this.parentElement.children.indexOf(this);
        if (idx >= 0) this.parentElement.children.splice(idx, 1);
      }
      this.parentElement = null;
      const syncConn = (n) => { n.isConnected = false; for (const ch of n.children) syncConn(ch); };
      syncConn(this);
    }
    cloneNode(deep) {
      const c = new MiniEl(this.tagName);
      c.attrs = new Map(this.attrs);
      if (this._text !== undefined) c._text = this._text;
      if (deep) for (const ch of this.children) c.appendChild(ch.cloneNode(true));
      return c;
    }
    matches(sel) {
      return sel.split(',').map((s) => s.trim()).some((part) => {
        if (part.startsWith('.')) return (this.getAttribute('class') || '').split(/\s+/).includes(part.slice(1));
        if (part.startsWith('a[href^="/c/"]')) return this.tagName === 'A' && (this.getAttribute('href') || '').startsWith('/c/');
        const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(part);
        if (m) return m[2] === undefined ? this.hasAttribute(m[1]) : this.getAttribute(m[1]) === m[2];
        return this.tagName === part.toUpperCase();
      });
    }
    closest(sel) {
      let cur = this;
      while (cur) { if (cur.matches(sel)) return cur; cur = cur.parentElement; }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => { for (const ch of n.children) { if (ch.matches(sel)) out.push(ch); walk(ch); } };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
    addEventListener(ev, fn) { if (!this.listeners.has(ev)) this.listeners.set(ev, new Set()); this.listeners.get(ev).add(fn); }
    removeEventListener(ev, fn) { this.listeners.get(ev)?.delete(fn); }
    click() { for (const fn of this.listeners.get('click') ?? []) fn({ target: this }); }
    get fullText() { return this.textContent + this.children.map((c) => c.fullText).join(' '); }
  }
  Object.defineProperty(MiniEl.prototype, 'textContent', {
    get() { return this._text ?? this.children.map((c) => c.textContent).join(' '); },
    set(v) { this._text = String(v); },
  });
  const docEl = new MiniEl('html'); docEl.isConnected = true;
  const head = new MiniEl('head'); docEl.appendChild(head);
  const body = new MiniEl('body'); docEl.appendChild(body);
  const docListeners = new Map();
  const doc = {
    documentElement: docEl, head, body,
    createElement: (tag) => new MiniEl(tag),
    getElementById: (id) => {
      let found = null;
      const walk = (n) => { if (!found && (n.id === id || n.getAttribute('id') === id)) found = n; for (const ch of n.children) walk(ch); };
      walk(docEl);
      return found;
    },
    querySelectorAll: (sel) => docEl.querySelectorAll(sel),
    querySelector: (sel) => docEl.querySelector(sel),
    addEventListener: (ev, fn) => { if (!docListeners.has(ev)) docListeners.set(ev, new Set()); docListeners.get(ev).add(fn); },
    removeEventListener: (ev, fn) => docListeners.get(ev)?.delete(fn),
  };
  const win = {
    innerWidth: 1280, innerHeight: 800,
    addEventListener: () => {}, removeEventListener: () => {},
    getComputedStyle: () => ({ backgroundColor: '', getPropertyValue: () => '', colorScheme: '' }),
    matchMedia: () => ({ matches: false }),
  };
  return { doc, win, MiniEl };
}

describe('v1.0.0 stable release hardening', () => {
  it('converges canceled/stopped tasks immediately in sessionState and orbModeForHook', () => {
    const now = 1_700_000_010_000;
    const liveRunning = {
      conversationId: 'conv-cancel',
      source: 'app',
      orbMode: 'running',
      lastEventName: 'PreToolUse',
      activeTool: 'run_command',
      updatedAt: now - 5_000,
    };

    // Summary killed overrides live running even when summary timestamp is older than live hook
    const killedRes = sessionStateMod.sessionState(
      liveRunning,
      undefined,
      { status: 'RUNNING', killed: true, notFullyIdle: false, lastModifiedTimeMs: now - 20_000 },
      now,
    );
    assert.equal(killedRes.isActive, false);
    assert.equal(killedRes.orbMode, 'idle');

    // Mid-turn cancel with no Stop hook: summary IDLE clears live running after 4s grace even with older modified ts
    const idleAfterGrace = sessionStateMod.sessionState(
      liveRunning,
      undefined,
      { status: 'IDLE', killed: false, notFullyIdle: false, lastModifiedTimeMs: now - 15_000 },
      now,
    );
    assert.equal(idleAfterGrace.isActive, false);
    assert.equal(idleAfterGrace.orbMode, 'idle');

    // Explicit CANCELED summary status clears live running immediately within 1s
    const canceledImmediate = sessionStateMod.sessionState(
      { ...liveRunning, updatedAt: now - 500 },
      undefined,
      { status: 'CANCELED', killed: false, notFullyIdle: false, lastModifiedTimeMs: now - 5_000 },
      now,
    );
    assert.equal(canceledImmediate.isActive, false);
    assert.equal(canceledImmediate.orbMode, 'idle');

    // Hook terminationReason normalization
    for (const reason of ['CASCADE_TERMINATION_REASON_USER_CANCELED', 'CANCELLED', 'STOPPED', 'ABORTED', 'TERMINAL_CUSTOM_HOOK']) {
      assert.equal(sessionStateMod.orbModeForHook({ hookEventName: 'Stop', terminationReason: reason, fullyIdle: false }), 'idle');
    }
    assert.equal(sessionStateMod.orbModeForHook({ hookEventName: 'Stop', terminationReason: 'ERROR_TIMEOUT' }), 'error');
    assert.equal(sessionStateMod.orbModeForHook({ hookEventName: 'Stop', fullyIdle: false }), 'breathing');
    assert.equal(sessionStateMod.workerStatus('queued'), 'waiting');
    assert.equal(sessionStateMod.workerStatus('pending'), 'waiting');
  });

  it('extracts sidebar IDs from /c/ links, suppresses stale running beam on DOM stop, and cleans detached rows', () => {
    const { doc } = createMiniDom();
    const row = doc.createElement('a');
    row.setAttribute('data-testid', 'conversation-row-sidebar');
    row.setAttribute('href', '/c/conv-42');
    const spinner = doc.createElement('span');
    spinner.setAttribute('class', 'animate-spin');
    row.appendChild(spinner);
    doc.body.appendChild(row);
    assert.equal(sidebarRowMod.extractSidebarConversationId(row), 'conv-42');

    const tracker = sidebarRowMod.createSidebarRowTracker();
    const t0 = 1_700_000_000_000;
    const state = {
      sidebarStates: { 'conv-42': { state: 'running', updatedAt: t0 } },
    };
    assert.equal(sidebarRowMod.resolveSidebarRowState(row, 'conv-42', state, tracker, t0), 'running');

    // Host removes spinner when user clicks Cancel/Stop; beam must stop immediately even while daemon snapshot is stale
    spinner.remove();
    assert.equal(sidebarRowMod.resolveSidebarRowState(row, 'conv-42', state, tracker, t0 + 100), 'idle');

    // Later genuinely new daemon run resumes running state
    const newerState = { sidebarStates: { 'conv-42': { state: 'running', updatedAt: t0 + 1000 } } };
    assert.equal(sidebarRowMod.resolveSidebarRowState(row, 'conv-42', newerState, tracker, t0 + 1100), 'running');

    // SidebarBeamController strips attributes on reconcile(empty) and pruneDisconnected() and preserves sweep animation
    const beam = new sidebarBeamMod.SidebarBeamController(doc);
    beam.mount({ style: 'sweep', palette: 'accent', speedPct: 100, quotaTone: 'ok' });
    const cssText = doc.getElementById('oasis-sidebar-beam-style')?.textContent || '';
    assert.match(cssText, /html\[data-oasis-sb-style="pulse-inner"\]\[data-oasis-sb-palette="accent"\]/);
    assert.doesNotMatch(cssText, /html\[data-oasis-sb-palette="accent"\] \[data-oasis-sb-running="true"\] \.oasis-sb-slide/);

    const active = new Map([[row, 'running']]);
    beam.reconcile(active);
    assert.equal(row.getAttribute('data-oasis-sb-running'), 'true');
    assert.equal(row.getAttribute('data-oasis-sb-state'), 'running');
    beam.reconcile(new Map());
    assert.equal(row.getAttribute('data-oasis-sb-running'), null);

    beam.reconcile(active);
    row.remove();
    beam.pruneDisconnected();
    assert.equal(row.getAttribute('data-oasis-sb-running'), null);
    beam.dispose();
  });

  it('force-closes modals on unregister and allows safe Allow once alongside sibling permanent button', () => {
    const { doc, win, MiniEl } = createMiniDom();
    const prevHtmlEl = globalThis.HTMLElement;
    globalThis.HTMLElement = MiniEl;
    try {
      const mgr = new floatingMod.FloatingLayerManager(doc, win);
      const unreg = mgr.register({ id: 'editModal', isModal: true, canClose: () => false, onClose: () => {} });
      mgr.open('editModal');
      assert.equal(mgr.hasOpenModal(), true);
      mgr.close('editModal');
      assert.equal(mgr.hasOpenModal(), true, 'normal close respects canClose() === false');
      unreg();
      assert.equal(mgr.hasOpenModal(), false, 'unregister force-closes modal even when canClose() === false');
      mgr.dispose();

      const card = doc.createElement('div');
      card.setAttribute('data-testid', 'interaction-takeover-card');
      const promptP = doc.createElement('p'); promptP.textContent = 'Permission required to run tool command ls';
      const permBtn = doc.createElement('button'); permBtn.textContent = 'Always allow globally';
      const onceBtn = doc.createElement('button'); onceBtn.textContent = 'Allow once';
      card.appendChild(promptP); card.appendChild(permBtn); card.appendChild(onceBtn);
      doc.body.appendChild(card);
      let clickedOnce = false;
      onceBtn.addEventListener('click', () => { clickedOnce = true; });
      const guard = new autoAllowMod.AutoAllowGuard(doc, { enabled: true, scope: 'once', turboOnly: false });
      const res = guard.scan();
      assert.equal(res?.action, 'approved');
      assert.equal(res?.buttonLabel, 'Allow once');
      assert.equal(clickedOnce, true);

      const permOnly = doc.createElement('div');
      permOnly.setAttribute('data-testid', 'interaction-takeover-card');
      const p2 = doc.createElement('p'); p2.textContent = 'Permission required to run tool';
      const b2 = doc.createElement('button'); b2.textContent = 'Always allow globally';
      permOnly.appendChild(p2); permOnly.appendChild(b2);
      doc.body.appendChild(permOnly);
      const blocked = guard.scan();
      assert.equal(blocked?.action, 'skipped');
    } finally {
      globalThis.HTMLElement = prevHtmlEl;
    }
  });

  it('ignores Oasis computed styles in auto polarity and filters Oasis Studio/local-html from CDP targets', () => {
    const { doc, win } = createMiniDom();
    doc.documentElement.setAttribute('data-oasis-theme', 'nordic-sage');
    win.getComputedStyle = () => ({ backgroundColor: 'rgb(10, 12, 16)', getPropertyValue: () => '#0a0c10', colorScheme: 'dark' });
    win.matchMedia = () => ({ matches: false });
    assert.equal(polarityMod.detectNativeHostIsDark(doc, win), false);

    assert.equal(cdpTypesMod.classifyTarget({
      id: 's1', type: 'page', title: 'Oasis', url: 'http://127.0.0.1:41234/', webSocketDebuggerUrl: 'ws://127.0.0.1/1',
    }), null);
    assert.equal(cdpTypesMod.classifyTarget({
      id: 'h1', type: 'page', title: 'Preview', url: 'http://127.0.0.1:41234/local-html/abcd/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1/2',
    }), null);
    assert.equal(cdpTypesMod.classifyTarget({
      id: 'hub1', type: 'page', title: 'Workspace', url: 'http://127.0.0.1:42000/', webSocketDebuggerUrl: 'ws://127.0.0.1/3',
    })?.kind, 'hub');
    assert.equal(cdpTypesMod.classifyTarget({
      id: 'hub2', type: 'page', title: 'Oasis', url: 'http://127.0.0.1:42000/oasis', webSocketDebuggerUrl: 'ws://127.0.0.1/4',
    })?.kind, 'hub');
    assert.equal(cdpTypesMod.classifyTarget({
      id: 'wb1', type: 'page', title: 'build.mjs — agy-oasis', url: 'vscode-file://vscode-app/Applications/Antigravity.app/Contents/Resources/app/out/vs/code/electron-browser/workbench/workbench.html', webSocketDebuggerUrl: 'ws://127.0.0.1/5',
    })?.kind, 'swarm');
  });

  it('fails closed on empty local-html roots, parses self-closing XLSX cells, and supports nested OasisDb SAVEPOINTs', async (t) => {
    const dir = makeTempDir('oasis-v1-hardening-');
    t.after(() => rmTempDir(dir));

    const htmlFile = path.join(dir, 'index.html');
    fs.writeFileSync(htmlFile, '<h1>hi</h1>');
    const jail = new localHtmlJailMod.LocalHtmlPreviewJail();
    assert.throws(() => jail.register(htmlFile, { allowedRoots: [] }), /workspace|outside|blocked/i);

    const xlsxPath = path.join(dir, 'sheet.xlsx');
    fs.writeFileSync(xlsxPath, buildTinyZip({
      'xl/workbook.xml': '<workbook><sheets><sheet name="S1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" s="1"/><c r="B1" t="inlineStr"><is><t>hello</t></is></c></row></sheetData></worksheet>',
    }));
    const parsed = officeMod.previewSpreadsheetFile(xlsxPath, { allowedWorkspaceRoots: [dir] });
    assert.deepEqual(parsed.rows[0], ['', 'hello']);

    const db = new store.OasisDb({ dbPath: path.join(dir, 'oasis.db') });
    t.after(() => db.close());
    db.transaction(() => {
      db.insertHookEvent({ tsMs: Date.now() - 40 * 86_400_000, eventName: 'PreToolUse', source: 'app', conversationId: 'old-c' });
      db.transaction(() => {
        db.insertHookEvent({ tsMs: Date.now(), eventName: 'PostToolUse', source: 'app', conversationId: 'new-c' });
      });
    });
    db.pruneRetention(1);
    const remaining = db.listHookEvents(10);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].conversationId, 'new-c');
  });

  it('protects SSH master key on locked read, cleans remote bootstrap, resolves custom API backends, and formats tool calls', async (t) => {
    const dir = makeTempDir('oasis-ssh-vault-');
    t.after(() => rmTempDir(dir));

    let writeCount = 0;
    const lockedBacking = {
      capability: () => ({ adapter: 'memory', supported: true, available: true }),
      read: async () => null,
      write: async () => { writeCount += 1; return { ok: true, unavailable: false, hash: 'h' }; },
      remove: async () => false,
      inspect: async () => ({ exists: false, hash: '', email: '', refreshHash: '' }),
    };
    const vault = new sshVaultMod.SshRemoteEnvelopeVault(dir, lockedBacking);
    fs.writeFileSync(path.join(dir, 'dummy.enc'), Buffer.alloc(48, 1));
    assert.equal(await vault.read('dummy'), null);
    assert.equal(writeCount, 0, 'read() must never rotate/overwrite master key when backing vault returns null');

    const sh = sshDiscoveryMod.buildRemoteBootstrapShell('AAAA');
    assert.match(sh, /mktemp -d/);
    assert.match(sh, /ssh-remote-worker\.mjs/);
    assert.doesNotMatch(sh, /\bexec\s+"\$NODE_BIN"/);

    assert.equal(protocol.RpcSchemaMap['external.workerRun'].params.safeParse({ backend: 'api-my-llm', prompt: 'hi' }).success, true);
    assert.equal(protocol.RpcSchemaMap['external.workerRun'].params.safeParse({ backend: 'api:my-llm', prompt: 'hi' }).success, true);
    assert.equal(protocol.HostAppearanceSchema.safeParse({ isDark: true, lang: 'en-US' }).success, true);
    assert.equal(protocol.HostAppearanceSchema.safeParse({ isDark: true, lang: 'xx-INVALID' }).success, false);

    const fakeBackend = { id: 'api-openrouter', kind: 'custom-api', displayName: 'OR', probe: async () => ({ available: true }), run: async () => ({ ok: true, text: 'ok', durationMs: 1 }) };
    const orch = new orchestratorMod.ExternalWorkerOrchestrator({
      backends: new Map([['codex', { ...fakeBackend, id: 'codex', kind: 'codex-cli' }], ['api-openrouter', fakeBackend]]),
      store: new wakeupMod.InMemoryWakeupStore(),
      wakeup: new wakeupMod.WakeupCoordinator(),
    });
    assert.equal(orch.resolveBackend('api-openrouter').backend?.id, 'api-openrouter');
    assert.equal(orch.resolveBackend('api:openrouter').backend?.id, 'api-openrouter');
    assert.equal(orch.resolveBackend('nonexistent-backend').backend, null);

    const msgs = [
      { role: 'user', content: 'check' },
      { role: 'assistant', content: '', toolCalls: [{ id: 'tc1', name: 'read_file', arguments: '{"path":"a.txt"}' }] },
      { role: 'tool', toolCallId: 'tc1', content: 'file-data' },
    ];
    const anth = llmProtoMod.buildLlmRequest({ id: 'a', protocol: 'anthropic', model: 'claude', apiKey: 'k' }, { messages: msgs });
    assert.equal(anth.body.messages[1].content[0].type, 'tool_use');
    assert.equal(anth.body.messages[2].content[0].type, 'tool_result');

    const gem = llmProtoMod.buildLlmRequest({ id: 'g', protocol: 'gemini', model: 'gemini', apiKey: 'k' }, { messages: msgs });
    assert.equal(gem.body.contents[1].parts[0].functionCall.name, 'read_file');
    assert.equal(gem.body.contents[2].parts[0].functionResponse.name, 'read_file');

    const resp = llmProtoMod.buildLlmRequest({ id: 'r', protocol: 'openai-responses', model: 'gpt', apiKey: 'k' }, { messages: msgs });
    assert.equal(resp.body.input[1].type, 'function_call');
    assert.equal(resp.body.input[2].type, 'function_call_output');

    // compactAgentMessages must not orphan role:tool from its preceding assistant toolCalls
    const longMsgs = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'u1' },
      { role: 'user', content: 'x'.repeat(300) },
      { role: 'assistant', content: 'call', toolCalls: [{ id: 't1', name: 'ls', arguments: '{}' }] },
      { role: 'tool', toolCallId: 't1', content: 'out1' },
      { role: 'assistant', content: 'done1' },
      { role: 'user', content: 'u2' },
    ];
    const compacted = customApiMod.compactAgentMessages(longMsgs, 100);
    const firstToolIdx = compacted.findIndex((m) => m.role === 'tool');
    assert.ok(firstToolIdx > 0 && compacted[firstToolIdx - 1].role === 'assistant' && compacted[firstToolIdx - 1].toolCalls?.length);
  });
});
