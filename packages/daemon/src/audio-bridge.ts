import { existsSync } from 'node:fs';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface, type Interface } from 'node:readline';
import { isAudioSuppressed, type SensoryConfig } from '@agy-oasis/protocol';

export type CompanionCommand =
  | { cmd: 'pianoNotes'; notes: Array<[number, number, number, number]>; volume?: number }
  | { cmd: 'stopAudio' }
  | { cmd: 'notify'; title: string; body: string; sound?: string }
  | {
      cmd: 'relay';
      visible: boolean;
      mood?: 'idle' | 'working' | 'awaiting' | 'happy' | 'error' | 'sleep';
      label?: string;
      ctxPct?: number;
      anchor?: 'notch' | 'topRight' | 'bottomRight';
    }
  | { cmd: 'pet.update'; visible: boolean; [key: string]: unknown }
  | { cmd: 'pet.event'; kind: string; [key: string]: unknown }
  | { cmd: 'pet.hide' }
  | { cmd: 'screenMirrorStatus' }
  | { cmd: 'ping' }
  | { cmd: 'probe' }
  | { cmd: 'quit' };

export interface AudioCompanionProbeResult {
  ok: boolean;
  version?: string;
  soundBankAvailable?: boolean;
  mirrored?: boolean;
  autoZenRecommended?: boolean;
  activeDisplayCount?: number;
  externalDisplayCount?: number;
}

export interface ScreenMirrorStatusResult {
  ok: boolean;
  mirrored: boolean;
  autoZenRecommended: boolean;
  activeDisplayCount: number;
  externalDisplayCount: number;
}

interface PendingReq {
  resolve: (value: Record<string, unknown>) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Bidirectional, zero-idle client for optional macOS `OasisAudioCompanion` Swift helper.
 * Correlates line-delimited JSON replies by `id`, probes CoreAudio `gs_instruments.dls`
 * availability, supports Auto-Zen screen mirror checks, floating relay pill, and desktop notifications.
 */
export class NativeAudioCompanionBridge {
  private readonly binaryPath: string | null;
  private child: ChildProcessWithoutNullStreams | null = null;
  private rl: Interface | null = null;
  private readonly pending = new Map<string, PendingReq>();
  private nextId = 1;
  private audioEnabled: boolean;
  private petEnabled = false;
  private soundBankReady = false;
  private screenMirrored = false;
  private playback?: SensoryConfig;
  private muted = false;
  private intentionalClose = false;
  private readonly onEvent?: (event: Record<string, unknown>) => void;
  private readonly onChildExit?: () => void;
  private readonly onDiagnostic?: (level: 'info' | 'warn' | 'error', code: string, message: string) => void;

  constructor(options: {
    binaryPath?: string | null;
    enabled?: boolean;
    petEnabled?: boolean;
    onEvent?: (event: Record<string, unknown>) => void;
    onChildExit?: () => void;
    onDiagnostic?: (level: 'info' | 'warn' | 'error', code: string, message: string) => void;
  } = {}) {
    this.audioEnabled = Boolean(options.enabled) && process.platform === 'darwin';
    this.petEnabled = Boolean(options.petEnabled) && process.platform === 'darwin';
    this.binaryPath =
      options.binaryPath && existsSync(options.binaryPath) ? options.binaryPath : null;
    this.onEvent = options.onEvent;
    this.onChildExit = options.onChildExit;
    this.onDiagnostic = options.onDiagnostic;
  }

  private hasRunningChild(): boolean { return Boolean(this.child && !this.child.killed && this.child.exitCode === null && this.child.signalCode === null); }

  setEnabled(enabled: boolean): void {
    const wasAudio = this.audioEnabled;
    this.audioEnabled = enabled && process.platform === 'darwin';
    if (!this.audioEnabled) {
      if (!this.petEnabled) this.close();
      else if (wasAudio && this.hasRunningChild()) this.send({ cmd: 'stopAudio' });
    }
  }

  setPetEnabled(enabled: boolean): void {
    this.petEnabled = enabled && process.platform === 'darwin';
    if (!this.petEnabled) {
      if (!this.audioEnabled) this.close();
      else this.hidePet();
    }
  }

  syncPlayback(config: SensoryConfig): void {
    const enabled = config.nativeAudioBridge && process.platform === 'darwin';
    if (enabled !== this.audioEnabled) this.setEnabled(enabled);
    this.playback = config;
    this.updateMuteState();
  }

