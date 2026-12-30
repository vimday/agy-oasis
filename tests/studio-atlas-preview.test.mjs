import assert from 'node:assert/strict';
import test from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';
import { installDocument, loadStudio, TestElement } from './_studio-dom.mjs';

const { lookSector, resolveStudioSpriteSheet, visibleCells } = await loadWorkspaceModule('studio-ui', 'components/pet-atlas-preview');
const strip = (row, frames = 8) => ({ row, frames, fps: 8, mode: 'loop', startCol: 0 });
const states = { idle: strip(0, 1), working: strip(6, 6), review: strip(8, 6), look1: strip(9), look2: strip(10) };
const atlas = { states, cols: 8, rows: 11, frameWidth: 16, frameHeight: 16, blendMode: 'crossfade' };

test('Studio matches the native sixteen clockwise sectors, including angle and radius hysteresis', () => {
  const at = (sector, radius = 1) => ({
    x: Math.sin(sector * Math.PI / 8) * radius, y: -Math.cos(sector * Math.PI / 8) * radius, over: true,
  });
  for (let sector = 0; sector < 16; sector++) assert.equal(lookSector(at(sector)), sector);
  for (const offset of [-.63, .56, 15.48, 15.54]) assert.equal(lookSector(at(offset), 0), 0);
  assert.equal(lookSector(at(15.1), 0), 15);
  assert.equal(lookSector(at(0), 15), 0);
  assert.equal(lookSector(at(1, .14)), undefined);
  assert.equal(lookSector(at(1, .14), 1), 1);
  assert.equal(lookSector(at(1, .1), 1), undefined);
  assert.equal(lookSector({ ...at(4), over: false }, 1), undefined);
  assert.equal(lookSector(at(NaN), 0), undefined);
});

test('only a complete idle gaze can win, even if requested action falls back to idle', () => {
  const pointer = {};
  const sheet = (data = atlas, mood = 'idle', walking = false, dancing = false) =>
    resolveStudioSpriteSheet(data, mood, walking, dancing, pointer);
  assert.equal(sheet().pointer, pointer);
  for (const mood of ['working', 'reading', 'waiting', 'error', 'complete', 'sleep']) assert.equal(sheet(atlas, mood).pointer, undefined);
  assert.equal(sheet(atlas, 'idle', true).pointer, undefined);
  assert.equal(sheet(atlas, 'idle', false, true).pointer, undefined);
  assert.equal(sheet({ ...atlas, rows: 9 }).pointer, undefined);
  for (const look2 of [undefined, strip(10, 7), strip(9), { ...strip(10), flipX: true }, { ...strip(10), startCol: 1 }]) {
    assert.equal(sheet({ ...atlas, states: { ...states, look2 } }).pointer, undefined);
  }
  assert.equal(sheet(atlas, 'reading').row, 8);
  assert.equal(sheet(atlas, 'reading').reviewFallback.row, 6);
  assert.equal(sheet({ ...atlas, states: { ...states, review: undefined } }, 'reading').row, 6);
  assert.equal(visibleCells({ naturalWidth: 126, naturalHeight: 176 }, atlas), undefined);
});

test('the custom preview reads alpha once, holds one gaze cell and drops it on leave, sleep and reduced motion', async t => {
  const restore = installDocument(), studio = await loadStudio(), host = new TestElement('div');
  const snapshot = studio.createDefaultSnapshot();
  const previous = new Map(['Image', 'window'].map(k => [k, globalThis[k]]));
  const mediaListeners = new Set();
  const media = { matches: false, addEventListener: (_, f) => mediaListeners.add(f), removeEventListener: (_, f) => mediaListeners.delete(f) };
  globalThis.window = { matchMedia: () => media };
  globalThis.Image = class {
    naturalWidth = 128;
    naturalHeight = 176;
    set src(url) { this.url = url; queueMicrotask(() => this.onload?.()); }
  };
  let reads = 0;
  t.mock.method(TestElement.prototype, 'getContext', () => {
    let image;
    return {
      drawImage(img) { image = img; },
      getImageData() {
        reads++;
        const data = new Uint8ClampedArray(128 * 176 * 4);
        for (let i = 0; i < 88; i++) {
          if (image.url.endsWith('broken') && [8 * 8 + 2, 9 * 8 + 5].includes(i)) continue;
          data[4 * (128 * 16 * Math.floor(i / 8) + 16 * (i % 8)) + 3] = 64;
        }
        return { data };
      },
    };
  });
  t.after(() => {
    studio.render(null, host); restore();
    for (const [k, v] of previous) if (v === undefined) delete globalThis[k]; else globalThis[k] = v;
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settle = async () => { t.mock.timers.tick(150); await new Promise(setImmediate); };
  const render = async id => {
    snapshot.desktopPet = { ...snapshot.desktopPet, enabled: false, character: 'custom:' + id, clickSound: false };
    snapshot.desktopPetCustom = [{
      id, characterId: 'custom:' + id, name: id, sourceFormat: 'codex-8x11', physics: 'chibi', ...atlas,
      atlasUrl: 'data:image/png;base64,' + id, previewUrl: 'data:image/png;base64,preview',
    }];
    studio.render(studio.h(studio.DesktopPetCard, {
      snapshot: { ...snapshot }, isDark: true, onSensoryChange() {}, onPetChange() {}, t: k => k,
    }), host);
    await settle(); await settle();
  };
  const pet = () => host.by('class', 'oasis-pet-specimen');
  const sheet = () => pet().by('class', 'oasis-pet-sheet');
  const cell = () => ['data-row', 'data-frame'].map(name => Number(sheet().getAttribute(name)));
  const enter = () => pet().fire('pointerenter', {clientX: 10, clientY: 50});
  const choose = mood => host.by('class', 'oasis-pet-moods').by('data-mood', mood).parentNode.fire('click');
  await render('fish');
  pet().getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  await enter();
  assert.deepEqual(cell(), [10, 4]);
  await settle();
  assert.deepEqual(cell(), [10, 4]);
  await pet().fire('pointerleave');
  assert.deepEqual(cell(), [0, 0]);
  await enter(); await choose('reading');
  assert.deepEqual(cell(), [8, 0]);
  await choose('sleep'); await enter();
  assert.deepEqual(cell(), [0, 0]);
  await choose('idle'); await enter();
  assert.deepEqual(cell(), [10, 4]);
  media.matches = true;
  for (const notify of mediaListeners) notify();
  await settle(); await enter();
  assert.deepEqual(cell(), [0, 0]);
  assert.equal(reads, 1);
  media.matches = false;
  for (const notify of mediaListeners) notify();
  await render('broken'); await enter();
  assert.deepEqual(cell(), [0, 0], 'one empty cell disables all 16 directions');
  await choose('reading');
  assert.deepEqual(cell(), [6, 0]);
  assert.equal(reads, 2);
});
