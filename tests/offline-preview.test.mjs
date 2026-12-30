import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { loadWorkspaceModule, ROOT } from './_helpers.mjs';
import { TestElement } from './_studio-dom.mjs';

const html = execFileSync(process.execPath, ['scripts/preview-studio.mjs', '--stdout'], {
  cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
});
// Keep the original ceiling for the UI and portraits. Budget embedded
// motion separately and verify the offline demo carries exactly one copy.
test('the portable offline demo includes walks and wake sequences within its original budget', () => {
  let clips = 0;
  for (const key of ['pup/walk', 'rocky/walk', 'joi/walk', 'pup/wake', 'golden/wake']) {
    const bytes = readFileSync(join(ROOT, 'plugin/assets/pet', key + '.webp'));
    const uri = 'data:image/webp;base64,' + bytes.toString('base64');
    const first = html.indexOf(uri);
    assert.ok(first >= 0 && html.indexOf(uri, first + uri.length) === -1, key + ' must appear once');
    clips += uri.length;
  }
  const total = Buffer.byteLength(html);
  assert.ok(total - clips <= 5.5 * 1024 * 1024, 'UI and portrait budget exceeded');
  assert.ok(clips <= 3.75 * 1024 * 1024, 'embedded movement budget exceeded');
  assert.ok(total < 8 * 1024 * 1024, 'offline demo must fit the 8 MiB preview transport');
});

test('the local full-motion preview embeds each optional greeting and AI walk once, outside the portable preview', () => {
  const optional = [
    ...['claude', 'gemini', 'chatgpt', 'grok'].flatMap(id => [[id, 'walk'], [id, 'greet']]),
    ...['rain', 'noir', 'sync'].map(pose => ['joi', 'greet_' + pose]),
  ].flatMap(([id, name]) => {
    const file = join(ROOT, 'plugin/assets/pet', id, name + '.webp');
    if (!existsSync(file)) return [];
    const bytes = readFileSync(file);
    assert.ok(bytes.length <= 1536 * 1024, id + '/' + name);
    return [{ id, name, uri: 'data:image/webp;base64,' + bytes.toString('base64') }];
  });
  const motionBytes = optional.reduce((sum, asset) => sum + asset.uri.length, 0);
  const full = execFileSync(process.execPath, ['scripts/preview-studio.mjs', '--full-motion', '--stdout'], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 24 * 1024 * 1024 + motionBytes,
  });
  for (const { id, name, uri } of optional) {
    assert.ok(!html.includes(uri), id + '/' + name);
    assert.ok(full.includes('"' + name + '":"' + uri + '"'), id + '/' + name);
    assert.equal(full.indexOf(uri), full.lastIndexOf(uri), id + '/' + name);
  }
  assert.ok(full.includes("connect-src 'none'"));
  assert.ok(!html.includes('"greet":"data:') && !html.includes('"greet_chibi":"data:'));
  for (const id of ['pup', 'golden', 'whale', 'rocky', 'joi', 'tars']) {
    for (const name of ['greet', 'greet_chibi']) {
      const path = join(ROOT, 'plugin/assets/pet', id, name + '.webp');
      if (!existsSync(path)) continue;
      const uri = 'data:image/webp;base64,' + readFileSync(path).toString('base64');
      assert.ok(!html.includes(uri), id + '/' + name + ' must stay outside the portable preview');
      assert.ok(full.includes('"' + name + '":"' + uri + '"'), id + '/' + name);
      assert.equal(full.indexOf(uri), full.lastIndexOf(uri), id + '/' + name + ' must appear once');
    }
  }
});

