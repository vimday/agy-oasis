import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server, type Socket } from 'node:net';
import { createCodedError } from '../shared/security.js';
import { appendWslEnv } from './wsl-paths.js';

export * from './wsl-paths.js';

export const WSL_FRAME_OPEN = 1;
export const WSL_FRAME_DATA = 2;
export const WSL_FRAME_END = 3;
export const WSL_FRAME_CLOSE = 4;
export const WSL_FRAME_READY = 5;
export const MAX_WSL_FRAME_BYTES = 16 * 1024 * 1024;
export const MAX_WSL_BUFFER_BYTES = MAX_WSL_FRAME_BYTES + 9;

export interface WslFrame {
  type: number;
  connId: number;
  payload: Buffer;
}

// Binary frame format: [type:1][connId:4BE][len:4BE][payload:len]
export function encodeWslFrame(type: number, connId: number, payload?: Buffer | Uint8Array): Buffer {
  const data = payload && payload.byteLength > 0 ? Buffer.from(payload) : Buffer.alloc(0);
  if (data.length > MAX_WSL_FRAME_BYTES) {
    throw createCodedError('WSL_FRAME_TOO_LARGE', `WSL frame payload exceeds ${MAX_WSL_FRAME_BYTES} bytes`);
  }
  const head = Buffer.allocUnsafe(9);
  head[0] = type & 0xff;
  head.writeUInt32BE(connId >>> 0, 1);
  head.writeUInt32BE(data.length >>> 0, 5);
  return data.length ? Buffer.concat([head, data]) : head;
}

export function decodeWslFrames(
  buf: Buffer,
  maxFrameBytes = MAX_WSL_FRAME_BYTES,
): { frames: WslFrame[]; remainder: Buffer } {
  const maxBufBytes = maxFrameBytes + 9;
  if (buf.length > maxBufBytes) {
    throw createCodedError('WSL_BUFFER_TOO_LARGE', `WSL frame buffer ${buf.length} exceeds ${maxBufBytes} byte limit`);
  }
  const frames: WslFrame[] = [];
  let offset = 0;
  while (buf.length - offset >= 9) {
    const type = buf[offset]!;
    const connId = buf.readUInt32BE(offset + 1);
    const len = buf.readUInt32BE(offset + 5);
    if (len > maxFrameBytes) {
      throw createCodedError('WSL_FRAME_TOO_LARGE', `WSL frame length ${len} exceeds ${maxFrameBytes} byte limit`);
    }
    if (buf.length - offset < 9 + len) break;
    frames.push({ type, connId, payload: Buffer.from(buf.subarray(offset + 9, offset + 9 + len)) });
    offset += 9 + len;
  }
  return { frames, remainder: offset === buf.length ? Buffer.alloc(0) : buf.subarray(offset) };
}

export function rewriteCdpWebSocketUrl(wsUrl: string, winPort: number, localPort: number): string {
  try {
    const parsed = new URL(wsUrl);
    if (Number(parsed.port) === winPort && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')) {
      parsed.hostname = '127.0.0.1';
      parsed.port = String(localPort);
      return parsed.toString();
    }
  } catch {
    // Keep original URL on parse failure
  }
  return wsUrl;
}

const WIN_RELAY_SCRIPT = [
  "const net=require('node:net');",
  'const conns=new Map();let buf=Buffer.alloc(0);',
  'function send(t,id,p){const d=p?Buffer.from(p):Buffer.alloc(0);const h=Buffer.allocUnsafe(9);h[0]=t;h.writeUInt32BE(id>>>0,1);h.writeUInt32BE(d.length>>>0,5);process.stdout.write(d.length?Buffer.concat([h,d]):h);}',
  'function drop(id,n){const s=conns.get(id);if(!s)return;conns.delete(id);try{s.destroy();}catch{}if(n)send(4,id);}',
  'process.stdin.on("data",c=>{buf=buf.length?Buffer.concat([buf,c]):c;while(buf.length>=9){const t=buf[0],id=buf.readUInt32BE(1),l=buf.readUInt32BE(5);if(buf.length<9+l)break;const p=buf.subarray(9,9+l);buf=buf.subarray(9+l);if(t===1){const port=p.length>=2?p.readUInt16BE(0):0;if(port<1||port>65535){send(4,id);continue;}const s=net.createConnection({host:"127.0.0.1",port});s.setNoDelay(true);conns.set(id,s);s.on("data",d=>send(2,id,d));s.on("end",()=>send(3,id));s.on("error",()=>drop(id,true));s.on("close",()=>{if(conns.delete(id))send(4,id);});}else if(t===2){const s=conns.get(id);if(s&&!s.destroyed)s.write(p);}else if(t===3){const s=conns.get(id);if(s&&!s.destroyed)s.end();}else if(t===4){drop(id,false);}}});',
  'process.stdin.on("end",()=>{for(const id of [...conns.keys()])drop(id,false);process.exit(0);});',
  'send(5,0);',
].join('');

