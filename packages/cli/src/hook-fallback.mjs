#!/usr/bin/env node
/**
 * Zero-dependency cross-shell (<15ms) fallback hook entrypoint for agy-oasis.
 * Covers all 6 Antigravity lifecycle hooks:
 *   SessionStart, PreInvocation, PreToolUse, PostToolUse, PostInvocation, Stop
 * Always writes strict protojson `{}\n` to stdout and exits 0 (fail-open).
 */
import { closeSync, constants, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import { createSocket } from 'node:dgram';
import { request as httpRequest } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';

const HOOK_VERSION = '3.0.4';
const MAX_STDIN_BYTES = 512 * 1024;
const VALID_EVENTS = new Set(['SessionStart', 'PreInvocation', 'PreToolUse', 'PostToolUse', 'PostInvocation', 'Stop']);

if (process.argv.includes('--probe')) {
  process.stdout.write(JSON.stringify({ ok: true, version: HOOK_VERSION, runtime: 'node-fallback' }) + '\n');
  process.exit(0);
}

function userHome() {
  const primary = process.platform === 'win32' ? (process.env.USERPROFILE || process.env.HOME) : (process.env.HOME || process.env.USERPROFILE);
  return (primary || '').trim() || homedir();
}

function oasisHome() {
  const custom = (process.env.AGY_OASIS_HOME || '').trim();
  return custom || join(userHome(), '.gemini', 'oasis');
}

function readTopLevelError(raw) {
  if (raw === null || raw === undefined || raw === false) return undefined;
  if (raw === true) return 'error';
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed ? trimmed.slice(0, 512) : undefined;
  }
  if (typeof raw === 'object') {
    const msg = typeof raw.message === 'string' && raw.message.trim() ? raw.message
      : typeof raw.error === 'string' && raw.error.trim() ? raw.error : '';
    if (msg) return msg.trim().slice(0, 512);
  }
  return undefined;
}

function parseTruncatedTopLevel(raw) {
  const s = String(raw || '').trimStart();
  if (!s.startsWith('{')) return null;
  const out = {};
  let i = 1, depth = 0, inStr = false, esc = false, subKey = null;
  const readStr = () => {
    let j = i + 1, e = false;
    while (j < s.length) {
      const ch = s[j];
      if (e) { e = false; j++; continue; }
      if (ch === '\\') { e = true; j++; continue; }
      if (ch === '"') { try { return [JSON.parse(s.slice(i, j + 1)), j + 1]; } catch { return [null, j + 1]; } }
      j++;
    }
    return [null, s.length];
  };
  while (i < s.length) {
    const ch = s[i];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; i++; continue; }
    if ((depth === 0 || (depth === 1 && subKey)) && ch === '"') {
      const [key, afterK] = readStr();
      i = afterK;
      while (i < s.length && /\s/.test(s[i])) i++;
      if (key === null || s[i] !== ':') { i++; continue; }
      i++;
      while (i < s.length && /\s/.test(s[i])) i++;
      if (i >= s.length) break;
      const vch = s[i];
      const target = depth === 1 && subKey ? out[subKey] : out;
      if (vch === '"') {
        const [val, afterV] = readStr();
        if (val !== null && (depth === 0 || key === 'name' || key === 'id' || key === 'message' || key === 'error')) target[key] = val;
        i = afterV;
      } else if (vch === '{' || vch === '[') {
        if (depth === 0 && vch === '{' && (key === 'toolCall' || key === 'tool_call' || key === 'error')) { out[key] = {}; subKey = key; }
        depth++; i++;
      } else {
        let j = i;
        while (j < s.length && !/[,}\]\s]/.test(s[j])) j++;
        const tok = s.slice(i, j);
        if (depth === 0) {
          if (tok === 'true') out[key] = true;
          else if (tok === 'false') out[key] = false;
          else if (j < s.length && /^-?\d+(?:\.\d+)?$/.test(tok)) out[key] = Number(tok);
        }
        i = j;
      }
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{' || ch === '[') depth++;
    else if ((ch === '}' || ch === ']') && depth > 0) { depth--; if (depth === 0) subKey = null; }
    i++;
  }
  return Object.keys(out).length ? out : null;
}

