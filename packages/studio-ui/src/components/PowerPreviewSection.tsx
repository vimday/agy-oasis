import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { useStudioApi } from '../studio-context.js';
import type { SpreadsheetPreviewResult, StudioTransport } from '../transport.js';
import type { StudioSnapshot } from '../types.js';
import { checkResult, usePendingAction } from './settings-actions.js';

interface PowerPreviewSectionProps {
  snapshot: StudioSnapshot;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

const PAGE_SIZE = 60;
type OfficeFile = Awaited<ReturnType<StudioTransport['listOfficeFiles']>>['files'][number];

export function PowerPreviewSection({ snapshot, onStatus, t }: PowerPreviewSectionProps) {
  const api = useStudioApi();
  const [files, setFiles] = useState<OfficeFile[] | null>(null);
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState<SpreadsheetPreviewResult | null>(null);
  const [sheet, setSheet] = useState(0);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [htmlPath, setHtmlPath] = useState('');
  const [link, setLink] = useState<{ url: string; token: string } | null>(null);
  const fileList = usePendingAction();
  const html = usePendingAction();
  const revision = useRef(0);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const mounted = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fallback = t('oasis.power.previewFailed');

  const loadFiles = () => fileList.run(async () => {
    try {
      const res = await api.listOfficeFiles();
      if (!mounted.current) return;
      checkResult(res, t('oasis.power.officeListFailed'));
      setFiles(res.files);
      if (selectedRef.current && !res.files.some((file) => file.path === selectedRef.current)) open('');
    } catch (err) {
      if (mounted.current) onStatus(err instanceof Error ? err.message : t('oasis.power.officeListFailed'));
    }
  });

  useLayoutEffect(() => () => {
    mounted.current = false;
    revision.current++;
    clearTimeout(timer.current);
  }, []);
  useEffect(() => { void loadFiles(); }, [api]);

  // A new selection also invalidates a pending filter, including its in-flight response.
  const open = (path: string, filter = '', index = 0, start = 0, debounce = false) => {
    clearTimeout(timer.current);
    const id = ++revision.current;
    setSelected(path);
    setQuery(filter);
    setOffset(start);
    setSheet(index);
    if (!debounce) setLoading(Boolean(path));
    setError('');
    setText('');
    if (path !== selected) setPage(null);
    if (!path) return;
    const read = async () => {
      if (id !== revision.current) return;
      setLoading(true);
      try {
        if (path.toLowerCase().endsWith('.docx')) {
          const result = await api.previewDocx(path);
          if (id !== revision.current) return;
          checkResult(result, fallback);
          setText(result.textPreview || t('oasis.power.emptyDocument'));
        } else {
          const result = await api.previewSpreadsheet(path, {
            query: filter, sheetIndex: index, rowOffset: start, rowLimit: PAGE_SIZE,
          });
          if (id !== revision.current) return;
          checkResult(result, fallback);
          setPage(result);
        }
      } catch (err) {
        if (id === revision.current) setError(err instanceof Error ? err.message : fallback);
      } finally {
        if (id === revision.current) setLoading(false);
      }
    };
    if (debounce) timer.current = setTimeout(read, 200);
    else void read();
  };

  const launchHtml = () => html.run(async () => {
    if (!htmlPath.trim()) return;
    try {
      const res = await api.registerLocalHtml(htmlPath.trim());
      const url = res.url || res.urlPath;
      if (!res.ok || !url) throw new Error(res.error || t('oasis.power.localHtmlRegisterFailed'));
      if (!mounted.current) {
        if (res.token) await api.revokeHtmlPreview(res.token);
        return;
      }
      setLink({ url, token: res.token ?? '' });
    } catch (err) {
      if (mounted.current) onStatus(err instanceof Error ? err.message : t('oasis.power.localHtmlRegisterFailed'));
    }
  });

  const revokeHtml = () => html.run(async () => {
    if (!link?.token) return;
    try {
      checkResult(await api.revokeHtmlPreview(link.token), t('oasis.power.revokeFailed'));
      if (!mounted.current) return;
      setLink(null);
      onStatus(t('oasis.power.localHtmlRevoked'));
    } catch (err) {
      if (mounted.current) onStatus(err instanceof Error ? err.message : t('oasis.power.revokeFailed'));
    }
  });

  const choices = files ?? snapshot.preview.recentFiles.map((path) => ({
    path, name: path.split(/[\\/]/).pop() || path,
  }));
  const labels = new Set<string>();
  const duplicates = new Set<string>();
  for (const file of choices) {
    if (labels.has(file.name)) duplicates.add(file.name);
    labels.add(file.name);
  }
  const spreadsheet = selected && !selected.toLowerCase().endsWith('.docx');
  // Native officeOpen can return a larger first chunk than the requested page.
  const rows = page?.rows?.slice(0, PAGE_SIZE) ?? [];
  const sheets = page?.sheets ?? [];
  const total = page?.matchedRows ?? page?.totalRows ?? rows.length;
  const range = t('oasis.preview.rowsRange', undefined, { start: offset + 1, end: offset + rows.length, total });

  return (
    <>
      <section class="oasis-card">
        <div class="oasis-card-head"><h3>{t('oasis.power.officePreview')}</h3></div>
        <div class="oasis-row">
          <select class="oasis-select oasis-file-picker" value={selected} title={selected}
            aria-label={t('oasis.power.selectFile')} disabled={!choices.length || fileList.busy}
            onChange={(e) => open(e.currentTarget.value)}>
            <option value="">{!choices.length && files ? t('oasis.power.noFiles') : t('oasis.power.selectFile')}</option>
            {choices.map((f) => <option key={f.path} value={f.path}>{duplicates.has(f.name) ? f.path : f.name}</option>)}
          </select>
          <button type="button" class="oasis-btn" disabled={fileList.busy} onClick={() => void loadFiles()}>
            {t('oasis.action.refresh')}
          </button>
        </div>
        {spreadsheet && <div class="oasis-between">
          {sheets.length > 1 && (
            <div class="oasis-seg" role="group" aria-label={t('oasis.power.officePreview')}>
              {sheets.map((s, idx) => (
                <button key={idx} type="button" aria-pressed={idx === sheet}
                  data-active={String(idx === sheet)}
                  onClick={() => open(selected, query, idx)}>{s.name}</button>
              ))}
            </div>
          )}
          <input class="oasis-input" style={{ flex: '1 1 148px' }} type="search"
            aria-label={t('oasis.preview.filterRows')} placeholder={t('oasis.preview.filterRows')} value={query}
            onInput={(e) => open(selected, e.currentTarget.value, sheet, 0, true)} />
        </div>}
        {loading ? <span class="oasis-muted" role="status" aria-busy="true">{t('oasis.status.waiting')}…</span>
          : error ? <div class="oasis-between">
            <span class="oasis-error" role="alert">{error}</span>
            <button type="button" class="oasis-btn sm" onClick={() => open(selected, query, sheet, offset)}>
              {t('oasis.action.refresh')}
            </button>
          </div> : text ? <pre class="oasis-recap-pre">{text}</pre>
            : spreadsheet && page && (
              <>
                {rows.length ? (
                  <div class="oasis-sheet" key={`${selected}:${sheet}:${offset}`} role="region" aria-label={range} tabIndex={0}>
                    <table class="oasis-table">
                      <thead><tr>
                        <th class="oasis-row-number" scope="col">#</th>
                        {page.columns?.map((c, i) => <th key={i} scope="col">{c}</th>)}
                      </tr></thead>
                      <tbody>
                        {rows.map((row, i) => (
                          <tr key={i}>
                            <th class="oasis-row-number" scope="row">{offset + i + 1}</th>
                            {row.map((cell, j) => <td key={j}>{String(cell ?? '')}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <div class="oasis-muted">{query ? t('oasis.power.noRowsMatched', undefined, { filter: query }) : t('oasis.power.noRows')}</div>}
                <div class="oasis-between">
                  {rows.length > 0 && <span class="oasis-muted" aria-live="polite">{range}</span>}
                  {(offset > 0 || total > PAGE_SIZE) && (
                    <div class="oasis-row">
                      <button type="button" class="oasis-btn sm" disabled={offset === 0}
                        onClick={() => open(selected, query, sheet, Math.max(0, offset - PAGE_SIZE))}>{t('oasis.action.prev')}</button>
                      <button type="button" class="oasis-btn sm" disabled={!rows.length || offset + rows.length >= total}
                        onClick={() => open(selected, query, sheet, offset + PAGE_SIZE)}>{t('oasis.action.next')}</button>
                    </div>
                  )}
                </div>
              </>
            )}
      </section>
      {snapshot.preview.localHtmlEnabled && <section class="oasis-card">
        <div class="oasis-card-head"><h3>{t('oasis.power.localHtmlTitle')}</h3></div>
        <div class="oasis-row">
          <input class="oasis-input" style={{ flex: '1 1 180px' }} readOnly={Boolean(link)} disabled={html.busy}
            aria-label={t('oasis.power.localHtmlTitle')} placeholder="/absolute/path/to/report.html"
            value={htmlPath} onInput={(e) => setHtmlPath(e.currentTarget.value)} />
          {!link ? (
            <button type="button" class="oasis-btn" disabled={html.busy || !htmlPath.trim()}
              onClick={() => void launchHtml()}>{t('oasis.power.createJailedLink')}</button>
          ) : <>
            <a class="oasis-btn primary" href={link.url} target="_blank" rel="noreferrer">{t('oasis.power.openPreview')}</a>
            <button type="button" class="oasis-btn danger" disabled={html.busy}
              onClick={() => link.token ? void revokeHtml() : setLink(null)}>
              {t(link.token ? 'oasis.power.revokePreview' : 'oasis.action.close')}
            </button>
          </>}
        </div>
      </section>}
    </>
  );
}
