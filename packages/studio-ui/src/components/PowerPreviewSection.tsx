import { useEffect, useRef, useState } from 'preact/hooks';
import type { TranslatorFn } from '../App.js';
import { studioApi } from '../api-client.js';
import type { StudioSnapshot } from '../types.js';

interface PowerPreviewSectionProps {
  snapshot: StudioSnapshot;
  onStatus: (msg: string) => void;
  t: TranslatorFn;
}

export function PowerPreviewSection({ snapshot, onStatus, t }: PowerPreviewSectionProps) {
  const [files, setFiles] = useState<Array<{ path: string; name: string; kind: string; sizeBytes: number }>>([]);
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [sheets, setSheets] = useState<Array<{ name: string; totalRows: number }>>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [rowLimit, setRowLimit] = useState(60);
  const [totalRows, setTotalRows] = useState(0);
  const [sheetCols, setSheetCols] = useState<string[]>([]);
  const [sheetRows, setSheetRows] = useState<unknown[][]>([]);
  const [docxText, setDocxText] = useState<string>('');
  const [filterText, setFilterText] = useState('');
  const [htmlPath, setHtmlPath] = useState('');
  const [jailUrl, setJailUrl] = useState('');
  const [jailToken, setJailToken] = useState('');
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadFiles = async () => {
    try {
      const res = await studioApi.listOfficeFiles();
      if (res.ok && Array.isArray(res.files)) setFiles(res.files);
      else if (res.error) onStatus(res.error);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Failed to list office files');
    }
  };

  useEffect(() => {
    void loadFiles();
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const openFile = async (filePath: string, query = '', nextSheet = 0, nextLimit = 60) => {
    setSelectedFile(filePath);
    if (!query && nextSheet === 0 && nextLimit === 60) setFilterText('');
    setSheetIndex(nextSheet);
    setRowLimit(nextLimit);
    setDocxText('');
    try {
      if (filePath.toLowerCase().endsWith('.docx')) {
        setSheets([]);
        setSheetCols([]);
        setSheetRows([]);
        setTotalRows(0);
        const res = await studioApi.previewDocx(filePath);
        setDocxText(res.textPreview || '(Empty document)');
      } else {
        const res = await studioApi.previewSpreadsheet(filePath, { query, sheetIndex: nextSheet, rowOffset: 0, rowLimit: nextLimit });
        setSheets(res.sheets ?? []);
        setSheetCols(res.columns ?? []);
        setSheetRows(res.rows ?? []);
        setTotalRows(res.matchedRows ?? res.totalRows ?? (res.rows?.length ?? 0));
      }
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Preview failed');
    }
  };

  const handleFilterInput = (nextQuery: string) => {
    setFilterText(nextQuery);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!selectedFile) return;
    searchTimerRef.current = setTimeout(() => {
      searchTimerRef.current = null;
      void openFile(selectedFile, nextQuery, sheetIndex, 60);
    }, 200);
  };

  const launchHtml = async () => {
    if (!htmlPath.trim()) { onStatus('Enter an absolute path to a local .html or .htm file.'); return; }
    try {
      const res = await studioApi.registerLocalHtml(htmlPath.trim());
      const resolvedUrl = res.url || res.urlPath || '';
      if (resolvedUrl) {
        setJailUrl(resolvedUrl);
        setJailToken(res.token ?? '');
        onStatus(`Jailed preview ready at ${resolvedUrl}`);
      } else {
        onStatus(res.error ?? 'Unable to register local HTML');
      }
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Unable to register local HTML');
    }
  };

  const revokeHtml = async () => {
    if (!jailToken) return;
    try {
      await studioApi.revokeHtmlPreview(jailToken);
      setJailUrl('');
      setJailToken('');
      onStatus('Local HTML preview link revoked');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Failed to revoke link');
    }
  };

  const displayFiles =
    files.length > 0
      ? files
      : snapshot.preview.recentFiles.map((p) => ({
          path: p,
          name: p.split(/[\\/]/).pop() || p,
          kind: p.toLowerCase().endsWith('.docx') ? 'docx' : 'spreadsheet',
          sizeBytes: 0,
        }));
  const isSpreadsheet = Boolean(selectedFile) && !selectedFile.toLowerCase().endsWith('.docx');
  const hasMoreRows = totalRows > sheetRows.length;

  return (
    <section class="oasis-card">
      <div class="oasis-card-head">
        <h3>{t('oasis.power.officePreview', 'Offline Office & Local HTML Preview')}</h3>
        <button type="button" class="oasis-btn sm" onClick={() => void loadFiles()}>
          {t('oasis.action.refresh', 'Refresh')}
        </button>
      </div>

      {displayFiles.length === 0 ? (
        <div class="oasis-muted">{t('oasis.power.noFiles', 'No office files found in workspace.')}</div>
      ) : (
        <div class="oasis-col" style={{ gap: '5px' }}>
          {!selectedFile && <span class="oasis-muted">{t('oasis.power.selectFile', 'Select a file to preview')}</span>}
          <div class="oasis-row" style={{ gap: '5px' }}>
            {displayFiles.slice(0, 10).map((f) => (
              <button
                key={f.path}
                type="button"
                class={`oasis-btn sm ${selectedFile === f.path ? 'primary' : ''}`}
                onClick={() => void openFile(f.path)}
              >
                {f.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {isSpreadsheet && (
        <div class="oasis-item box" style={{ overflowX: 'auto' }}>
          <div class="oasis-between">
            <span class="oasis-mono oasis-muted oasis-truncate">
              {selectedFile.split(/[\\/]/).pop()} · {sheetRows.length}{totalRows > sheetRows.length ? ` / ${totalRows}` : ''} {t('oasis.power.rows', 'rows')}
            </span>
            <input
              class="oasis-input"
              style={{ width: '160px', padding: '4px 7px' }}
              placeholder={t('oasis.preview.filterRows', 'Filter rows…')}
              value={filterText}
              onInput={(e) => handleFilterInput((e.target as HTMLInputElement).value)}
            />
          </div>
          {sheets.length > 1 && (
            <div class="oasis-row" style={{ gap: '4px', marginTop: '4px' }}>
              {sheets.map((s, idx) => (
                <button
                  key={`${s.name}-${idx}`}
                  type="button"
                  class={`oasis-btn sm ${idx === sheetIndex ? 'primary' : ''}`}
                  onClick={() => void openFile(selectedFile, filterText, idx, 60)}
                >
                  {s.name} ({s.totalRows})
                </button>
              ))}
            </div>
          )}
          {sheetCols.length === 0 || sheetRows.length === 0 ? (
            <div class="oasis-muted" style={{ padding: '6px 0' }}>
              {filterText ? `No rows matched "${filterText}".` : 'No rows to display.'}
            </div>
          ) : (
            <>
              <table class="oasis-table">
                <thead>
                  <tr>{sheetCols.slice(0, 10).map((c, i) => <th key={i}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {sheetRows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.slice(0, 10).map((cell, cIdx) => <td key={cIdx}>{String(cell ?? '')}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
              {hasMoreRows && (
                <div class="oasis-between" style={{ paddingTop: '6px' }}>
                  <span class="oasis-muted oasis-mono">Showing {sheetRows.length} of {totalRows} rows</span>
                  <button
                    type="button"
                    class="oasis-btn sm"
                    onClick={() => void openFile(selectedFile, filterText, sheetIndex, rowLimit + 60)}
                  >
                    Show more rows
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {docxText && (
        <pre class="oasis-item box oasis-mono" style={{ maxHeight: '220px', overflowY: 'auto', whiteSpace: 'pre-wrap', fontSize: '11px', margin: 0 }}>
          {docxText}
        </pre>
      )}

      <div class="oasis-item box">
        <strong style={{ fontSize: '11.5px' }}>Sandboxed Local HTML Preview (127.0.0.1 Token Jail)</strong>
        <div class="oasis-row">
          <input
            class="oasis-input"
            style={{ flex: 1, minWidth: '160px' }}
            placeholder="/absolute/path/to/report.html"
            value={htmlPath}
            onInput={(e) => setHtmlPath((e.target as HTMLInputElement).value)}
          />
          <button type="button" class="oasis-btn sm" onClick={() => void launchHtml()}>Create Jailed Link</button>
        </div>
        {jailUrl && (
          <div class="oasis-between oasis-mono" style={{ fontSize: '11px' }}>
            <span class="oasis-truncate">{jailUrl}</span>
            <div class="oasis-row" style={{ gap: '4px' }}>
              <a class="oasis-btn sm primary" href={jailUrl} target="_blank" rel="noreferrer">Open Preview</a>
              {jailToken && (
                <button type="button" class="oasis-btn sm danger" onClick={() => void revokeHtml()}>
                  {t('oasis.power.revokePreview', 'Revoke')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
