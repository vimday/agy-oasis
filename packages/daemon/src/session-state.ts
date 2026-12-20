import { normalizeHookError, type HookEventEnvelope, type ProgressOrbMode } from '@agy-oasis/protocol';

export function isSessionActive(mode: ProgressOrbMode): boolean {
  return mode !== 'idle' && mode !== 'done' && mode !== 'error';
}

export function orbModeForHook(envelope: HookEventEnvelope): ProgressOrbMode {
  if (normalizeHookError(envelope.error)) return 'error';
  switch (envelope.hookEventName) {
    case 'SessionStart': return 'connecting';
    case 'PreInvocation': return 'solving';
    case 'PreToolUse': {
      const tool = (envelope.toolCall?.name ?? envelope.toolName ?? '').toLowerCase();
      if (tool.includes('search') || tool.includes('read') || tool.includes('grep')) return 'searching';
      if (tool.includes('write') || tool.includes('edit')) return 'composing';
      return 'working';
    }
    case 'PostToolUse': return 'working';
    case 'PostInvocation': return 'composing';
    case 'Stop':
      if (envelope.terminationReason === 'ERROR') return 'error';
      if (envelope.fullyIdle || envelope.terminationReason === 'USER_CANCELED') return 'idle';
      if (envelope.continuationActive) return 'working';
      return envelope.fullyIdle === false ? 'breathing' : 'idle';
  }
}