function demo(t, language) {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>Oasis · Interactive Preview<\/title>/);
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /<script[^>]+src=/);
  const events = new Map();
  const root = new TestElement('div');
  class Element extends TestElement {
    attachShadow() { return this.shadowRoot = new Element('shadow'); }
    querySelector() { return this.by('aria-pressed', 'true'); }
    focus() { document.activeElement = this; }
    getBoundingClientRect() { return { left: 120, right: 240, top: 8, bottom: 40, width: 120, height: 32 }; }
  }
  const document = {
    documentElement: new Element('html'), body: new Element('body'),
    getElementById: (key) => key === 'preview' ? root : null,
    createElement: (tag) => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
    createTextNode: (text) => new Element('#text', String(text)),
    addEventListener: (type, fn) => events.set(type, fn),
    removeEventListener: (type, fn) => { if (events.get(type) === fn) events.delete(type); },
  };
  const timers = new Set();
  const timeouts = new Set();
  t.after(() => { timers.forEach(clearInterval); timeouts.forEach(clearTimeout); });
  const bundle = new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
  bundle.runInNewContext({
    document, window: { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {} },
    navigator: language ? { language } : undefined,
    queueMicrotask, clearTimeout, TextEncoder, TextDecoder, URL, structuredClone,
    setTimeout(fn, delay) { const id = setTimeout(fn, delay); timeouts.add(id); return id; },
    setInterval(fn, delay) { const id = setInterval(fn, delay); timers.add(id); return id; },
    clearInterval(id) { timers.delete(id); clearInterval(id); },
    fetch() { assert.fail('The demo must not need a connection'); },
  });
  const choose = async (label, value) => {
    const input = root.by('aria-label', label);
    input.value = value;
    await input.fire('change');
  };
  const trigger = () => root.by('class', 'preview-quick');
  const popup = () => root.by('class', 'preview-quick-host')?.shadowRoot;
  const show = async () => { await trigger().fire('click'); assert.ok(popup().by('role', 'dialog')); };
  return { root, document, timers, show, events, choose, trigger, popup };
}

test('the offline bundle shares state across the quick panel, Oasis and the simulated host', async (t) => {
  const { root, document, timers, show, events, choose, trigger, popup } = demo(t);
  assert.equal(document.documentElement.lang, 'en');
  assert.match(document.title, /Interactive Preview/);
  for (const width of ['280px', '360px', '800px', '100%']) {
    await choose('Width', width);
    assert.equal(root.by('class', 'preview-frame').style.width, width);
    assert.ok(root.by('data-layout', ['280px', '360px'].includes(width) ? 'sidecar' : 'full'));
  }
  await root.by('data-filter', 'attention').fire('click');
  assert.equal(root.all((node) => node.getAttribute('class') === 'oasis-session-summary').length, 1);
  assert.ok(!root.by('class', 'oasis-nav-pending'));
  await root.by('data-page', 'stats').fire('click');
  assert.equal(root.by('class', 'oasis-nav-pending').textContent, '1');
  assert.match(root.by('data-page', 'live').getAttribute('aria-label'), /1$/);
  assert.equal(root.by('class', 'oasis-heatmap').childNodes.length, 35);
  await root.by('class', 'oasis-postcard').firstChild.fire('click');
  await root.by('data-tone', 'night').fire('click');
  assert.equal(root.by('class', 'oasis-print-art').firstChild.getAttribute('viewBox'), '0 0 600 315');
  await root.by('data-page', 'live').fire('click');
  await show();
  assert.equal(document.activeElement, popup().by('data-scene', 'studio'));
  assert.equal(popup().all((el) => el.getAttribute('data-scene')).length, 3);
  assert.equal(popup().by('data-scene', 'studio').getAttribute('aria-pressed'), 'true');
  const effect = popup().by('data-quick', 'visualizer');
  assert.equal(effect.value, 'band');
  effect.value = 'duel';
  await effect.fire('change');
  assert.equal(popup().by('data-quick', 'visualizer').value, 'duel');
  assert.ok(popup().by('class', 'oasis-custom-mark'));
  await popup().by('data-open-page', 'stage').fire('click');
  await root.by('data-reset-mode', 'studio').fire('click');
  await show();
  assert.equal(popup().by('data-quick', 'visualizer').value, 'band');
  assert.equal(popup().by('class', 'oasis-custom-mark'), undefined);
  await popup().by('class', 'oasis-btn oasis-refresh').fire('click');
  await popup().by('data-scene', 'stage').fire('click');
  const track = popup().by('data-quick', 'track');
  assert.equal(track.value, 'clair-de-lune');
  track.value = 'keymap';
  await track.fire('change');
  assert.equal(popup().by('data-quick', 'track').value, 'keymap');
  await popup().by('class', 'oasis-btn oasis-pop-sound').fire('click');
  await popup().by('data-open-page', 'stage').fire('click');
  assert.equal(root.by('data-scene', 'stage').getAttribute('aria-pressed'), 'true');
  await root.by('data-scene', 'studio').fire('click');
  await show();
  assert.equal(popup().by('data-scene', 'studio').getAttribute('aria-pressed'), 'true');
  events.get('keydown')({ key: 'Escape', preventDefault() {} });
  await new Promise(setImmediate);
  assert.equal(popup(), undefined);
  assert.equal(document.activeElement, trigger());
  await choose('Data', 'paused');
  await show();
  assert.equal(popup().by('class', 'oasis-btn oasis-refresh'), undefined);
  events.get('pointerdown')({ composedPath: () => [root] });
  await new Promise(setImmediate);
  assert.equal(popup(), undefined);
  await choose('Data', 'empty');
  await choose('Preview language', 'zh-CN');
  await show();
  await popup().by('data-open-page', 'atelier').fire('click');
  const apply = root.by('data-section', 'atelier').by('type', 'checkbox');
  await root.by('data-preset', 'latte').fire('click');
  assert.ok(root.by('data-oasis-scheme', 'dark'));
  apply.checked = true;
  await apply.fire('change');
  assert.ok(root.by('data-oasis-scheme', 'light'));
  apply.checked = false;
  await apply.fire('change');
  assert.ok(root.by('data-oasis-scheme', 'dark'));
  assert.equal(timers.size, 0);
  assert.equal(root.by('class', 'oasis-shell').getAttribute('lang'), 'zh-CN');
  await choose('界面语言', 'auto');
  assert.equal(root.by('class', 'oasis-shell').getAttribute('lang'), 'en');
});

