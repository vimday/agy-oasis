import type { RefObject } from 'preact';
import { getPresetMeta, type ThemePresetId } from '@agy-oasis/theme-engine';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ScenePreset, StudioSessionItem } from '../types.js';
import type { TranslatorFn } from '../App.js';
import { findPages, matchFeature, type SearchFeature, GROUP_LABELS, isSetting, STUDIO_DESTINATIONS, type StudioPage } from '../navigation.js';
import { useStudioApi } from '../studio-context.js';
import type { StudioHistorySearchHit } from '../transport.js';
import { IconOrbit, IconPalette, IconSliders, OasisMark } from './Icons.js';
import { icons } from './nav-icons.js';

export { icons };

interface Props {
  t: TranslatorFn;
  page: StudioPage;
  navigate: (id: StudioPage) => void;
}

interface SearchProps extends Props {
  compact?: boolean;
  sessions: StudioSessionItem[];
  input: RefObject<HTMLInputElement>;
  jump: (feature: SearchFeature) => void;
  paused: boolean;
  isDark?: boolean;
  hasCalendar: boolean;
  revealPreset: (id: ThemePresetId) => void;
  reveal: (id: string) => void;
}

export function PageSearch({ compact, t, navigate, jump, paused, isDark, hasCalendar, sessions, reveal, input, revealPreset }: SearchProps) {
  const studioApi = useStudioApi();
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<string | null>(null);
  const [historyHits, setHistoryHits] = useState<StudioHistorySearchHit[]>([]);
  const listId = useId();
  const open = Boolean(query.trim());
  const trimmed = query.trim();
  useEffect(() => {
    if (paused || trimmed.length < 3 || typeof studioApi.searchHistory !== 'function') {
      setHistoryHits([]);
      return;
    }
    let alive = true;
    const timer = setTimeout(() => {
      void studioApi.searchHistory!(trimmed, 5)
        .then((res) => { if (alive) setHistoryHits(Array.isArray(res?.hits) ? res.hits.slice(0, 5) : []); })
        .catch(() => { if (alive) setHistoryHits([]); });
    }, 260);
    return () => { alive = false; clearTimeout(timer); };
  }, [trimmed, paused, studioApi]);
  const words = trimmed.toLowerCase().split(/\s+/);
  const feature = open ? matchFeature(query, t) : undefined;
  const pages = open ? findPages(query, t) : [];
  const results = open ? sessions.filter((s) => {
    const text = [s.title, s.model, s.source, s.conversationId].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  }).slice(0, 6) : [];
  const liveIds = new Set(results.map((s) => s.conversationId));
  const extraHistory = open ? historyHits.filter((h) => !liveIds.has(h.conversationId)).slice(0, 5) : [];
  const themes = open ? getPresetMeta().filter(({ id, name, zhName }) => {
    const text = [id, name, zhName, t(`oasis.theme.${id}`)].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  }).slice(0, 5) : [];
  const matches = [
    ...pages.map(({ id, labelKey, group }) => {
      const action = feature?.page === id && !(id === 'live' && paused || id === 'stats' && !hasCalendar) ? feature : null;
      return { id, preview: undefined, Icon: icons[id], label: t(action?.key ?? labelKey),
        hint: t(action ? labelKey : GROUP_LABELS[group]), go: () => action ? jump(action) : navigate(id) };
    }),
    ...themes.map(({ id, preview, previewDark }) => ({ id: 'theme-' + id, Icon: IconPalette, label: t(`oasis.theme.${id}`),
      hint: t('oasis.studio.appearance') + ' · ' + id, preview: isDark && previewDark ? previewDark : preview, go: () => revealPreset(id) })),
    ...results.map((s, index) => ({ id: 'session-' + index, identity: 'session:' + s.conversationId, preview: undefined, Icon: IconOrbit, label: s.title || s.conversationId,
      hint: s.source.toUpperCase() + ' · ' + s.model, go: () => reveal(s.conversationId) })),
    ...extraHistory.map((h, index) => ({ id: 'history-' + index, identity: 'history:' + h.conversationId + ':' + index, preview: undefined, Icon: IconOrbit, label: h.snippet.slice(0, 68),
      hint: `${h.kind.toUpperCase()} · ${h.conversationId.slice(0, 10)} (${h.matchCount}×)`, go: () => reveal(h.conversationId) })),
  ];
  const queryKey = query.trim().toLowerCase();
  const rank = (item: typeof matches[number]) => item.id === 'theme-' + queryKey || item.label.toLowerCase() === queryKey ? 0 :
    item.label.toLowerCase().startsWith(queryKey) ? 1 : 2;
  matches.sort((a, b) => rank(a) - rank(b));
  // Keep keyboard selection on its original session across live reordering.
  const identity = (item: typeof matches[number]) => 'identity' in item ? item.identity : item.id;
  const cursor = selection === null ? 0 : matches.findIndex((item) => identity(item) === selection);
  const current = cursor >= 0 ? matches[cursor] : undefined;
  useLayoutEffect(() => {
    if (current && selection === null) setSelection(identity(current));
  }, [current, selection]);
  const reset = () => { setQuery(''); setSelection(null); };
  const select = (item: typeof matches[number]) => {
    reset();
    item.go();
  };
  return (
    <div class="oasis-topbar-search">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="7" cy="7" r="4.8" stroke="currentColor" stroke-width="1.4" />
        <path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
      </svg>
      <input ref={input} class="oasis-input" role="combobox" aria-keyshortcuts="/" aria-autocomplete="list" autoComplete="off"
        aria-label={t('oasis.studio.searchAll')} placeholder={t(compact ? 'oasis.studio.search' : 'oasis.studio.searchAll')} value={query}
        aria-controls={open ? listId : undefined} aria-expanded={open}
        aria-activedescendant={current ? `${listId}-${current.id}` : undefined}
        onInput={(e) => { setQuery(e.currentTarget.value); setSelection(null); }}
        onBlur={reset}
        onKeyDown={(e) => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Escape' && query) {
            e.stopPropagation(); e.preventDefault(); reset();
          } else if (e.key === 'Enter' && current) {
            e.preventDefault(); select(current);
          } else if (matches.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            const next = e.key === 'ArrowDown' ? (cursor + 1) % matches.length :
              (Math.max(0, cursor) + matches.length - 1) % matches.length;
            setSelection(identity(matches[next]));
            input.current?.parentElement?.querySelectorAll('[role="option"]')[next]?.scrollIntoView?.({ block: 'nearest' });
          }
        }}
      />
      {!query && <kbd aria-hidden="true">/</kbd>}
      {query && <button type="button" class="oasis-search-clear" tabIndex={-1}
        aria-label={t('oasis.action.clearSearch')} onMouseDown={(e) => e.preventDefault()}
        onClick={() => { reset(); input.current?.focus(); }}>×</button>}
      {open && (
        <div id={listId} class="oasis-matches" role="listbox" aria-label={t('oasis.studio.searchAll')} onMouseDown={(e) => e.preventDefault()}>
          {!matches.length && <div role="status" class="oasis-muted">{t('oasis.studio.noResults')}</div>}
          {matches.map((item, i) => {
            const { id, Icon, label, hint } = item;
            return (
              <div id={`${listId}-${id}`} key={id} role="option" aria-selected={cursor === i}
                onMouseDown={(e) => e.preventDefault()} onClick={() => select(item)}>
                {item.preview
                  ? <span class="oasis-search-chip" style={{ background: item.preview.s1, color: item.preview.primary }} />
                  : <Icon />}<div class="oasis-match-label"><span>{label}</span>{hint && <small>{hint}</small>}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const primary = STUDIO_DESTINATIONS.filter(({ id }) => !isSetting(id));
const sections = (['tools', 'connections', 'settings'] as const).map((group) => ({
  group, items: STUDIO_DESTINATIONS.filter((p) => p.group === group),
}));
const COLLAPSIBLE_GROUPS = new Set<string>(['tools', 'connections']);

export function StudioNavigation({ page, navigate, t, mode, attention, version, updateAvailable }: Props & { mode: ScenePreset; attention: number; version?: string; updateAvailable?: string }) {
  const lastSetting = useRef<StudioPage>('general');
  if (isSetting(page)) lastSetting.current = page;
  const activeGroup = STUDIO_DESTINATIONS.find((p) => p.id === page)?.group;
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    activeGroup && COLLAPSIBLE_GROUPS.has(activeGroup) ? { [activeGroup]: true } : {},
  );
  useEffect(() => {
    if (activeGroup && COLLAPSIBLE_GROUPS.has(activeGroup)) {
      setOpenGroups((prev) => (prev[activeGroup] ? prev : { ...prev, [activeGroup]: true }));
    }
  }, [activeGroup]);
  const item = ({ id, labelKey }: typeof STUDIO_DESTINATIONS[number]) => {
    const Icon = icons[id];
    const modeName = id === 'stage' ? t(`oasis.scene.${mode}`) : null;
    const pending = id === 'live' && attention > 0;
    const hasUpdate = id === 'health' && Boolean(updateAvailable);
    const labels = [t(labelKey)];
    if (modeName) labels.push(modeName, t(`oasis.mode.${mode}`));
    if (pending) labels.push(`${t('oasis.studio.attention')} ${attention}`);
    if (hasUpdate) labels.push(`v${updateAvailable}`);
    const title = labels.join(' · ');
    return (
      <button type="button" key={id} data-page={id} class="oasis-rail-item"
        aria-current={page === id ? 'page' : undefined}
        title={title} aria-label={title} onClick={() => navigate(id)}>
        <Icon size={16} /><span>{t(labelKey)}</span>
        {pending && <small class="oasis-nav-pending" aria-hidden="true">{attention > 99 ? '99+' : attention}</small>}
        {hasUpdate && <small class="oasis-nav-pending" aria-hidden="true">↑</small>}
        {modeName && <small class="oasis-nav-mode">{modeName}</small>}
      </button>
    );
  };

  return (
    <nav class="oasis-rail" aria-label={t('oasis.nav.studio')}>
      <div class="oasis-brand">
        <OasisMark size={24} /><span>Oasis</span>
        {version && (
          <button type="button" class={`oasis-pill oasis-ver-pill${updateAvailable ? ' warn' : ''} oasis-mono`}
            title={updateAvailable ? `v${version} → v${updateAvailable}` : `v${version}`}
            onClick={() => navigate('health')}>
            {updateAvailable ? `↑ v${updateAvailable}` : `v${version}`}
          </button>
        )}
      </div>
      <div class="oasis-nav-label">{t(GROUP_LABELS.work)}</div>
      <div class="oasis-nav">
        {primary.map(item)}
        <button class="oasis-rail-item oasis-settings-tab" type="button" data-page="more"
          title={updateAvailable ? `${t('oasis.tab.settings')} · ↑ v${updateAvailable}` : t('oasis.tab.settings')} aria-current={isSetting(page) ? 'page' : undefined}
          onClick={() => { if (!isSetting(page)) navigate(lastSetting.current); }}>
          <IconSliders size={16} /><span>{t('oasis.tab.settings')}</span>
          {Boolean(updateAvailable) && <small class="oasis-nav-pending" aria-hidden="true">↑</small>}
        </button>
      </div>
      {sections.map(({ group, items }) => {
        if (COLLAPSIBLE_GROUPS.has(group)) {
          const isOpen = Boolean(openGroups[group]);
          return (
            <div key={group} class="oasis-nav-group" data-group={group} data-open={String(isOpen)}>
              <button type="button" class="oasis-nav-label" aria-expanded={isOpen}
                onClick={() => setOpenGroups((prev) => ({ ...prev, [group]: !isOpen }))}>
                <span>{t(GROUP_LABELS[group])}</span>
              </button>
              <div class="oasis-nav-group-body" role="group" aria-label={t(GROUP_LABELS[group])} hidden={!isOpen}>
                {items.map(item)}
              </div>
            </div>
          );
        }
        return (
          <div key={group} class="oasis-settings-list" role="group" aria-label={t(GROUP_LABELS[group])}>
            <div class="oasis-nav-label">{t(GROUP_LABELS[group])}</div>
            {items.map(item)}
          </div>
        );
      })}
      {isSetting(page) && (
        <div class="oasis-settings-picker-bar">
          <select class="oasis-select oasis-settings-picker" value={page} aria-label={t('oasis.tab.settings')}
            onChange={(e) => navigate(e.currentTarget.value as StudioPage)}>
            {sections.map(({ group, items }) => (
              <optgroup key={group} label={t(GROUP_LABELS[group])}>
                {items.map(({ id, labelKey }) => <option value={id} key={id}>{t(labelKey)}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
      )}
    </nav>
  );
}
