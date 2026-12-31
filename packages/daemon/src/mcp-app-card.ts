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
    let nextId = 1;
    const pending = new Map();
    let hostCapabilities = {};
    let hostMaxHeight = 10000;

    function syncHostMaxHeight(ctx) {
      const mh = ctx && ctx.containerDimensions && ctx.containerDimensions.maxHeight;
      if (typeof mh === 'number' && Number.isFinite(mh) && mh >= 150) {
        hostMaxHeight = Math.min(10000, Math.floor(mh));
      }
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
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, '*');
      }
    }

    function request(method, params) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        postRpc({ jsonrpc: '2.0', id, method, params: params || {} });
      });
    }

    const app = {
      async callServerTool(name, args) {
        return request('tools/call', { name, arguments: args || {} });
      },
      async sendMessage(text) {
        return request('ui/message', {
          role: 'user',
          content: [{ type: 'text', text: String(text || '') }]
        });
      },
      notifySize() {
        const height = Math.min(hostMaxHeight, Math.max(150, Math.ceil(document.documentElement.scrollHeight)));
        postRpc({ jsonrpc: '2.0', method: 'ui/notifications/size-changed', params: { height } });
      }
    };

    function renderData(data) {
      const d = data && typeof data === 'object' ? data : {};
      const scene = typeof d.scene === 'string' ? d.scene : 'studio';
      document.getElementById('scene-badge').textContent = scene;
      document.getElementById('heading').textContent = d.title || 'Oasis System';
      document.getElementById('summary').textContent = d.summary || 'Oasis state synchronized.';

      const metricsEl = document.getElementById('metrics');
      while (metricsEl.firstChild) metricsEl.removeChild(metricsEl.firstChild);
      const items = [
        { label: 'Scene', val: scene },
        { label: 'Sessions', val: String(d.activeSessions ?? 0) },
        { label: 'Focus Today', val: d.focusEnabled === false ? 'Off' : (d.focusMinutes ?? 0) + 'm' },
        { label: 'Packs', val: String(d.packCount ?? 0) }
      ];
      if (typeof d.quota5hRemainingPct === 'number' || typeof d.quota7dRemainingPct === 'number') {
        const parts = [];
        if (typeof d.quota5hRemainingPct === 'number') parts.push('5h ' + d.quota5hRemainingPct + '%');
        if (typeof d.quota7dRemainingPct === 'number') parts.push('7d ' + d.quota7dRemainingPct + '%');
        items.push({ label: 'Quota', val: parts.join(' · ') });
      }
      if (typeof d.cacheHitPct === 'number') items.push({ label: 'Cache Hit', val: d.cacheHitPct + '%' });
      if (typeof d.totalCostUsd === 'number') items.push({ label: 'Est. Cost', val: '$' + Number(d.totalCostUsd).toFixed(2) });
      if (typeof d.totalTokens === 'number') items.push({ label: 'Tokens', val: fmtTokens(d.totalTokens) });
      if (typeof d.terrariumStage === 'number') items.push({ label: 'Terrarium', val: 'Stage ' + d.terrariumStage });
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

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (!msg || msg.jsonrpc !== '2.0') return;
      if (msg.id !== undefined && msg.method === 'ping') {
        postRpc({ jsonrpc: '2.0', id: msg.id, result: {} });
        return;
      }
      if (msg.id !== undefined && pending.has(msg.id)) {
        const entry = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message || 'MCP App error'));
        else entry.resolve(msg.result);
        return;
      }
      if (msg.method === 'ui/notifications/host-context-changed') {
        const ctx = msg.params || {};
        if (ctx.theme) applyDocumentTheme(ctx.theme);
        if (ctx.styles && ctx.styles.variables) applyHostStyleVariables(ctx.styles.variables);
        syncHostMaxHeight(ctx);
        app.notifySize();
      } else if (msg.method === 'ui/notifications/tool-result') {
        const sc = msg.params && msg.params.structuredContent ? msg.params.structuredContent : msg.params;
        renderData(sc);
      } else if (msg.method === 'ui/notifications/tool-input') {
        document.getElementById('summary').textContent = 'Updating Oasis view…';
      }
    });

    for (const btn of document.querySelectorAll('button[data-scene]')) {
      btn.addEventListener('click', async () => {
        const scene = btn.getAttribute('data-scene');
        try {
          const res = await app.callServerTool('oasis_set_scene', { scene });
          if (res && res.structuredContent) renderData(res.structuredContent);
        } catch (err) {
          document.getElementById('summary').textContent = String(err.message || err);
        }
      });
    }

    document.getElementById('btn-refresh').addEventListener('click', async () => {
      try {
        const res = await app.callServerTool('oasis_status', {});
        if (res && res.structuredContent) renderData(res.structuredContent);
      } catch (err) {
        document.getElementById('summary').textContent = String(err.message || err);
      }
    });

    document.getElementById('btn-recap').addEventListener('click', async () => {
      try {
        const res = await app.callServerTool('oasis_focus_recap', { days: 7 });
        if (res && res.structuredContent) renderData(res.structuredContent);
      } catch (err) {
        document.getElementById('summary').textContent = String(err.message || err);
      }
    });

    const compactBtn = document.getElementById('btn-compact');
    compactBtn.addEventListener('click', async () => {
      try {
        await app.sendMessage('/compact');
        document.getElementById('summary').textContent = 'Sent /compact to conversation.';
      } catch (err) {
        document.getElementById('summary').textContent = String(err.message || err);
      }
    });

    request('ui/initialize', {
      appInfo: { name: 'Oasis', version: ${JSON.stringify(OASIS_PROTOCOL_VERSION)} },
      appCapabilities: {},
      protocolVersion: '2026-01-26'
    }).then((init) => {
      hostCapabilities = (init && init.hostCapabilities) || {};
      const ctx = (init && init.hostContext) || {};
      if (ctx.theme) applyDocumentTheme(ctx.theme);
      if (ctx.styles && ctx.styles.variables) applyHostStyleVariables(ctx.styles.variables);
      syncHostMaxHeight(ctx);
      if (hostCapabilities.message) compactBtn.hidden = false;
      postRpc({ jsonrpc: '2.0', method: 'ui/notifications/initialized', params: {} });
      app.notifySize();
    }).catch(() => {
      document.getElementById('summary').textContent = 'Standalone preview mode.';
    });
  })();
  </script>
</body>
</html>`;
}
