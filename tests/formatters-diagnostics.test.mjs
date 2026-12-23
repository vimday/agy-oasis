import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadWorkspaceModule } from './_helpers.mjs';

const protocol = await loadWorkspaceModule('protocol');
const protocolBrowser = await loadWorkspaceModule('protocol', 'browser');
const fxRates = await loadWorkspaceModule('telemetry', 'fx-rates');

describe('Suite 7: @agy-oasis/protocol Formatters & Diagnostics Schemas (V6.0)', () => {
  describe('formatCompactTokens', () => {
    it('formats zero, small, K, M, and B token counts accurately', () => {
      assert.equal(protocol.formatCompactTokens(NaN), '0');
      assert.equal(protocol.formatCompactTokens(0), '0');
      assert.equal(protocol.formatCompactTokens(-50), '0');
      assert.equal(protocol.formatCompactTokens(420), '420');
      assert.equal(protocol.formatCompactTokens(1_200), '1.2K');
      assert.equal(protocol.formatCompactTokens(84_000), '84K');
      assert.equal(protocol.formatCompactTokens(83_929_000), '83.9M');
      assert.equal(protocol.formatCompactTokens(1_250_000_000), '1.25B');
      assert.equal(protocol.formatCompactTokens(999_600), '1.0M');
      assert.equal(protocol.formatCompactTokens(999_990_000), '1.00B');
    });

    it('supports lowercase unit option and matches browser entrypoint export', () => {
      assert.equal(protocol.formatCompactTokens(1_200, { case: 'lower' }), '1.2k');
      assert.equal(protocol.formatCompactTokens(83_929_000, { case: 'lower' }), '83.9m');
      assert.equal(protocol.formatCompactTokens(1_250_000_000, { case: 'lower' }), '1.25b');
      assert.equal(protocolBrowser.formatCompactTokens(83_929_000), '83.9M');
    });
  });

  describe('formatDurationMinutes, formatUptimeSeconds, formatLatencyMs & formatPercent', () => {
    it('formats durations in minutes cleanly with optional localized units', () => {
      assert.equal(protocol.formatDurationMinutes(0), '0m');
      assert.equal(protocol.formatDurationMinutes(-5), '0m');
      assert.equal(protocol.formatDurationMinutes(45), '45m');
      assert.equal(protocol.formatDurationMinutes(120), '2h');
      assert.equal(protocol.formatDurationMinutes(482), '8h 2m');
      assert.equal(protocol.formatDurationMinutes(1500), '1d 1h');
      assert.equal(
        protocol.formatDurationMinutes(482, { d: '天', h: '时', m: '分' }),
        '8时 2分',
      );
    });

    it('formats uptime seconds across seconds, minutes, hours, and days', () => {
      assert.equal(protocol.formatUptimeSeconds(0), '0s');
      assert.equal(protocol.formatUptimeSeconds(42), '42s');
      assert.equal(protocol.formatUptimeSeconds(725), '12m 5s');
      assert.equal(protocol.formatUptimeSeconds(11_640), '3h 14m');
      assert.equal(protocol.formatUptimeSeconds(86_420), '1d 0h');
    });

    it('formats latencies in ms across null/ms/s/m ranges', () => {
      assert.equal(protocol.formatLatencyMs(null), '—');
      assert.equal(protocol.formatLatencyMs(undefined), '—');
      assert.equal(protocol.formatLatencyMs(-1), '—');
      assert.equal(protocol.formatLatencyMs(180), '180ms');
      assert.equal(protocol.formatLatencyMs(1400), '1.4s');
      assert.equal(protocol.formatLatencyMs(72_000), '1m 12s');
    });

    it('formats percentages from raw percentages and 0..1 ratios', () => {
      assert.equal(protocol.formatPercent(NaN), '0%');
      assert.equal(protocol.formatPercent(84.4), '84%');
      assert.equal(protocol.formatPercent(0.842, { isRatio: true }), '84%');
      assert.equal(protocol.formatPercent(0.8426, { isRatio: true, decimals: 1 }), '84.3%');
    });

    it('formats reset countdowns and relative ages cleanly (Node & browser exports)', () => {
      const now = Date.parse('2026-12-19T12:00:00.000Z');
      assert.equal(protocol.formatResetCountdown(null, now), null);
      assert.equal(protocol.formatResetCountdown('not-a-date', now), null);
      assert.equal(protocol.formatResetCountdown('2026-12-19T11:59:00.000Z', now), null);
      assert.equal(protocol.formatResetCountdown('2026-12-19T12:00:30.000Z', now), '<1m');
      assert.equal(protocol.formatResetCountdown('2026-12-19T12:42:00.000Z', now), '42m');
      assert.equal(protocol.formatResetCountdown('2026-12-19T16:55:00.000Z', now), '4h 55m');
      assert.equal(protocol.formatResetCountdown('2026-12-24T17:10:00.000Z', now), '5d 5h');
      assert.equal(
        protocol.formatResetCountdown('2026-12-24T17:10:00.000Z', now, { d: '天', h: '时', m: '分' }),
        '5天 5时',
      );
      assert.equal(protocolBrowser.formatResetCountdown('2026-12-19T16:55:00.000Z', now), '4h 55m');

      assert.equal(protocol.formatRelativeAge(null, now), 'just now');
      assert.equal(protocol.formatRelativeAge(now - 2_000, now), 'just now');
      assert.equal(protocol.formatRelativeAge(now + 5_000, now), 'just now');
      assert.equal(protocol.formatRelativeAge(now - 12_000, now), '12s ago');
      assert.equal(protocol.formatRelativeAge(now - 185_000, now), '3m ago');
      assert.equal(protocol.formatRelativeAge(now - 7_250_000, now), '2h ago');
      assert.equal(protocol.formatRelativeAge(now - 172_900_000, now), '2d ago');
      assert.equal(protocolBrowser.formatRelativeAge(now - 12_000, now), '12s ago');
    });
  });

  describe('Currency Formatting & Telemetry fx-rates Re-Exports', () => {
    it('formats USD, CNY, JPY, KRW accurately and preserves backward-compatible telemetry exports', () => {
      assert.equal(protocol.formatCurrency(null, 'USD'), '-');
      assert.equal(protocol.formatCurrency(12.345, 'USD'), '$12.35');
      assert.equal(protocol.formatCurrency(0.0025, 'USD'), '$0.0025');
      assert.equal(protocol.formatCurrency(10, 'CNY', { CNY: 7.2 }), '¥72.00');
      assert.equal(protocol.formatCurrency(10, 'JPY', { JPY: 155 }), '¥1,550');
      assert.equal(protocol.formatCurrency(10, 'KRW', { KRW: 1400 }), '₩14,000');
      assert.equal(protocol.formatCurrency(0, 'JPY'), '¥0');

      assert.equal(protocol.isValidFxRate(7.2, 'CNY'), true);
      assert.equal(protocol.isValidFxRate(999, 'CNY'), false);
      assert.ok(protocol.FX_CURRENCIES.includes('CNY'));
      assert.ok(!protocol.FX_CURRENCIES.includes('USD'));

      // Re-exports from packages/telemetry/src/fx-rates.ts remain 100% identical
      assert.equal(fxRates.formatCurrency(10, 'CNY', { CNY: 7.2 }), '¥72.00');
      assert.equal(fxRates.isValidFxRate(150, 'JPY'), true);
      assert.equal(fxRates.CURRENCY_META.KRW.symbol, '₩');
    });
  });

  describe('Diagnostics Schemas & telemetry.getDiagnostics RPC', () => {
    it('validates DiagnosticEventSchema and DiagnosticsSnapshotSchema', () => {
      const ev = protocol.DiagnosticEventSchema.parse({
        seq: 1,
        tsMs: 1_766_000_000_000,
        level: 'warn',
        category: 'cdp',
        code: 'CDP_RECONNECT',
        message: 'Reattaching hub target',
        durationMs: 12.5,
        meta: { targetId: 'hub-1' },
      });
      assert.equal(ev.category, 'cdp');
      assert.equal(ev.level, 'warn');

      const snap = protocol.DiagnosticsSnapshotSchema.parse({
        tsMs: 1_766_000_000_500,
        uptimeSec: 123.4,
        capacity: 200,
        totalRecorded: 42,
        counters: { 'rpc.ok': 40, 'rpc.err': 2 },
        gauges: { 'cdp.targets': 1 },
        events: [ev],
      });
      assert.equal(snap.events.length, 1);
      assert.equal(snap.counters['rpc.ok'], 40);

      assert.throws(() =>
        protocol.DiagnosticEventSchema.parse({
          seq: 0,
          tsMs: 1,
          level: 'debug',
          category: 'cdp',
          code: 'X',
          message: 'bad level',
        }),
      );
      assert.throws(() =>
        protocol.DiagnosticEventSchema.parse({
          seq: 0,
          tsMs: 1,
          level: 'info',
          category: 'unknown-cat',
          code: 'X',
          message: 'bad cat',
        }),
      );

      // Zero-Zod browser entrypoint intentionally keeps DiagnosticsSnapshotSchema type-only
      assert.equal(protocolBrowser.DiagnosticsSnapshotSchema, undefined);
    });
  });
});
