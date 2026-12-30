// Run after npm run build with AGY_OASIS_BROWSER_SMOKE=1, optionally setting CHROME_BIN.
// Use the packaged IIFE and actual container queries, never the user's live profile.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { ROOT, loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

function measure(snapshot) {
  const { STUDIO_CSS, renderEmbeddedStudio, unmountEmbeddedStudio } = window.OasisStudio;
  const style = document.createElement('style');
  style.textContent = STUDIO_CSS;
  document.head.append(style);
  const root = document.createElement('div');
  root.style.height = '860px';
  document.body.append(root);
  const errors = [];
  const widths = [280, 320, 360, 480, 730, 1024, 360, 280];
  let samples = 0, rosterSamples = 0;
  for (const language of ['zh-CN', 'en']) for (const isDark of [true, false]) {
    const externalSnapshot = { ...snapshot, language, hostAppearance: { isDark } };
    renderEmbeddedStudio(root, { layoutMode: 'sidecar', initialSection: 'stats', transport: {}, externalSnapshot });
    const shell = root.querySelector('.oasis-shell');
    const fields = [...root.querySelectorAll('.oasis-kpi-bay .oasis-kv-val')];
    if (fields.length !== 5 || !root.querySelector('.oasis-matrix-copy')) throw Error('missing dashboard');
    if (shell.dataset.oasisScheme !== (isDark ? 'dark' : 'light')) throw Error('wrong scheme');
    for (const w of widths) {
      root.style.width = w + 'px';
      const check = (ok, id) => { if (!ok) errors.push([language, isDark, w, id]); };
      for (const el of fields) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const rects = [...range.getClientRects()];
        check(rects.length === 1 && rects[0].width <= el.clientWidth + 1, el.textContent);
        check(parseFloat(getComputedStyle(el).fontSize) >= 12, 'tiny ' + el.textContent);
      }
      const columns = getComputedStyle(root.querySelector('.oasis-kpi-grid')).gridTemplateColumns.split(' ').length;
      check(columns === (root.querySelector('.oasis-main').clientWidth >= 730 ? 5 : 2), 'columns=' + columns);
      for (const el of root.querySelectorAll('.oasis-matrix-row, .oasis-matrix-item, .oasis-kpi-grid, .oasis-request-row, .oasis-main')) {
        check(el.scrollWidth <= el.clientWidth + 1, el.className + ': ' + el.scrollWidth + '/' + el.clientWidth);
      }
      for (const el of root.querySelectorAll('.oasis-matrix-copy')) {
        const id = el.parentElement.querySelector('.oasis-exact-chip').getBoundingClientRect();
        check(el.getBoundingClientRect().left >= id.right, 'ID overlaps copy');
      }
      samples++;
    }
    unmountEmbeddedStudio(root);
    const url = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>';
    const custom = { id: 'fish', characterId: 'custom:fish', name: 'River' + 'Fish'.repeat(10),
      previewUrl: url, atlasUrl: url, cols: 1, rows: 1, frameWidth: 8, frameHeight: 8, states: { idle: { row: 0 } } };
    renderEmbeddedStudio(root, {
      layoutMode: 'sidecar', initialSection: 'stage', transport: { deleteCustomPet: async () => {} },
      externalSnapshot: { ...externalSnapshot, desktopPetCustom: [custom],
        desktopPet: { ...snapshot.desktopPet, character: custom.characterId } },
    });
    const pick = root.querySelector('.oasis-pet-choice[aria-pressed="true"]');
    const remove = root.querySelector('.oasis-pet-custom-del');
    if (!pick?.textContent.includes(custom.name) || !remove || pick.contains(remove)) throw Error('custom pet controls');
    // Draw the first action frame over an already visible idle portrait.
    // A walking crossfade here would double the face for several frames.
    const runway = document.createElement('div');
    runway.className = 'oasis-pet-runway';
    runway.dataset.sheet = 'claude';
    runway.dataset.walking = '0';
    root.querySelector('.oasis-shell').append(runway);
    for (const action of ['greet', 'wake']) {
      const portrait = document.createElement('span');
      portrait.className = 'oasis-pet-composite';
      const clip = document.createElement('span');
      clip.className = 'oasis-pet-' + action;
      runway.replaceChildren(portrait);
      if (getComputedStyle(portrait).visibility !== 'visible') throw Error('missing idle portrait');
      clip.dataset.phase = 'playing';
      portrait.before(clip);
      if (getComputedStyle(portrait).visibility !== 'hidden') errors.push([language, isDark, action, 'double portrait']);
    }
    runway.remove();
    for (const button of [pick, remove]) {
      button.focus({ preventScroll: true });
      if (document.activeElement !== button) throw Error('unfocusable pet control');
    }
    for (const w of widths) {
      root.style.width = w + 'px';
      for (const el of root.querySelectorAll('.oasis-pet-roster, .oasis-pet-choice, .oasis-pet-sub, .oasis-pet-sync-meta')) {
        if (el.scrollWidth > el.clientWidth + 1) errors.push([language, isDark, w, el.className]);
      }
      const name = root.querySelector('.oasis-pet-sync-meta strong').getBoundingClientRect();
      const note = root.querySelector('.oasis-pet-sync-meta span').getBoundingClientRect();
      if (name.right > note.left && name.bottom > note.top) errors.push([language, isDark, w, 'pet name overlaps note']);
      rosterSamples++;
    }
    unmountEmbeddedStudio(root);
  }
  return { samples, rosterSamples, errors };
}

test('built Studio keeps KPIs and companion labels readable and pet controls independently focusable during resizes', {
  skip: process.env.AGY_OASIS_BROWSER_SMOKE !== '1',
}, async t => {
  const dir = makeTempDir('oasis-chrome-');
  t.after(() => rmTempDir(dir));
  const chrome = process.env.CHROME_BIN || (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
  const { createDefaultSnapshot } = await loadWorkspaceModule('studio-ui', 'default-snapshot');
  const data = {
    ...createDefaultSnapshot(), currency: 'CHF', requests: [true, false].map((costKnown, i) => ({
      model: 'Neon', responseModelFull: 'sample-' + 'x'.repeat(76) + i, modelEnum: 1535,
      requestedModel: 'regular', source: 'app', id: 'test-' + i, ts: 1700000000000 + i, anomalies: [],
      inputTokens: 200000, outputTokens: 105500, cacheReadTokens: 100000, thinkingTokens: 30000,
      tps: 213.2, ttftMs: 3250, costKnown, costUsd: 123456789,
    })),
  };
  const page = path.join(dir, 'test.html');
  fs.copyFileSync(path.join(ROOT, 'dist/plugin/dist/studio-ui.js'), path.join(dir, 'studio.js'));
  fs.writeFileSync(page, `<!doctype html><meta charset="UTF-8"><body>
    <script>window.__OasisStage = true</script><script src="studio.js"></script>
    <script>
      try { document.body.textContent = JSON.stringify((${measure})(${JSON.stringify(data)})) }
      catch(e) { document.body.textContent = e.message }
    </script>`);
  const html = execFileSync(chrome, ['--headless', '--disable-extensions', '--disable-background-networking',
    '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + path.join(dir, 'profile'),
    '--window-size=1440,900', '--dump-dom', pathToFileURL(page).href],
    { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] });
  const result = html.match(/<body>(.*?)<\/body>/s)?.[1];
  assert.ok(result?.startsWith('{'), result?.slice(0, 300));
  assert.deepEqual(JSON.parse(result), { samples: 32, rosterSamples: 32, errors: [] });
});
