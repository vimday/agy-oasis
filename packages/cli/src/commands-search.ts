import { getOasisPaths, type OasisPathEnv } from '@agy-oasis/protocol';
import { searchConversationHistory, type HistorySearchScope } from '@agy-oasis/daemon';
import type { CliIo } from './cli-context.js';

const VALID_SCOPES = new Set<HistorySearchScope>(['all', 'transcript', 'artifact', 'code', 'command']);

export async function cmdSearch(rest: string[], flags: Set<string>, io: CliIo): Promise<number> {
  const env = (io.env ?? process.env) as OasisPathEnv & NodeJS.ProcessEnv;
  const paths = getOasisPaths(env, 'cli');
  const queryParts: string[] = [];
  let scope: HistorySearchScope = 'all';
  let limit = 20;

  for (let i = 0; i < rest.length; i++) {
    const tok = rest[i]!;
    if (tok === '--scope' && i + 1 < rest.length) {
      const val = rest[++i] as HistorySearchScope;
      if (VALID_SCOPES.has(val)) scope = val;
    } else if (tok === '--limit' && i + 1 < rest.length) {
      const n = Number(rest[++i]);
      if (Number.isFinite(n) && n >= 1) limit = Math.min(100, Math.round(n));
    } else {
      queryParts.push(tok);
    }
  }

  const query = queryParts.join(' ').trim();
  if (!query) {
    io.stderr('Usage: agy-oasis search <query> [--scope all|transcript|artifact|code|command] [--limit N] [--json]\n');
    return 1;
  }

  const hits = searchConversationHistory({
    query,
    scope,
    limit,
    appDataDirs: [paths.appDataDir, paths.cliDataDir],
  });

  if (flags.has('--json')) {
    io.stdout(JSON.stringify({ ok: true, query, scope, count: hits.length, hits }, null, 2) + '\n');
    return 0;
  }

  if (!hits.length) {
    io.stdout(`No matches for "${query}" (scope: ${scope}).\n`);
    return 0;
  }

  io.stdout(`Found ${hits.length} match(es) for "${query}":\n`);
  for (const h of hits) {
    io.stdout(`  [${h.kind}] ${h.conversationId} (${h.matchCount}×)  ${h.snippet}\n`);
  }
  return 0;
}
