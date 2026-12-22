import { extname, posix } from 'node:path';
import { createCodedError, readFileNoFollowBounded } from '../shared/security.js';
import {
  columnIndexToLetters,
  columnLettersToIndex,
  decodeXmlEntities,
  getXmlAttr,
  resolveWorkspaceScopedOfficePath,
} from './office-workspace.js';
import { MAX_OFFICE_FILE_BYTES, readZipEntries, validateEntireZip } from './zip-reader.js';

export * from './office-workspace.js';

export const DEFAULT_PAGE_ROWS = 200;
export const MAX_PAGE_ROWS = 1000;
const MAX_PREVIEW_COLUMNS = 256;

export interface SpreadsheetPageResult {
  format: 'xlsx' | 'csv' | 'tsv';
  sheets: Array<{ index: number; name: string }>;
  activeSheetIndex: number;
  activeSheetName: string;
  columns: string[];
  rows: string[][];
  rowOffset: number;
  rowLimit: number;
  totalRows: number;
  matchedRows: number;
  query: string;
}

export interface ValidatedDocxResult {
  filePath: string;
  sizeBytes: number;
  entryCount: number;
  bytes: Buffer;
  textPreview: string;
}

function paginateRows(
  allRows: string[][],
  format: 'xlsx' | 'csv' | 'tsv',
  sheets: Array<{ index: number; name: string }>,
  activeSheetIndex: number,
  options: { rowOffset?: number; rowLimit?: number; query?: string },
): SpreadsheetPageResult {
  const query = (options.query ?? '').trim();
  const qLower = query.toLowerCase();
  const filtered = qLower
    ? allRows.filter((row) => row.some((cell) => cell.toLowerCase().includes(qLower)))
    : allRows;
  const rowOffset = Math.max(0, Math.floor(options.rowOffset ?? 0));
  const rowLimit = Math.min(MAX_PAGE_ROWS, Math.max(1, Math.floor(options.rowLimit ?? DEFAULT_PAGE_ROWS)));
  const page = filtered.slice(rowOffset, rowOffset + rowLimit);
  const maxCols = Math.min(MAX_PREVIEW_COLUMNS, page.reduce((m, r) => Math.max(m, r.length), 0));
  const columns = Array.from({ length: maxCols }, (_, i) => columnIndexToLetters(i));
  return {
    format,
    sheets,
    activeSheetIndex,
    activeSheetName: sheets[activeSheetIndex]?.name ?? 'Sheet1',
    columns,
    rows: page.map((r) => r.slice(0, MAX_PREVIEW_COLUMNS)),
    rowOffset,
    rowLimit,
    totalRows: allRows.length,
    matchedRows: filtered.length,
    query,
  };
}

export function parseDelimitedBuffer(
  buffer: Buffer,
  options: { ext?: '.csv' | '.tsv'; rowOffset?: number; rowLimit?: number; query?: string } = {},
): SpreadsheetPageResult {
  const ext = options.ext ?? '.csv';
  const delim = ext === '.tsv' ? '\t' : ',';
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return paginateRows(rows, ext === '.tsv' ? 'tsv' : 'csv', [{ index: 0, name: ext.slice(1).toUpperCase() }], 0, options);
}

