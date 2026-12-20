import { useId, useRef, useState } from 'preact/hooks';
import type { StudioSessionItem } from '../types.js';
import type { TranslatorFn } from '../App.js';
import { findPages, isSetting, STUDIO_DESTINATIONS, type StudioPage } from '../navigation.js';
import {
  IconChart, IconCpu, IconFile, IconGlobe, IconHeart, IconKey, IconOrbit, IconPalette,
  IconSliders, IconSpark, IconSync, OasisMark, IconPack, IconRules,
} from './Icons.js';

const icons = {
  live: IconOrbit, stats: IconChart, atelier: IconPalette, stage: IconSpark,
  general: IconSliders, accounts: IconKey, proxy: IconGlobe, sync: IconSync, ai: IconCpu,
  preview: IconFile, health: IconHeart, packs: IconPack, rules: IconRules,
};

interface Props {
  t: TranslatorFn;
  page: StudioPage;
  navigate: (id: StudioPage) => void;
}

interface SearchProps extends Props {
  sessions: StudioSessionItem[];
  reveal: (id: string) => void;
}

export function PageSearch({ t, navigate, sessions, reveal }: SearchProps) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const open = Boolean(query.trim());
  const words = query.toLowerCase().trim().split(/\s+/);
  const pages = open ? findPages(query, t) : [];
  const results = open ? sessions.filter((s) => {
    const text = [s.title, s.model, s.source, s.conversationId].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  }).slice(0, 6) : [];
  const matches = [
    ...pages.map(({ id, labelKey }) => ({ id, Icon: icons[id], label: t(labelKey), hint: '', go: () => navigate(id) })),
    ...results.map((s, index) => ({ id: 'session-' + index, Icon: IconOrbit, label: s.title || s.conversationId,
      hint: s.source.toUpperCase() + ' · ' + s.model, go: () => reveal(s.conversationId) })),
  ];
  const current = matches[index];
  const reset = () => { setQuery(''); setIndex(0); };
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
      <input ref={input} class="oasis-input" role="combobox" aria-autocomplete="list" autoComplete="off"
        aria-label={t('oasis.studio.searchAll')} placeholder={t('oasis.studio.searchAll')} value={query}
        aria-controls={open ? listId : undefined} aria-expanded={open}
        aria-activedescendant={current ? `${listId}-${current.id}` : undefined}
        onInput={(e) => { setQuery(e.currentTarget.value); setIndex(0); }}
        onBlur={reset}
        onKeyDown={(e) => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Escape' && query) {
            e.stopPropagation(); e.preventDefault(); reset();
          } else if (e.key === 'Enter' && current) {
            e.preventDefault(); select(current);
          } else if (matches.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
            setIndex(next);
            input.current?.parentElement?.querySelectorAll('[role="option"]')[next]?.scrollIntoView({ block: 'nearest' });
          }
        }}
      />
      {query && <button type="button" class="oasis-search-clear" tabIndex={-1}
        aria-label={t('oasis.action.clearSearch')} onMouseDown={(e) => e.preventDefault()}
        onClick={() => { reset(); input.current?.focus(); }}>×</button>}
      {open && (
        <div id={listId} class="oasis-matches" role="listbox" aria-label={t('oasis.studio.searchAll')}>
          {!matches.length && <div role="status" class="oasis-muted">{t('oasis.studio.noResults')}</div>}
          {matches.map((item, i) => {
            const { id, Icon, label, hint } = item;
            return (
              <div id={`${listId}-${id}`} key={id} role="option" aria-selected={index === i}
                onMouseDown={(e) => e.preventDefault()} onClick={() => select(item)}>
                <Icon /><div class="oasis-match-label"><span>{label}</span>{hint && <small>{hint}</small>}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const primary = STUDIO_DESTINATIONS.filter(({ id }) => !isSetting(id));
const settings = STUDIO_DESTINATIONS.filter(({ id }) => isSetting(id));

export function StudioNavigation({ page, navigate, t }: Props) {
  const item = ({ id, labelKey }: typeof STUDIO_DESTINATIONS[number]) => {
    const Icon = icons[id];
    return (
      <button type="button" key={id} data-page={id} class="oasis-rail-item"
        aria-current={page === id ? 'page' : undefined}
        title={t(labelKey)} onClick={() => navigate(id)}>
        <Icon size={17} /><span>{t(labelKey)}</span>
      </button>
    );
  };

  return (
    <nav class="oasis-rail" aria-label={t('oasis.nav.studio')}>
      <div class="oasis-brand"><OasisMark size={29} />Oasis</div>
      <div class="oasis-nav">
        {primary.map(item)}
        <button class="oasis-rail-item oasis-settings-tab" type="button" data-page="more"
          title={t('oasis.tab.settings')} aria-current={isSetting(page) ? 'page' : undefined}
          onClick={() => { if (!isSetting(page)) navigate('general'); }}>
          <IconSliders size={16} /><span>{t('oasis.tab.settings')}</span>
        </button>
      </div>
      <div class="oasis-settings-list">
        <div class="oasis-field-label">{t('oasis.tab.settings')}</div>
        {settings.map(item)}
      </div>
      {isSetting(page) && (
        <select class="oasis-select oasis-settings-picker" value={page} aria-label={t('oasis.tab.settings')}
          onChange={(e) => navigate(e.currentTarget.value as StudioPage)}>
          {settings.map(({ id, labelKey }) => <option value={id} key={id}>{t(labelKey)}</option>)}
        </select>
      )}
    </nav>
  );
}
