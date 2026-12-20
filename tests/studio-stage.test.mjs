import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const { createDefaultSnapshot } = await loadWorkspaceModule('studio-ui', 'api-client');
const { stageSnapshotPatch, stageCompanions, toggleStageSound } = await loadWorkspaceModule('studio-ui', 'components/StageControlsTab');
const { COMPACT_KEYS, PIANO_MODES, pianoKeyPulse, noteName } = await loadWorkspaceModule('studio-ui', 'components/piano-playground-meta');
const { createStageRpcTransport } = await loadWorkspaceModule('stage-ui', 'modules/stage-rpc-transport');
const { OasisAudioEngine } = await loadWorkspaceModule('sensory-engine');
const { createDefaultOasisConfig } = await loadWorkspaceModule('protocol', 'browser');

describe('Studio stage', () => {
  it('applies the same three scene presets as the host and leaves themes and user choices untouched', () => {
    let view = createDefaultSnapshot();
    assert.equal(view.sensory.pianoMode, 'cyberrun');
    assert.equal(PIANO_MODES[0]?.id, 'cyberrun');
    view.sensory.pianoMelodyTrack = 'minuet';
    view.sensory.activeEntityPackId = 'builtin:lantern';
    view.sensory.volume = 0.3;
    for (const id of ['stage', 'zen', 'studio']) {
      const expected = createDefaultOasisConfig(id);
      const patch = stageSnapshotPatch(view, id);
      assert.equal(patch.scene, id);
      assert.equal(patch.voice, expected.sensory.acousticEngine);
      assert.equal(patch.muted, expected.sensory.muted);
      assert.equal(patch.sensory.pianoMode, expected.sensory.pianoMode);
      assert.equal(patch.sensory.entityMode, expected.sensory.entityMode);
      assert.equal(patch.sensory.borderBeam, expected.theme.borderBeamEnabled);
      assert.equal(patch.sensory.perimeterRing, expected.theme.perimeterRingEnabled);
      assert.equal(patch.sensory.pianoMelodyTrack, 'minuet');
      assert.equal(patch.sensory.activeEntityPackId, 'builtin:lantern');
      assert.equal(patch.sensory.volume, 0.3);
      assert.equal('theme' in patch, false);
      view = { ...view, ...patch };
    }
  });

  it('enables a silent engine in one host write and preserves a selected voice on mute/unmute', async () => {
    const writes = [];
    const transport = createStageRpcTransport({ bridge: {
      rpc: async (method, params) => { writes.push([method, params]); return { ok: true }; },
    } });
    for (const muted of [true, false]) {
      const toggle = toggleStageSound({ muted, voice: 'off' });
      assert.deepEqual(toggle, { voice: 'felt', muted: false });
      await transport.updateSettings(toggle);
    }
    assert.equal(writes.length, 2);
    for (const write of writes) assert.deepEqual(write, ['settings.patch', { sensory: { muted: false, acousticEngine: 'felt' } }]);
    assert.deepEqual(toggleStageSound({ muted: true, voice: 'grand' }), { muted: false });
    assert.deepEqual(toggleStageSound({ muted: false, voice: 'kalimba' }), { muted: true });
  });

  it('keeps companion selection separate from pack management and theme settings', () => {
    const view = createDefaultSnapshot();
    view.sensory.entityMode = 'hybrid';
    const custom = { id: 'fox', enabled: true, kind: 'entity' };
    assert.deepEqual(stageCompanions([custom, { ...custom, enabled: false }, { ...custom, kind: 'theme' }]), [custom]);
    const patch = stageSnapshotPatch(view, { activeEntityPackId: custom.id, pianoMode: 'spacewalk', harmonicScale: 'Am9' });
    assert.deepEqual(patch, { sensory: { ...view.sensory, activeEntityPackId: 'fox', scale: 'Am9', pianoMode: 'spacewalk' } });
    assert.equal(view.sensory.activeEntityPackId, null);
  });

  it('plays compact keyboard labels and black keys at the printed pitch regardless of typing scale', () => {
    const pitches = [];
    const engine = new OasisAudioEngine({
      timbre: 'native-grand', scale: 'Dmaj9', muted: false,
      nativeRelay: ({ notes }) => pitches.push(...notes.map(([midi]) => midi)),
    });
    assert.deepEqual(COMPACT_KEYS.map((k) => k.note), 'C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5 A5 B5'.split(' '));
    for (const key of COMPACT_KEYS) engine.triggerPulse(pianoKeyPulse(key.midi));
    engine.triggerPulse(pianoKeyPulse(61));
    assert.equal(noteName(61), 'C♯4');
    assert.deepEqual(pitches, [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 61]);
    engine.dispose();
  });
});
