import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadWorkspaceModule, makeTempDir, rmTempDir } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const telemetry = await loadWorkspaceModule('telemetry');
const store = await loadWorkspaceModule('store');
const daemon = await loadWorkspaceModule('daemon');

describe('Live Market Ticker (SSE / BTC / custom symbols + Sidecar settings)', () => {
  it('sanitizes symbols and formats market prices, deltas, and localized labels', () => {
    assert.equal(protocol.normalizeMarketSymbol('  btc '), 'BTC');
    assert.equal(protocol.normalizeMarketSymbol('0700.hk'), '0700.HK');
    assert.equal(protocol.normalizeMarketSymbol('700.hk'), '0700.HK');
    assert.equal(protocol.normalizeMarketSymbol('688262'), '688262.SH');
    assert.equal(protocol.normalizeMarketSymbol('688262.'), '688262.SH');
    assert.equal(protocol.normalizeMarketSymbol('sh688262'), '688262.SH');
    assert.equal(protocol.normalizeMarketSymbol('688262.ss'), '688262.SH');
    assert.equal(protocol.normalizeMarketSymbol('600519'), '600519.SH');
    assert.equal(protocol.normalizeMarketSymbol('300750'), '300750.SZ');
    assert.equal(protocol.normalizeMarketSymbol('000001'), '000001.SZ');
    assert.equal(protocol.normalizeMarketSymbol('000001.SS'), 'SSE');
    assert.equal(protocol.normalizeMarketSymbol('sh000001'), 'SSE');
    assert.equal(protocol.normalizeMarketSymbol('510300'), '510300.SH');
    assert.equal(protocol.normalizeMarketSymbol('159915'), '159915.SZ');
    assert.equal(protocol.normalizeMarketSymbol('920002'), '920002.BJ');
    assert.equal(protocol.normalizeMarketSymbol('^GSPC'), '^GSPC');
    assert.equal(protocol.normalizeMarketSymbol('bad symbol!'), null);
    assert.equal(protocol.normalizeMarketSymbol(''), null);
    assert.deepEqual(protocol.normalizeMarketSymbols(['sse', '688262.', 'sh688262', 'BTC', 'sse', 'bad input']), ['SSE', '688262.SH', 'BTC']);

    assert.equal(protocol.formatMarketPrice(3624.26, ''), '3,624.26');
    assert.equal(protocol.formatMarketPrice(32.88, 'CNY'), '¥32.88');
    assert.equal(protocol.formatMarketPrice(351, 'HKD'), 'HK$351.00');
    assert.equal(protocol.formatMarketPrice(3624.26, '', true), '3,624');
    assert.equal(protocol.formatMarketPrice(44980.29, 'USD', true), '$44.98k');
    assert.equal(protocol.formatMarketPrice(44980.29, 'USD', false), '$44,980');
    assert.equal(protocol.formatMarketDeltaPct(0.124), '+0.12%');
    assert.equal(protocol.formatMarketDeltaPct(-3.889), '-3.89%');
    assert.equal(protocol.marketDisplayLabel({ symbol: 'SSE', label: 'SSE', zhLabel: '上证' }, 'zh-CN'), '上证');
    assert.equal(protocol.marketDisplayLabel({ symbol: 'SSE', label: 'SSE', zhLabel: '上证' }, 'en'), 'SSE');
  });

  it('fetches batched Eastmoney & Binance quotes, caches in SQLite, and falls back to Tencent & Yahoo', async () => {
    const dir = makeTempDir('oasis-market-');
    const db = new store.OasisDb({ dbPath: `${dir}/oasis.db` });
    const calls = [];
    let failPrimary = false;

    const fetcher = async (url) => {
      calls.push(url);
      if (url.includes('push2.eastmoney.com')) {
        if (failPrimary) return { ok: false, status: 503, text: async () => '', json: async () => ({}) };
        return {
          ok: true,
          status: 200,
          text: async () => '',
          json: async () => ({
            data: {
              diff: [
                { f12: '000001', f13: 1, f14: '上证指数', f2: 3624.26, f3: 0.12, f4: 4.52 },
                { f12: '000001', f13: 0, f14: '平安银行', f2: 11.48, f3: 0.88, f4: 0.1 },
                { f12: '688262', f13: 1, f14: '国芯科技', f2: 32.88, f3: -6.54, f4: -2.3 },
                { f12: '000858', f13: 0, f14: '五 粮 液', f2: 75.43, f3: 0.41, f4: 0.31 },
                { f12: '00700', f13: 116, f14: '腾讯控股', f2: 351.0, f3: 0.46, f4: 1.6 },
                { f12: 'NDX', f13: 100, f14: '纳斯达克', f2: 24928.5, f3: 0.16, f4: 40.32 },
              ],
            },
          }),
        };
      }
      if (url.includes('data-api.binance.vision')) {
        if (failPrimary) return { ok: false, status: 503, text: async () => '', json: async () => ({}) };
        return {
          ok: true,
          status: 200,
          text: async () => '',
          json: async () => ([
            { symbol: 'BTCUSDT', lastPrice: '96420.50', priceChange: '1820.10', priceChangePercent: '1.924' },
          ]),
        };
      }
      if (url.includes('qt.gtimg.cn')) {
        const parts = new Array(36).fill('0');
        parts[3] = '3630.50';
        parts[31] = '6.24';
        parts[32] = '0.17';
        return { ok: true, status: 200, text: async () => `v_sh000001="${parts.join('~')}";`, json: async () => ({}) };
      }
      if (url.includes('query1.finance.yahoo.com')) {
        return {
          ok: true,
          status: 200,
          text: async () => '',
          json: async () => ({
            chart: {
              result: [{
                meta: { currency: 'USD', regularMarketPrice: 420.5, chartPreviousClose: 400.0 },
              }],
            },
          }),
        };
      }
      return { ok: false, status: 404, text: async () => '', json: async () => ({}) };
    };

    try {
      const svc = new telemetry.MarketTickerService({ db, ttlMs: 60_000, fetcher });
      const snap = await svc.refresh(['SSE', '000001', '688262.', '000858', '0700.HK', 'BTC', 'NDX', 'TSLA']);
      assert.equal(snap.items.length, 8);
      assert.equal(snap.items[0].symbol, 'SSE');
      assert.equal(snap.items[0].price, 3624.26);
      assert.equal(snap.items[0].source, 'eastmoney');
      assert.equal(snap.items[1].symbol, '000001.SZ');
      assert.equal(snap.items[1].label, '平安银行');
      assert.equal(snap.items[1].currency, 'CNY');
      assert.equal(snap.items[2].symbol, '688262.SH');
      assert.equal(snap.items[2].label, '国芯科技');
      assert.equal(snap.items[2].price, 32.88);
      assert.equal(snap.items[2].currency, 'CNY');
      assert.equal(snap.items[3].label, '五粮液');
      assert.equal(snap.items[4].symbol, '0700.HK');
      assert.equal(snap.items[4].currency, 'HKD');
      assert.equal(snap.items[5].symbol, 'BTC');
      assert.equal(snap.items[5].price, 96420.5);
      assert.equal(snap.items[5].source, 'binance');
      assert.equal(snap.items[6].symbol, 'NDX');
      assert.equal(snap.items[7].symbol, 'TSLA');
      assert.equal(snap.items[7].price, 420.5);
      assert.equal(snap.items[7].source, 'yahoo');

      // Within TTL: zero extra network calls
      const before = calls.length;
      const cached = await svc.refresh(['SSE', 'BTC']);
      assert.equal(calls.length, before);
      assert.equal(cached.items.length, 2);

      // Primary failure falls back cleanly to Tencent (SSE) and Yahoo (BTC)
      failPrimary = true;
      const fb = await svc.refresh(['SSE', 'BTC'], { force: true });
      assert.equal(fb.items[0].price, 3630.5);
      assert.equal(fb.items[0].source, 'tencent');
      assert.equal(fb.items[1].source, 'yahoo');

      // Persists across restarts via SQLite cache
      const svc2 = new telemetry.MarketTickerService({ db, ttlMs: 60_000, fetcher });
      assert.equal(svc2.getLatest(['SSE']).items[0].price, 3630.5);
    } finally {
      db.close();
      rmTempDir(dir);
    }
  });

  it('persists marketTickerEnabled, hudShowMarketTicker, and marketTickerSymbols via Sidecar /api/settings', async () => {
    const dir = makeTempDir('oasis-mkt-daemon-');
    const srv = await daemon.startSidecarDaemon({
      env: { ...process.env, AGY_OASIS_HOME: dir },
      enableCdp: false,
      enableUdp: false,
      enableTelemetryScan: false,
      enableBackgroundTimers: false,
    });
    const base = `http://127.0.0.1:${srv.info.port}`;
    const headers = { 'X-Sidecar-Token': srv.info.token, 'Content-Type': 'application/json' };
    try {
      const r1 = await fetch(`${base}/api/settings`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          marketTickerEnabled: true,
          hudShowMarketTicker: false,
          marketTickerSymbols: ['btc', 'sse', 'gold', 'bad sym!'],
        }),
      });
      assert.equal(r1.status, 200);
      const snap = await (await fetch(`${base}/api/snapshot`, { headers })).json();
      assert.equal(snap.marketTickerEnabled, true);
      assert.equal(snap.hudShowMarketTicker, false);
      assert.deepEqual(snap.marketTickerSymbols, ['BTC', 'SSE', 'GOLD']);
    } finally {
      await srv.close();
      rmTempDir(dir);
    }
  });
});
