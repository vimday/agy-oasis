import { constants as fsConstants, statSync } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { isValidConversationId, resolveActiveTranscriptSteps, type TranscriptStepRecord } from './transcript.js';

const INTENT_TAIL_BYTES = 256 * 1024;

export interface IntentTurn {
  user: string;
  assistant: string;
  stepIndex: number;
  latestTurnAt?: number;
}

/**
 * TOCTOU-hardened tail reader for the last 256 KiB of `transcript.jsonl`,
 * returning active branch user/assistant turns.
 */
export async function readIntentTail(
  appDataDir: string,
  conversationId: string,
  filename: 'transcript.jsonl' | 'transcript_full.jsonl' = 'transcript.jsonl',
  turnLimit = 2,
): Promise<{ latest: IntentTurn | undefined; turns: IntentTurn[] } | null> {
  if (!isValidConversationId(conversationId)) return null;
  const realRoot = await realpath(resolve(appDataDir));
  const dirs = [realRoot];
  let cur = realRoot;
  for (const seg of ['brain', conversationId, '.system_generated', 'logs']) {
    cur = join(cur, seg);
    dirs.push(cur);
  }
  const parents = [];
  for (const d of dirs) {
    const st = await lstat(d, { bigint: true });
    if (!st.isDirectory()) return null;
    parents.push(st);
  }
  const target = join(cur, filename);
  const observed = await lstat(target, { bigint: true });
  if (!observed.isFile() || observed.isSymbolicLink()) return null;
  const fh = await open(target, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0));
  try {
    const st = await fh.stat({ bigint: true });
    if (!st.isFile() || st.dev !== observed.dev || st.ino !== observed.ino) return null;
    for (let i = 0; i < dirs.length; i++) {
      const check = await lstat(dirs[i], { bigint: true });
      if (!check.isDirectory() || check.dev !== parents[i].dev || check.ino !== parents[i].ino) return null;
    }
    const size = Number(st.size);
    const start = Math.max(0, size - INTENT_TAIL_BYTES);
    const buffer = Buffer.allocUnsafe(size - start);
    const { bytesRead } = await fh.read(buffer, 0, buffer.length, start);
    const lines = buffer.toString('utf8', 0, bytesRead).split('\n');
    if (start > 0) lines.shift();
    const records: TranscriptStepRecord[] = [];
    for (const line of lines) {
      if (!line) continue;
      try { records.push(JSON.parse(line) as TranscriptStepRecord); } catch { /* skip partial */ }
    }
    const turns: IntentTurn[] = [];
    let activeTurn: IntentTurn | undefined;
    for (const step of resolveActiveTranscriptSteps(records)) {
      if (typeof step.step_index !== 'number' || !Number.isInteger(step.step_index) || step.step_index < 0) continue;
      const text = typeof step.content === 'string' ? step.content.trim() : '';
      if (step.type === 'USER_INPUT' && !/^Error: The stream was interrupted/i.test(text)) {
        const user = (text.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/)?.[1] ?? text).trim();
        activeTurn = { user, assistant: '', stepIndex: step.step_index };
        turns.push(activeTurn);
      } else if (activeTurn && step.type === 'PLANNER_RESPONSE' && text) {
        activeTurn.assistant = activeTurn.assistant ? `${activeTurn.assistant}\n${text}` : text;
      } else {
        continue;
      }
      if (typeof step.created_at === 'string') {
        const at = Date.parse(step.created_at);
        if (Number.isFinite(at)) activeTurn.latestTurnAt = at;
      }
    }
    const recent = turns.filter((t) => t.user || t.assistant).slice(-turnLimit);
    return { latest: recent[recent.length - 1], turns: recent };
  } finally {
    await fh.close();
  }
}

export function conversationFilesStamp(conversationId: string, appDataDir: string): string {
  if (!isValidConversationId(conversationId)) return '';
  const statStr = (p: string): string => {
    try {
      const s = statSync(p, { bigint: true });
      return `${s.mtimeNs}:${s.ctimeNs}:${s.size}:${s.ino}`;
    } catch {
      return '0:0';
    }
  };
  const brainDir = join(appDataDir, 'brain', conversationId);
  const logsDir = join(brainDir, '.system_generated', 'logs');
  const dbPath = join(appDataDir, 'conversations', `${conversationId}.db`);
  return [
    statStr(join(logsDir, 'transcript.jsonl')),
    statStr(dbPath),
    statStr(`${dbPath}-wal`),
    statStr(join(brainDir, 'task.md')),
  ].join('|');
}
