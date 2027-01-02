import { OASIS_PROTOCOL_VERSION } from '@agy-oasis/protocol';

/**
 * Self-contained SEP-1865 + Antigravity Extensions inline MCP App (`ui://oasis/card.html`).
 * Zero external network calls (strict default CSP `default-src 'none'`),
 * zero dynamic HTML strings, implements `applyHostStyleVariables`, `app.callServerTool`,
 * and `app.sendMessage` gated on advertised host capabilities.
 */
export const OASIS_CARD_RESOURCE_URI = 'ui://oasis/card.html' as const;
export const OASIS_CARD_MIME_TYPE = 'text/html;profile=mcp-app' as const;

export function renderOasisMcpAppHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Oasis Atelier Card</title>
  <style>
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; padding: 12px;
      background: var(--color-background-primary, #fafafa);
      color: var(--color-text-primary, #1f2328);
      font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Inter", sans-serif);
      font-size: 13px; line-height: 1.5;
    }
    .card {
      border: 1px solid var(--color-border-primary, rgba(127,127,127,0.24));
      background: var(--color-background-secondary, rgba(127,127,127,0.06));
      border-radius: 12px; padding: 14px;
      display: flex; flex-direction: column; gap: 10px;
    }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .title { font-weight: 600; font-size: 14px; display: flex; align-items: center; gap: 7px; }
    .dot { width: 9px; height: 9px; border-radius: 99px; background: var(--color-ring-primary, #2f9e85); }
    .pill {
      display: inline-flex; padding: 2px 8px; border-radius: 99px; font-size: 11px;
      border: 1px solid var(--color-border-primary, rgba(127,127,127,0.25));
      color: var(--color-text-secondary, #5c6672);
    }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; }
    .metric {
      padding: 8px 10px; border-radius: 8px;
      background: var(--color-background-primary, #ffffff);
      border: 1px solid var(--color-border-secondary, rgba(127,127,127,0.18));
    }
    .metric-label { font-size: 11px; color: var(--color-text-secondary, #667085); }
    .metric-val { font-size: 16px; font-weight: 650; font-variant-numeric: tabular-nums; }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; }
    button {
      appearance: none; border-radius: 7px; padding: 5px 10px; font: inherit; font-size: 12px;
      border: 1px solid var(--color-border-primary, rgba(127,127,127,0.28));
      background: var(--color-background-primary, #ffffff);
      color: var(--color-text-primary, #1f2328); cursor: pointer;
    }
    button.active {
      background: var(--color-ring-primary, #2f9e85);
      color: var(--color-text-inverse, #ffffff); border-color: transparent;
    }
    .note { font-size: 11.5px; color: var(--color-text-secondary, #667085); }
  </style>
</head>
<body>
  <div class="card" id="card">
    <div class="head">
      <div class="title"><span class="dot"></span><span id="heading">Oasis System</span></div>
      <span class="pill" id="scene-badge">studio</span>
    </div>
    <div class="grid" id="metrics"></div>
    <div class="actions" id="actions">
      <button type="button" data-scene="zen">Zen</button>
      <button type="button" data-scene="studio">Studio</button>
      <button type="button" data-scene="stage">Stage</button>
      <button type="button" id="btn-refresh">Refresh</button>
      <button type="button" id="btn-recap">7d Recap</button>
      <button type="button" id="btn-compact" hidden>Send /compact</button>
    </div>
    <div class="note" id="summary">Connecting to Oasis host…</div>
  </div>
  <script>
  (function () {
    const I18N = {
      en: {
        title: 'Oasis System', updated: 'Oasis Scene Updated', recapTitle: 'Oasis Focus Recap',
        zen: 'Zen', studio: 'Studio', stage: 'Stage', refresh: 'Refresh', recap: '7d Recap', compact: 'Send /compact',
        scene: 'Scene', sessions: 'Sessions', focus: 'Focus Today', packs: 'Packs', quota: 'Quota',
        cache: 'Cache Hit', cost: 'Est. Cost', tokens: 'Tokens', terrarium: 'Terrarium', off: 'Off',
        connecting: 'Connecting to Oasis host…', synced: 'Oasis state synchronized.', updating: 'Updating Oasis view…',
        sentCompact: 'Sent /compact to conversation.', standalone: 'Standalone preview mode.', stagePrefix: 'Stage ',
      },
      'zh-CN': {
        title: 'Oasis 系统', updated: '场景已切换', recapTitle: 'Oasis 专注复盘',
        zen: '禅静', studio: '工作室', stage: '舞台', refresh: '刷新', recap: '7 日复盘', compact: '发送 /compact',
        scene: '场景', sessions: '会话', focus: '今日专注', packs: '扩展包', quota: '额度',
        cache: '缓存命中', cost: '预估费用', tokens: 'Token 用量', terrarium: '微景缸', off: '关闭',
        connecting: '正在连接 Oasis 服务…', synced: 'Oasis 状态已同步。', updating: '正在刷新 Oasis 视图…',
        sentCompact: '已向当前会话发送 /compact。', standalone: '独立预览模式。', stagePrefix: '第 ',
      },
      'zh-TW': {
        title: 'Oasis 系統', updated: '場景已切換', recapTitle: 'Oasis 專注回顧',
        zen: '禪靜', studio: '工作室', stage: '舞台', refresh: '重新整理', recap: '7 日回顧', compact: '傳送 /compact',
        scene: '場景', sessions: '工作階段', focus: '今日專注', packs: '擴充包', quota: '額度',
        cache: '快取命中', cost: '預估費用', tokens: 'Token 用量', terrarium: '微景缸', off: '關閉',
        connecting: '正在連線至 Oasis 服務…', synced: 'Oasis 狀態已同步。', updating: '正在重新整理 Oasis 檢視…',
        sentCompact: '已向目前對話傳送 /compact。', standalone: '獨立預覽模式。', stagePrefix: '第 ',
      },
    };
    const TITLE_MAP = { 'Oasis System': 'title', 'Oasis Scene Updated': 'updated', 'Oasis Focus Recap': 'recapTitle' };
    const hasOwn = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);
    let nextId = 1;
    const pending = new Map();
    let hostCapabilities = {};
    let hostMaxHeight = 10000;
    let hostLocale = '';
    let currentLang = detectLang('');
    let lastData = null;

    function detectLang(raw) {
      const s = String(raw || '').trim().toLowerCase();
      if (!s || s === 'auto') {
        const base = (hostLocale || (typeof navigator !== 'undefined' ? navigator.language : 'en')).toLowerCase();
        if (base.startsWith('zh')) return /tw|hk|mo|hant/.test(base) ? 'zh-TW' : 'zh-CN';
        return 'en';
      }
      if (s.startsWith('zh')) return /tw|hk|mo|hant/.test(s) ? 'zh-TW' : 'zh-CN';
      return 'en';
    }
    function L() { return I18N[currentLang] || I18N.en; }
    function applyChromeLocale() {
      const t = L();
      document.documentElement.lang = currentLang;
      for (const btn of document.querySelectorAll('button[data-scene]')) {
        const k = btn.getAttribute('data-scene');
        if (k && hasOwn(t, k)) btn.textContent = t[k];
      }
      document.getElementById('btn-refresh').textContent = t.refresh;
      document.getElementById('btn-recap').textContent = t.recap;
      document.getElementById('btn-compact').textContent = t.compact;
      if (!lastData) {
        document.getElementById('heading').textContent = t.title;
        document.getElementById('scene-badge').textContent = t.studio;
        document.getElementById('summary').textContent = t.connecting;
      }
    }
    function setLocale(raw) {
      if (!raw || typeof raw !== 'string') return;
      if (raw.trim().toLowerCase() !== 'auto') hostLocale = raw.trim();
      const next = detectLang(lastData && typeof lastData.locale === 'string' && lastData.locale !== 'auto' ? lastData.locale : raw);
      if (next !== currentLang) { currentLang = next; applyChromeLocale(); if (lastData) renderData(lastData); }
    }
    function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }
    function syncHostMaxHeight(ctx) {
      const mh = ctx && ctx.containerDimensions && ctx.containerDimensions.maxHeight;
      if (isFiniteNum(mh) && mh >= 150) hostMaxHeight = Math.min(10000, Math.floor(mh));
    }

    function fmtTokens(n) {
      if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
      if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
      return String(Math.round(n));
    }

    function applyDocumentTheme(theme) {
      if (theme === 'dark' || theme === 'light') {
        document.documentElement.dataset.theme = theme;
        document.documentElement.style.colorScheme = theme;
      }
    }

    function applyHostStyleVariables(vars) {
      if (!vars || typeof vars !== 'object') return;
      for (const [key, val] of Object.entries(vars)) {
        if (typeof key === 'string' && key.startsWith('--') && typeof val === 'string') {
          document.documentElement.style.setProperty(key, val);
        }
      }
    }

    function postRpc(payload) {
      if (window.parent && window.parent !== window) window.parent.postMessage(payload, '*');
    }

    function request(method, params) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          if (pending.delete(id)) reject(new Error('MCP App RPC timeout'));
        }, 15000);
        pending.set(id, {
          resolve: (v) => { clearTimeout(timer); resolve(v); },
          reject: (e) => { clearTimeout(timer); reject(e); },
        });
        postRpc({ jsonrpc: '2.0', id, method, params: params || {} });
      });
    }

    const app = {
      async callServerTool(name, args) { return request('tools/call', { name, arguments: args || {} }); },
      async sendMessage(text) {
        return request('ui/message', { role: 'user', content: [{ type: 'text', text: String(text || '') }] });
      },
      notifySize() {
        const height = Math.min(hostMaxHeight, Math.max(150, Math.ceil(document.documentElement.scrollHeight)));
        postRpc({ jsonrpc: '2.0', method: 'ui/notifications/size-changed', params: { height } });
      }
    };

    function renderData(data) {
      const d = data && typeof data === 'object' ? data : {};
      lastData = d;
      if (typeof d.locale === 'string' && d.locale) currentLang = detectLang(d.locale);
      applyChromeLocale();
      const t = L();
      const scene = typeof d.scene === 'string' ? d.scene : 'studio';
      const sceneLabel = hasOwn(t, scene) ? t[scene] : scene;
      document.getElementById('scene-badge').textContent = sceneLabel;
      const mappedTitle = typeof d.title === 'string' && hasOwn(TITLE_MAP, d.title) ? t[TITLE_MAP[d.title]] : d.title;
      document.getElementById('heading').textContent = mappedTitle || t.title;
      document.getElementById('summary').textContent = d.summary || t.synced;

      const metricsEl = document.getElementById('metrics');
      while (metricsEl.firstChild) metricsEl.removeChild(metricsEl.firstChild);
      const items = [
        { label: t.scene, val: sceneLabel },
        { label: t.sessions, val: String(isFiniteNum(d.activeSessions) ? d.activeSessions : 0) },
        { label: t.focus, val: d.focusEnabled === false ? t.off : (isFiniteNum(d.focusMinutes) ? d.focusMinutes : 0) + 'm' },
        { label: t.packs, val: String(isFiniteNum(d.packCount) ? d.packCount : 0) }
      ];
      if (isFiniteNum(d.quota5hRemainingPct) || isFiniteNum(d.quota7dRemainingPct)) {
        const parts = [];
        if (isFiniteNum(d.quota5hRemainingPct)) parts.push('5h ' + d.quota5hRemainingPct + '%');
        if (isFiniteNum(d.quota7dRemainingPct)) parts.push('7d ' + d.quota7dRemainingPct + '%');
        items.push({ label: t.quota, val: parts.join(' · ') });
      }
      if (isFiniteNum(d.cacheHitPct)) items.push({ label: t.cache, val: d.cacheHitPct + '%' });
      if (isFiniteNum(d.totalCostUsd)) {
        const allUnpriced = isFiniteNum(d.totalRequests) && d.totalRequests > 0 && isFiniteNum(d.unpricedRequests) && d.unpricedRequests >= d.totalRequests;
        items.push({ label: t.cost, val: allUnpriced ? '—' : '$' + Number(d.totalCostUsd).toFixed(2) });
      }
      if (isFiniteNum(d.totalTokens)) items.push({ label: t.tokens, val: fmtTokens(d.totalTokens) });
      if (isFiniteNum(d.terrariumStage)) {
        const stageVal = currentLang === 'en' ? t.stagePrefix + d.terrariumStage : t.stagePrefix + d.terrariumStage + (currentLang === 'zh-TW' ? ' 階' : ' 阶');
        items.push({ label: t.terrarium, val: stageVal });
      }
      for (const item of items) {
        const box = document.createElement('div');
        box.className = 'metric';
        const lbl = document.createElement('div');
        lbl.className = 'metric-label';
        lbl.textContent = item.label;
        const val = document.createElement('div');
        val.className = 'metric-val';
        val.textContent = item.val;
        box.appendChild(lbl);
        box.appendChild(val);
        metricsEl.appendChild(box);
      }

      for (const btn of document.querySelectorAll('button[data-scene]')) {
        btn.classList.toggle('active', btn.getAttribute('data-scene') === scene);
      }
      app.notifySize();
    }

    function applyCapabilities() {
      const noServerTools = !hostCapabilities.serverTools;
      for (const el of document.querySelectorAll('button[data-scene], #btn-refresh, #btn-recap')) el.disabled = noServerTools;
      document.getElementById('btn-compact').hidden = !hostCapabilities.message;
    }

    window.addEventListener('message', (event) => {
      if (event.source !== window.parent) return;
      const msg = event.data;
      if (!msg || msg.jsonrpc !== '2.0') return;
      if (msg.id !== undefined && msg.method === 'ping') { postRpc({ jsonrpc: '2.0', id: msg.id, result: {} }); return; }
      if (!msg.method && msg.id !== undefined && pending.has(msg.id)) {
        const entry = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message || 'MCP App error'));
        else entry.resolve(msg.result);
        return;
      }
      if (msg.method === 'ui/notifications/host-context-changed') {
        const ctx = msg.params || {};
        if (ctx.theme) applyDocumentTheme(ctx.theme);
        if (ctx.locale) setLocale(ctx.locale);
        if (ctx.styles && ctx.styles.variables) applyHostStyleVariables(ctx.styles.variables);
        syncHostMaxHeight(ctx);
        app.notifySize();
      } else if (msg.method === 'ui/notifications/tool-result') {
        if (msg.params && msg.params.isError) {
          const errText = Array.isArray(msg.params.content) ? msg.params.content.filter((c) => c && c.type === 'text' && typeof c.text === 'string').map((c) => c.text).join('\\n') : '';
          document.getElementById('summary').textContent = errText || 'Tool execution failed.';
        } else renderData(msg.params && msg.params.structuredContent ? msg.params.structuredContent : msg.params);
      } else if (msg.method === 'ui/notifications/tool-input') {
        document.getElementById('summary').textContent = L().updating;
      } else if (msg.method === 'ui/notifications/tool-cancelled') {
        document.getElementById('summary').textContent = lastData && lastData.summary ? String(lastData.summary) : L().synced;
      }
    });

    let cardBusy = false;
    const readErr = (r) => (Array.isArray(r && r.content) ? r.content.filter((c) => c && c.type === 'text' && typeof c.text === 'string').map((c) => c.text).join('\\n') : '') || 'Tool execution failed.';
    const runAction = async (fn) => {
      if (cardBusy) return;
      cardBusy = true;
      try { const r = await fn(); if (r && r.isError) document.getElementById('summary').textContent = readErr(r); else if (r && r.structuredContent) renderData(r.structuredContent); }
      catch (err) { document.getElementById('summary').textContent = String((err && err.message) || err || 'Tool execution failed.'); }
      finally { cardBusy = false; }
    };
    for (const btn of document.querySelectorAll('button[data-scene]')) {
      btn.addEventListener('click', () => runAction(() => app.callServerTool('oasis_set_scene', { scene: btn.getAttribute('data-scene') })));
    }
    const wireBtn = (id, fn) => document.getElementById(id).addEventListener('click', () => runAction(fn));
    wireBtn('btn-refresh', () => app.callServerTool('oasis_status', {}));
    wireBtn('btn-recap', () => app.callServerTool('oasis_focus_recap', { days: 7 }));
    wireBtn('btn-compact', async () => { const r = await app.sendMessage('/compact'); if (r && r.isError) return r; document.getElementById('summary').textContent = L().sentCompact; });

    applyChromeLocale();
    if (!window.parent || window.parent === window) {
      applyCapabilities();
      document.getElementById('summary').textContent = L().standalone;
    } else {
      request('ui/initialize', {
        appInfo: { name: 'Oasis', version: ${JSON.stringify(OASIS_PROTOCOL_VERSION)} },
        appCapabilities: {},
        protocolVersion: '2026-01-26'
      }).then((init) => {
        hostCapabilities = (init && init.hostCapabilities) || {};
        const ctx = (init && init.hostContext) || {};
        if (ctx.theme) applyDocumentTheme(ctx.theme);
        if (ctx.locale) setLocale(ctx.locale);
        if (ctx.styles && ctx.styles.variables) applyHostStyleVariables(ctx.styles.variables);
        syncHostMaxHeight(ctx);
        applyCapabilities();
        postRpc({ jsonrpc: '2.0', method: 'ui/notifications/initialized', params: {} });
        app.notifySize();
      }).catch(() => { applyCapabilities(); document.getElementById('summary').textContent = L().standalone; });
    }
  })();
  </script>
</body>
</html>`;
}
