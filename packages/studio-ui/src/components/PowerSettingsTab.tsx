import { useEffect, useRef, useState } from 'preact/hooks';
import { resolveEffectiveLocale, type OasisMessageKey } from '@agy-oasis/i18n';
import type { TranslatorFn } from '../App.js';
import type { PowerSectionId, StudioSnapshot } from '../types.js';
import { IconCpu, IconFile, IconGlobe, IconHeart, IconKey, IconSync } from './Icons.js';
import { PowerAccountsProxySection } from './PowerAccountsProxySection.js';
import { PowerAiSyncSection } from './PowerAiSyncSection.js';
import { PowerHealthSection } from './PowerHealthSection.js';
import { PowerPreviewSection } from './PowerPreviewSection.js';
import { getPowerDiagLabels } from './power-labels.js';

interface PowerSettingsTabProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  initialSection?: PowerSectionId;
  fixedSection?: PowerSectionId;
  t: TranslatorFn;
}

const SECTIONS: Array<{ id: PowerSectionId; key: OasisMessageKey; fallback: string; keywords: string }> = [
  { id: 'accounts', key: 'oasis.tab.accounts', fallback: 'Accounts', keywords: 'account vault credential switch quota multi 账号 账户' },
  { id: 'proxy', key: 'oasis.power.proxy', fallback: 'Proxy', keywords: 'proxy non-tun http socks bypass probe relaunch 代理' },
  { id: 'sync', key: 'oasis.power.remoteSync', fallback: 'Sync', keywords: 'ssh wsl wsl2 webdav usage remote sync 同步' },
  { id: 'ai', key: 'oasis.power.aiAssist', fallback: 'AI & Agents', keywords: 'ai provider translator thinking codex claude external subagent 助手' },
  { id: 'preview', key: 'oasis.power.officePreview', fallback: 'Preview', keywords: 'office xlsx csv docx html preview 预览' },
  { id: 'health', key: 'oasis.power.systemHealth', fallback: 'System', keywords: 'health update diagnostics cdp sqlite language i18n locale 系统 语言 健康' },
];

export function PowerSettingsTab({ snapshot, onLocalPatch, initialSection = 'accounts', fixedSection, t }: PowerSettingsTabProps) {
  const [section, setSection] = useState<PowerSectionId>(fixedSection ?? initialSection);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (fixedSection) setSection(fixedSection);
    else if (initialSection) setSection(initialSection);
  }, [fixedSection, initialSection]);

  useEffect(() => () => {
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
  }, []);

  const reportStatus = (msg: string) => {
    setStatus(msg);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    if (msg) {
      statusTimerRef.current = setTimeout(() => { statusTimerRef.current = null; setStatus(''); }, 5000);
    }
  };

  const clearStatus = () => {
    if (statusTimerRef.current) { clearTimeout(statusTimerRef.current); statusTimerRef.current = null; }
    setStatus('');
  };

  const hostLang = snapshot.hostAppearance?.lang ?? null;
  const diag = getPowerDiagLabels(resolveEffectiveLocale(snapshot.language, hostLang));
  const q = fixedSection ? '' : query.trim().toLowerCase();
  const visible = q
    ? SECTIONS.filter((s) => t(s.key, s.fallback).toLowerCase().includes(q) || s.keywords.includes(q))
    : SECTIONS;
  const activeSections = fixedSection
    ? new Set<PowerSectionId>([fixedSection])
    : q
      ? new Set(visible.map((s) => s.id))
      : new Set<PowerSectionId>([section]);

  const iconFor = (id: PowerSectionId) => {
    if (id === 'accounts') return <IconKey size={12} />;
    if (id === 'proxy') return <IconGlobe size={12} />;
    if (id === 'sync') return <IconSync size={12} />;
    if (id === 'ai') return <IconCpu size={12} />;
    if (id === 'preview') return <IconFile size={12} />;
    return <IconHeart size={12} />;
  };

  return (
    <div class="oasis-col" style={{ gap: '10px' }}>
      {!fixedSection && (
        <div class="oasis-between">
          <div class="oasis-search-wrap">
            <input
              class="oasis-input"
              placeholder={t('oasis.settings.searchPlaceholder', 'Search settings…')}
              value={query}
              onInput={(e) => { setQuery((e.target as HTMLInputElement).value); clearStatus(); }}
            />
            {query && (
              <button
                type="button"
                class="oasis-search-clear"
                aria-label={t('oasis.action.clearSearch', 'Clear search')}
                onClick={() => { setQuery(''); clearStatus(); }}
              >
                ×
              </button>
            )}
          </div>
          <div class="oasis-seg" role="tablist" aria-label={t('oasis.tab.settings', 'More')} style={{ flexWrap: 'wrap' }}>
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={!q && section === s.id}
                data-active={String(!q && section === s.id)}
                onClick={() => { setQuery(''); setSection(s.id); clearStatus(); }}
              >
                {iconFor(s.id)}
                <span>{t(s.key, s.fallback)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <PowerAccountsProxySection
        snapshot={snapshot}
        onLocalPatch={onLocalPatch}
        onStatus={reportStatus}
        showAccounts={activeSections.has('accounts')}
        showProxy={activeSections.has('proxy')}
        relaunchLabel={diag.relaunchCdp}
        resetSignal={`${section}:${q}`}
        t={t}
      />

      <PowerAiSyncSection
        snapshot={snapshot}
        onLocalPatch={onLocalPatch}
        onStatus={reportStatus}
        showSync={activeSections.has('sync')}
        showAi={activeSections.has('ai')}
        t={t}
      />

      {activeSections.has('preview') && <PowerPreviewSection snapshot={snapshot} onStatus={reportStatus} t={t} />}

      {activeSections.has('health') && (
        <PowerHealthSection snapshot={snapshot} onLocalPatch={onLocalPatch} onStatus={reportStatus} t={t} />
      )}

      {status && (
        <div class="oasis-toast-bar oasis-mono" role="status">
          <span class="oasis-truncate">{status}</span>
          <button type="button" class="oasis-btn sm ghost" aria-label={t('oasis.action.close', 'Close')} onClick={clearStatus}>×</button>
        </div>
      )}
    </div>
  );
}
