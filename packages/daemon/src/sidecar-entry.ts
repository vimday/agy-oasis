import { hostAutoRelaunchEnabled } from './host-bootstrap.js';
import { startSidecarDaemon } from './sidecar-server.js';

const daemon = await startSidecarDaemon({
  enableCdp: process.env.AGY_OASIS_DISABLE_CDP !== '1',
  enableTelemetryScan: process.env.AGY_OASIS_DISABLE_TELEMETRY !== '1',
  enableBackgroundTimers: process.env.AGY_OASIS_DISABLE_TIMERS !== '1',
  enableAutoBootstrap: hostAutoRelaunchEnabled(process.env),
  enforceSingleton: true,
  onSuperseded: () => process.exit(0),
});

let shuttingDown = false;
const shutdown = async () => {
  if (shuttingDown) return;
  shuttingDown = true;
  await daemon.close();
  process.exit(0);
};

process.once('SIGINT', () => void shutdown());
process.once('SIGTERM', () => void shutdown());