function extractEnvelope(rawText, argEvent) {
  let parsed = null;
  try {
    const val = JSON.parse(rawText || '');
    if (val && typeof val === 'object' && !Array.isArray(val)) parsed = val;
  } catch {
    parsed = parseTruncatedTopLevel(rawText);
  }
  if (!parsed) return null;

  const rawEvent = (typeof parsed.hookEventName === 'string' && parsed.hookEventName)
    || (typeof parsed.hook_event_name === 'string' && parsed.hook_event_name) || argEvent || '';
  if (!VALID_EVENTS.has(rawEvent)) return null;
  const hookEventName = rawEvent;

  // Depth-safe extraction: read top-level fields + toolCall.name/id only (never scan nested tool payloads).
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const toolCall = isObj(parsed.toolCall) ? parsed.toolCall : isObj(parsed.tool_call) ? parsed.tool_call : null;
  const toolName = (typeof toolCall?.name === 'string' && toolCall.name)
    || (typeof parsed.toolName === 'string' && parsed.toolName)
    || (typeof parsed.tool_name === 'string' && parsed.tool_name) || undefined;
  const toolCallId = (typeof toolCall?.id === 'string' && toolCall.id)
    || (typeof parsed.toolCallId === 'string' && parsed.toolCallId)
    || (typeof parsed.tool_call_id === 'string' && parsed.tool_call_id) || undefined;

  const transcriptPath = (typeof parsed.transcriptPath === 'string' && parsed.transcriptPath)
    || (typeof parsed.transcript_path === 'string' && parsed.transcript_path) || '';
  const artifactDir = (typeof parsed.artifactDirectoryPath === 'string' && parsed.artifactDirectoryPath)
    || (typeof parsed.artifact_directory_path === 'string' && parsed.artifact_directory_path) || '';
  const isAcp = transcriptPath.includes('antigravity-acp') || artifactDir.includes('antigravity-acp');
  const inferredSource = isAcp ? undefined
    : (process.env.AGY_CLI_SESSION === '1' || transcriptPath.includes('antigravity-cli') || artifactDir.includes('antigravity-cli')) ? 'cli'
    : (transcriptPath.includes('antigravity-ide') || artifactDir.includes('antigravity-ide')) ? 'ide' : 'app';

  const env = { v: 2, tsMs: Date.now(), hookEventName, ...(inferredSource ? { source: inferredSource } : {}) };
  const strField = (outKey, ...inKeys) => { for (const k of inKeys) if (typeof parsed[k] === 'string' && parsed[k]) { env[outKey] = parsed[k]; return; } };
  const numField = (outKey, ...inKeys) => { for (const k of inKeys) if (typeof parsed[k] === 'number' && Number.isFinite(parsed[k])) { env[outKey] = parsed[k]; return; } };
  const boolField = (outKey, ...inKeys) => { for (const k of inKeys) if (typeof parsed[k] === 'boolean') { env[outKey] = parsed[k]; return; } };

  strField('conversationId', 'conversationId', 'conversation_id');
  strField('transcriptPath', 'transcriptPath', 'transcript_path');
  strField('artifactDirectoryPath', 'artifactDirectoryPath', 'artifact_directory_path');
  strField('modelName', 'modelName', 'model_name');
  strField('cwd', 'cwd');
  strField('terminationReason', 'terminationReason', 'termination_reason');
  if (toolName) {
    env.toolName = toolName;
    env.toolCall = { name: toolName, ...(toolCallId ? { id: toolCallId } : {}) };
  }
  if (toolCallId) env.toolId = toolCallId;
  numField('stepIdx', 'stepIdx', 'step_idx', 'stepIndex', 'initialNumSteps');
  numField('invocationNum', 'invocationNum', 'invocation_num');
  numField('executionNum', 'executionNum', 'execution_num');
  boolField('fullyIdle', 'fullyIdle', 'fully_idle');
  boolField('continuationActive', 'continuationActive', 'continuation_active');

  const topErr = readTopLevelError(parsed.error);
  if (topErr !== undefined) env.error = topErr;

  return env;
}

function appendToSpool(homeDir, line) {
  try {
    mkdirSync(homeDir, { recursive: true, mode: 0o700 });
    const spoolPath = join(homeDir, 'spool.jsonl');
    const flags = constants.O_WRONLY | constants.O_CREAT | constants.O_APPEND | (constants.O_NOFOLLOW || 0);
    const fd = openSync(spoolPath, flags, 0o600);
    try {
      writeSync(fd, line + '\n', null, 'utf8');
    } finally {
      closeSync(fd);
    }
  } catch {
    // Fail-open strictly
  }
}