export function parseXlsxBuffer(
  buffer: Buffer,
  options: { sheetIndex?: number; rowOffset?: number; rowLimit?: number; query?: string } = {},
): SpreadsheetPageResult {
  const entries = readZipEntries(buffer);
  const files = validateEntireZip(buffer, entries);
  const sharedStrings: string[] = [];
  const ssXml = files.get('xl/sharedStrings.xml')?.toString('utf8') ?? '';
  if (ssXml) {
    for (const siMatch of ssXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
      const texts: string[] = [];
      for (const tMatch of siMatch[1]!.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) {
        texts.push(decodeXmlEntities(tMatch[1]!));
      }
      sharedStrings.push(texts.join(''));
    }
  }

  const rels = new Map<string, string>();
  const relsXml = files.get('xl/_rels/workbook.xml.rels')?.toString('utf8') ?? '';
  for (const m of relsXml.matchAll(/<Relationship\b[^>]+>/g)) {
    const id = getXmlAttr(m[0], 'Id');
    const rawTarget = getXmlAttr(m[0], 'Target').replace(/\\/g, '/');
    const target = rawTarget.startsWith('/') ? rawTarget.replace(/^\/+/, '') : posix.normalize(`xl/${rawTarget}`).replace(/^\/+/, '');
    if (id && target && !target.startsWith('..')) rels.set(id, target);
  }

  const sheets: Array<{ index: number; name: string; path: string }> = [];
  const wbXml = files.get('xl/workbook.xml')?.toString('utf8') ?? '';
  for (const m of wbXml.matchAll(/<sheet\b[^>]+>/g)) {
    const name = getXmlAttr(m[0], 'name') || `Sheet${sheets.length + 1}`;
    const rId = getXmlAttr(m[0], 'r:id') || getXmlAttr(m[0], 'id');
    const path = rels.get(rId) ?? `xl/worksheets/sheet${sheets.length + 1}.xml`;
    sheets.push({ index: sheets.length, name, path });
  }
  if (!sheets.length) {
    const fallback = [...files.keys()].find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
    if (!fallback) throw createCodedError('XLSX_NO_SHEETS', 'XLSX archive contains no worksheet XML');
    sheets.push({ index: 0, name: 'Sheet1', path: fallback });
  }

  const activeIdx = Math.min(sheets.length - 1, Math.max(0, Math.floor(options.sheetIndex ?? 0)));
  const sheetXml = files.get(sheets[activeIdx]!.path)?.toString('utf8') ?? '';
  const rows: string[][] = [];
  const rowRe = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;
  const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  const colRe = /^([A-Z]+)/i;
  const inlineTRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
  const cellVRe = /<v>([\s\S]*?)<\/v>/;
  for (const rowMatch of sheetXml.matchAll(rowRe)) {
    const rowCells: string[] = [];
    const rowBody = rowMatch[1] ?? '';
    for (const cellMatch of rowBody.matchAll(cellRe)) {
      const attrs = cellMatch[1]!;
      const body = cellMatch[2] ?? '';
      const ref = getXmlAttr(`<c ${attrs}>`, 'r');
      const type = getXmlAttr(`<c ${attrs}>`, 't');
      const colLetters = ref.match(colRe)?.[1]?.toUpperCase();
      const colIdx = colLetters ? columnLettersToIndex(colLetters) : rowCells.length;
      if (colIdx >= MAX_PREVIEW_COLUMNS) continue;
      let val = '';
      if (type === 'inlineStr') {
        val = [...body.matchAll(inlineTRe)].map((t) => decodeXmlEntities(t[1]!)).join('');
      } else {
        const rawV = body.match(cellVRe)?.[1] ?? '';
        if (type === 's') val = sharedStrings[Number(rawV)] ?? '';
        else if (type === 'b') val = rawV === '1' ? 'TRUE' : 'FALSE';
        else val = decodeXmlEntities(rawV);
      }
      while (rowCells.length < colIdx) rowCells.push('');
      rowCells[colIdx] = val;
    }
    rows.push(rowCells);
  }
  return paginateRows(rows, 'xlsx', sheets.map(({ index, name }) => ({ index, name })), activeIdx, options);
}

export function previewSpreadsheetFile(
  filePath: string,
  options: { allowedWorkspaceRoots: ReadonlyArray<string>; sheetIndex?: number; rowOffset?: number; rowLimit?: number; query?: string },
): SpreadsheetPageResult {
  const scoped = resolveWorkspaceScopedOfficePath(filePath, options.allowedWorkspaceRoots);
  const ext = extname(scoped).toLowerCase();
  const buf = readFileNoFollowBounded(scoped, MAX_OFFICE_FILE_BYTES);
  if (ext === '.xlsx') return parseXlsxBuffer(buf, options);
  if (ext === '.csv' || ext === '.tsv') return parseDelimitedBuffer(buf, { ...options, ext });
  throw createCodedError('UNSUPPORTED_OFFICE_FORMAT', `Unsupported spreadsheet extension: ${ext}`);
}

export function readValidatedDocxFile(
  filePath: string,
  options: { allowedWorkspaceRoots: ReadonlyArray<string> },
): ValidatedDocxResult {
  const scoped = resolveWorkspaceScopedOfficePath(filePath, options.allowedWorkspaceRoots);
  if (extname(scoped).toLowerCase() !== '.docx') {
    throw createCodedError('UNSUPPORTED_OFFICE_FORMAT', 'Expected a .docx file');
  }
  const buf = readFileNoFollowBounded(scoped, MAX_OFFICE_FILE_BYTES);
  const entries = readZipEntries(buf);
  const files = validateEntireZip(buf, entries);
  const docXml = files.get('word/document.xml')?.toString('utf8');
  if (!docXml || !files.has('[Content_Types].xml')) {
    throw createCodedError('INVALID_DOCX', 'DOCX archive missing word/document.xml or [Content_Types].xml');
  }
  const paragraphs: string[] = [];
  for (const pMatch of docXml.matchAll(/<w:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g)) {
    if (!pMatch[1]) continue;
    const text = [...pMatch[1].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
      .map((t) => decodeXmlEntities(t[1]!))
      .join('');
    if (text.trim()) paragraphs.push(text.trim());
    if (paragraphs.length >= 200) break;
  }
  return {
    filePath: scoped,
    sizeBytes: buf.byteLength,
    entryCount: entries.size,
    bytes: buf,
    textPreview: paragraphs.join('\n\n').slice(0, 32_000),
  };
}
