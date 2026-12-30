import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const ROOT = process.cwd();
const STAGE_BUNDLE = path.join(ROOT, 'dist/plugin/dist/stage-ui.js');
const STUDIO_BUNDLE = path.join(ROOT, 'dist/plugin/dist/studio-ui.js');

const [protocol, stageInjector] = await Promise.all([
  loadWorkspaceModule('protocol'),
  loadWorkspaceModule('daemon', 'stage-injector'),
]);

function createVmDom() {
  const styles = [];
  class FakeEl {
    constructor(tag) {
      this.nodeType = 1;
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.style = { setProperty() {}, removeProperty() {} };
      this.children = [];
      this.childNodes = [];
      this.parentNode = null;
      this.parentElement = null;
      this.isConnected = false;
      this._text = '';
      this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
    }
    get id() { return this.attrs.get('id') || ''; }
    set id(v) { this.attrs.set('id', String(v)); }
    get textContent() { return this._text; }
    set textContent(v) { this._text = String(v ?? ''); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    hasAttribute(k) { return this.attrs.has(k); }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    removeAttribute(k) { this.attrs.delete(k); }
    appendChild(child) {
      child.parentNode = this;
      child.parentElement = this;
      child.isConnected = true;
      this.children.push(child);
      this.childNodes.push(child);
      if (child.tagName === 'STYLE') styles.push(child);
      return child;
    }
    insertBefore(child, _ref) { return this.appendChild(child); }
    removeChild(child) {
      this.children = this.children.filter((c) => c !== child);
      this.childNodes = this.childNodes.filter((c) => c !== child);
      child.parentNode = null;
      child.parentElement = null;
      child.isConnected = false;
      return child;
    }
    remove() { this.parentNode?.removeChild?.(this); }
    attachShadow() { const sr = new FakeEl('shadow-root'); sr.host = this; return sr; }
    addEventListener() {}
    removeEventListener() {}
    contains(n) { for (let c = n; c; c = c.parentElement) if (c === this) return true; return false; }
    matches() { return false; }
    closest() { return null; }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    getBoundingClientRect() { return { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 }; }
  }

  const html = new FakeEl('html');
  html.isConnected = true;
  const head = new FakeEl('head');
  const body = new FakeEl('body');
  html.appendChild(head);
  html.appendChild(body);
  const doc = {
    documentElement: html,
    head,
    body,
    visibilityState: 'visible',
    readyState: 'complete',
    activeElement: body,
    createElement: (tag) => new FakeEl(tag),
    createElementNS: (_ns, tag) => new FakeEl(tag),
    createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }),
    getElementById: (id) => styles.find((s) => s.id === id) ?? null,
    querySelector: (sel) => {
      const m = /#([a-z0-9_-]+)/i.exec(sel);
      return m ? (styles.find((s) => s.id === m[1]) ?? null) : null;
    },
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
    hasFocus: () => true,
  };
  return { doc, html, styles };
}