  private updateMuteState(mirrored = this.screenMirrored): void {
    this.screenMirrored = mirrored;
    const mute = this.playback && (isAudioSuppressed(this.playback, mirrored) || this.playback.acousticEngine !== 'native-grand');
    if (mute && !this.muted) this.send({ cmd: 'stopAudio' });
    this.muted = Boolean(mute);
  }

  isEnabled(): boolean { return this.audioEnabled; }
  isPetEnabled(): boolean { return this.petEnabled; }
  isAvailable(): boolean { return process.platform === 'darwin' && this.binaryPath !== null; }
  isSoundBankAvailable(): boolean { return this.soundBankReady; }
  isScreenMirrored(): boolean { return this.screenMirrored; }

  getState() {
    return {
      available: this.isAvailable(),
      enabled: this.audioEnabled,
      petEnabled: this.petEnabled,
      running: this.hasRunningChild(),
      soundBankReady: this.soundBankReady,
      screenMirrored: this.screenMirrored,
      pendingCount: this.pending.size,
    };
  }

  private rejectAllPending(reason: string): void {
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
      this.pending.delete(id);
    }
  }

  private ensureRunning(allowWhenAudioDisabled = false): ChildProcessWithoutNullStreams | null {
    if (!this.binaryPath || process.platform !== 'darwin') return null;
    if (!this.audioEnabled && !allowWhenAudioDisabled) return null;
    if (this.hasRunningChild()) return this.child;
    try {
      const proc = spawn(this.binaryPath, [], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      proc.stdin.on('error', () => {});
      proc.stdout.on('error', () => {});
      proc.stderr.on('error', () => {});
      proc.stderr.resume();
      const rl = createInterface({ input: proc.stdout, crlfDelay: Infinity });
      rl.on('line', (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          const msg = JSON.parse(trimmed) as Record<string, unknown>;
          if (typeof msg.event === 'string') {
            try {
              this.onEvent?.(msg);
            } catch {
              // Isolate reverse event listener errors
            }
          }
          const id = typeof msg.id === 'string' ? msg.id : typeof msg.id === 'number' ? String(msg.id) : '';
          if (id && this.pending.has(id)) {
            const entry = this.pending.get(id)!;
            this.pending.delete(id);
            clearTimeout(entry.timer);
            entry.resolve(msg);
          }
        } catch {
          // Ignore non-JSON log lines
        }
      });
      const onClose = () => {
        if (this.child === proc) {
          this.child = null;
          this.rl?.close();
          this.rl = null;
          this.rejectAllPending('OasisAudioCompanion exited');
          if (!this.intentionalClose) {
            try { this.onChildExit?.(); } catch {}
          }
        }
      };
      this.intentionalClose = false;
      proc.once('close', onClose);
      proc.once('error', (err) => {
        this.onDiagnostic?.('warn', 'AUDIO_SPAWN_ERROR', err instanceof Error ? err.message : String(err));
        onClose();
      });
      this.child = proc;
      this.rl = rl;
      return proc;
    } catch (err) {
      this.onDiagnostic?.('warn', 'AUDIO_SPAWN_ERROR', err instanceof Error ? err.message : String(err));
      return null;
    }
  }

  send(command: CompanionCommand, options: { allowWhenAudioDisabled?: boolean } = {}): boolean {
    const allow = options.allowWhenAudioDisabled ?? command.cmd === 'notify';
    // Only an existing helper can have queued audio or a live pet window to hide.
    const proc = command.cmd === 'stopAudio' || command.cmd === 'pet.hide' ? this.child : this.ensureRunning(allow);
    if (!proc || !proc.stdin.writable) return false;
    try {
      proc.stdin.write(JSON.stringify(command) + '\n');
      return true;
    } catch (err) {
      this.onDiagnostic?.('warn', 'AUDIO_WRITE_ERROR', err instanceof Error ? err.message : String(err));
      return false;
    }
  }

