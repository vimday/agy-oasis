import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { hasNodeSqlite, type SqliteDatabase, type SqliteStatement } from '@agy-oasis/store';
import {
  classifyCheckpoint,
  decodeFields,
  decodeGeneration,
  decodeTimestampMs,
  decodeWorkspaceDetails,
  decodeWorkspaceMetadata,
  firstNumber,
  firstValue,
  KNOWN_MODEL_ENUMS,
  nestedFields,
  stringField,
  type DecodedGeneration,
  type DecodedWorkspaceDetails,
  type ParsedWorkspacePath,
  type ProtobufFieldMap,
} from './protobuf.js';
import {
  DEFAULT_MAX_STAGE_SNAPSHOT_BYTES,
  fileStamp,
  MAX_STAGE_ATTEMPTS,
  openStrictZeroWriteDb,
  walFileStamp,
  type OpenedRoHandle,
  type StageBudget,
} from './ro-sqlite-open.js';

export { DEFAULT_MAX_STAGE_SNAPSHOT_BYTES, fileStamp, walFileStamp, type StageBudget };

const DATABASE_CACHE_LIMIT = 128;

export interface StepTiming {
  createdMs: number | null;
  viewableMs: number | null;
  finishedMs: number | null;
  completedMs: number | null;
  startedMs: number | null;
  toolCallId?: string;
}

export interface CheckpointSummary {
  stepIndex: number;
  summaryTokens: number;
}

export interface CheckpointRequest {
  stepIndex: number;
  modelEnum: number | null;
  modelName: string;
  requestId: string;
  timestampMs: number | null;
  durationMs: number | null;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  responseTokens: number;
  isCompaction: boolean;
}

export interface DecodedConversationDb {
  generations: DecodedGeneration[];
  times: Map<number, StepTiming>;
  checkpointSteps: number[];
  latestCheckpoint: CheckpointSummary | null;
  checkpointRequests: CheckpointRequest[];
  workspace: ParsedWorkspacePath | null;
  workspaceDetails: DecodedWorkspaceDetails | null;
  plannerToolCallIds: Map<number, string[]>;
  snapshotStamp?: string | null;
}

interface CachedDbEntry {
  stamp: string;
  value: DecodedConversationDb;
  genCount: number;
  maxGenIdx: number;
  stepCount: number;
  maxStepIdx: number;
}

const DELTA_SCAN_MIN_STEPS = 512;
const DELTA_SCAN_MIN_GENS = 128;
const DELTA_GEN_OVERLAP = 4;
const DELTA_STEP_OVERLAP = 64;
const dbCache = new Map<string, CachedDbEntry>();

export function clearConversationDbCache(): void {
  dbCache.clear();
}

interface CheckpointRowRecord {
  idx: number;
  status: number | null;
  metaFields: ProtobufFieldMap | null;
  createdMs: number | null;
  finishedMs: number | null;
  completedMs: number | null;
  startedMs: number | null;
}

interface ParseResult {
  value: DecodedConversationDb;
  genCount: number;
  maxGenIdx: number;
  stepCount: number;
  maxStepIdx: number;
}

function iterStmt(stmt: SqliteStatement, ...params: unknown[]): Iterable<Record<string, unknown>> {
  return typeof stmt.iterate === 'function' ? stmt.iterate(...params) : stmt.all(...params);
}

function queryTableBounds(db: SqliteDatabase, table: 'gen_metadata' | 'steps'): { count: number; maxIdx: number } {
  try {
    const r = db.prepare(`SELECT COUNT(*) AS cnt, MAX(idx) AS maxIdx FROM ${table}`).get();
    return { count: Number(r?.cnt ?? 0), maxIdx: r?.maxIdx != null ? Number(r.maxIdx) : -1 };
  } catch {
    return { count: 0, maxIdx: -1 };
  }
}

