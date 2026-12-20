export { STUDIO_DESTINATIONS, normalizeStudioSection } from './navigation.js';
export { OasisApp, OasisStudioApp, type OasisAppProps, type TranslatorFn } from './App.js';
export { mountStudioUi } from './mount.js';
export { STUDIO_CSS, STUDIO_STYLES } from './styles.js';
export {
  CURRENCIES,
  buildAuthedUrl,
  createDefaultSnapshot,
  createHttpStudioTransport,
  extractSidecarToken,
  getStudioTransport,
  setStudioTransport,
  studioApi,
} from './api-client.js';
export {
  OASIS_FEATURE_IDS,
  type OasisFeatureId,
  type SpreadsheetPreviewOpts,
  type SpreadsheetPreviewResult,
  type StudioHostActions,
  type StudioSensoryPatch,
  type StudioTransport,
  type StudioVersionInfo,
} from './transport.js';
export type {
  AccountItem,
  AccountsAutoSwitchState,
  AcousticVoice,
  AiProviderState,
  DiagnosticHealth,
  EntityMode,
  ExternalWorkerState,
  FocusChronometer,
  HarmonicScaleId,
  HeatmapDay,
  HostAppearanceState,
  InstrumentArchetype,
  OrbState,
  OrigamiForm,
  PackSummary,
  PianoMelodyLoopMode,
  PianoMelodyTrack,
  PianoMode,
  PianoTypingMode,
  PowerSectionId,
  ProxyConfigState,
  QuotaBucketItem,
  QuotaSnapshot,
  RequestLogItem,
  RuleEntry,
  ScenePreset,
  SensoryState,
  SidecarGlobal,
  StudioSectionId,
  StudioSessionItem,
  StudioSnapshot,
  StudioTabId,
  SubagentNode,
  SyncConfigState,
  ThemeParams,
} from './types.js';

const BOOT_WATCHDOG_SCRIPT = `(function(){
  setTimeout(function(){
    if (window.__OASIS_STUDIO_MOUNTED__) return;
    var el = document.getElementById('oasis-boot-msg');
    if (!el) return;
    el.textContent = 'Oasis Studio did not finish booting (protocol: ' + location.protocol + ').';
    var btn = document.getElementById('oasis-boot-retry');
    if (btn) { btn.style.display = 'inline-block'; btn.onclick = function(){ location.reload(); }; }
  }, 4000);
})();`;

/**
 * Generates the single-document Sidecar HTML shell:
 * - Zero `<script type="module">` (eliminates CORS `Origin` 401 on `plugin://` proxy!)
 * - Inlines the IIFE `OasisStudio` bundle directly so `plugin://` and `blob:` SafeContentFrame
 *   render atomically in 1 request with instant host-themed skeleton + 4s boot watchdog.
 */
export function renderStudioShellHtml(options: {
  language?: string;
  scriptSrc?: string;
  inlineScript?: string;
} = {}): string {
  const lang = /^[a-z]{2}(?:-[A-Z]{2})?$/.test(options.language ?? '') ? options.language! : 'en';
  const scriptTag = options.inlineScript
    ? `<script>${options.inlineScript.replace(/<\/script/gi, '<\\/script')}</script>`
    : `<script src="${options.scriptSrc ?? '/studio-ui.js'}"></script>`;

  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Oasis</title>
  <script src="/preload.js"></script>
  <style>
    html,body{margin:0;padding:0;min-height:100%;background:var(--background,#141413);color:var(--foreground,#ecebe7);font:12.5px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif;}
    @media (prefers-color-scheme:light){html:not([data-oasis-scheme="dark"]),html:not([data-oasis-scheme="dark"]) body{background:var(--background,#f8f8f6);color:var(--foreground,#181a19);}}
    .oasis-boot{display:flex;flex-direction:column;gap:8px;padding:18px 16px;opacity:.75;}
    .oasis-boot-bar{height:8px;border-radius:4px;max-width:220px;background:linear-gradient(90deg,var(--secondary,rgba(128,128,128,.1)) 25%,var(--tertiary,rgba(128,128,128,.26)) 50%,var(--secondary,rgba(128,128,128,.1)) 75%);background-size:220% 100%;animation:oasis-boot-shimmer 1.35s ease-in-out infinite;}
    @keyframes oasis-boot-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
    @media (prefers-reduced-motion:reduce){.oasis-boot-bar{animation:none;background:var(--secondary,rgba(128,128,128,.16));}}
    .oasis-boot-btn{display:none;align-self:flex-start;padding:5px 10px;border-radius:6px;border:1px solid var(--border,rgba(128,128,128,.3));background:transparent;color:inherit;cursor:pointer;font-size:12px;}
  </style>
</head>
<body>
  <div id="root">
    <div class="oasis-boot">
      <div style="font-weight:600;letter-spacing:-.01em">Oasis</div>
      <div class="oasis-boot-bar"></div>
      <div class="oasis-boot-bar" style="max-width:140px;opacity:.6"></div>
      <div id="oasis-boot-msg" style="font-size:11.5px;opacity:.65">Connecting to sidecar…</div>
      <button id="oasis-boot-retry" class="oasis-boot-btn" type="button">Retry</button>
    </div>
  </div>
  ${scriptTag}
  <script>${BOOT_WATCHDOG_SCRIPT}</script>
</body>
</html>`;
}