export interface WslCdpBridge {
  endpointFor(winPort: number): Promise<{ host: string; port: number }>;
  rewriteTargets<T extends { webSocketDebuggerUrl?: string }>(targets: T[], winPort: number): T[];
  close(): Promise<void>;
}

export function createWslCdpBridge(options: {
  resolveRuntime?: () => { command: string; extraEnv?: Record<string, string> };
  spawnFn?: typeof spawn;
  env?: NodeJS.ProcessEnv;
  readyTimeoutMs?: number;
} = {}): WslCdpBridge {
  const resolveRuntime = options.resolveRuntime ?? (() => ({ command: 'node.exe', extraEnv: {} }));
  const spawnFn = options.spawnFn ?? spawn;
  const env = options.env ?? process.env;
  const readyTimeoutMs = options.readyTimeoutMs ?? 6000;

  let server: Server | null = null;
  let localPort = 0;
  let targetPort = 0;
  let worker: ChildProcess | null = null;
  let workerReady: Promise<ChildProcess> | null = null;
  let cancelWorkerReady: ((err?: Error) => void) | null = null;
  let rxBuf: Buffer = Buffer.alloc(0);
  let nextId = 1;
  let closed = false;
  const sockets = new Map<number, Socket>();

  const teardownSockets = () => {
    for (const sock of sockets.values()) sock.destroy();
    sockets.clear();
  };

  const handleFrame = (f: WslFrame) => {
    const sock = sockets.get(f.connId);
    if (!sock) return;
    if (f.type === WSL_FRAME_DATA && !sock.destroyed) sock.write(f.payload);
    else if (f.type === WSL_FRAME_END && !sock.destroyed) sock.end();
    else if (f.type === WSL_FRAME_CLOSE) {
      sockets.delete(f.connId);
      sock.destroy();
    }
  };

  const abortWorker = (child: ChildProcess, err?: Error) => {
    rxBuf = Buffer.alloc(0);
    if (worker === child) { worker = null; workerReady = null; }
    teardownSockets();
    cancelWorkerReady?.(err);
    try { child.kill(); } catch {}
  };

  const dispatchFrames = (child: ChildProcess, chunk: Buffer) => {
    try {
      rxBuf = rxBuf.length ? Buffer.concat([rxBuf, chunk]) : Buffer.from(chunk);
      const { frames, remainder } = decodeWslFrames(rxBuf);
      rxBuf = remainder;
      for (const f of frames) handleFrame(f);
    } catch (err) {
      abortWorker(child, err instanceof Error ? err : new Error(String(err)));
    }
  };

  const ensureWorker = (): Promise<ChildProcess> => {
    if (closed) return Promise.reject(createCodedError('WSL_BRIDGE_CLOSED', 'WSL CDP bridge is closed'));
    if (worker && !worker.killed && worker.exitCode === null && workerReady) return workerReady;
    const runtime = resolveRuntime();
    const extraKeys = Object.keys(runtime.extraEnv || {});
    const childEnv = extraKeys.length ? appendWslEnv({ ...env, ...runtime.extraEnv }, extraKeys) : env;
    rxBuf = Buffer.alloc(0);
    const child = spawnFn(runtime.command, ['-e', WIN_RELAY_SCRIPT], {
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
      env: childEnv,
    });
    child.stdin?.on('error', () => {});
    worker = child;
    workerReady = new Promise<ChildProcess>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cancelWorkerReady = null;
        child.kill();
        reject(createCodedError('WSL_BRIDGE_TIMEOUT', 'WSL CDP relay failed to report ready'));
      }, readyTimeoutMs);
      timer.unref?.();
      const finish = (ok: boolean, err?: Error) => {
        if (settled) return;
        settled = true;
        cancelWorkerReady = null;
        clearTimeout(timer);
        if (ok) resolve(child);
        else reject(err ?? createCodedError('WSL_BRIDGE_FAILED', 'WSL CDP relay exited'));
      };
      cancelWorkerReady = (err?: Error) => finish(false, err);
      child.stdout?.on('data', (chunk: Buffer) => {
        if (!settled) {
          try {
            rxBuf = rxBuf.length ? Buffer.concat([rxBuf, chunk]) : Buffer.from(chunk);
            const { frames, remainder } = decodeWslFrames(rxBuf);
            if (frames.length > 0) {
              rxBuf = remainder;
              finish(true);
              for (const f of frames) {
                if (f.type !== WSL_FRAME_READY) handleFrame(f);
              }
            }
          } catch (err) {
            abortWorker(child, err instanceof Error ? err : new Error(String(err)));
          }
          return;
        }
        dispatchFrames(child, chunk);
      });
      child.once('error', (err) => {
        if (worker === child) { worker = null; workerReady = null; }
        teardownSockets();
        finish(false, err);
      });
      child.once('exit', () => {
        if (worker === child) { worker = null; workerReady = null; }
        teardownSockets();
        finish(false);
      });
    });
    return workerReady;
  };

  const ensureServer = (): Promise<number> => {
    if (server && localPort) return Promise.resolve(localPort);
    return new Promise((resolve, reject) => {
      const srv = createServer((sock) => {
        sock.setNoDelay(true);
        const port = targetPort;
        if (!port || closed) { sock.destroy(); return; }
        const id = nextId++;
        if (nextId >= 0x7fffffff) nextId = 1;
        sockets.set(id, sock);
        const portBuf = Buffer.allocUnsafe(2);
        portBuf.writeUInt16BE(port, 0);
        const pendingChunks: Buffer[] = [];
        let opened = false;
        let endedBeforeOpen = false;
        const send = (frame: Buffer) => {
          if (worker?.stdin && !worker.stdin.destroyed) worker.stdin.write(frame);
        };
        sock.on('data', (chunk: Buffer) => {
          if (!opened) pendingChunks.push(chunk);
          else send(encodeWslFrame(WSL_FRAME_DATA, id, chunk));
        });
        sock.on('end', () => {
          if (!opened) endedBeforeOpen = true;
          else send(encodeWslFrame(WSL_FRAME_END, id));
        });
        sock.on('error', () => {
          if (sockets.delete(id) && opened) send(encodeWslFrame(WSL_FRAME_CLOSE, id));
          sock.destroy();
        });
        sock.on('close', () => {
          if (sockets.delete(id) && opened) send(encodeWslFrame(WSL_FRAME_CLOSE, id));
        });
        ensureWorker()
          .then(() => {
            if (!sockets.has(id) || sock.destroyed) return;
            opened = true;
            send(encodeWslFrame(WSL_FRAME_OPEN, id, portBuf));
            for (const c of pendingChunks) send(encodeWslFrame(WSL_FRAME_DATA, id, c));
            pendingChunks.length = 0;
            if (endedBeforeOpen) send(encodeWslFrame(WSL_FRAME_END, id));
          })
          .catch(() => {
            sockets.delete(id);
            sock.destroy();
          });
      });
      srv.once('error', reject);
      srv.listen(0, '127.0.0.1', () => {
        const addr = srv.address();
        server = srv;
        localPort = typeof addr === 'object' && addr ? addr.port : 0;
        resolve(localPort);
      });
    });
  };

  return {
    async endpointFor(winPort: number) {
      if (!Number.isInteger(winPort) || winPort < 1 || winPort > 65535) {
        throw createCodedError('INVALID_PORT', 'Invalid Windows CDP port');
      }
      targetPort = winPort;
      await ensureWorker();
      const port = await ensureServer();
      return { host: '127.0.0.1', port };
    },
    rewriteTargets(targets, winPort) {
      if (!localPort) return targets;
      return targets.map((t) => (t.webSocketDebuggerUrl
        ? { ...t, webSocketDebuggerUrl: rewriteCdpWebSocketUrl(t.webSocketDebuggerUrl, winPort, localPort) }
        : t));
    },
    async close() {
      closed = true;
      cancelWorkerReady?.(createCodedError('WSL_BRIDGE_CLOSED', 'WSL CDP bridge closed'));
      teardownSockets();
      if (worker) {
        const c = worker;
        worker = null;
        workerReady = null;
        c.stdin?.end();
        c.kill();
      }
      if (server) {
        const s = server;
        server = null;
        localPort = 0;
        await new Promise<void>((r) => s.close(() => r()));
      }
    },
  };
}
