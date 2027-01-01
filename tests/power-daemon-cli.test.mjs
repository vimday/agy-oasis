import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import vm from 'node:vm';
import { crc32, deflateRawSync } from 'node:zlib';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, pbFieldBytes, pbFieldVarint, pbMessage, rmTempDir, ROOT } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const store = await loadWorkspaceModule('store');
const proxy = await loadWorkspaceModule('power-services', 'proxy/index');
const preview = await loadWorkspaceModule('power-services', 'preview/index');
const aiAssist = await loadWorkspaceModule('power-services', 'ai-assist/index');
const externalAgents = await loadWorkspaceModule('power-services', 'external-agents/index');
const accounts = await loadWorkspaceModule('power-services', 'accounts/index');
const remoteSync = await loadWorkspaceModule('power-services', 'remote-sync/index');
const sessionOps = await loadWorkspaceModule('power-services', 'session-ops/index');
const daemon = await loadWorkspaceModule('daemon');
const hostBridge = await loadWorkspaceModule('host-bridge');
const studioUi = await loadWorkspaceModule('studio-ui');
const cliMod = await loadWorkspaceModule('cli', 'entry');

const IS_WIN = process.platform === 'win32';

function trySymlinkSync(target, linkPath) {
  try {
    fs.symlinkSync(target, linkPath);
    return true;
  } catch (err) {
    if (IS_WIN && err && (err.code === 'EPERM' || err.code === 'EACCES')) {
      return false;
    }
    throw err;
  }
}

/**
 * Minimal pure-Node ZIP builder for independent synthetic XLSX & ZIP-bomb tests.
 */
