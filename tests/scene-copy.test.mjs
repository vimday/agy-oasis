import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const { createOasisI18n, getMessageCatalog, SUPPORTED_LOCALES } = await loadWorkspaceModule('i18n');
const { ScenePresetSchema, createDefaultOasisConfig } = await loadWorkspaceModule('protocol');

test('all locales separate the Oasis workspace, mode settings and three preset names', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const labels = getMessageCatalog(locale).oasis;
    const names = ScenePresetSchema.options.map((id) => labels['oasis.scene.' + id]);
    assert.deepEqual(names, ['Zen', 'Studio', 'Stage'], locale);
    assert.equal(labels['oasis.nav.studio'], 'Oasis', locale);
    assert.ok(!names.includes(labels['oasis.tab.stage']), locale);
    assert.doesNotMatch(labels['oasis.stage.openStudio'], /Studio/, locale);
    const roles = ScenePresetSchema.options.map((id) => labels['oasis.mode.' + id]);
    const hints = ScenePresetSchema.options.map((id) => labels['oasis.mode.' + id + 'Hint']);
    assert.equal(new Set([...roles, ...hints, ...names]).size, 9, locale);
    for (const copy of [...roles, ...hints, ...['custom', 'reset', 'details', 'saving'].map((id) => labels['oasis.mode.' + id])]) {
      assert.ok(copy?.trim(), locale);
      assert.doesNotMatch(copy, /oasis\.|\{[^}]*\}/, locale);
    }
  }
});

test('the default modes advertised in Chinese and English match their audio and progress settings', () => {
  const en = createOasisI18n('en');
  const zh = createOasisI18n('zh-CN');
  assert.equal(zh.tOasis('oasis.tab.stage'), '场景');
  assert.equal(zh.tOasis('oasis.stage.openStudio'), '打开绿洲');
  assert.equal(en.tOasis('oasis.tab.stage'), 'Modes');
  assert.equal(en.tOasis('oasis.stage.openStudio'), 'Open Oasis');
  for (const id of ScenePresetSchema.options) {
    const { sensory, telemetry } = createDefaultOasisConfig(id);
    const key = 'oasis.mode.' + id + 'Hint';
    assert.match(zh.tOasis(key), sensory.muted ? /静音/ : /开启.*琴声/);
    assert.match(en.tOasis(key), sensory.muted ? /mute|without sound/i : /piano/i);
    if (id === 'studio') {
      assert.equal(telemetry.hudShowSpeed, true);
      assert.match(zh.tOasis(key), /生成速度/);
      assert.match(en.tOasis(key), /generation speed/);
    }
  }
});

test('locale-specific mode overrides keep precedence without leaking into other locales or windows', () => {
  const i18n = createOasisI18n('zh-TW', {
    entries: { 'oasis.mode.stage': 'Play music' },
    locales: { 'zh-TW': { 'oasis.mode.stage': '演奏樂曲' } },
  });
  assert.equal(i18n.tOasis('oasis.mode.stage'), '演奏樂曲');
  assert.equal(i18n.tOasis('oasis.mode.studio'), '追蹤進度');
  assert.equal(i18n.tOasis('oasis.scene.stage'), 'Stage');
  i18n.setLocale('en');
  assert.equal(i18n.tOasis('oasis.mode.stage'), 'Play music');
  assert.equal(createOasisI18n('en').tOasis('oasis.mode.stage'), 'Play');
  i18n.setCustomOverlay(null);
  i18n.setLocale('zh-TW');
  assert.equal(i18n.tOasis('oasis.mode.stage'), '打字演奏');
});