function readLiveServerInfo(homeDir) {
  const customHome = Boolean((process.env.AGY_OASIS_HOME || '').trim());
  const candidates = customHome
    ? [
        join(homeDir, 'server_info.json'),
        process.env.PLUGIN_DATA && join(process.env.PLUGIN_DATA, 'server_info.json'),
      ].filter(Boolean)
    : [
        process.env.PLUGIN_DATA && join(process.env.PLUGIN_DATA, 'server_info.json'),
        join(userHome(), '.gemini', 'antigravity', 'plugin_data', 'agy-oasis', 'server_info.json'),
        join(userHome(), '.gemini', 'antigravity-cli', 'plugin_data', 'agy-oasis', 'server_info.json'),
        join(homeDir, 'server_info.json'),
      ].filter(Boolean);

  for (const filePath of candidates) {
    try {
      const info = JSON.parse(readFileSync(filePath, 'utf8'));
      if (!info || typeof info !== 'object') continue;
      if (typeof info.pid === 'number' && info.pid > 0) {
        try {
          process.kill(info.pid, 0);
        } catch (err) {
          if (err && err.code === 'ESRCH') continue;
        }
      }
      if (typeof info.udpPort === 'number' && info.udpPort > 0 && info.udpPort < 65536) {
        return info;
      }
      if (typeof info.port === 'number' && info.port > 0 && info.port < 65536 && typeof info.token === 'string') {
        return info;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function sendUdp(port, payloadBuf) {
  return new Promise((resolve) => {
    try {
      const sock = createSocket('udp4');
      sock.once('error', () => {
        try { sock.close(); } catch {}
        resolve(false);
      });
      sock.send(payloadBuf, port, '127.0.0.1', (err) => {
        try { sock.close(); } catch {}
        resolve(!err);
      });
    } catch {
      resolve(false);
    }
  });
}

function sendHttpIngest(port, token, bodyStr) {
  return new Promise((resolve) => {
    try {
      const req = httpRequest(
        {
          hostname: '127.0.0.1',
          port,
          path: '/ingest',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(bodyStr, 'utf8'),
            'X-Sidecar-Token': token,
          },
          timeout: 220,
        },
        (res) => {
          res.resume();
          resolve(res.statusCode >= 200 && res.statusCode < 300);
        },
      );
      req.once('timeout', () => {
        req.destroy();
        resolve(false);
      });
      req.once('error', () => resolve(false));
      req.end(bodyStr);
    } catch {
      resolve(false);
    }
  });
}

async function deliver(envelope) {
  const homeDir = oasisHome();
  const line = JSON.stringify(envelope);
  const envUdpPort = Number(process.env.AGY_OASIS_UDP_PORT || 0);

  if (Number.isInteger(envUdpPort) && envUdpPort > 0 && envUdpPort < 65536) {
    const ok = await sendUdp(envUdpPort, Buffer.from(line, 'utf8'));
    if (ok) return;
  }

  const info = readLiveServerInfo(homeDir);
  if (info) {
    if (typeof info.udpPort === 'number' && info.udpPort > 0) {
      const ok = await sendUdp(info.udpPort, Buffer.from(line, 'utf8'));
      if (ok) return;
    }
    if (typeof info.port === 'number' && typeof info.token === 'string') {
      const ok = await sendHttpIngest(info.port, info.token, line);
      if (ok) return;
    }
  }

  appendToSpool(homeDir, line);
}

const chunks = [];
let totalBytes = 0, finished = false;
const finish = (rawText) => {
  if (finished) return;
  finished = true;
  clearTimeout(stdinTimer);
  const eventArg = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : '';
  const envelope = extractEnvelope(rawText, eventArg);
  if (!envelope) { process.stdout.write('{}\n'); process.exit(0); return; }
  void deliver(envelope).finally(() => { process.stdout.write('{}\n'); process.exit(0); });
};
const stdinTimer = setTimeout(() => finish(Buffer.concat(chunks).toString('utf8')), 1500);
process.stdin.on('data', (chunk) => {
  if (finished || totalBytes >= MAX_STDIN_BYTES) return;
  const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
  const remain = MAX_STDIN_BYTES - totalBytes;
  chunks.push(buf.length > remain ? buf.subarray(0, remain) : buf);
  totalBytes += Math.min(buf.length, remain);
});
process.stdin.on('end', () => finish(Buffer.concat(chunks).toString('utf8')));
process.stdin.on('error', () => { clearTimeout(stdinTimer); if (!finished) { finished = true; process.stdout.write('{}\n'); process.exit(0); } });
