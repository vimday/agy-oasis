import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { browserCatalogs, packValues } from '../scripts/browser-catalogs.mjs';
import { loadWorkspaceModule as load, ROOT } from './_helpers.mjs';

const [host, entry, protocol, studio, i18n] = await Promise.all([
  load('stage-ui'), load('stage-ui', 'entry'), load('protocol'), load('studio-ui', 'api-client'), load('i18n'),
]);

test('first paint and first use agree on Studio and preserve explicit sound choices', () => {
  const config = protocol.createDefaultOasisConfig();
  const preview = studio.createDefaultSnapshot();
  for (const current of [config, entry.createMinimalDefaultConfig(), preview]) {
    assert.equal(current.scene, 'studio');
    assert.equal(current.muted ?? current.sensory.muted, true);
    assert.equal(current.sensory.pianoMode, 'band');
    assert.equal(current.sensory.pianoMelodyTrack, 'clair-de-lune');
  }
  assert.equal(protocol.createDefaultOasisConfig('stage').sensory.muted, false);
  assert.equal(protocol.createDefaultOasisConfig('zen').sensory.muted, true);
  config.sensory.muted = false;
  assert.equal(protocol.OasisConfigSchema.parse(config).sensory.muted, false);
});

test('palette presets match their track, preserve mute and only highlight exact combinations', () => {
  const config = protocol.createDefaultOasisConfig();
  const ctx = {
    getState: () => ({ config }), t: k => k, doc: { documentElement: { lang: 'en' } },
    patchConfig: patch => Object.assign(config.sensory, patch.sensory),
  };
  const item = id => host.buildCommandPaletteItems(ctx, []).find(command => command.id === 'vibe:' + id);
  for (const [mode, track] of [['melodyhop', 'nocturne'], ['cyberrun', 'nocturne'], ['spacewalk', 'antigravity']]) {
    item(mode).run();
    assert.equal(config.sensory.muted, true);
    assert.equal(config.sensory.pianoMode, mode);
    assert.equal(config.sensory.pianoMelodyTrack, track);
    assert.equal(item(mode).active, true);
    config.sensory.pianoMelodyTrack = 'clair-de-lune';
    assert.equal(item(mode).active, false);
  }
});

test('translation packing checks exact keys and preserves English key order', () => {
  const reference = { a: 'A', b: 'B' };
  assert.deepEqual(packValues(reference, { b: '二', a: '一' }, 'zh-CN'), ['一', '二']);
  for (const bad of [{ a: 'a' }, { a: 'a', x: 'x' }, { a: 1, b: 'b' }, { ...reference, c: 'extra' }]) {
    assert.throws(() => packValues(reference, bad, 'de'), /keys do not match English for de/);
  }
});

test('minified host and Studio translations agree with every source locale', async () => {
  const bundle = await build({
    stdin: {
      resolveDir: ROOT,
      contents: [
        "export { MESSAGE_CATALOGS as all } from './packages/i18n/src/catalogs/index.ts';",
        "export { createStudioI18n } from './packages/i18n/src/studio.ts';",
      ].join('\n'),
    },
    bundle: true, write: false, format: 'esm', platform: 'browser', minify: true,
    plugins: [await browserCatalogs()],
  });
  const compiled = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  assert.deepEqual(Object.keys(compiled.all).sort(), [...i18n.SUPPORTED_LOCALES].sort());
  for (const locale of i18n.SUPPORTED_LOCALES) {
    const source = i18n.getMessageCatalog(locale);
    const translated = compiled.createStudioI18n(locale);
    assert.deepEqual(compiled.all[locale].host, source.host, locale);
    assert.deepEqual(compiled.all[locale].oasis, source.oasis, locale);
    assert.deepEqual(compiled.all[locale].patterns, source.patterns, locale);
    for (const [key, expected] of Object.entries(source.oasis)) {
      assert.equal(translated.tOasis(key), expected, locale + ' ' + key);
    }
  }
});
