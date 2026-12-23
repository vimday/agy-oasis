import {
  chmodSync,
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import { isPidAlive } from './server-info.js';

const activeLocalSockets = new Set<string>();
let localSocketSeq = 0;

export interface AllocatedUnixSocket {
  publicPath: string;
  bindPath: string;
  ownName: string;
}

function cleanupDeadPidSockets(dir: string, stem: string): void {
  try {
    if (!existsSync(dir)) return;
    const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${escaped}\\.(\\d+)(?:\\.\\d+)?\\.sock$`);
    for (const name of readdirSync(dir)) {
      const m = re.exec(name);
      if (!m) continue;
      const pid = Number.parseInt(m[1]!, 10);
      if (!isPidAlive(pid)) {
        try { unlinkSync(join(dir, name)); } catch {}
      }
    }
  } catch {}
}

export function allocateUnixHookSocket(publicEndpoint: string): AllocatedUnixSocket {
  const dir = dirname(publicEndpoint);
  const pubName = basename(publicEndpoint);
  const stem = pubName.endsWith('.sock') ? pubName.slice(0, -5) : pubName;
  cleanupDeadPidSockets(dir, stem);

  let ownName = `${stem}.${process.pid}.sock`;
  let bindPath = join(dir, ownName);
  while (activeLocalSockets.has(bindPath)) {
    localSocketSeq += 1;
    ownName = `${stem}.${process.pid}.${localSocketSeq}.sock`;
    bindPath = join(dir, ownName);
  }
  activeLocalSockets.add(bindPath);
  try {
    if (lstatSync(bindPath, { throwIfNoEntry: false })) unlinkSync(bindPath);
  } catch {}
  return { publicPath: publicEndpoint, bindPath, ownName };
}

export function publishUnixHookSocket(alloc: AllocatedUnixSocket): void {
  try { chmodSync(alloc.bindPath, 0o600); } catch {}
  const dir = dirname(alloc.publicPath);
  const tmpLink = join(dir, `.${alloc.ownName}.${randomUUID().slice(0, 8)}.link`);
  try {
    symlinkSync(alloc.ownName, tmpLink);
    renameSync(tmpLink, alloc.publicPath);
  } catch (err) {
    try { unlinkSync(tmpLink); } catch {}
    throw err;
  }
}

export function abortUnixHookSocket(alloc: AllocatedUnixSocket): void {
  activeLocalSockets.delete(alloc.bindPath);
  try {
    if (lstatSync(alloc.bindPath, { throwIfNoEntry: false })) unlinkSync(alloc.bindPath);
  } catch {}
}

export function releaseUnixHookSocket(alloc: AllocatedUnixSocket): void {
  try {
    if (readlinkSync(alloc.publicPath) === alloc.ownName) {
      unlinkSync(alloc.publicPath);
    }
  } catch {}
  activeLocalSockets.delete(alloc.bindPath);
}

export function writeUdpPortEndpointFile(oasisHome: string, port: number): string | null {
  if (!Number.isInteger(port) || port <= 0) return null;
  const target = join(oasisHome, 'udp.port');
  const tmp = `${target}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tmp, `${port} ${process.pid}\n`, { mode: 0o600, encoding: 'utf8' });
    renameSync(tmp, target);
    if (process.platform !== 'win32') { try { chmodSync(target, 0o600); } catch {} }
    return target;
  } catch {
    try { unlinkSync(tmp); } catch {}
    return null;
  }
}

export function cleanupUdpPortEndpointFile(filePath: string, expectedPort: number): void {
  try {
    if (readFileSync(filePath, 'utf8').trim().split(/\s+/)[0] === String(expectedPort)) {
      unlinkSync(filePath);
    }
  } catch {}
}