function buildSyntheticZip(files, options = {}) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const item of files) {
    const nameBuf = Buffer.from(item.name, 'utf8');
    const rawData = Buffer.isBuffer(item.data) ? item.data : Buffer.from(item.data, 'utf8');
    const method = item.deflate ? 8 : 0;
    const compData = item.deflate ? deflateRawSync(rawData) : rawData;
    const checksum = crc32(rawData) >>> 0;
    const declaredUncomp = item.overrideUncompressedSize ?? rawData.length;

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // UTF-8
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(checksum, 14);
    lh.writeUInt32LE(compData.length, 18);
    lh.writeUInt32LE(declaredUncomp, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    localParts.push(lh, nameBuf, compData);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(checksum, 16);
    cd.writeUInt32LE(compData.length, 20);
    cd.writeUInt32LE(declaredUncomp, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    cdParts.push(cd, nameBuf);

    offset += lh.length + nameBuf.length + compData.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(options.overrideEntryCount ?? files.length, 8);
  eocd.writeUInt16LE(options.overrideEntryCount ?? files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

describe('Suite 5: @agy-oasis/power-services, Sidecar Daemon, Thin MCP & CLI', () => {
  describe('Proxy HTTP CONNECT & RFC 1928 SOCKS5/5h Protocol Parsers', () => {
    it('builds and parses HTTP CONNECT requests and responses (with Basic auth & rejection)', () => {
      const req = proxy.buildHttpConnectRequest('api.example.com', 443, 'alice', 's3cr3t');
      const reqStr = req.toString('utf8');
      assert.ok(reqStr.startsWith('CONNECT api.example.com:443 HTTP/1.1\r\n'));
      assert.ok(reqStr.includes('Proxy-Authorization: Basic '));
      assert.ok(reqStr.endsWith('\r\n\r\n'));

      const okResp = proxy.parseHttpConnectResponse(
        Buffer.from('HTTP/1.1 200 Connection Established\r\nProxy-Agent: test\r\n\r\n'),
      );
      assert.equal(okResp.statusCode, 200);

      const partial = proxy.parseHttpConnectResponse(Buffer.from('HTTP/1.1 200 OK\r\n'));
      assert.equal(partial, null);

      const errResp = proxy.parseHttpConnectResponse(
        Buffer.from('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n'),
      );
      assert.equal(errResp.statusCode, 407);
    });

    it('encodes RFC 1928 SOCKS5 CONNECT packets for IPv4, IPv6, and domain targets and parses replies', () => {
      // Domain target (ATYP = 0x03)
      const domPkt = proxy.buildSocks5ConnectPacket('example.org', 443);
      assert.equal(domPkt[0], 0x05);
      assert.equal(domPkt[1], 0x01); // CONNECT
      assert.equal(domPkt[3], 0x03); // DOMAIN
      assert.equal(domPkt[4], 'example.org'.length);
      assert.equal(domPkt.readUInt16BE(domPkt.length - 2), 443);

      // IPv4 target (ATYP = 0x01)
      const v4Pkt = proxy.buildSocks5ConnectPacket('127.0.0.1', 8080);
      assert.equal(v4Pkt[3], 0x01);
      assert.deepEqual([...v4Pkt.subarray(4, 8)], [127, 0, 0, 1]);
      assert.equal(v4Pkt.readUInt16BE(8), 8080);

      // IPv6 target (ATYP = 0x04)
      const v6Pkt = proxy.buildSocks5ConnectPacket('::1', 8443);
      assert.equal(v6Pkt[3], 0x04);
      assert.equal(v6Pkt.length, 4 + 16 + 2);
      assert.equal(v6Pkt[19], 1);
      assert.equal(v6Pkt.readUInt16BE(20), 8443);

      // Parse IPv4 success reply
      const replyBuf = Buffer.from([0x05, 0x00, 0x00, 0x01, 127, 0, 0, 1, 0x1f, 0x90]);
      const parsed = proxy.parseSocks5Reply(replyBuf);
      assert.equal(parsed.version, 0x05);
      assert.equal(parsed.rep, 0x00);

      // Incomplete reply returns null
      assert.equal(proxy.parseSocks5Reply(Buffer.from([0x05, 0x00, 0x00])), null);

      // Chromium args + GODEBUG env
      const spec = proxy.proxySpecFromSettings({
        proxyEnabled: true,
        proxyUrl: 'socks5h://127.0.0.1:1080',
        proxyBypass: 'localhost,127.0.0.1',
        proxyForceHttp1: true,
      });
      const args = proxy.chromiumProxyArgs(spec);
      assert.ok(args.includes('--proxy-server=socks5://127.0.0.1:1080'));
      assert.ok(args.some((a) => a.startsWith('--proxy-bypass-list=')));
      const env = proxy.buildProxyProcessEnv(spec, {});
      assert.ok(env.GODEBUG?.includes('http2client=0'));
    });
  });

  describe('Pure-Node XLSX/CSV Preview, ZIP-Bomb & Workspace Path-Jail Security', () => {
    it('parses synthetic XLSX and CSV files with pagination and search', () => {
      const csv = preview.parseDelimitedBuffer(
        Buffer.from('Name,Role,Score\n"Ada, L.",Engineer,99\nBob,Designer,88\nCarol,Engineer,95\n'),
        { ext: '.csv', query: 'Engineer', rowOffset: 0, rowLimit: 10 },
      );
      assert.equal(csv.format, 'csv');
      assert.equal(csv.totalRows, 4);
      assert.equal(csv.matchedRows, 2);
      assert.equal(csv.rows[0][0], 'Ada, L.');
      assert.equal(csv.rows[1][0], 'Carol');

      const xlsxBuf = buildSyntheticZip([
        {
          name: 'xl/sharedStrings.xml',
          data: '<sst><si><t>Model</t></si><si><t>Gemini 4</t></si></sst>',
          deflate: true,
        },
        {
          name: 'xl/workbook.xml',
          data: '<workbook><sheets><sheet name="Metrics" r:id="rId1"/></sheets></workbook>',
          deflate: true,
        },
        {
          name: 'xl/_rels/workbook.xml.rels',
          data: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
          deflate: true,
        },
        {
          name: 'xl/worksheets/sheet1.xml',
          data: '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>42</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"><v>99</v></c></row></sheetData></worksheet>',
          deflate: true,
        },
      ]);

      const sheet = preview.parseXlsxBuffer(xlsxBuf);
      assert.equal(sheet.format, 'xlsx');
      assert.equal(sheet.activeSheetName, 'Metrics');
      assert.deepEqual(sheet.rows, [
        ['Model', '42'],
        ['Gemini 4', '99'],
      ]);
    });

    it('rejects ZIP bombs (>32 MiB single entry, >64 MiB total), ZIP path traversal, and workspace symlink escapes', () => {
      // 1. Entry claiming 40 MiB uncompressed (>32 MiB cap)
      const bombEntry = buildSyntheticZip([
        { name: 'xl/workbook.xml', data: 'tiny', overrideUncompressedSize: 40 * 1024 * 1024 },
      ]);
      assert.throws(() => preview.readZipEntries(bombEntry), /32 MiB|ZIP_BOMB/i);

      // 2. Three entries each 25 MiB -> 75 MiB total (>64 MiB cap)
      const bombTotal = buildSyntheticZip([
        { name: 'a.xml', data: 'a', overrideUncompressedSize: 25 * 1024 * 1024 },
        { name: 'b.xml', data: 'b', overrideUncompressedSize: 25 * 1024 * 1024 },
        { name: 'c.xml', data: 'c', overrideUncompressedSize: 25 * 1024 * 1024 },
      ]);
      assert.throws(() => preview.readZipEntries(bombTotal), /64 MiB|ZIP_BOMB/i);

      // 3. ZIP entry path traversal
      const traversalZip = buildSyntheticZip([{ name: '../escape.txt', data: 'pwn' }]);
      assert.throws(() => preview.readZipEntries(traversalZip), /Unsafe|ZIP_UNSAFE_PATH/i);

      // 4. Workspace path jail & symlink escape on previewSpreadsheetFile
      const wsRoot = makeTempDir('oasis-ws-jail-');
      const outside = makeTempDir('oasis-outside-');
      try {
        const outsideCsv = path.join(outside, 'secret.csv');
        fs.writeFileSync(outsideCsv, 'secret,value\ntoken,123\n');

        const linkInside = path.join(wsRoot, 'escape.csv');
        const createdLink = trySymlinkSync(outsideCsv, linkInside);

        assert.throws(
          () => preview.previewSpreadsheetFile(outsideCsv, { allowedWorkspaceRoots: [wsRoot] }),
        );
        if (createdLink) {
          assert.throws(
            () => preview.previewSpreadsheetFile(linkInside, { allowedWorkspaceRoots: [wsRoot] }),
          );
        }

        // Legitimate file inside workspace succeeds
        const validCsv = path.join(wsRoot, 'ok.csv');
        fs.writeFileSync(validCsv, 'k,v\nalpha,1\n');
        const res = preview.previewSpreadsheetFile(validCsv, { allowedWorkspaceRoots: [wsRoot] });
        assert.equal(res.totalRows, 2);
      } finally {
        rmTempDir(wsRoot);
        rmTempDir(outside);
      }
    });

    it('enforces tokenized LocalHtmlPreviewStore realpath jail and rejects Service-Worker headers over HTTP', async () => {
      const wsRoot = makeTempDir('oasis-html-jail-');
      const server = http.createServer();
      try {
        const htmlFile = path.join(wsRoot, 'index.html');
        fs.writeFileSync(htmlFile, '<html><body>Hello Oasis</body></html>');
        const store = preview.createLocalHtmlPreviewStore();
        const reg = store.register(htmlFile);
        assert.match(reg.token, /^[0-9a-f]{32}$/);
        assert.ok(store.resolveRequest(reg.urlPath));
        assert.equal(store.resolveRequest(`/local-html/${reg.token}/../index.html`), null);

        server.on('request', (req, res) => {
          if (!store.handleRequest(req, res)) {
            res.writeHead(404);
            res.end();
          }
        });
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address();

        // Normal GET succeeds
        const okRes = await fetch(`http://127.0.0.1:${port}${reg.urlPath}`);
        assert.equal(okRes.status, 200);
        assert.equal((await okRes.text()).includes('Hello Oasis'), true);

        // Service-Worker header is strictly rejected with 403
        const swRes = await fetch(`http://127.0.0.1:${port}${reg.urlPath}`, {
          headers: { 'Service-Worker': 'script' },
        });
        assert.equal(swRes.status, 403);
      } finally {
        server.close();
        rmTempDir(wsRoot);
      }
    });
  });

  describe('4-Protocol AI Provider Request Builders & Auto-Downgrade Client', () => {
    it('builds canonical requests for openai, openai-responses, anthropic, and gemini', () => {
      const messages = [
        { role: 'system', content: 'Be concise.' },
        { role: 'user', content: 'Hello Oasis' },
      ];

      const oai = aiAssist.buildLlmRequest(
        { id: 'p1', protocol: 'openai', model: 'gpt-5', reasoningEffort: 'high' },
        { messages, maxTokens: 512, temperature: 0.7 },
        'sk-test',
      );
      assert.ok(oai.url.endsWith('/chat/completions'));
      assert.equal(oai.headers.Authorization, 'Bearer sk-test');
      assert.equal(oai.body.max_completion_tokens, 1024); // boosted for reasoning
      assert.equal(oai.body.temperature, undefined); // omitted on modern GPT with reasoning

      const oaiResp = aiAssist.buildLlmRequest(
        { id: 'p2', protocol: 'openai-responses', model: 'gpt-5-mini' },
        { messages, maxTokens: 500 },
        'sk-resp',
      );
      assert.ok(oaiResp.url.endsWith('/responses'));
      assert.equal(oaiResp.body.instructions, 'Be concise.');
      assert.equal(oaiResp.body.max_output_tokens, 500);

      const ant = aiAssist.buildLlmRequest(
        { id: 'p3', protocol: 'anthropic', model: 'claude-sonnet-4-6', reasoningEffort: 'low' },
        { messages },
        'sk-ant',
      );
      assert.ok(ant.url.endsWith('/messages'));
      assert.equal(ant.headers['x-api-key'], 'sk-ant');
      assert.equal(ant.body.system, 'Be concise.');
      assert.deepEqual(ant.body.thinking, { type: 'enabled', budget_tokens: 2048 });

      const gem = aiAssist.buildLlmRequest(
        { id: 'p4', protocol: 'gemini', model: 'gemini-2.5-flash' },
        { messages, maxTokens: 300 },
        'AIza-test',
      );
      assert.ok(gem.url.includes('gemini-2.5-flash:generateContent'));
      assert.equal(gem.headers['x-goog-api-key'], 'AIza-test');
    });

    it('auto-downgrades rejected parameters and caches downgrade flags in UnifiedLlmClient', async () => {
      let calls = 0;
      const client = new aiAssist.UnifiedLlmClient({
        fetchFn: async (_url, init) => {
          calls += 1;
          const body = JSON.parse(init.body);
          if (body.temperature !== undefined) {
            return new Response('Unsupported parameter: temperature is not allowed', { status: 400 });
          }
          return new Response(
            JSON.stringify({ choices: [{ message: { content: 'downgraded-ok' }, finish_reason: 'stop' }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        },
      });

      const res = await client.complete(
        { id: 'p-down', protocol: 'openai', model: 'gpt-4o', apiKey: 'sk-1' },
        { messages: [{ role: 'user', content: 'hi' }], temperature: 0.5 },
      );
      assert.equal(res.text, 'downgraded-ok');
      assert.equal(calls, 2);

      // Second call uses cached downgrade (only 1 HTTP request!)
      const res2 = await client.complete(
        { id: 'p-down', protocol: 'openai', model: 'gpt-4o', apiKey: 'sk-1' },
        { messages: [{ role: 'user', content: 'hi again' }], temperature: 0.5 },
      );
      assert.equal(res2.text, 'downgraded-ok');
      assert.equal(calls, 3);
    });
  });

  describe('External Agent Backends, Companion Adapter Validation & WakeupCoordinator', () => {
    it('claims worker, invokes agentapi send-message on completion, redacts secrets, and reconciles dead PIDs', async () => {
      const sentCalls = [];
      const store = new externalAgents.InMemoryWakeupStore();
      const coord = new externalAgents.WakeupCoordinator({
        store,
        env: { ANTIGRAVITY_AGENTAPI_EXE: '/fake/agentapi' },
        checkPidAlive: (pid) => pid === 99999,
        execFn: async (exe, args) => {
          sentCalls.push({ exe, args });
          return { stdout: 'ok', stderr: '' };
        },
      });

      const w1 = coord.claimWorker({
        ownerConversationId: 'conv_abc_123',
        backendId: 'codex',
        role: 'Verifier Helper',
        pid: 99999,
      });
      assert.equal(w1.status, 'running');

      const { record, wakeResult } = await coord.completeWorker(w1.workerId, {
        status: 'completed',
        summary: 'Finished! Token sk-proj-1234567890abcdefghijklmnop should be redacted.',
      });
      assert.equal(wakeResult.ok, true);
      assert.ok(record.wokeOwnerAtMs > 0);
      assert.equal(sentCalls.length, 1);
      assert.equal(sentCalls[0].exe, '/fake/agentapi');
      assert.equal(sentCalls[0].args[0], 'agentapi');
      assert.equal(sentCalls[0].args[1], 'send-message');
      assert.equal(sentCalls[0].args.includes('conv_abc_123'), true);
      assert.equal(
        sentCalls[0].args.join(' ').includes('sk-proj-1234567890abcdefghijklmnop'),
        false,
        'Secret must be redacted before agentapi wakeup',
      );

      // Dead worker reconciliation
      const dead = coord.claimWorker({
        ownerConversationId: 'conv_abc_123',
        backendId: 'claude',
        pid: 42424, // checkPidAlive returns false
      });
      const reaped = await coord.reconcileDeadWorkers();
      assert.equal(reaped.length, 1);
      assert.equal(reaped[0].workerId, dead.workerId);
      assert.equal(reaped[0].status, 'stale');
    });

    it('ExternalWorkerOrchestrator runs real async worker transition (running -> completed) & blocking waitWorkers', async () => {
      const woke = [];
      const tmp = makeTempDir('oasis-orch-test-');
      const db = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
      const { createOasisWakeupStore } = await loadWorkspaceModule('power-services', 'oasis-adapters');
      try {
        const wakeupStore = createOasisWakeupStore(db);
        const wakeup = new externalAgents.WakeupCoordinator({
          store: wakeupStore,
          env: { ANTIGRAVITY_AGENTAPI_EXE: '/fake/agentapi' },
          execFn: async (_exe, args) => {
            woke.push(args);
            return { stdout: 'ok', stderr: '' };
          },
        });
        const asyncBackend = {
          id: 'mock-async',
          kind: 'companion-adapter',
          displayName: 'Mock Async Worker',
          async run(req) {
            req.onSpawn?.(process.pid);
            await new Promise((r) => setTimeout(r, 70));
            return {
              ok: true,
              backendId: 'mock-async',
              kind: 'companion-adapter',
              text: `done:${req.prompt}`,
              durationMs: 70,
            };
          },
        };
        const orch = new externalAgents.ExternalWorkerOrchestrator({
          backends: new Map([['mock-async', asyncBackend]]),
          store: wakeupStore,
          wakeup,
        });

        const started = orch.runWorker({
          backend: 'mock-async',
          prompt: 'verify-async',
          ownerConversationId: 'conv-parent-1',
        });
        assert.equal(started.status, 'running');

        const t0 = Date.now();
        const waited = await orch.waitWorkers({ workerIds: [started.workerId], until: 'all', waitMs: 3000 });
        const elapsed = Date.now() - t0;
        assert.equal(waited.timedOut, false);
        assert.ok(elapsed >= 45, `waitWorkers must genuinely await completion (elapsed=${elapsed}ms)`);
        assert.deepEqual(waited.completedIds, [started.workerId]);
        assert.equal(waited.workers[0].status, 'completed');
        assert.match(waited.workers[0].summary ?? '', /done:verify-async/);
        assert.equal(woke.length, 1, 'Expected agentapi wakeup on async worker completion');
        orch.dispose();
      } finally {
        db.close();
        rmTempDir(tmp);
      }
    });

    it('rejects unsafe conversationIds and symlinked CompanionModAdapter manifests', () => {
      assert.equal(externalAgents.sanitizeWakeConversationId('--inject-flag'), '');
      assert.equal(externalAgents.sanitizeWakeConversationId('../escape'), '');
      assert.equal(externalAgents.sanitizeWakeConversationId('conv-ok_1'), 'conv-ok_1');

      const dir = makeTempDir('oasis-companion-');
      try {
        const target = path.join(dir, 'real.json');
        fs.writeFileSync(target, JSON.stringify({ schemaVersion: 1, id: 'mod1', command: 'echo' }));
        const link = path.join(dir, 'subagent-adapter.json');
        if (trySymlinkSync(target, link)) {
          assert.throws(() => externalAgents.loadCompanionAdapterManifest(link));
        }
      } finally {
        rmTempDir(dir);
      }
    });
  });

  describe('Accounts Auto-Switch Cooldown & WSL Binary Frame Codec', () => {
    it('enforces cooldown and quarantine when ranking auto-switch candidates', () => {
      const now = 1_700_000_000_000;
      const acctList = [
        {
          id: 'cur',
          hasCredential: true,
          groups: [{ key: 'gemini', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.04 }] }],
        },
        {
          id: 'quarantined',
          hasCredential: true,
          refreshHash: 'bad-hash',
          groups: [{ key: 'gemini', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 1.0 }] }],
        },
        {
          id: 'healthy',
          hasCredential: true,
          refreshHash: 'good-hash',
          groups: [{ key: 'gemini', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.85 }] }],
        },
      ];
      const cand = accounts.selectAutoSwitchCandidate(acctList, 'cur', 'gemini', now, {
        lastSwitchAtMs: now - 300_000,
        cooldownMs: 120_000,
        quarantinedRefreshHashes: new Set(['bad-hash']),
      });
      assert.equal(cand?.id, 'healthy');

      // Within 120s cooldown returns null
      const blocked = accounts.selectAutoSwitchCandidate(acctList, 'cur', 'gemini', now, {
        lastSwitchAtMs: now - 30_000,
        cooldownMs: 120_000,
      });
      assert.equal(blocked, null);
    });

    it('round-trips WSL2 binary TCP-over-stdio multiplexed frames cleanly across partial chunks', () => {
      const f1 = remoteSync.encodeWslFrame(1, 42, Buffer.from('hello'));
      const f2 = remoteSync.encodeWslFrame(2, 42, Buffer.from('world!'));
      const combined = Buffer.concat([f1, f2]);
      const cut = 7; // split right in the middle of frame 1
      const step1 = remoteSync.decodeWslFrames(combined.subarray(0, cut));
      assert.equal(step1.frames.length, 0);
      const step2 = remoteSync.decodeWslFrames(Buffer.concat([step1.remainder, combined.subarray(cut)]));
      assert.equal(step2.frames.length, 2);
      assert.equal(step2.frames[0].connId, 42);
      assert.equal(step2.frames[0].payload.toString('utf8'), 'hello');
      assert.equal(step2.frames[1].payload.toString('utf8'), 'world!');
    });
  });

  describe('V2.0 Session Ops: Real Transcript Export MD, History Search, Fork & Turn-1 Edit', () => {
    it('unwraps <USER_REQUEST>, skips interrupted-stream errors, pairs PLANNER_RESPONSE.tool_calls + GENERIC + ERROR_MESSAGE, and falls back to transcript_full.jsonl', () => {
      const tmp = makeTempDir('oasis-export-v2-');
      try {
        const logsDir = path.join(tmp, 'brain', 'conv-real-1', '.system_generated', 'logs');
        fs.mkdirSync(logsDir, { recursive: true });

        const lines = [
          // Interrupted-stream USER_INPUT error record should be skipped!
          JSON.stringify({ step_index: 0, type: 'USER_INPUT', content: 'Error: The stream was interrupted before completion.' }),
          // Real USER_INPUT wrapped in <USER_REQUEST> with <ADDITIONAL_METADATA>
          JSON.stringify({
            step_index: 1,
            type: 'USER_INPUT',
            content: '<ADDITIONAL_METADATA>cwd=/tmp</ADDITIONAL_METADATA><USER_REQUEST>Deploy Oasis V2</USER_REQUEST>',
          }),
          // Real Antigravity PLANNER_RESPONSE with tool_calls array + thinking
          JSON.stringify({
            step_index: 2,
            type: 'PLANNER_RESPONSE',
            content: 'Running build verification now.',
            thinking: 'Check build first.',
            tool_calls: [{ id: 'call-1', name: 'run_command', args: JSON.stringify({ CommandLine: 'npm run build --strict' }) }],
          }),
          // Paired GENERIC tool result step
          JSON.stringify({ step_index: 3, type: 'GENERIC', tool_call_id: 'call-1', content: 'BUILD_OK_123' }),
          // Standalone ERROR_MESSAGE step
          JSON.stringify({ step_index: 4, type: 'ERROR_MESSAGE', error: 'Transient network hiccup' }),
        ];
        fs.writeFileSync(path.join(logsDir, 'transcript.jsonl'), lines.join('\n') + '\n');

        const exported = sessionOps.exportConversationMarkdown('conv-real-1', {
          appDataDir: tmp,
          includeToolOutputs: true,
          includeThinking: true,
        });
        assert.equal(exported.ok, true);
        assert.equal(exported.turnCount, 1);
        assert.ok(exported.filename.endsWith('.md'));
        assert.ok(exported.bytes > 0);
        assert.ok(exported.markdown.includes('Deploy Oasis V2'), 'Must unwrap <USER_REQUEST>');
        assert.equal(exported.markdown.includes('<ADDITIONAL_METADATA>'), false, 'Must strip <ADDITIONAL_METADATA>');
        assert.equal(exported.markdown.includes('The stream was interrupted'), false, 'Must skip interrupted-stream error input');
        assert.ok(exported.markdown.includes('run_command'), 'Must extract PLANNER_RESPONSE.tool_calls');
        assert.ok(exported.markdown.includes('BUILD_OK_123'), 'Must pair GENERIC tool result');
        assert.ok(exported.markdown.includes('Transient network hiccup'), 'Must include ERROR_MESSAGE');
        assert.ok(exported.markdown.includes('Check build first.'), 'Must include thinking when includeThinking=true');

        // History search finds command inside PLANNER_RESPONSE.tool_calls & unwrapped prompt
        const cmdHits = sessionOps.searchConversationHistory({
          appDataDirs: [tmp],
          query: 'npm run build --strict',
          scope: 'command',
        });
        assert.ok(cmdHits.length >= 1, 'History search scope=command must match PLANNER_RESPONSE.tool_calls args');

        // Fallback to transcript_full.jsonl when transcript.jsonl has zero valid USER_INPUT turns
        const logsDir2 = path.join(tmp, 'brain', 'conv-fallback-full', '.system_generated', 'logs');
        fs.mkdirSync(logsDir2, { recursive: true });
        fs.writeFileSync(
          path.join(logsDir2, 'transcript.jsonl'),
          JSON.stringify({ step_index: 0, type: 'USER_INPUT', content: 'Error: The stream was interrupted' }) + '\n',
        );
        fs.writeFileSync(
          path.join(logsDir2, 'transcript_full.jsonl'),
          [
            JSON.stringify({ step_index: 0, type: 'USER_INPUT', content: '<USER_REQUEST>Full transcript prompt</USER_REQUEST>' }),
            JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', content: 'Full transcript reply' }),
          ].join('\n') + '\n',
        );
        const fb = sessionOps.exportConversationMarkdown('conv-fallback-full', { appDataDir: tmp });
        assert.equal(fb.ok, true);
        assert.equal(fb.turnCount, 1);
        assert.ok(fb.markdown.includes('Full transcript prompt'));
      } finally {
        rmTempDir(tmp);
      }
    });

    it('buildHostEditResendExpression accepts rollbackStepIndex=-1 (Turn 1) and buildHostForkExpression has no depth<180 cap', () => {
      const editExpr = sessionOps.buildHostEditResendExpression({
        conversationId: 'conv-turn-1',
        rollbackStepIndex: -1,
        editedPrompt: 'Edited first turn',
      });
      assert.ok(editExpr.includes('revertToIndex'));
      assert.ok(editExpr.includes('-1'));
      assert.equal(editExpr.includes('depth < 180'), false, 'Fiber walk must NOT have depth < 180 cap');

      const forkExpr = sessionOps.buildHostForkExpression({
        conversationId: 'conv-fork-1',
        turnNumber: 2,
      });
      assert.ok(forkExpr.includes('forkConversation'));
      assert.ok(forkExpr.includes('getCascadeTrajectory'));
      assert.equal(forkExpr.includes('depth < 180'), false, 'Fork fiber walk must NOT have depth < 180 cap');
    });
  });

  describe('Sidecar HTTP 127.0.0.1 + X-Sidecar-Token timingSafeEqual Auth', () => {
    it('binds 127.0.0.1, writes 0o600 server_info.json, rejects missing/bad tokens with 401, serves zero-blank IIFE Studio shell, /_sidecar/* SDK routes, and all 80 canonical RPCs', async () => {
      const tmp = makeTempDir('oasis-sidecar-test-');
      const appHome = path.join(tmp, 'app-home');
      const studioStubPath = path.join(tmp, 'studio-ui.iife.js');
      fs.writeFileSync(
        studioStubPath,
        'var OasisStudio=(function(){return{mountStudioUi:function(){window.__OASIS_STUDIO_MOUNTED__=true;}};})();',
      );
      // Seed a conversation transcript in real Antigravity step format for end-to-end session.exportMarkdown RPC verification
      const expLogDir = path.join(appHome, 'brain', 'conv-export-rpc-1', '.system_generated', 'logs');
      fs.mkdirSync(expLogDir, { recursive: true });
      fs.writeFileSync(
        path.join(expLogDir, 'transcript.jsonl'),
        [
          JSON.stringify({
            step_index: 1,
            type: 'USER_INPUT',
            content: '<USER_REQUEST>Explain Sidecar RPC export</USER_REQUEST>',
          }),
          JSON.stringify({
            step_index: 2,
            type: 'PLANNER_RESPONSE',
            content: 'Markdown export returns filename, markdown, turnCount, and bytes.',
          }),
        ].join('\n') + '\n',
      );

      const env = {
        ...process.env,
        AGY_OASIS_VAULT: 'memory',
        AGY_OASIS_HOME: path.join(tmp, 'oasis'),
        AGY_APP_HOME: appHome,
        PLUGIN_DATA: path.join(tmp, 'plugin_data'),
      };
      // Strip live Antigravity agentapi env so Sidecar /_sidecar/* routes stay 100% hermetic in tests
      delete env.ANTIGRAVITY_AGENTAPI_EXE;
      delete env.ANTIGRAVITY_CONVERSATION_ID;
      delete env.ANTIGRAVITY_PROJECT_ID;
      const running = await daemon.startSidecarDaemon({
        port: 0,
        token: 'super-secret-sidecar-token-1234',
        env,
        studioBundlePath: studioStubPath,
        enableCdp: false,
        enableTelemetryScan: false,
      });

      try {
        assert.equal(running.info.host, '127.0.0.1');
        assert.ok(running.info.port > 0);
        const serverInfoPath = path.join(env.PLUGIN_DATA, 'server_info.json');
        assert.ok(fs.existsSync(serverInfoPath));
        if (!IS_WIN) {
          const mode = fs.statSync(serverInfoPath).mode & 0o777;
          assert.equal(mode, 0o600, `Expected server_info.json mode 0600, got ${mode.toString(8)}`);
        }

        const baseUrl = `http://127.0.0.1:${running.info.port}`;

        // Missing token -> 401
        const rNoTok = await fetch(`${baseUrl}/api/health`);
        assert.equal(rNoTok.status, 401);

        // Wrong token (same length & different length) -> 401
        const rBad1 = await fetch(`${baseUrl}/api/health`, {
          headers: { 'X-Sidecar-Token': 'wrong-token' },
        });
        assert.equal(rBad1.status, 401);
        const rBad2 = await fetch(`${baseUrl}/api/health`, {
          headers: { 'X-Sidecar-Token': 'super-secret-sidecar-token-9999' },
        });
        assert.equal(rBad2.status, 401);

        // Valid token -> 200
        const rOk = await fetch(`${baseUrl}/api/health`, {
          headers: { 'X-Sidecar-Token': 'super-secret-sidecar-token-1234' },
        });
        assert.equal(rOk.status, 200);
        const health = await rOk.json();
        assert.equal(health.ok, true);

        // Authenticated /ingest accepts Hook v2 event
        const rIngest = await fetch(`${baseUrl}/ingest`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Sidecar-Token': 'super-secret-sidecar-token-1234',
          },
          body: JSON.stringify({
            v: 2,
            tsMs: Date.now(),
            hookEventName: 'SessionStart',
            conversationId: 'conv-sidecar-1',
          }),
        });
        assert.equal(rIngest.status, 200);
        assert.equal(running.hookReceiver.getLiveSessions().length, 1);

        // ThinMcpBridge relays to live sidecar when alive (owner: 'sidecar', relayed: true)
        const bridge = new daemon.ThinMcpBridge({ env });
        const relayedCall = await bridge.callTool('oasis_status', {});
        assert.equal(relayedCall.relayed, true);
        assert.equal(relayedCall.result.structuredContent?.owner, 'sidecar');
        bridge.close();

        // 1. ALL 91 canonical RPC methods from RpcSchemaMap MUST be registered!
        const canonicalMethods = Object.keys(protocol.RpcSchemaMap);
        assert.ok(canonicalMethods.length >= 91, `Expected >=91 canonical RPCs, got ${canonicalMethods.length}`);
        for (const requiredRpc of [
          'host.bridgeScope', 'session.exportMarkdown', 'telemetry.getDiagnostics', 'accounts.captureCurrent',
          'studio.getSnapshot', 'rules.list', 'rules.save', 'system.relaunch',
          'system.getVersionInfo', 'accounts.setAutoSwitch', 'sync.webdavSetPassword', 'preview.officeList',
        ]) {
          assert.ok(canonicalMethods.includes(requiredRpc), `Missing ${requiredRpc} in RpcSchemaMap`);
        }
        const missingRpcs = canonicalMethods.filter((m) => !running.rpcRegistry.has(m));
        assert.deepEqual(missingRpcs, [], `Unregistered canonical RPCs: ${missingRpcs.join(', ')}`);

        // 2. V2.0 Zero-Blank Sidecar Studio HTML ('/' and '/index.html'):
        //    - HTTP 200
        //    - NO blocking Content-Security-Policy header (allows Antigravity SafeContentFrame inline sandbox bridge)
        //    - NO <script type="module"> (eliminates CORS Origin 401 on plugin:// proxy)
        //    - Inlines the OasisStudio IIFE directly + instant host-themed skeleton + boot watchdog
        for (const shellPath of ['/', '/index.html']) {
          const shellRes = await fetch(`${baseUrl}${shellPath}`);
          assert.equal(shellRes.status, 200, `${shellPath} must return 200`);
          assert.equal(
            shellRes.headers.get('content-security-policy'),
            null,
            `${shellPath} must NOT emit a blocking Content-Security-Policy header`,
          );
          const shellHtml = await shellRes.text();
          assert.equal(
            /<script[^>]+type=["']module["']/i.test(shellHtml),
            false,
            `${shellPath} must NOT contain <script type="module">`,
          );
          assert.ok(shellHtml.includes('OasisStudio'), `${shellPath} must inline the OasisStudio IIFE bundle`);
          assert.ok(shellHtml.includes('--background'), `${shellPath} must include instant host-themed skeleton`);
          assert.ok(
            shellHtml.includes('__OASIS_STUDIO_MOUNTED__'),
            `${shellPath} must include boot watchdog (__OASIS_STUDIO_MOUNTED__)`,
          );
        }

        // 3. ZERO 404s across every Studio + Antigravity /_sidecar/* SDK route
        const authHeaders = {
          'Content-Type': 'application/json',
          'X-Sidecar-Token': 'super-secret-sidecar-token-1234',
        };
        // Seed a valid entity pack sprite to verify /api/packs/assets/:packId/* serves image/png and blocks traversal
        const validPng = Buffer.concat([
          Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          Buffer.from('IHDR-sidecar-asset'),
        ]);
        const spriteSrc = path.join(tmp, 'sprite-src');
        fs.mkdirSync(spriteSrc, { recursive: true });
        fs.writeFileSync(path.join(spriteSrc, 'idle.png'), validPng);
        running.packs.importPrismPetSprites({ sourceDir: spriteSrc, packId: 'test-mochi', tier: 'hd' });

        const routeChecks = [
          { method: 'GET', url: '/api/snapshot' },
          { method: 'POST', url: '/api/packs/toggle', body: { id: 'test-mochi', enabled: false } },
          { method: 'POST', url: '/api/packs/toggle', body: { id: 'test-mochi', enabled: true } },
          { method: 'GET', url: '/api/packs/assets/test-mochi/sprites/idle.png' },
          { method: 'POST', url: '/api/sync/run', body: { target: 'ssh' } },
          { method: 'POST', url: '/api/compact', body: {} },
          { method: 'GET', url: '/_sidecar/get-conversation-metadata', expect200: true },
          { method: 'POST', url: '/_sidecar/send-message', body: { message: '/compact' }, expect200: true, expectVia: 'cdp-fallback' },
          { method: 'POST', url: '/_sidecar/new-conversation', body: { message: 'hello oasis' }, expect200: true, expectVia: 'local-fallback' },
          { method: 'GET', url: '/api/theme/css?id=default' },
          { method: 'POST', url: '/api/theme/css', body: { themeId: 'custom', css: ':root { --x: 1; }', name: 'Custom' } },
          { method: 'DELETE', url: '/api/theme/css?id=custom' },
          { method: 'POST', url: '/api/accounts/config', body: { autoSwitchEnabled: false } },
          { method: 'POST', url: '/api/accounts/switch', body: { id: 'nonexistent-acct' } },
          { method: 'POST', url: '/api/update/check', body: {} },
          { method: 'GET', url: '/office/list' },
          { method: 'POST', url: '/api/rpc', body: { method: 'runtime.ping', params: {} }, expect200: true },
        ];
        for (const check of routeChecks) {
          const res = await fetch(`${baseUrl}${check.url}`, {
            method: check.method,
            headers: authHeaders,
            ...(check.body !== undefined ? { body: JSON.stringify(check.body) } : {}),
          });
          assert.notEqual(
            res.status,
            404,
            `Studio route ${check.method} ${check.url} returned 404!`,
          );
          if (check.expect200) {
            assert.equal(res.status, 200, `Expected 200 for ${check.method} ${check.url}, got ${res.status}`);
          }
          if (check.expectVia) {
            const payload = await res.json();
            assert.equal(
              payload.via,
              check.expectVia,
              `Expected ${check.url} to respect injected sidecar env (via=${check.expectVia}), got ${JSON.stringify(payload)}`,
            );
          }
          if (check.url.endsWith('.png')) {
            assert.equal(res.status, 200);
            assert.ok((res.headers.get('content-type') || '').includes('image/png'));
          }
        }

        // 4. End-to-end session.exportMarkdown via /api/rpc returns { ok, filename, markdown, turnCount, bytes }
        const expRpcRes = await fetch(`${baseUrl}/api/rpc`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            method: 'session.exportMarkdown',
            params: { conversationId: 'conv-export-rpc-1', includeToolOutputs: true },
          }),
        });
        assert.equal(expRpcRes.status, 200);
        const expRpcJson = await expRpcRes.json();
        const expData = expRpcJson.data ?? expRpcJson;
        assert.equal(expData.ok, true, `session.exportMarkdown failed: ${JSON.stringify(expRpcJson)}`);
        assert.ok(typeof expData.filename === 'string' && expData.filename.endsWith('.md'));
        assert.ok(expData.turnCount >= 1);
        assert.ok(expData.bytes > 0);
        assert.ok(expData.markdown.includes('Explain Sidecar RPC export'));

        // Traversal on pack assets must be rejected (400/403/404, never 200)
        const travRes = await fetch(`${baseUrl}/api/packs/assets/test-mochi/..%2F..%2Foasis.db`, { headers: authHeaders });
        assert.notEqual(travRes.status, 200);

        // 5. V3.0 Voluntary Theme API: POST /api/theme applyToHost opt-in & resetToNative + inlined data: pack preview
        const snapBefore = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        const mochiPack = snapBefore.packs.find((p) => p.id === 'test-mochi');
        assert.ok(mochiPack?.previewAssetUrl?.startsWith('data:image/png;base64,'), 'Small pack sprite must inline as data: URI for /oasis + Sidecar parity');
        assert.equal(snapBefore.theme.applyToHost, false);
        assert.equal(snapBefore.theme.enabled, false);
        const optInRes = await fetch(`${baseUrl}/api/theme`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ applyToHost: true, preset: 'vesper' }),
        });
        assert.equal(optInRes.status, 200);
        const optInJson = await optInRes.json();
        assert.equal(optInJson.theme.applyToHost, true);
        assert.equal(optInJson.theme.enabled, true);
        const resetRes = await fetch(`${baseUrl}/api/theme`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ resetToNative: true }),
        });
        assert.equal(resetRes.status, 200);
        const resetJson = await resetRes.json();
        assert.equal(resetJson.theme.applyToHost, false);
        assert.equal(resetJson.theme.enabled, false);
        const snapAfter = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapAfter.theme.applyToHost, false);
        assert.equal(snapAfter.theme.mode, 'auto');

        // 6. V3.0 host.reportAppearance RPC syncs live native Antigravity Appearance to StudioSnapshot (sanitized!)
        const appRpc = await fetch(`${baseUrl}/api/rpc`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            method: 'host.reportAppearance',
            params: {
              isDark: true,
              lang: 'en',
              vars: {
                '--background': '#1A1B26',
                '--foreground': '#A9B1D6',
                '--primary': '#7AA2F7',
                '--evil': 'url(javascript:alert(1))',
                '--border': 'red; body { display:none }',
              },
            },
          }),
        });
        assert.equal(appRpc.status, 200);
        const snapDark = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapDark.hostAppearance.isDark, true);
        assert.equal(snapDark.hostAppearance.lang, 'en');
        assert.equal(snapDark.hostAppearance.vars['--background'], '#1A1B26');
        assert.equal(snapDark.hostAppearance.vars['--primary'], '#7AA2F7');
        assert.equal(snapDark.hostAppearance.vars['--evil'], undefined, 'Non-allowlisted CSS vars must be stripped');
        assert.equal(snapDark.hostAppearance.vars['--border'], undefined, 'Unsafe CSS values must be stripped');

        // 8. V4.0 Symphony: mapVoice('off') === 'off' + POST /api/settings & /api/sensory pianoTypingMode/pianoMelodyTrack
        assert.equal(daemon.mapVoice('off'), 'off');
        assert.equal(daemon.mapVoice('native-grand'), 'grand');
        assert.equal(snapDark.sensory.pianoTypingMode, 'melody');
        assert.equal(snapDark.sensory.pianoMelodyTrack, 'clair-de-lune');
        const sensoryRes = await fetch(`${baseUrl}/api/sensory`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ voice: 'off', pianoTypingMode: 'keymap', pianoMelodyTrack: 'antigravity' }),
        });
        assert.equal(sensoryRes.status, 200);
        const snapV40 = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapV40.voice, 'off');
        assert.equal(snapV40.sensory.pianoTypingMode, 'keymap');
        assert.equal(snapV40.sensory.pianoMelodyTrack, 'antigravity');

        // 7. V3.1 Pure-locale & HUD customization: StudioSnapshot defaults + POST /api/settings & /api/language
        assert.equal(snapDark.language, 'auto');
        assert.equal(snapDark.translateHostUi, false);
        assert.equal(snapDark.hudShowExportMd, false);
        const setHudRes = await fetch(`${baseUrl}/api/settings`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ language: 'zh-CN', translateHostUi: true, hudShowExportMd: true }),
        });
        assert.equal(setHudRes.status, 200);
        const snapV31 = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapV31.language, 'zh-CN');
        assert.equal(snapV31.translateHostUi, true);
        assert.equal(snapV31.hudShowExportMd, true);
        const langRes = await fetch(`${baseUrl}/api/language`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ language: 'auto', translateHostUi: false }),
        });
        assert.equal(langRes.status, 200);
        const snapAuto = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapAuto.language, 'auto');
        assert.equal(snapAuto.translateHostUi, false);

        // 9. V5.0 Gold Master: pianoMelodyLoop, spacewalk/cyberpunk visualizer + theme presets, prelude-c/gnossienne
        assert.equal(snapAuto.sensory.pianoMelodyLoop, 'repeat');
        const v5Sensory = await fetch(`${baseUrl}/api/sensory`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ pianoMode: 'spacewalk', pianoMelodyTrack: 'prelude-c', pianoMelodyLoop: 'queue' }),
        });
        assert.equal(v5Sensory.status, 200);
        const v5Theme = await fetch(`${baseUrl}/api/theme`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ preset: 'cyberpunk' }),
        });
        assert.equal(v5Theme.status, 200);
        const snapV5 = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapV5.sensory.pianoMode, 'spacewalk');
        assert.equal(snapV5.sensory.pianoMelodyTrack, 'prelude-c');
        assert.equal(snapV5.sensory.pianoMelodyLoop, 'queue');
        assert.equal(snapV5.theme.preset, 'cyberpunk');
        assert.equal(snapV5.theme.applyToHost, false, 'Selecting cyberpunk preset must keep applyToHost opt-in');
        const crSensory = await fetch(`${baseUrl}/api/sensory`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ pianoMode: 'cyberrun' }),
        });
        assert.equal(crSensory.status, 200);
        const snapCr = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapCr.sensory.pianoMode, 'cyberrun');

        // 10. V6.0: hudShowCompactButton default false + toggle, GET /api/diagnostics & telemetry.getDiagnostics RPC
        assert.equal(snapV5.hudShowCompactButton, false);
        const setCompactBtn = await fetch(`${baseUrl}/api/settings`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ hudShowCompactButton: true }),
        });
        assert.equal(setCompactBtn.status, 200);
        const snapCompactBtn = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapCompactBtn.hudShowCompactButton, true);

        const diagHttp = await fetch(`${baseUrl}/api/diagnostics?limit=20`, { headers: authHeaders });
        assert.equal(diagHttp.status, 200);
        assert.equal(diagHttp.headers.get('cache-control'), 'no-store');
        const diagSnap = protocol.DiagnosticsSnapshotSchema.parse(await diagHttp.json());
        assert.equal(diagSnap.capacity, 50);
        assert.ok(diagSnap.events.some((e) => e.code === 'DAEMON_READY'));

        const diagRpc = await running.rpcRegistry.dispatch('telemetry.getDiagnostics', { category: 'daemon' }, { targetId: 'test', origin: baseUrl });
        assert.equal(diagRpc.ok, true);
        assert.ok(diagRpc.data.events.every((e) => e.category === 'daemon'));

        // Verify accounts.captureCurrent RPC is registered and responds with valid schema (never METHOD_NOT_FOUND)
        const capRpc = await running.rpcRegistry.dispatch('accounts.captureCurrent', {}, { targetId: 'test', origin: baseUrl });
        assert.equal(capRpc.ok, true);
        assert.equal(typeof capRpc.data.ok, 'boolean');
      } finally {
        await running.close();
        rmTempDir(tmp);
      }
    });

    it('V5.0 daemon filters subagents from buildConversations & buildStudioSnapshot, merges native + external subagents, and populates telemetry.getSnapshot usage/heatmap/activeSubagentCount', async () => {
      const tmp = makeTempDir('oasis-v5-daemon-');
      const appHome = path.join(tmp, 'app-home');
      const cliHome = path.join(tmp, 'cli-home');
      fs.mkdirSync(path.join(appHome, 'conversations'), { recursive: true });
      fs.mkdirSync(path.join(cliHome, 'conversations'), { recursive: true });

      // Seed conversation_summaries.db with 1 primary parent + 1 active native child subagent (bc5f6fba-...)
      const sumDb = new DatabaseSync(path.join(appHome, 'conversation_summaries.db'));
      sumDb.exec(`
        CREATE TABLE conversation_summaries (
          conversation_id TEXT PRIMARY KEY,
          title TEXT,
          step_count INTEGER,
          last_modified_time TEXT,
          status TEXT,
          source TEXT,
          agent_name TEXT,
          parent_conversation_id TEXT,
          nesting_depth INTEGER,
          not_fully_idle INTEGER,
          killed INTEGER
        );
      `);
      const nowIso = new Date().toISOString();
      sumDb.prepare(`
        INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run('parent-conv-1', 'Oasis V5 Launch', 12, nowIso, 'CASCADE_RUN_STATUS_RUNNING', 'USER', '', '', 0, 1, 0);
      sumDb.prepare(`
        INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run('bc5f6fba-subagent-1', 'SDK Subagent', 4, nowIso, 'CASCADE_RUN_STATUS_RUNNING', 'SYSTEM_SDK', 'verifier', 'parent-conv-1', 1, 1, 0);
      sumDb.close();

      const env = {
        ...process.env,
        AGY_OASIS_VAULT: 'memory',
        AGY_OASIS_HOME: path.join(tmp, 'oasis'),
        AGY_APP_HOME: appHome,
        AGY_CLI_HOME: cliHome,
        PLUGIN_DATA: path.join(tmp, 'plugin_data'),
      };
      const running = await daemon.startSidecarDaemon({
        port: 0,
        token: 'v5-daemon-test-token-9999',
        env,
        enableCdp: false,
        enableUdp: false,
        enableTelemetryScan: false,
      });

      try {
        // Seed request_events, 40 focus_daily rows, and 1 external worker on parent-conv-1
        const now = Date.now();
        running.db.upsertRequestEvents([{
          id: 'req-v5-1',
          conversationId: 'parent-conv-1',
          source: 'app',
          model: 'gemini-2.5-pro',
          timestampMs: now - 5_000,
          inputTokens: 12000,
          cacheReadTokens: 8000,
          outputTokens: 1500,
          thinkingTokens: 0,
          durationMs: 1800,
          tps: 55.2,
          costUsd: 0.12,
          role: 'primary',
        }]);
        for (let i = 0; i < 40; i += 1) {
          const d = new Date(now - (39 - i) * 86_400_000);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          running.db.upsertFocusDaily({
            dateKey: key, keystrokes: 100, typedChars: 90,
            inputTokens: 1000, cacheTokens: 500, outputTokens: 200,
            activeSeconds: 900, turns: 5, hourly: {}, updatedAtMs: now,
          });
        }
        running.db.upsertExternalWorker({
          workerId: 'ext-codex-1',
          backend: 'codex',
          ownerConversationId: 'parent-conv-1',
          status: 'running',
          label: 'Codex Audit',
          cwd: tmp,
          pid: process.pid,
          createdAtMs: now,
          updatedAtMs: now,
          finishedAtMs: null,
        });

        // Ingest live hook events for BOTH parent and subagent bc5f6fba-subagent-1
        running.hookReceiver.ingestObject({ v: 2, tsMs: now, hookEventName: 'PreToolUse', conversationId: 'parent-conv-1' });
        running.hookReceiver.ingestObject({ v: 2, tsMs: now, hookEventName: 'PreToolUse', conversationId: 'bc5f6fba-subagent-1' });

        // 1. telemetry.getSnapshot must filter out bc5f6fba-subagent-1 AND populate usage + 35d heatmap + activeSubagentCount >= 2
        const rpcRes = await running.rpcRegistry.dispatch('telemetry.getSnapshot', {}, { targetId: 'test', id: 'rpc-v5-snap' });
        assert.equal(rpcRes.ok, true, `telemetry.getSnapshot failed: ${JSON.stringify(rpcRes.error)}`);
        const snap = rpcRes.data;
        assert.equal(snap.conversations.some((c) => c.conversationId === 'bc5f6fba-subagent-1'), false, 'Subagent must never leak into conversations');
        assert.equal(snap.conversations.some((c) => c.conversationId === 'parent-conv-1'), true);
        assert.ok(snap.usage && snap.usage.totalRequests >= 1, 'telemetry.getSnapshot must populate global usage');
        assert.ok(Array.isArray(snap.heatmap) && snap.heatmap.length === 35, `Expected 35 heatmap days, got ${snap.heatmap?.length}`);
        assert.ok((snap.activeSubagentCount ?? 0) >= 2, `Expected >=2 active subagents (native + external), got ${snap.activeSubagentCount}`);

        // 2. buildStudioSnapshot must ALSO filter bc5f6fba-subagent-1 AND merge native + external subagents on parent session
        const studioSnap = running.buildSnapshot();
        assert.equal(studioSnap.sessions.some((s) => s.conversationId === 'bc5f6fba-subagent-1'), false, 'Subagent must never leak into StudioSnapshot.sessions');
        const parentSession = studioSnap.sessions.find((s) => s.conversationId === 'parent-conv-1');
        assert.ok(parentSession, 'Parent session must exist in StudioSnapshot.sessions');
        assert.ok(parentSession.subagents.some((s) => s.id === 'bc5f6fba-subagent-1'), 'Native child subagent must be preserved');
        assert.ok(parentSession.subagents.some((s) => s.id === 'ext-codex-1'), 'External worker must be merged alongside native subagent');

        // 3. telemetry.getOverview must merge native subagents + external workers without overwriting either
        const ovRes = await running.rpcRegistry.dispatch('telemetry.getOverview', { conversationId: 'parent-conv-1' }, { targetId: 'test', id: 'rpc-v5-ov' });
        assert.equal(ovRes.ok, true, `telemetry.getOverview failed: ${JSON.stringify(ovRes.error)}`);
        const subIds = ovRes.data.subagents.map((s) => s.id);
        assert.ok(subIds.includes('bc5f6fba-subagent-1'), `Expected native subagent in overview: ${subIds.join(',')}`);
        assert.ok(subIds.includes('ext-codex-1'), `Expected external worker merged in overview: ${subIds.join(',')}`);
      } finally {
        await running.close();
        rmTempDir(tmp);
      }
    });

    it('buildStageInjectionSource wires callable bridge.nativeAudioRelay, forwards payload.type on stage.emit, and reassembles chunked RPC replies', async () => {
      const cfg = protocol.OasisConfigSchema.parse({});
      const stubBundle = `var AgyOasisStage = { mountOasisStage(state, bridge) { globalThis.__mounted = { state, bridge }; } };`;
      const src = daemon.buildStageInjectionSource(stubBundle, { config: cfg });
      assert.ok(src.length > 0);

      const sent = [];
      const sandbox = {
        __agyOasisHost(raw) {
          sent.push(JSON.parse(raw));
        },
      };
      sandbox.globalThis = sandbox;
      vm.runInNewContext(src, sandbox);

      assert.ok(sandbox.__mounted, 'mountOasisStage must be invoked by injection source');
      const { bridge } = sandbox.__mounted;
      assert.equal(typeof bridge.nativeAudioRelay, 'function', 'bridge.nativeAudioRelay must be a callable function');
      assert.equal(typeof bridge.nativeAudioRelay.sendPianoNotes, 'function');

      // Calling bridge.nativeAudioRelay directly invokes sensory.pianoNotes RPC
      bridge.nativeAudioRelay({ type: 'pianoNotes', notes: [[60, 92, 0, 780]], volume: 0.65 });
      const pianoCall = sent.find((m) => m.method === 'sensory.pianoNotes');
      assert.ok(pianoCall, 'nativeAudioRelay must dispatch sensory.pianoNotes RPC');
      assert.deepEqual(pianoCall.params.notes, [[60, 92, 0, 780]]);
      assert.equal(pianoCall.params.volume, 0.65);

      // Calling bridge.emit({ type: 'activeCascade', ... }) forwards payload.type as event name!
      bridge.emit({ type: 'activeCascade', conversationId: 'conv-stage-99' });
      const cascadeCall = sent.find((m) => m.method === 'stage.emit');
      assert.ok(cascadeCall, 'bridge.emit must dispatch stage.emit RPC');
      assert.equal(cascadeCall.params.event, 'activeCascade');
      assert.equal(cascadeCall.params.payload.conversationId, 'conv-stage-99');

      // Chunked reply assembly via __agyOasisReceiveChunk resolves bridge.rpc promise cleanly
      const pingPromise = bridge.rpc('runtime.ping', {});
      const pingCall = sent.find((m) => m.method === 'runtime.ping');
      assert.ok(pingCall);
      const replyJson = JSON.stringify({ ok: true, data: { pong: true, version: '2.0.0' } });
      const mid = Math.floor(replyJson.length / 2);
      sandbox.__agyOasisReceiveChunk(pingCall.id, 0, 2, replyJson.slice(0, mid));
      sandbox.__agyOasisReceiveChunk(pingCall.id, 1, 2, replyJson.slice(mid));
      const pingResult = await pingPromise;
      assert.deepEqual({ ...pingResult }, { pong: true, version: '2.0.0' });

      // V3.0: idx < 0 chunk-abort rejects pending RPC cleanly
      const abortPromise = bridge.rpc('runtime.getStatus', {});
      const abortCall = sent.find((m) => m.method === 'runtime.getStatus');
      assert.ok(abortCall);
      sandbox.__agyOasisReceiveChunk(abortCall.id, -1, 0, '');
      await assert.rejects(abortPromise, /aborted/i);

      // V3.0: 20s RPC timeout rejects pending RPC + re-injection tears down previous __OasisStage
      const timers = new Map();
      let nextTimerId = 1;
      let tornDown = 0;
      const sandbox2 = {
        __OasisStage: { teardownAll() { tornDown += 1; } },
        __agyOasisHost(raw) { sent.push(JSON.parse(raw)); },
        setTimeout(fn, ms) { const id = nextTimerId++; timers.set(id, { fn, ms }); return id; },
        clearTimeout(id) { timers.delete(id); },
      };
      sandbox2.globalThis = sandbox2;
      vm.runInNewContext(src, sandbox2);
      assert.equal(tornDown, 1, 'Re-injection must call previous __OasisStage.teardownAll()');
      const slowPromise = sandbox2.__mounted.bridge.rpc('runtime.ping', {});
      const [timerEntry] = [...timers.values()];
      assert.equal(timerEntry.ms, 20000);
      timerEntry.fn();
      await assert.rejects(slowPromise, /RPC timeout/i);
    });

    it('buildSwarmInjectionSource cleans up #agy-oasis-swarm-theme when applyToHost=false and injects safely when applyToHost=true', () => {
      const cfgOff = protocol.OasisConfigSchema.parse({});
      assert.equal(cfgOff.theme.applyToHost, false);
      const offSrc = daemon.buildSwarmInjectionSource(cfgOff, ':root { --x: 1; }');
      let removed = false;
      const offSandbox = {
        __agyOasisTheme: { dispose() {} },
        document: {
          getElementById(id) {
            return id === 'agy-oasis-swarm-theme' ? { remove() { removed = true; } } : null;
          },
        },
      };
      offSandbox.globalThis = offSandbox;
      vm.runInNewContext(offSrc, offSandbox);
      assert.equal(removed, true, 'Off-mode Swarm script must remove #agy-oasis-swarm-theme');
      assert.equal(offSandbox.__agyOasisTheme, undefined);

      const cfgOn = protocol.OasisConfigSchema.parse({ theme: { applyToHost: true, enabled: true, preset: 'vesper' } });
      const onSrc = daemon.buildSwarmInjectionSource(cfgOn, '/* custom-swarm */');
      const created = [];
      const onSandbox = {
        document: {
          head: null,
          documentElement: { appendChild(el) { created.push(el); } },
          getElementById() { return null; },
          createElement(tag) { return { tag, id: '', textContent: '' }; },
        },
      };
      onSandbox.globalThis = onSandbox;
      vm.runInNewContext(onSrc, onSandbox);
      assert.equal(created.length, 1, 'Must fall back to documentElement when document.head is null');
      assert.equal(created[0].id, 'agy-oasis-swarm-theme');
      assert.ok(created[0].textContent.includes('/* custom-swarm */'));
    });

    it('atomic spool drain: boots <250ms with 244 KB (950-line) spool.jsonl, zero duplicates on restart, zero .draining leftovers', async () => {
      const tmp = makeTempDir('oasis-spool-bench-');
      const oasisHome = path.join(tmp, 'oasis');
      fs.mkdirSync(oasisHome, { recursive: true });
      const spoolPath = path.join(oasisHome, 'spool.jsonl');

      // Generate ~235 KB (950 lines) of valid Hook v2 envelopes
      const lines = [];
      const baseTs = Date.now() - 60_000;
      for (let i = 0; i < 950; i++) {
        lines.push(
          JSON.stringify({
            v: 2,
            tsMs: baseTs + i * 10,
            hookEventName: i % 2 === 0 ? 'PreToolUse' : 'PostToolUse',
            conversationId: `conv-burst-${i % 4}`,
            transcriptPath: `/Users/dev/.gemini/antigravity-cli/brain/conv-burst-${i % 4}/.system_generated/logs/transcript.jsonl`,
            modelName: 'Gemini 4 Hydrogen (High)',
            toolCall: { id: `tc-${i}`, name: 'read_file' },
            stepIdx: i,
            source: 'cli',
          }),
        );
      }
      fs.writeFileSync(spoolPath, lines.join('\n') + '\n', { mode: 0o600 });
      assert.ok(fs.statSync(spoolPath).size > 200_000);

      const env = {
        ...process.env,
        AGY_OASIS_VAULT: 'memory',
        AGY_OASIS_HOME: oasisHome,
        PLUGIN_DATA: path.join(tmp, 'pdata'),
      };

      // Cold boot with 950-line spool must write server_info & answer HTTP 200 in <250ms
      const t0 = performance.now();
      const firstRun = await daemon.startSidecarDaemon({
        port: 0,
        token: 'bench-token-0123456789',
        env,
        enableCdp: false,
        enableTelemetryScan: false,
        enableBackgroundTimers: false,
      });
      try {
        const res1 = await fetch(`http://127.0.0.1:${firstRun.info.port}/`);
        const bootMs = performance.now() - t0;
        assert.equal(res1.status, 200);
        const bootBudgetMs = process.platform === 'win32' ? (process.env.CI ? 3500 : 1500) : process.env.CI ? 1200 : 500;
        assert.ok(bootMs < bootBudgetMs, `Expected fast non-blocking boot with 950-line spool, got ${bootMs.toFixed(1)}ms`);

        const countAfterFirst = firstRun.db.listHookEvents(2000).length;
        assert.equal(countAfterFirst, 950);
        assert.equal(
          fs.readdirSync(oasisHome).some((f) => f.includes('.draining.')),
          false,
          'No .draining.* leftover files allowed after drain',
        );
      } finally {
        await firstRun.close();
      }

      // Warm restart must NOT duplicate any spooled rows (stays strictly at 950)
      const secondRun = await daemon.startSidecarDaemon({
        port: 0,
        token: 'bench-token-0123456789',
        env,
        enableCdp: false,
        enableTelemetryScan: false,
        enableBackgroundTimers: false,
      });
      try {
        assert.equal(secondRun.db.listHookEvents(2000).length, 950, 'Restart must not duplicate spooled hook_events');
      } finally {
        await secondRun.close();
        rmTempDir(tmp);
      }
    });

    it('CDP classifyTarget matches Antigravity Hub loopback routes & Swarm targets accurately', () => {
      for (const url of [
        'http://127.0.0.1:42000/',
        'http://localhost:42000/c/abc-123',
        'http://127.0.0.1:42000/conversation/xyz',
        'http://127.0.0.1:42000/customizations',
        'http://127.0.0.1:42000/automations',
      ]) {
        const res = hostBridge.classifyTarget({
          id: 't1',
          type: 'page',
          title: 'Workspace',
          url,
          webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/1',
        });
        assert.equal(res?.kind, 'hub', `Expected hub classification for ${url}`);
      }
      const swarm = hostBridge.classifyTarget({
        id: 't2',
        type: 'page',
        title: 'Swarm Board',
        url: 'http://127.0.0.1:42000/swarm/1',
        webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/2',
      });
      assert.equal(swarm?.kind, 'swarm');
    });

    it('V7.0 Power Systems E2E (Accounts, Proxy, Sync, AI, Preview, System Health) + Unified OasisApp StudioTransport', async () => {
      const tmp = makeTempDir('oasis-v7-power-');
      const wsDir = path.join(tmp, 'workspace');
      const usageDir = path.join(tmp, 'usage-sync');
      fs.mkdirSync(wsDir, { recursive: true });
      fs.mkdirSync(usageDir, { recursive: true });
      const htmlFile = path.join(wsDir, 'report.html');
      const txtFile = path.join(wsDir, 'notes.txt');
      const csvFile = path.join(wsDir, 'metrics.csv');
      fs.writeFileSync(htmlFile, '<html><body>Oasis V7 Report</body></html>');
      fs.writeFileSync(txtFile, 'not html');
      fs.writeFileSync(csvFile, 'k,v\nalpha,1\nbeta,2\n');

      const env = {
        ...process.env,
        AGY_OASIS_VAULT: 'memory',
        AGY_OASIS_HOME: path.join(tmp, 'oasis'),
        PLUGIN_DATA: path.join(tmp, 'plugin_data'),
      };
      const running = await daemon.startSidecarDaemon({
        port: 0,
        token: 'v7-power-test-token-abcdef',
        env,
        workspaceRoots: [wsDir],
        enableCdp: false,
        enableUdp: false,
        enableTelemetryScan: false,
        enableBackgroundTimers: false,
      });
      const baseUrl = `http://127.0.0.1:${running.info.port}`;
      const authHeaders = {
        'Content-Type': 'application/json',
        'X-Sidecar-Token': 'v7-power-test-token-abcdef',
      };

      try {
        // 1. Accounts: unknown account -> 400; add -> deferred switch; delete active -> clears activeAccountId; autoSwitch threshold clamped 1..50
        const badSwitch = await fetch(`${baseUrl}/api/accounts/switch`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ id: 'missing-acct-id' }),
        });
        assert.equal(badSwitch.status, 400);

        const addAcct = await running.rpcRegistry.dispatch(
          'accounts.add',
          { label: 'Work', email: 'work@example.com', secretPayload: 'tok-work-secret' },
          { targetId: 'test', origin: baseUrl },
        );
        assert.equal(addAcct.ok, true);
        const acctId = addAcct.data.id;
        const okSwitch = await fetch(`${baseUrl}/api/accounts/switch`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ id: acctId }),
        });
        assert.equal(okSwitch.status, 200);
        const okSwitchJson = await okSwitch.json();
        assert.equal(okSwitchJson.deferred, true);

        const delAcct = await fetch(`${baseUrl}/api/accounts/${encodeURIComponent(acctId)}`, {
          method: 'DELETE', headers: authHeaders,
        });
        assert.equal(delAcct.status, 200);
        assert.equal(running.settings.getConfig().accounts.activeAccountId, null);

        const clampRpc = await running.rpcRegistry.dispatch(
          'accounts.setAutoSwitch',
          { enabled: true, thresholdPct: 25 },
          { targetId: 'test', origin: baseUrl },
        );
        assert.equal(clampRpc.ok, true);
        assert.equal(clampRpc.data.thresholdPct, 25);
        const clampHttp = await fetch(`${baseUrl}/api/accounts/config`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ autoSwitchThresholdPct: 999 }),
        });
        assert.equal(clampHttp.status, 200);
        assert.equal((await clampHttp.json()).accounts.autoSwitchThresholdPct, 50);

        // 2. Non-TUN Proxy: invalid URL -> 400; https defaults to port 443; pending-relaunch; empty probe -> 400; --disable-http2 in buildRelaunchArgs
        const badProxy = await fetch(`${baseUrl}/api/proxy`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ enabled: true, url: 'ftp://bad.example:21' }),
        });
        assert.equal(badProxy.status, 400);

        const emptyProbe = await fetch(`${baseUrl}/api/proxy/probe`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ url: '   ' }),
        });
        assert.equal(emptyProbe.status, 400);

        const okProxy = await fetch(`${baseUrl}/api/proxy`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ enabled: true, url: 'https://proxy.example.com', bypassList: 'localhost', disableHttp2: true }),
        });
        assert.equal(okProxy.status, 200);
        const okProxyJson = await okProxy.json();
        assert.equal(okProxyJson.proxy.mode, 'https');
        assert.equal(okProxyJson.proxy.port, 443);
        assert.equal(okProxyJson.proxy.disableHttp2, true);

        const snapAfterProxy = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapAfterProxy.proxy.runtimeStatus, 'pending-relaunch');

        const relaunchArgs = hostBridge.buildRelaunchArgs({ proxyUrl: 'https://proxy.example.com:443', disableHttp2: true });
        assert.ok(relaunchArgs.includes('--disable-http2'), 'buildRelaunchArgs must include --disable-http2');

        // 3. Sync: WebDAV password vault + hasWebdavPassword + usage export/import persistence + sshDiscover persistence
        const setPwRes = await fetch(`${baseUrl}/api/sync/webdav-password`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ password: 'dav-vault-secret' }),
        });
        assert.equal(setPwRes.status, 200);
        assert.equal((await setPwRes.json()).hasPassword, true);
        const snapWithPw = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapWithPw.sync.hasWebdavPassword, true);

        const impRes = await fetch(`${baseUrl}/api/sync/usage-import`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ source: usageDir }),
        });
        assert.equal(impRes.status, 200);
        assert.equal((await impRes.json()).ok, true);
        assert.ok(running.db.getSetting('sync.lastUsageImport'));

        // 4. AI Assistants: save provider + thinkingTranslatorMode & defaultProviderId settings + snapshot projection
        const saveProv = await fetch(`${baseUrl}/api/ai/providers`, {
          method: 'POST', headers: authHeaders,
          body: JSON.stringify({ id: 'deepseek-test', name: 'DeepSeek', protocol: 'openai', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: 'sk-test-vault' }),
        });
        assert.equal(saveProv.status, 200);
        const setAi = await fetch(`${baseUrl}/api/settings`, {
          method: 'POST', headers: authHeaders,
          body: JSON.stringify({ ai: { thinkingTranslatorMode: 'llm', defaultProviderId: 'deepseek-test' } }),
        });
        assert.equal(setAi.status, 200);
        const snapAi = await (await fetch(`${baseUrl}/api/snapshot`, { headers: authHeaders })).json();
        assert.equal(snapAi.ai.thinkingTranslatorMode, 'llm');
        assert.equal(snapAi.ai.defaultProviderId, 'deepseek-test');

        // 5. Preview: absolute url + 400 on non-HTML + revoke -> 404 + preview.officeList RPC
        const badHtml = await fetch(`${baseUrl}/api/preview/html`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ filePath: txtFile }),
        });
        assert.equal(badHtml.status, 400);

        const okHtml = await fetch(`${baseUrl}/api/preview/html`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ filePath: htmlFile }),
        });
        assert.equal(okHtml.status, 200);
        const okHtmlJson = await okHtml.json();
        assert.ok(okHtmlJson.url.startsWith(`${baseUrl}/local-html/`));
        const fetchedHtml = await fetch(okHtmlJson.url);
        assert.equal(fetchedHtml.status, 200);

        const revokeRes = await fetch(`${baseUrl}/api/preview/html/revoke`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ token: okHtmlJson.token }),
        });
        assert.equal(revokeRes.status, 200);
        assert.equal((await fetch(okHtmlJson.url)).status, 404);

        const offListRpc = await running.rpcRegistry.dispatch('preview.officeList', {}, { targetId: 'test', origin: baseUrl });
        assert.equal(offListRpc.ok, true);
        assert.ok(offListRpc.data.files.some((f) => f.endsWith('metrics.csv')));

        // 6. System Health: honest version+diagnostics (zero fake upToDate: true when unchecked) + studio.getSnapshot & rules.list/save RPCs
        const verHttp = await (await fetch(`${baseUrl}/api/update/check`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ force: false }) })).json();
        assert.equal(verHttp.ok, true);
        assert.equal(verHttp.upToDate, undefined, 'Must not fabricate upToDate: true');
        assert.equal(verHttp.nodeVersion, process.versions.node);

        const verRpc = await running.rpcRegistry.dispatch('system.getVersionInfo', {}, { targetId: 'test', origin: baseUrl });
        assert.equal(verRpc.ok, true);
        assert.equal(verRpc.data.protocolVersion, protocol.OASIS_PROTOCOL_VERSION);

        const snapRpc = await running.rpcRegistry.dispatch('studio.getSnapshot', {}, { targetId: 'test', origin: baseUrl });
        assert.equal(snapRpc.ok, true);
        assert.equal(snapRpc.data.scene, running.settings.getConfig().scene);

        const rulesSaveRpc = await running.rpcRegistry.dispatch(
          'rules.save',
          { rules: [{ id: 'r-v7', event: 'Stop', action: 'chime', value: 'warm', enabled: true }] },
          { targetId: 'test', origin: baseUrl },
        );
        assert.equal(rulesSaveRpc.ok, true);
        const rulesListRpc = await running.rpcRegistry.dispatch('rules.list', {}, { targetId: 'test', origin: baseUrl });
        assert.equal(rulesListRpc.ok, true);
        assert.ok(rulesListRpc.data.rules.some((r) => r.id === 'r-v7'));

        // 7. Unified @agy-oasis/studio-ui exports & pluggable StudioTransport proxy
        assert.equal(typeof studioUi.OasisApp, 'function');
        assert.equal(studioUi.OasisStudioApp, studioUi.OasisApp);
        assert.ok(typeof studioUi.STUDIO_CSS === 'string' && studioUi.STUDIO_CSS.includes('.oasis-rail'));
        assert.ok(studioUi.OASIS_FEATURE_IDS.includes('stage') && studioUi.OASIS_FEATURE_IDS.includes('theme-swatches'));

        const prevTransport = studioUi.getStudioTransport();
        let calledScene = '';
        try {
          studioUi.setStudioTransport({
            ...prevTransport,
            setScene: async (sc) => { calledScene = sc; return { ok: true }; },
          });
          await studioUi.studioApi.setScene('stage');
          assert.equal(calledScene, 'stage');
        } finally {
          studioUi.setStudioTransport(prevTransport);
        }
      } finally {
        await running.close();
        rmTempDir(tmp);
      }
    });
  });

  describe('Thin MCP Stdio Pure-CLI Headless Fallback & ui://oasis/card.html MCP App', () => {
    it('executes tools in-process against shared oasis.db + drains spool.jsonl when Sidecar is closed and serves SEP-1865 card', async () => {
      const tmp = makeTempDir('oasis-mcp-headless-');
      const oasisHome = path.join(tmp, 'oasis');
      fs.mkdirSync(oasisHome, { recursive: true });
      // Seed a pure-CLI spool event before MCP starts
      fs.writeFileSync(
        path.join(oasisHome, 'spool.jsonl'),
        JSON.stringify({
          v: 2,
          tsMs: Date.now(),
          hookEventName: 'PreToolUse',
          conversationId: 'conv-cli-spooled',
          toolCall: { id: 'tc-1', name: 'read_file' },
          source: 'cli',
        }) + '\n',
      );

      const env = {
        ...process.env,
        AGY_OASIS_VAULT: 'memory',
        AGY_OASIS_HOME: oasisHome,
        PLUGIN_DATA: path.join(tmp, 'plugin_data'),
      };

      const bridge = new daemon.ThinMcpBridge({ env });
      try {
        const init = await bridge.handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
        assert.equal(init.result.serverInfo.name, 'agy-oasis');

        const tools = await bridge.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
        assert.ok(tools.result.tools.length >= 9);
        assert.equal(tools.result.tools.some((t) => t.name === 'oasis_import_prismpet'), false);
        // Verify _meta.ui.resourceUri on all MCP App tools, and single zero-arg aux_pane entrypoint on oasis_status
        for (const appToolName of ['oasis_status', 'oasis_set_scene', 'oasis_focus_recap']) {
          const def = tools.result.tools.find((t) => t.name === appToolName);
          assert.ok(def?._meta?.ui?.resourceUri === 'ui://oasis/card.html', `${appToolName} missing _meta.ui.resourceUri`);
        }
        const statusTool = tools.result.tools.find((t) => t.name === 'oasis_status');
        const cockpitTool = tools.result.tools.find((t) => t.name === 'oasis_open_cockpit');
        const atelierTool = tools.result.tools.find((t) => t.name === 'oasis_open_atelier');
        const setSceneTool = tools.result.tools.find((t) => t.name === 'oasis_set_scene');
        assert.equal(statusTool?._meta?.['com.google.antigravity/ui']?.entrypoints, undefined);
        assert.deepEqual(
          cockpitTool?._meta?.['com.google.antigravity/ui']?.entrypoints,
          [{ type: 'aux_pane', title: 'Oasis Cockpit', hideFloatingComposer: true }],
        );
        assert.deepEqual(
          atelierTool?._meta?.['com.google.antigravity/ui']?.entrypoints,
          [{ type: 'aux_pane', title: 'Oasis Atelier', hideFloatingComposer: true }],
        );
        assert.equal(
          setSceneTool?._meta?.['com.google.antigravity/ui']?.entrypoints,
          undefined,
          'oasis_set_scene requires scene argument and must not expose a zero-arg aux_pane entrypoint',
        );

        const resList = await bridge.handleMessage({ jsonrpc: '2.0', id: 20, method: 'resources/list' });
        const cardMeta = resList.result.resources.find((r) => r.uri === 'ui://oasis/card.html')?._meta;
        assert.ok(cardMeta?.['com.google.antigravity/ui'], 'ui://oasis/card.html resource missing _meta["com.google.antigravity/ui"]');

        const call = await bridge.callTool('oasis_status', {});
        assert.equal(call.relayed, false, 'Must fall back in-process when no live Sidecar exists');
        const payload = call.result.structuredContent;
        assert.equal(payload?.owner, 'cli');
        assert.ok((payload?.activeSessions ?? 0) >= 1, 'Expected spool.jsonl to be drained in headless CLI mode');

        // Verify SEP-1865 ui://oasis/card.html resource
        const resRead = await bridge.handleMessage({
          jsonrpc: '2.0',
          id: 3,
          method: 'resources/read',
          params: { uri: 'ui://oasis/card.html' },
        });
        const card = resRead.result.contents[0];
        assert.equal(card.mimeType, 'text/html;profile=mcp-app');
        assert.ok(card.text.includes('ui/notifications/host-context-changed') && card.text.includes('--color-background-primary'));
      } finally {
        bridge.close();
        rmTempDir(tmp);
      }
    });

    it('V5.0 OasisToolExecutor reports extended oasis_status, accurate oasis_focus_recap Markdown + 1d window, and rejects headless external_worker_run without adapter', async () => {
      const tmp = makeTempDir('oasis-mcp-v5-');
      const db = new store.OasisDb({ dbPath: path.join(tmp, 'oasis.db') });
      const settings = new store.SettingsStore({ db, configPath: path.join(tmp, 'config.json') });
      const packs = new store.PackManager({ packsDir: path.join(tmp, 'packs'), db, settingsStore: settings });
      const rulesEngine = new store.RulesEngine();
      try {
        settings.updateConfig({
          locale: { locale: 'en', translateHostUi: false },
          sensory: { pianoMode: 'spacewalk', pianoTypingMode: 'melody', pianoMelodyTrack: 'gnossienne', pianoMelodyLoop: 'queue' },
          externalAgents: { enabled: true },
        });
        const now = new Date();
        const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const todayKey = fmt(now);
        const yest = new Date(now);
        yest.setDate(yest.getDate() - 1);
        const yestKey = fmt(yest);
        // Seed yesterday (1200s) and today (600s) to verify days=1 excludes yesterday!
        db.upsertFocusDaily({
          dateKey: yestKey, keystrokes: 10, typedChars: 10, inputTokens: 0, cacheTokens: 0, outputTokens: 0,
          activeSeconds: 1200, turns: 3, hourly: {}, updatedAtMs: yest.getTime(),
        });
        db.upsertFocusDaily({
          dateKey: todayKey, keystrokes: 20, typedChars: 20, inputTokens: 0, cacheTokens: 0, outputTokens: 0,
          activeSeconds: 600, turns: 4, hourly: {}, updatedAtMs: now.getTime(),
        });
        db.upsertRequestEvents([{
          id: 'req-mcp-v5-1',
          conversationId: 'conv-mcp-1',
          source: 'app',
          model: 'claude-sonnet-4-6',
          timestampMs: now.getTime(),
          inputTokens: 4000,
          cacheReadTokens: 6000,
          outputTokens: 1000,
          thinkingTokens: 0,
          durationMs: 900,
          tps: 60,
          costUsd: 0.08,
          role: 'primary',
        }]);

        const exec = new daemon.OasisToolExecutor({
          db,
          settings,
          packs,
          rulesEngine,
          getOwnerMode: () => 'cli',
          getQuotaSnapshot: () => ({
            fetchedAt: now.getTime(),
            source: 'local',
            accountPlan: 'pro',
            isInformational: false,
            summaryText: null,
            groups: [],
            primary5h: { remainingFraction: 0.84, resetTime: null },
            primary7d: { remainingFraction: 0.71, resetTime: null, paceExpectedFraction: 0.65 },
          }),
        });

        const st = await exec.callTool('oasis_status', {});
        const sc = st.structuredContent;
        assert.equal(sc.themeEnabled, false);
        assert.equal(sc.applyToHost, false);
        assert.equal(sc.locale, 'en');
        assert.equal(sc.translateHostUi, false);
        assert.equal(sc.pianoMode, 'spacewalk');
        assert.equal(sc.pianoTypingMode, 'melody');
        assert.equal(sc.pianoMelodyTrack, 'gnossienne');
        assert.equal(sc.pianoMelodyLoop, 'queue');

        const recap = await exec.callTool('oasis_focus_recap', { days: 1 });
        const rc = recap.structuredContent;
        assert.equal(rc.sinceDate, todayKey, 'days=1 must start at today (no off-by-one)');
        assert.equal(rc.totalMinutes, 10, 'days=1 must only sum today (600s = 10m), excluding yesterday');
        assert.equal(rc.totalTokens, 11000);
        assert.equal(rc.cacheHitPct, 60);
        assert.equal(rc.quota5hRemainingPct, 84);
        assert.equal(rc.quota7dRemainingPct, 71);
        assert.ok(typeof rc.markdown === 'string' && rc.markdown.includes('# Oasis Daily Focus Recap'));
        assert.ok(rc.markdown.includes('5h 84% remaining'));

        // Headless external_worker_run without externalAdapter must NOT insert a dead queued row!
        const runRes = await exec.callTool('external_worker_run', { target: 'codex::default', prompt: 'hello' });
        assert.equal(runRes.structuredContent.ok, false);
        assert.equal(runRes.structuredContent.code, 'NO_EXTERNAL_BACKEND');
        assert.ok(typeof runRes.structuredContent.message === 'string' && runRes.structuredContent.message.length > 0);
        assert.equal(db.listExternalWorkers().length, 0, 'Must never silently insert a dead queued worker row');
      } finally {
        db.close();
        rmTempDir(tmp);
      }
    });
  });

  describe('agy-oasis CLI Command Smoke Tests (status, scene, doctor)', () => {
    it('runs built dist/cli/agy-oasis.mjs status, scene, and doctor cleanly in isolated AGY_OASIS_HOME', () => {
      const cliBin = path.join(ROOT, 'dist', 'cli', 'agy-oasis.mjs');
      assert.ok(fs.existsSync(cliBin), `Missing built CLI binary: ${cliBin}`);

      const tmp = makeTempDir('oasis-cli-smoke-');
      const fakeHome = path.join(tmp, 'home');
      fs.mkdirSync(fakeHome, { recursive: true });
      const env = {
        ...process.env,
        HOME: fakeHome,
        USERPROFILE: fakeHome,
        AGY_OASIS_HOME: path.join(tmp, 'oasis'),
        PLUGIN_DATA: path.join(tmp, 'plugin_data'),
      };

      try {
        // Explicit AGY_OASIS_HOME must NEVER fall back to $HOME/.gemini/antigravity/plugin_data/...
        const fakeHostPluginData = path.join(fakeHome, '.gemini', 'antigravity', 'plugin_data', 'agy-oasis');
        fs.mkdirSync(fakeHostPluginData, { recursive: true });
        fs.writeFileSync(
          path.join(fakeHostPluginData, 'server_info.json'),
          JSON.stringify({
            host: '127.0.0.1',
            port: 49999,
            pid: process.pid,
            token: 'fake-host-daemon-token-1234',
            owner: 'sidecar',
            version: protocol.OASIS_PROTOCOL_VERSION,
            startedAt: new Date().toISOString(),
          }),
          { mode: 0o600 },
        );
        assert.equal(daemon.readLiveServerInfo({ HOME: fakeHome, USERPROFILE: fakeHome })?.port, 49999);
        assert.equal(
          daemon.readLiveServerInfo({ HOME: fakeHome, USERPROFILE: fakeHome, AGY_OASIS_HOME: path.join(tmp, 'oasis') }),
          null,
          'readLiveServerInfo with explicit AGY_OASIS_HOME must not fall back to $HOME daemon',
        );
        assert.equal(
          daemon.readLiveServerInfo({ AGY_OASIS_HOME: path.join(tmp, 'oasis') }),
          null,
          'readLiveServerInfo with explicit AGY_OASIS_HOME must return null even if real $HOME has a live daemon',
        );

        const s1 = spawnSync(process.execPath, [cliBin, 'status', '--json'], { encoding: 'utf8', env });
        assert.equal(s1.status, 0, `status failed: ${s1.stderr}`);
        const st1 = JSON.parse(s1.stdout);
        assert.equal(st1.scene, 'studio');

        const s2 = spawnSync(process.execPath, [cliBin, 'scene', 'zen'], { encoding: 'utf8', env });
        assert.equal(s2.status, 0, `scene zen failed: ${s2.stderr}`);

        const s3 = spawnSync(process.execPath, [cliBin, 'status', '--json'], { encoding: 'utf8', env });
        assert.equal(s3.status, 0);
        assert.equal(JSON.parse(s3.stdout).scene, 'zen');

        const s4 = spawnSync(process.execPath, [cliBin, 'doctor', '--json'], { encoding: 'utf8', env });
        assert.equal(s4.status, 0, `doctor failed: ${s4.stderr}`);
        const docReport = JSON.parse(s4.stdout);
        assert.equal(docReport.ok, true);
        assert.equal(docReport.nodeSupported, true);
        assert.equal(docReport.dbOk, true);
        assert.ok(docReport.dbMigrationVersion >= 1);
        assert.equal(typeof docReport.pluginInstalled, 'boolean');

        const sDocVerbose = spawnSync(process.execPath, [cliBin, 'doctor', '--verbose'], { encoding: 'utf8', env });
        assert.equal(sDocVerbose.status, 0, `doctor --verbose failed: ${sDocVerbose.stderr}`);
        assert.ok(sDocVerbose.stdout.includes('Diagnostics'));

        // V4.0 CLI commands: locale, piano, theme, recap, tui --once
        const sLoc = spawnSync(process.execPath, [cliBin, 'locale', 'zh-CN', '--json'], { encoding: 'utf8', env });
        assert.equal(sLoc.status, 0, `locale failed: ${sLoc.stderr}`);
        assert.equal(JSON.parse(sLoc.stdout).locale, 'zh-CN');

        const sPiano1 = spawnSync(process.execPath, [cliBin, 'piano', 'antigravity', '--json'], { encoding: 'utf8', env });
        assert.equal(sPiano1.status, 0, `piano track failed: ${sPiano1.stderr}`);
        assert.equal(JSON.parse(sPiano1.stdout).pianoMelodyTrack, 'antigravity');
        const sPiano2 = spawnSync(process.execPath, [cliBin, 'piano', 'keymap', '--json'], { encoding: 'utf8', env });
        assert.equal(sPiano2.status, 0);
        assert.equal(JSON.parse(sPiano2.stdout).pianoTypingMode, 'keymap');
        const sPiano3 = spawnSync(process.execPath, [cliBin, 'piano', 'mute', '--json'], { encoding: 'utf8', env });
        assert.equal(sPiano3.status, 0);
        assert.equal(JSON.parse(sPiano3.stdout).muted, true);
        // V5.0 CLI piano options: repeat|queue, spacewalk|cyberpunk, prelude-c|gnossienne
        const sPianoQueue = spawnSync(process.execPath, [cliBin, 'piano', 'queue', '--json'], { encoding: 'utf8', env });
        assert.equal(sPianoQueue.status, 0, `piano queue failed: ${sPianoQueue.stderr}`);
        assert.equal(JSON.parse(sPianoQueue.stdout).pianoMelodyLoop, 'queue');
        const sPianoRepeat = spawnSync(process.execPath, [cliBin, 'piano', 'repeat', '--json'], { encoding: 'utf8', env });
        assert.equal(sPianoRepeat.status, 0);
        assert.equal(JSON.parse(sPianoRepeat.stdout).pianoMelodyLoop, 'repeat');
        const sPianoSpace = spawnSync(process.execPath, [cliBin, 'piano', 'spacewalk', '--json'], { encoding: 'utf8', env });
        assert.equal(sPianoSpace.status, 0, `piano spacewalk failed: ${sPianoSpace.stderr}`);
        assert.equal(JSON.parse(sPianoSpace.stdout).pianoMode, 'spacewalk');
        const sPianoCyber = spawnSync(process.execPath, [cliBin, 'piano', 'cyberpunk', '--json'], { encoding: 'utf8', env });
        assert.equal(sPianoCyber.status, 0);
        assert.equal(JSON.parse(sPianoCyber.stdout).pianoMode, 'cyberpunk');
        const sPianoRun = spawnSync(process.execPath, [cliBin, 'piano', 'cyberrun', '--json'], { encoding: 'utf8', env });
        assert.equal(sPianoRun.status, 0, `piano cyberrun failed: ${sPianoRun.stderr}`);
        assert.equal(JSON.parse(sPianoRun.stdout).pianoMode, 'cyberrun');
        const sPianoBach = spawnSync(process.execPath, [cliBin, 'piano', 'prelude-c', '--json'], { encoding: 'utf8', env });
        assert.equal(sPianoBach.status, 0);
        assert.equal(JSON.parse(sPianoBach.stdout).pianoMelodyTrack, 'prelude-c');
        const sPianoSatie = spawnSync(process.execPath, [cliBin, 'piano', 'gnossienne', '--json'], { encoding: 'utf8', env });
        assert.equal(sPianoSatie.status, 0);
        assert.equal(JSON.parse(sPianoSatie.stdout).pianoMelodyTrack, 'gnossienne');

        const sThemeList = spawnSync(process.execPath, [cliBin, 'theme', 'list', '--json'], { encoding: 'utf8', env });
        assert.equal(sThemeList.status, 0);
        const themePresets = JSON.parse(sThemeList.stdout).presets;
        assert.ok(themePresets.length >= 7, `Expected >=7 theme presets, got ${themePresets.length}`);
        assert.ok(themePresets.some((p) => p.id === 'spacewalk') && themePresets.some((p) => p.id === 'cyberpunk'));
        const sThemeSpace = spawnSync(process.execPath, [cliBin, 'theme', 'spacewalk', '--json'], { encoding: 'utf8', env });
        assert.equal(sThemeSpace.status, 0);
        assert.equal(JSON.parse(sThemeSpace.stdout).preset, 'spacewalk');
        assert.equal(JSON.parse(sThemeSpace.stdout).applyToHost, false);
        const sThemePreset = spawnSync(process.execPath, [cliBin, 'theme', 'cyberpunk', '--json'], { encoding: 'utf8', env });
        assert.equal(sThemePreset.status, 0);
        assert.equal(JSON.parse(sThemePreset.stdout).preset, 'cyberpunk');
        assert.equal(JSON.parse(sThemePreset.stdout).applyToHost, false, 'CLI theme preset must preserve applyToHost=false');
        const sThemeOn = spawnSync(process.execPath, [cliBin, 'theme', 'host-on', '--json'], { encoding: 'utf8', env });
        assert.equal(sThemeOn.status, 0);
        assert.equal(JSON.parse(sThemeOn.stdout).applyToHost, true);
        const sThemeOff = spawnSync(process.execPath, [cliBin, 'theme', 'host-off', '--json'], { encoding: 'utf8', env });
        assert.equal(sThemeOff.status, 0);
        assert.equal(JSON.parse(sThemeOff.stdout).applyToHost, false);

        const sRecap = spawnSync(process.execPath, [cliBin, 'recap', '--json'], { encoding: 'utf8', env });
        assert.equal(sRecap.status, 0, `recap failed: ${sRecap.stderr}`);
        const recapJson = JSON.parse(sRecap.stdout);
        assert.equal(recapJson.scene, 'zen');
        assert.equal(typeof recapJson.focusMinutes, 'number');
        assert.ok(typeof recapJson.markdown === 'string' && recapJson.markdown.includes('# Oasis Daily Focus Recap'));
        const sRecapMd = spawnSync(process.execPath, [cliBin, 'recap'], { encoding: 'utf8', env });
        assert.equal(sRecapMd.status, 0, `recap markdown failed: ${sRecapMd.stderr}`);
        assert.ok(sRecapMd.stdout.includes('# Oasis Daily Focus Recap — '));

        const sTui = spawnSync(process.execPath, [cliBin, 'tui', '--once'], { encoding: 'utf8', env });
        assert.equal(sTui.status, 0, `tui --once failed: ${sTui.stderr}`);
        const strippedLines = sTui.stdout.replace(/\x1b\[[0-9;]*m/g, '').trim().split('\n').filter((l) => l.startsWith('│'));
        assert.ok(strippedLines.length >= 6);
        assert.ok(strippedLines.every((l) => l.length === 58), `Expected uniform 58-char TUI borders, got: ${strippedLines.map((l) => l.length)}`);

        // Symlink execution without .mjs suffix (e.g. ~/.local/bin/agy-oasis -> dist/cli/agy-oasis.mjs) MUST run, NOT silently exit!
        const binDir = path.join(tmp, 'bin');
        fs.mkdirSync(binDir, { recursive: true });
        const symlinkBin = path.join(binDir, 'agy-oasis');
        const createdCliSymlink = trySymlinkSync(cliBin, symlinkBin);
        const directTarget = createdCliSymlink ? symlinkBin : cliBin;
        const spawnDirectCli = (args, extraEnv) =>
          IS_WIN
            ? spawnSync(process.execPath, [directTarget, ...args], { encoding: 'utf8', env: extraEnv })
            : spawnSync(directTarget, args, { encoding: 'utf8', env: extraEnv });

        // Seed synthetic App + CLI conversation DBs so CLI usage --json reports non-zero real aggregated data!
        const appConvDir = path.join(tmp, 'app-home', 'conversations');
        const cliConvDir = path.join(tmp, 'cli-home', 'conversations');
        fs.mkdirSync(appConvDir, { recursive: true });
        fs.mkdirSync(cliConvDir, { recursive: true });
        const mkGenBlob = (reqId, inp) => {
          const usage = pbMessage([pbFieldVarint(2, inp), pbFieldVarint(3, 400), pbFieldVarint(5, 2000)]);
          const reqMap = pbMessage([pbFieldBytes(1, 'request_id'), pbFieldBytes(2, reqId)]);
          const chat = pbMessage([pbFieldVarint(3, 1525), pbFieldBytes(4, usage), pbFieldBytes(20, reqMap)]);
          return pbMessage([pbFieldBytes(1, chat), pbFieldVarint(2, 1), pbFieldBytes(4, `exec-${reqId}`)]);
        };
        const seedDb = (p, reqId, inp) => {
          const d = new DatabaseSync(p);
          d.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);');
          d.prepare('INSERT INTO gen_metadata (idx, data) VALUES (0, ?)').run(mkGenBlob(reqId, inp));
          d.close();
        };
        seedDb(path.join(appConvDir, 'conv-app-cli-test.db'), 'req-app-99', 9000);
        seedDb(path.join(cliConvDir, 'conv-cli-cli-test.db'), 'req-cli-99', 6000);

        const symEnv = {
          ...env,
          AGY_APP_HOME: path.join(tmp, 'app-home'),
          AGY_CLI_HOME: path.join(tmp, 'cli-home'),
          AGY_OASIS_SKIP_QUOTA_EXEC: '1',
        };
        const sSymStatus = spawnDirectCli(['status', '--json'], symEnv);
        assert.equal(sSymStatus.status, 0, `symlinked agy-oasis status failed: ${sSymStatus.stderr}`);
        assert.ok(sSymStatus.stdout.trim().length > 0, 'Symlinked CLI must NOT silently exit with empty stdout');
        assert.equal(JSON.parse(sSymStatus.stdout).scene, 'zen');

        const sSymUsage = spawnDirectCli(['usage', '--json'], symEnv);
        assert.equal(sSymUsage.status, 0, `symlinked agy-oasis usage failed: ${sSymUsage.stderr}`);
        const usageJson = JSON.parse(sSymUsage.stdout);
        assert.ok(usageJson.requests >= 2, `Expected >=2 aggregated App+CLI requests, got ${usageJson.requests}`);
        assert.ok(usageJson.inputTokens >= 15000, `Expected >=15000 input tokens, got ${usageJson.inputTokens}`);
        assert.ok(usageJson.costUsd > 0, `Expected real estimated costUsd > 0 in CLI usage --json, got ${usageJson.costUsd}`);
        assert.ok((usageJson.bySource?.app ?? 0) >= 1 && (usageJson.bySource?.cli ?? 0) >= 1);

        // Verify isCliDirectEntry recognizes symlink without .mjs suffix
        if (createdCliSymlink) {
          assert.equal(cliMod.isCliDirectEntry(symlinkBin), true);
        }

        // Verify `uninstall --purge` forwards --purge to scripts/uninstall.sh in an isolated temp dir
        if (process.platform !== 'win32') {
          const fakePluginDir = path.join(tmp, 'fake-plugin');
          const fakeOasisHome = path.join(tmp, 'fake-oasis-home');
          const fakeBinDir = path.join(tmp, 'fake-bin');
          fs.mkdirSync(fakePluginDir, { recursive: true });
          fs.mkdirSync(fakeOasisHome, { recursive: true });
          fs.mkdirSync(fakeBinDir, { recursive: true });
          fs.writeFileSync(path.join(fakeOasisHome, 'marker.txt'), 'keep-until-purge');
          fs.symlinkSync(cliBin, path.join(fakeBinDir, 'agy-oasis'));

          const uninstallEnv = {
            ...process.env,
            HOME: tmp,
            AGY_OASIS_PLUGIN_DIR: fakePluginDir,
            AGY_OASIS_HOME: fakeOasisHome,
            AGY_OASIS_BIN_DIR: fakeBinDir,
          };

          // Without --purge: removes plugin + symlink, preserves AGY_OASIS_HOME
          const u1 = spawnSync(symlinkBin, ['uninstall'], { encoding: 'utf8', env: uninstallEnv, cwd: ROOT });
          assert.equal(u1.status, 0, `uninstall failed: ${u1.stderr}`);
          assert.equal(fs.existsSync(fakePluginDir), false);
          assert.equal(fs.existsSync(path.join(fakeBinDir, 'agy-oasis')), false);
          assert.equal(fs.existsSync(fakeOasisHome), true, 'uninstall without --purge must preserve user data');

          // With --purge: forwards --purge and removes AGY_OASIS_HOME
          const u2 = spawnSync(symlinkBin, ['uninstall', '--purge'], { encoding: 'utf8', env: uninstallEnv, cwd: ROOT });
          assert.equal(u2.status, 0, `uninstall --purge failed: ${u2.stderr}`);
          assert.equal(fs.existsSync(fakeOasisHome), false, 'uninstall --purge must forward --purge and remove AGY_OASIS_HOME');
        }
      } finally {
        rmTempDir(tmp);
      }
    });
  });
});