  async request<T extends Record<string, unknown> = Record<string, unknown>>(
    command: CompanionCommand,
    timeoutMs = 2500,
    options: { allowWhenAudioDisabled?: boolean } = {},
  ): Promise<T | null> {
    const allow =
      options.allowWhenAudioDisabled ??
      (command.cmd === 'probe' || command.cmd === 'screenMirrorStatus' || command.cmd === 'ping' || command.cmd === 'notify');
    const proc = this.ensureRunning(allow);
    if (!proc || !proc.stdin.writable) return null;

    const id = `c${this.nextId++}`;
    return new Promise<T | null>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.onDiagnostic?.('warn', 'AUDIO_REQ_TIMEOUT', `Audio companion timed out on ${command.cmd}`);
        resolve(null);
      }, timeoutMs);
      timer.unref?.();

      this.pending.set(id, {
        resolve: (val) => resolve(val as T),
        reject: () => resolve(null),
        timer,
      });

      try {
        proc.stdin.write(JSON.stringify({ ...command, id }) + '\n');
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        this.onDiagnostic?.('warn', 'AUDIO_WRITE_ERROR', err instanceof Error ? err.message : String(err));
        resolve(null);
      }
    });
  }

  async probe(timeoutMs = 2500): Promise<AudioCompanionProbeResult> {
    if (!this.isAvailable()) return { ok: false };
    const res = await this.request({ cmd: 'probe' }, timeoutMs, { allowWhenAudioDisabled: true });
    if (!res || res.ok !== true) return { ok: false };
    this.soundBankReady = Boolean(res.soundBankAvailable);
    this.updateMuteState(Boolean(res.mirrored || res.autoZenRecommended));
    return {
      ok: true,
      version: typeof res.version === 'string' ? res.version : undefined,
      soundBankAvailable: this.soundBankReady,
      mirrored: Boolean(res.mirrored),
      autoZenRecommended: Boolean(res.autoZenRecommended),
      activeDisplayCount: typeof res.activeDisplayCount === 'number' ? res.activeDisplayCount : 1,
      externalDisplayCount: typeof res.externalDisplayCount === 'number' ? res.externalDisplayCount : 0,
    };
  }

  async queryScreenMirrorStatus(timeoutMs = 2000): Promise<ScreenMirrorStatusResult | null> {
    if (!this.isAvailable()) return null;
    const res = await this.request({ cmd: 'screenMirrorStatus' }, timeoutMs, { allowWhenAudioDisabled: true });
    if (!res || res.ok !== true) return null;
    const mirrored = Boolean(res.mirrored);
    const autoZenRecommended = Boolean(res.autoZenRecommended);
    this.updateMuteState(mirrored || autoZenRecommended);
    return {
      ok: true,
      mirrored,
      autoZenRecommended,
      activeDisplayCount: typeof res.activeDisplayCount === 'number' ? res.activeDisplayCount : 1,
      externalDisplayCount: typeof res.externalDisplayCount === 'number' ? res.externalDisplayCount : 0,
    };
  }

  playNotes(notes: Array<[number, number, number, number]>, volume?: number, options?: { allowWhenAudioDisabled?: boolean }): boolean {
    if (!notes.length) return false;
    return this.send({ cmd: 'pianoNotes', notes, ...(volume !== undefined ? { volume } : {}) }, options);
  }

  async sendPetUpdate(payload: Record<string, unknown>): Promise<boolean> {
    const visible = payload.visible === true;
    if (!visible && !this.hasRunningChild()) return false;
    const res = await this.request({ ...payload, cmd: 'pet.update', visible }, 4500, { allowWhenAudioDisabled: true });
    return res?.ok === true;
  }

  async sendPetEvent(payload: Record<string, unknown>): Promise<boolean> {
    if (!this.petEnabled || !this.hasRunningChild()) return false;
    const kind = typeof payload.kind === 'string' ? payload.kind : 'speech';
    const res = await this.request({ ...payload, cmd: 'pet.event', kind }, 1500, { allowWhenAudioDisabled: true });
    return res?.ok === true && res?.handled === true;
  }

  hidePet(): void {
    if (!this.hasRunningChild()) return;
    this.send({ cmd: 'pet.hide' }, { allowWhenAudioDisabled: true });
  }

  close(): void {
    this.intentionalClose = true;
    this.rejectAllPending('Audio bridge closed');
    try { this.rl?.close(); } catch {}
    this.rl = null;
    const proc = this.child;
    this.child = null;
    if (!proc) return;
    try {
      if (proc.stdin.writable) {
        proc.stdin.write(JSON.stringify({ cmd: 'quit' }) + '\n');
        proc.stdin.end();
      }
      const termTimer = setTimeout(() => {
        if (proc.exitCode === null && proc.signalCode === null) {
          try { proc.kill('SIGTERM'); } catch {}
        }
      }, 180);
      const killTimer = setTimeout(() => {
        if (proc.exitCode === null && proc.signalCode === null) {
          try { proc.kill('SIGKILL'); } catch {}
        }
      }, 1500);
      termTimer.unref?.();
      killTimer.unref?.();
      proc.once('exit', () => { clearTimeout(termTimer); clearTimeout(killTimer); });
    } catch {}
  }
}
