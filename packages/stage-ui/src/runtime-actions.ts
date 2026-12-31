import type { OasisI18n } from '@agy-oasis/i18n';
import type { QuotaSnapshot } from '@agy-oasis/protocol';
import type { AnchorRegistry } from './anchor-registry.js';
import { insertCompactToComposer } from './lexical-ops.js';
import { openAntigravitySidecarPane } from './modules/sidecar-launcher.js';
import { copyToClipboard, triggerExportMarkdown } from './native-session-ops.js';
import type { OasisToastAction, OasisToastTone } from './toast.js';
import type { StageBridge, StageState } from './types.js';

export interface StageActionHost {
  doc: Document;
  win: Window;
  anchors: AnchorRegistry;
  bridge: StageBridge;
  i18n: OasisI18n;
  isDisposed: () => boolean;
  getState: () => StageState;
  sync: (patch: Partial<StageState>) => void;
  showToast: (message: string, tone?: OasisToastTone, durationMs?: number, action?: OasisToastAction) => void;
  dispatchHookMood: (mood: 'working' | 'reading' | 'happy' | 'awaiting' | 'error' | 'idle', caption?: string) => void;
  isNativePageOpen: () => boolean;
  openNativePage: (section?: string) => void;
  sidecarSignal?: AbortSignal;
}

export function runCompactAction(host: StageActionHost): boolean {
  const editor = host.anchors.findComposerEditor();
  if (!editor) { host.showToast(host.i18n.t('oasis.telemetry.compactNow'), 'warning'); return false; }
  const res = insertCompactToComposer(
    editor, host.anchors.findRawComposerCard(),
    (finalRes) => {
      if (finalRes === 'executed') host.showToast(`${host.i18n.t('oasis.telemetry.compactNow')} · /compact`, 'success');
      else if (finalRes === 'draft_preserved_copied') host.showToast(`${host.i18n.t('Copied')} /compact`, 'info');
    },
    host.doc, host.win,
  );
  if (res === 'draft_preserved_copied' || res === 'copied') host.dispatchHookMood('happy', '/compact');
  return true;
}

export async function runExportMarkdownAction(host: StageActionHost, cid: string): Promise<void> {
  if (!cid) { host.showToast(host.i18n.t('oasis.hud.ctxEmpty'), 'warning'); return; }
  const res = await triggerExportMarkdown({ doc: host.doc, bridge: host.bridge, conversationId: cid });
  if (res.ok && res.markdown) {
    const md = res.markdown;
    host.showToast(`${host.i18n.t('oasis.session.exportMd')} · ${res.filename || 'conversation.md'}`, 'success', 4200, {
      label: host.i18n.t('Copy'),
      onClick: () => {
        void copyToClipboard(md, host.doc, host.win).then((ok) =>
          host.showToast(ok ? host.i18n.t('Copied') : host.i18n.t('Failed'), ok ? 'success' : 'error'));
      },
    });
  } else {
    host.showToast(res.error || host.i18n.t('Failed'), 'error');
  }
}

export async function runRefreshQuotaAction(host: StageActionHost, forceRefresh = true): Promise<QuotaSnapshot | null> {
  if (!host.bridge.rpc) return null;
  try {
    const res = await host.bridge.rpc<QuotaSnapshot>('telemetry.getQuota', { forceRefresh });
    if (res && typeof res.fetchedAt === 'number') { host.sync({ quota: res }); return res; }
  } catch {}
  return null;
}

export async function runOpenSidecarPaneAction(host: StageActionHost): Promise<boolean> {
  if (host.isDisposed?.()) return false;
  const result = await openAntigravitySidecarPane(host.doc, undefined, host.sidecarSignal);
  if (host.isDisposed?.() || result.method === 'cancelled') return false;
  if (result.ok) return true;
  if (!host.isNativePageOpen?.()) host.openNativePage('overview');
  host.showToast(`${host.i18n.t('oasis.nav.sidekickDock')} · ${host.i18n.t('oasis.studio.unavailable')}`, 'warning');
  return false;
}

export async function runOpenOfficePreviewAction(host: StageActionHost, filePath: string): Promise<void> {
  if (!host.bridge.rpc) return;
  try {
    const st = host.getState();
    const ws = st.git?.repoRoot || st.activeConversation?.workspacePath || '';
    const res = await host.bridge.rpc<StageState['officePreview']>('preview.officeOpen', { filePath, workspaceRoot: ws });
    if (res) host.sync({ officePreview: res });
  } catch (err) {
    host.showToast(err instanceof Error ? err.message : host.i18n.t('Failed'), 'error');
  }
}