test('all offline preview locales stay in sync with settings and quick controls across sample, width and mode changes', async (t) => {
  const { SUPPORTED_LOCALES, LANGUAGE_LABELS, createOasisI18n } = await loadWorkspaceModule('i18n');
  const { root, document, choose, trigger } = demo(t, 'pt-PT');
  const toolbar = root.by('class', 'preview-controls');
  const language = toolbar.by('aria-label', 'Preview language');
  assert.equal(language.value, 'en');
  assert.equal(language.firstChild.value, 'auto');
  assert.deepEqual(language.childNodes.slice(1).map((option) => [option.value, option.textContent]),
    SUPPORTED_LOCALES.map((id) => [id, LANGUAGE_LABELS[id]]));
  await root.by('data-page', 'general').fire('click');
  const preferences = () => root.by('data-section', 'general').by('class', 'oasis-card oasis-preferences');
  const settings = () => preferences().by('class', 'oasis-select');
  const verify = (id, locale = id) => {
    assert.equal(language.value, id);
    assert.equal(settings().value, id);
    assert.equal(document.documentElement.lang, locale);
    assert.equal(root.by('class', 'oasis-shell').getAttribute('lang'), locale);
    const i18n = createOasisI18n(locale);
    assert.equal(settings().getAttribute('aria-label'), i18n.t('oasis.settings.language'));
    assert.equal(trigger().textContent, locale === 'zh-CN' ? '快捷面板' : i18n.t('oasis.stage.quickControls'));
  };
  for (const id of SUPPORTED_LOCALES) {
    language.value = id;
    await language.fire('change');
    verify(id);
  }
  settings().value = 'ja';
  await settings().fire('change');
  verify('ja');
  assert.match(document.title, /Interactive Preview/);
  await choose('Width', '280px');
  await choose('Theme', 'light');
  await choose('Data', 'paused');
  verify('ja');
  settings().value = 'auto';
  await settings().fire('change');
  verify('auto', 'pt-BR');
  await choose('Data', 'sample');
  await choose('Width', '100%');
  verify('auto', 'pt-BR');
});

test('browser locale auto-detects Simplified/Traditional Chinese and defaults non-Chinese languages to English', async (t) => {
  const cn = demo(t, 'zh-CN');
  assert.equal(cn.root.by('class', 'oasis-shell').getAttribute('lang'), 'zh-CN');
  const tw = demo(t, 'zh-TW');
  assert.equal(tw.root.by('class', 'oasis-shell').getAttribute('lang'), 'zh-TW');
  const hk = demo(t, 'zh-HK');
  assert.equal(hk.root.by('class', 'oasis-shell').getAttribute('lang'), 'zh-TW');
  const it = demo(t, 'it-IT');
  assert.equal(it.root.by('class', 'oasis-shell').getAttribute('lang'), 'en');
  await it.choose('Preview language', 'auto');
  assert.equal(it.root.by('class', 'oasis-shell').getAttribute('lang'), 'en');
});
