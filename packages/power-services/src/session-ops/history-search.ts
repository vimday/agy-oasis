import { existsSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { readFileNoFollowBounded, redactSensitiveText } from '../shared/security.js';
import {
  extractPlannerToolCalls,
  extractStepErrorText,
  isInterruptedStreamInput,
  parseTranscriptLines,
  resolveActiveTranscriptSteps,
  unwrapUserRequestContent,
} from './markdown-export.js';

const MAX_SEARCH_FILE_BYTES = 8 * 1024 * 1024;
const FENCED_CODE_RE = /```[a-zA-Z0-9_-]*\n([\s\S]*?)```/g;

export type HistorySearchScope = 'all' | 'transcript' | 'artifact' | 'code' | 'command';

export interface HistorySearchHit {
  conversationId: string;
  kind: Exclude<HistorySearchScope, 'all'>;
  sourcePath: string;
  snippet: string;
  matchCount: number;
  mtimeMs: number;
  stepIndex?: number;
}

export interface HistorySearchOptions {
  appDataDirs: ReadonlyArray<string>;
  query: string;
  scope?: HistorySearchScope;
  limit?: number;
  maxConversations?: number;
}

function buildSnippet(text: string, qLower: string, maxLen = 220): string {
  const safe = redactSensitiveText(text).replace(/\s+/g, ' ').trim();
  const idx = safe.toLowerCase().indexOf(qLower);
  if (idx < 0) return safe.slice(0, maxLen);
  const start = Math.max(0, idx - 70);
  const end = Math.min(safe.length, idx + qLower.length + 120);
  return `${start > 0 ? '...' : ''}${safe.slice(start, end)}${end < safe.length ? '...' : ''}`;
}

function countOccurrences(haystackLower: string, needleLower: string): number {
  if (!needleLower) return 0;
  let count = 0;
  let pos = haystackLower.indexOf(needleLower);
  while (pos >= 0 && count < 100) {
    count++;
    pos = haystackLower.indexOf(needleLower, pos + needleLower.length);
  }
  return count;
}

export function searchConversationHistory(options: HistorySearchOptions): HistorySearchHit[] {
  const query = options.query.trim();
  if (!query) return [];
  const qLower = query.toLowerCase();
  const scope = options.scope ?? 'all';
  const limit = Math.min(200, Math.max(1, options.limit ?? 50));
  const maxConversations = Math.min(500, Math.max(1, options.maxConversations ?? 150));

  const hits: HistorySearchHit[] = [];
  let scannedConversations = 0;

  for (const appDir of options.appDataDirs) {
    const brainRoot = join(appDir, 'brain');
    if (!existsSync(brainRoot)) continue;
    let convDirs;
    try {
      convDirs = readdirSync(brainRoot, { withFileTypes: true }).filter((d) => d.isDirectory());
    } catch {
      continue;
    }

    for (const conv of convDirs) {
      if (scannedConversations >= maxConversations || hits.length >= limit * 2) break;
      scannedConversations++;
      const convDir = join(brainRoot, conv.name);

      // 1. Search brain/ markdown artifacts
      if (scope === 'all' || scope === 'artifact' || scope === 'code') {
        try {
          for (const file of readdirSync(convDir, { withFileTypes: true })) {
            if (!file.isFile() || extname(file.name).toLowerCase() !== '.md') continue;
            const full = join(convDir, file.name);
            const raw = readFileNoFollowBounded(full, MAX_SEARCH_FILE_BYTES).toString('utf8');
            const mtimeMs = Math.floor(statSync(full).mtimeMs);
            if (scope === 'code') {
              for (const block of raw.matchAll(FENCED_CODE_RE)) {
                const code = block[1] ?? '';
                const c = countOccurrences(code.toLowerCase(), qLower);
                if (c > 0) {
                  hits.push({ conversationId: conv.name, kind: 'code', sourcePath: full, snippet: buildSnippet(code, qLower), matchCount: c, mtimeMs });
                  break;
                }
              }
            } else {
              const c = countOccurrences(raw.toLowerCase(), qLower);
              if (c > 0) {
                hits.push({ conversationId: conv.name, kind: 'artifact', sourcePath: full, snippet: buildSnippet(raw, qLower), matchCount: c, mtimeMs });
              }
            }
          }
        } catch {
          // skip unreadable artifact dir
        }
      }

      // 2. Search transcript.jsonl (text, unwrapped <USER_REQUEST>, PLANNER_RESPONSE.tool_calls, code blocks, commands)
      if (scope === 'all' || scope === 'transcript' || scope === 'code' || scope === 'command') {
        const transcriptPath = join(convDir, '.system_generated', 'logs', 'transcript.jsonl');
        if (!existsSync(transcriptPath)) continue;
        try {
          const raw = readFileNoFollowBounded(transcriptPath, MAX_SEARCH_FILE_BYTES).toString('utf8');
          const mtimeMs = Math.floor(statSync(transcriptPath).mtimeMs);
          const steps = resolveActiveTranscriptSteps(parseTranscriptLines(raw));
          for (const step of steps) {
            const type = String(step.type ?? '').toUpperCase();
            if (type === 'SYSTEM_MESSAGE') continue;
            if ((type === 'USER_INPUT' || type === 'USER') && isInterruptedStreamInput(step.content)) continue;

            const stepIndex = typeof step.step_index === 'number' ? step.step_index : undefined;
            const content = type === 'USER_INPUT' || type === 'USER'
              ? unwrapUserRequestContent(step.content)
              : type === 'ERROR_MESSAGE' || type === 'ERROR'
                ? extractStepErrorText(step)
                : (typeof step.content === 'string' ? step.content : '');

            const calls = extractPlannerToolCalls(step);
            const toolText = calls.map((tc) => tc.searchText).join('\n');

            if ((scope === 'all' || scope === 'command') && toolText) {
              const c = countOccurrences(toolText.toLowerCase(), qLower);
              if (c > 0) {
                hits.push({
                  conversationId: conv.name,
                  kind: 'command',
                  sourcePath: transcriptPath,
                  snippet: buildSnippet(toolText, qLower),
                  matchCount: c,
                  mtimeMs,
                  stepIndex,
                });
                break;
              }
            }
            if ((scope === 'all' || scope === 'code') && content.includes('```')) {
              let matchedCode = false;
              for (const block of content.matchAll(FENCED_CODE_RE)) {
                const code = block[1] ?? '';
                const c = countOccurrences(code.toLowerCase(), qLower);
                if (c > 0) {
                  hits.push({
                    conversationId: conv.name,
                    kind: 'code',
                    sourcePath: transcriptPath,
                    snippet: buildSnippet(code, qLower),
                    matchCount: c,
                    mtimeMs,
                    stepIndex,
                  });
                  matchedCode = true;
                  break;
                }
              }
              if (matchedCode) break;
            }
            if ((scope === 'all' || scope === 'transcript') && content) {
              const c = countOccurrences(content.toLowerCase(), qLower);
              if (c > 0) {
                hits.push({
                  conversationId: conv.name,
                  kind: 'transcript',
                  sourcePath: transcriptPath,
                  snippet: buildSnippet(content, qLower),
                  matchCount: c,
                  mtimeMs,
                  stepIndex,
                });
                break;
              }
            }
          }
        } catch {
          // skip unreadable or oversized transcripts
        }
      }
    }
  }

  hits.sort((a, b) => (b.matchCount !== a.matchCount ? b.matchCount - a.matchCount : b.mtimeMs - a.mtimeMs));
  return hits.slice(0, limit);
}