describe('Production Built-Bundle VM Smoke (dist/plugin/dist/stage-ui.js & studio-ui.js)', () => {
  it('mounts compiled stage-ui.js with full host theme + typography options without throwing or undefined selectors', () => {
    assert.ok(fs.existsSync(STAGE_BUNDLE), 'dist/plugin/dist/stage-ui.js must be built');
    const stageCode = fs.readFileSync(STAGE_BUNDLE, 'utf8');
    const cfg = protocol.OasisConfigSchema.parse({
      scene: 'studio',
      theme: {
        preset: 'prism',
        mode: 'dark',
        applyToHost: true,
        applyTypographyToHost: true,
        params: {
          surfaceStyle: 'flat',
          flatBorderless: true,
          proseAccent: 'balanced',
          surfaceGrain: true,
          editorialHeadings: true,
          italicComments: true,
          fontThicken: true,
          monoFontFamily: 'FiraCode Nerd Font Mono',
          italicFontFamily: 'Maple Mono NF CN',
        },
      },
      desktopPet: { enabled: true, character: 'claude' },
    });

    const source = stageInjector.buildStageInjectionSource(stageCode, { config: cfg });
    const { doc, html, styles } = createVmDom();
    const rpcCalls = [];
    const sandbox = {
      console,
      URL,
      URLSearchParams,
      TextEncoder,
      TextDecoder,
      Uint8Array,
      Int8Array,
      Float32Array,
      Map,
      Set,
      WeakMap,
      WeakSet,
      Promise,
      Date,
      Math,
      JSON,
      RegExp,
      Error,
      setTimeout: () => 1,
      clearTimeout() {},
      setInterval: () => 1,
      clearInterval() {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame() {},
      performance: { now: () => 0 },
      navigator: { userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', language: 'zh-CN' },
      location: { href: 'http://localhost/', protocol: 'http:', origin: 'http://localhost', pathname: '/' },
      matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
      getComputedStyle: () => ({ getPropertyValue: () => '', backgroundColor: 'rgb(18, 21, 25)', color: 'rgb(235, 240, 247)' }),
      addEventListener() {},
      removeEventListener() {},
      document: doc,
      innerWidth: 1440,
      innerHeight: 900,
      devicePixelRatio: 2,
      __agyOasisHost: (raw) => { rpcCalls.push(JSON.parse(raw)); },
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;

    const returnedErr = vm.runInNewContext(source, sandbox, { filename: 'dist/plugin/dist/stage-ui.js' });
    assert.equal(returnedErr, null, `stage-ui mount returned error: ${returnedErr}`);
    assert.equal(sandbox.__OasisStageError, undefined, `stage-ui set __OasisStageError: ${sandbox.__OasisStageError}`);
    assert.equal(typeof sandbox.AgyOasisStage?.mountOasisStage, 'function', 'AgyOasisStage.mountOasisStage exported');
    assert.ok(sandbox.__OasisStage, '__OasisStage handle registered');
    assert.equal(html.getAttribute('data-oasis-theme'), 'prism', 'host theme mounted on documentElement');

    const allCss = styles.map((s) => s.textContent).join('\n');
    assert.ok(allCss.includes('[data-oasis-cursive="1"] :is(span,strong,b,em,i)'), 'compiled stage-ui CSS includes THOUGHT_CURSIVE_INNER_SEL');
    assert.ok(!allCss.includes('undefined{'), 'compiled stage-ui CSS has zero undefined selectors');
    assert.equal(rpcCalls.some((c) => c.method === 'stage.emit' && c.params?.event === 'stageMountError'), false, 'zero stageMountError emitted');

    try { sandbox.__OasisStage?.teardownAll?.(); } catch {}
  });

  it('surfaces stageMountError via return value and RPC when mountOasisStage throws', () => {
    const brokenBundle = 'var AgyOasisStage = { mountOasisStage() { throw new ReferenceError("BOOM_MISSING_CONST"); } };';
    const cfg = protocol.OasisConfigSchema.parse({});
    const source = stageInjector.buildStageInjectionSource(brokenBundle, { config: cfg });
    const rpcCalls = [];
    const sandbox = {
      console,
      Map,
      Promise,
      JSON,
      Error,
      setTimeout: () => 1,
      clearTimeout() {},
      __agyOasisHost: (raw) => { rpcCalls.push(JSON.parse(raw)); },
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    const returnedErr = vm.runInNewContext(source, sandbox);
    assert.match(String(returnedErr), /BOOM_MISSING_CONST/, 'mount error returned synchronously for CDP_INJECT_EXCEPTION');
    assert.match(String(sandbox.__OasisStageError), /BOOM_MISSING_CONST/, '__OasisStageError populated');
    assert.equal(
      rpcCalls.some((c) => c.method === 'stage.emit' && c.params?.event === 'stageMountError' && /BOOM_MISSING_CONST/.test(c.params?.payload?.error || '')),
      true,
      'stageMountError emitted over RPC for daemon diagnostics',
    );
  });

  it('evaluates compiled studio-ui.js cleanly and exports OasisStudio.renderEmbeddedStudio', async () => {
    assert.ok(fs.existsSync(STUDIO_BUNDLE), 'dist/plugin/dist/studio-ui.js must be built');
    const studioCode = fs.readFileSync(STUDIO_BUNDLE, 'utf8');
    const { doc } = createVmDom();
    const sandbox = {
      console, URL, URLSearchParams, TextEncoder, TextDecoder, Uint8Array, Int8Array, Float32Array,
      Map, Set, WeakMap, WeakSet, Promise, Date, Math, JSON, RegExp, Error,
      setTimeout: () => 1, clearTimeout() {}, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
      performance: { now: () => 0 },
      navigator: { userAgent: 'Mozilla/5.0', language: 'en' },
      location: { href: 'http://localhost/', protocol: 'http:', origin: 'http://localhost', pathname: '/' },
      matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
      addEventListener() {}, removeEventListener() {},
      document: doc,
      __OASIS_EMBEDDED__: true,
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.globalThis = sandbox;

    const ok = vm.runInNewContext(
      `(() => { ${studioCode}\nconst api = typeof OasisStudio !== 'undefined' ? OasisStudio : globalThis.OasisStudio; if (api) globalThis.OasisStudio = api; return typeof globalThis.OasisStudio?.renderEmbeddedStudio === 'function'; })()`,
      sandbox,
      { filename: 'dist/plugin/dist/studio-ui.js' },
    );
    assert.equal(ok, true, 'studio-ui.js exposes OasisStudio.renderEmbeddedStudio');
    assert.equal(studioCode.includes('data-oasis-flat-shell'), false, 'studio-ui.js tree-shakes host-only flat shell CSS');
    assert.equal(studioCode.includes('oasis-matrix-row'), true, 'studio-ui.js includes Exact Backend Model ID matrix');
    await new Promise((r) => setImmediate(r));
  });
});