function parseOpenDatabase(db: SqliteDatabase, toolCallOwnerStepIndices: readonly number[], prev?: CachedDbEntry): ParseResult {
  db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1000;');
  const genBounds = queryTableBounds(db, 'gen_metadata');
  const stepBounds = queryTableBounds(db, 'steps');
  const canDelta = Boolean(
    prev &&
    (stepBounds.count > DELTA_SCAN_MIN_STEPS || genBounds.count > DELTA_SCAN_MIN_GENS) &&
    genBounds.count >= prev.genCount && genBounds.maxIdx >= prev.maxGenIdx &&
    stepBounds.count >= prev.stepCount && stepBounds.maxIdx >= prev.maxStepIdx,
  );
  const genFloor = canDelta && prev ? Math.max(0, prev.maxGenIdx - DELTA_GEN_OVERLAP) : -1;
  const stepFloor = canDelta && prev ? Math.max(0, prev.maxStepIdx - DELTA_STEP_OVERLAP) : -1;

  const generations: DecodedGeneration[] = canDelta && prev
    ? prev.value.generations.filter((g) => (g.index ?? -1) < genFloor)
    : [];
  const coveredSteps = new Set<number>();
  const coveredRequestIds = new Set<string>();
  for (const g of generations) {
    for (const si of g.stepIndices) coveredSteps.add(si);
    if (g.requestId) coveredRequestIds.add(g.requestId);
  }

  try {
    const genRows = canDelta
      ? iterStmt(db.prepare('SELECT idx, data FROM gen_metadata WHERE idx >= ? ORDER BY idx'), genFloor)
      : iterStmt(db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx'));
    for (const row of genRows) {
      try {
        const g: DecodedGeneration = { index: Number(row.idx), ...decodeGeneration(row.data as Uint8Array | Buffer) };
        generations.push(g);
        for (const si of g.stepIndices) coveredSteps.add(si);
        if (g.requestId) coveredRequestIds.add(g.requestId);
      } catch { /* incomplete record */ }
    }
  } catch (err) {
    if (!/no such table/i.test(err instanceof Error ? err.message : String(err))) throw err;
  }

  const genModelsByStep: { step: number; genIndex: number; modelEnum: number | null; modelName: string }[] = [];
  for (const g of generations) {
    const resolved = g.modelName || (g.modelEnum != null ? (KNOWN_MODEL_ENUMS.get(g.modelEnum) ?? '') : '');
    if (!resolved) continue;
    const maxStep = g.stepIndices.length ? Math.max(...g.stepIndices) : -1;
    genModelsByStep.push({ step: maxStep, genIndex: g.index ?? 0, modelEnum: g.modelEnum, modelName: resolved });
  }
  const resolvePrecedingModel = (stepIdx: number, modelEnum: number | null): string => {
    let best: (typeof genModelsByStep)[number] | null = null;
    let matching: (typeof genModelsByStep)[number] | null = null;
    const isLater = (a: (typeof genModelsByStep)[number], b: (typeof genModelsByStep)[number] | null) =>
      !b || a.step > b.step || (a.step === b.step && a.genIndex > b.genIndex);
    for (const item of genModelsByStep) {
      if (item.step < 0 || item.step >= stepIdx) continue;
      if (isLater(item, best)) best = item;
      if (modelEnum != null && item.modelEnum === modelEnum && isLater(item, matching)) matching = item;
    }
    return matching?.modelName || (modelEnum != null ? (KNOWN_MODEL_ENUMS.get(modelEnum) ?? '') : '') || best?.modelName || '';
  };

  const times = canDelta && prev ? new Map(prev.value.times) : new Map<number, StepTiming>();
  const checkpointSteps: number[] = [];
  const checkpointRequests: CheckpointRequest[] = [];
  const checkpointRows: CheckpointRowRecord[] = [];
  const cols = db.prepare('PRAGMA table_info(steps)').all().map((c) => String(c.name));
  const hasStepType = cols.includes('step_type');
  const hasStatus = cols.includes('status');
  const hasPayload = cols.includes('step_payload');

  const ingestStepRow = (row: Record<string, unknown>, forceCheckpoint = false): void => {
    const idx = Number(row.idx);
    const stepType = forceCheckpoint ? 23 : (hasStepType ? Number(row.step_type) : null);
    const status = hasStatus && row.status != null ? Number(row.status) : null;
    try {
      const f = decodeFields(row.metadata as Uint8Array | Buffer);
      const createdMs = decodeTimestampMs(firstValue(f, 1));
      const viewableMs = decodeTimestampMs(firstValue(f, 6));
      const finishedMs = decodeTimestampMs(firstValue(f, 7));
      const completedMs = decodeTimestampMs(firstValue(f, 8));
      const startedMs = decodeTimestampMs(firstValue(f, 32));
      const timing: StepTiming = { createdMs, viewableMs, finishedMs, completedMs, startedMs };
      if (f.has(4)) timing.toolCallId = stringField(nestedFields(f, 4), 1);
      times.set(idx, timing);
      if (stepType === 23) checkpointRows.push({ idx, status, metaFields: f, createdMs, finishedMs, completedMs, startedMs });
    } catch {
      if (stepType === 23) checkpointRows.push({ idx, status, metaFields: null, createdMs: null, finishedMs: null, completedMs: null, startedMs: null });
    }
  };

  if (cols.length > 0) {
    if (canDelta && hasStepType) {
      const cpQuery = `SELECT idx${hasStatus ? ', status' : ''}, metadata FROM steps WHERE step_type = 23 AND idx < ? ORDER BY idx`;
      for (const row of iterStmt(db.prepare(cpQuery), stepFloor)) ingestStepRow(row, true);
    }
    const where = canDelta ? ' WHERE idx >= ?' : '';
    const query = hasStepType
      ? `SELECT idx, step_type${hasStatus ? ', status' : ''}, metadata FROM steps${where} ORDER BY idx`
      : `SELECT idx, metadata FROM steps${where} ORDER BY idx`;
    const stepRows = canDelta ? iterStmt(db.prepare(query), stepFloor) : iterStmt(db.prepare(query));
    for (const row of stepRows) ingestStepRow(row);
  }

  let latestCheckpoint: CheckpointSummary | null = null;
  const payloadStmt = hasPayload && checkpointRows.length ? db.prepare('SELECT step_payload FROM steps WHERE idx = ?') : null;
  for (const row of checkpointRows) {
    let stepPayload: Uint8Array | Buffer | null = null;
    if (payloadStmt) { try { stepPayload = (payloadStmt.get(row.idx)?.step_payload as Uint8Array | Buffer | undefined) ?? null; } catch { /* ignore */ } }
    const { isCompaction, summaryTokens } = classifyCheckpoint(stepPayload, { status: row.status, hasStatus, hasPayload });
    if (isCompaction) {
      checkpointSteps.push(row.idx);
      if (!hasStatus || row.status === 3) latestCheckpoint = { stepIndex: row.idx, summaryTokens };
    }
    const f = row.metaFields;
    if (f && !coveredSteps.has(row.idx)) {
      const usage9 = f.has(9) ? nestedFields(f, 9) : null;
      const hasUsage9 = Boolean(usage9 && usage9.size && (firstNumber(usage9, 2, 0) > 0 || firstNumber(usage9, 3, 0) > 0 || firstNumber(usage9, 5, 0) > 0));
      const usage = hasUsage9 ? usage9! : nestedFields(nestedFields(f, 28), 2);
      if (usage.size > 0) {
        const modelEnum = firstNumber(usage, 1, 0) || null;
        const inputTokens = firstNumber(usage, 2, 0);
        const outputTokens = firstNumber(usage, 3, 0);
        const cacheReadTokens = firstNumber(usage, 5, 0);
        const requestId = stringField(usage, 7) || stringField(usage, 11) || stringField(f, 35) || '';
        if ((inputTokens > 0 || outputTokens > 0 || cacheReadTokens > 0) && (!requestId || !coveredRequestIds.has(requestId))) {
          const endMs = row.completedMs ?? row.finishedMs;
          const startAnchorMs = row.createdMs != null && Number.isFinite(row.createdMs) ? row.createdMs : row.startedMs;
          const durationMs = startAnchorMs != null && endMs != null && endMs >= startAnchorMs ? endMs - startAnchorMs : null;
          if (requestId) coveredRequestIds.add(requestId);
          checkpointRequests.push({
            stepIndex: row.idx, modelEnum, modelName: resolvePrecedingModel(row.idx, modelEnum), requestId,
            timestampMs: startAnchorMs ?? endMs ?? null, durationMs, inputTokens, cacheReadTokens, outputTokens,
            thinkingTokens: firstNumber(usage, 9, 0), responseTokens: firstNumber(usage, 10, 0), isCompaction,
          });
        }
      }
    }
  }

  let workspace: ParsedWorkspacePath | null = null;
  let workspaceDetails: DecodedWorkspaceDetails | null = null;
  try {
    const metaRow = db.prepare("SELECT data FROM trajectory_metadata_blob WHERE id = 'main'").get();
    if (metaRow?.data) {
      const blob = metaRow.data as Uint8Array | Buffer;
      workspace = decodeWorkspaceMetadata(blob);
      workspaceDetails = decodeWorkspaceDetails(blob);
    }
  } catch { /* optional table */ }

  const plannerToolCallIds = canDelta && prev ? new Map(prev.value.plannerToolCallIds) : new Map<number, string[]>();
  const missingToolOwners = toolCallOwnerStepIndices.filter((index) => !plannerToolCallIds.has(index) || (canDelta && index >= stepFloor));
  if (missingToolOwners.length > 0) {
    const plannerStmt = hasStepType && hasPayload ? db.prepare('SELECT step_payload FROM steps WHERE idx = ? AND step_type = 15') : null;
    for (const index of missingToolOwners) {
      let ids: string[] = [];
      try {
        const row = plannerStmt?.get(index);
        if (row?.step_payload) {
          const calls = nestedFields(decodeFields(row.step_payload as Uint8Array | Buffer), 20).get(7) ?? [];
          ids = calls.filter((c): c is Buffer => Buffer.isBuffer(c)).map((c) => stringField(decodeFields(c), 1));
        }
      } catch { /* ignore */ }
      plannerToolCallIds.set(index, ids);
    }
  }

  return {
    value: { generations, times, checkpointSteps, latestCheckpoint, checkpointRequests, workspace, workspaceDetails, plannerToolCallIds },
    genCount: genBounds.count, maxGenIdx: genBounds.maxIdx, stepCount: stepBounds.count, maxStepIdx: stepBounds.maxIdx,
  };
}

export interface ReadConversationDbOptions {
  force?: boolean;
  walStamp?: string | null;
  maxStageBytes?: number;
  stageBudget?: StageBudget | null;
  toolCallOwnerStepIndices?: readonly number[];
}

export function readConversationDatabaseFile(dbPath: string, options: ReadConversationDbOptions = {}): DecodedConversationDb | null {
  const { force = false, walStamp: observedWalStamp, maxStageBytes = DEFAULT_MAX_STAGE_SNAPSHOT_BYTES, stageBudget = null, toolCallOwnerStepIndices = [] } = options;
  if (!hasNodeSqlite || !existsSync(dbPath)) return null;

  const walStamp = observedWalStamp === undefined ? walFileStamp(`${dbPath}-wal`) : observedWalStamp;
  const mainStamp = walStamp === null ? '' : fileStamp(dbPath);
  const stamp = walStamp === null ? null : `${mainStamp}|${walStamp}`;

  const cached = dbCache.get(dbPath);
  if (!force && stamp !== null && cached?.stamp === stamp && toolCallOwnerStepIndices.every((idx) => cached.value.plannerToolCallIds.has(idx))) {
    dbCache.delete(dbPath);
    dbCache.set(dbPath, cached);
    return cached.value;
  }

  for (let attempt = 0; attempt < MAX_STAGE_ATTEMPTS; attempt++) {
    let handle: OpenedRoHandle | null = null;
    try {
      const attemptWalStamp = attempt === 0 ? walStamp : walFileStamp(`${dbPath}-wal`);
      handle = openStrictZeroWriteDb(dbPath, attemptWalStamp, maxStageBytes, stageBudget);
      const parsed = parseOpenDatabase(handle.db, toolCallOwnerStepIndices, force ? undefined : cached);
      if (handle.verifyConsistent && !handle.verifyConsistent()) continue;
      parsed.value.snapshotStamp = handle.snapshotStamp;
      if (handle.snapshotStamp !== null) {
        dbCache.delete(dbPath);
        if (dbCache.size >= DATABASE_CACHE_LIMIT) {
          const oldestKey = dbCache.keys().next().value;
          if (oldestKey !== undefined) dbCache.delete(oldestKey);
        }
        dbCache.set(dbPath, { stamp: handle.snapshotStamp, ...parsed });
      }
      return parsed.value;
    } catch {
      if (attempt < MAX_STAGE_ATTEMPTS - 1) continue;
      return cached?.value ?? null;
    } finally {
      try { handle?.db.close(); } catch { /* ignore */ }
      handle?.cleanup?.();
    }
  }
  return cached?.value ?? null;
}

export function readConversationDatabase(appDataDir: string, conversationId: string, options: ReadConversationDbOptions = {}): DecodedConversationDb | null {
  return readConversationDatabaseFile(join(appDataDir, 'conversations', `${conversationId}.db`), options);
}
