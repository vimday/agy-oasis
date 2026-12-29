import { toZhTw } from '@agy-oasis/i18n/studio';
import type { DesktopPetCharacter, OasisPetBlendMode, OasisPetPhysics } from '@agy-oasis/protocol/browser';
import { useRef, useState } from 'preact/hooks';
import { useStudioApi } from '../studio-context.js';

export interface PetCustomAtlasPanelProps {
  isZh: boolean;
  locale?: string;
  onImported: (characterId: DesktopPetCharacter) => void;
}

const MAX_ATLAS_BYTES = 8 * 1024 * 1024;
const MAX_ZIP_BYTES = 16 * 1024 * 1024;

function readFileAsBase64(file: File, errLabel: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reader.onabort = () => reject(new Error(errLabel));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const idx = raw.indexOf(',');
      resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
    };
    reader.readAsDataURL(file);
  });
}

function localizeImportError(raw: string, isZh: boolean, fmtZh: (s: string) => string): string {
  if (!isZh) return raw;
  if (/Keyed sprite atlas exceeds/i.test(raw)) return fmtZh('去背后的 PNG 超过 8 MB，请缩小图集尺寸后重试');
  if (/exceeds .*limit|too large/i.test(raw)) return fmtZh('文件体积超出上限（单图 ≤ 8 MB，ZIP ≤ 16 MB）');
  if (/Invalid or oversized sprite sheet/i.test(raw)) return fmtZh('图集格式无效或尺寸超过 4096px（仅支持 PNG / WebP）');
  if (/No PNG\/WebP sprite sheet/i.test(raw)) return fmtZh('ZIP 包内未找到 PNG 或 WebP 精灵图集');
  if (/limit reached/i.test(raw)) return fmtZh('自定义伴侣数量已达上限（50 个）');
  if (/symlink|Unsafe ZIP/i.test(raw)) return fmtZh('已拦截不安全的压缩包路径或符号链接');
  if (/grid|frame size/i.test(raw)) return fmtZh('精灵网格行列或单帧尺寸超出安全范围');
  return raw;
}

export function PetCustomAtlasPanel({ isZh, locale = isZh ? 'zh-CN' : 'en', onImported }: PetCustomAtlasPanelProps) {
  const api = useStudioApi();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [physics, setPhysics] = useState<OasisPetPhysics | ''>('');
  const [blendMode, setBlendMode] = useState<OasisPetBlendMode | ''>('');
  const [fps, setFps] = useState<number>(0);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const zh = (s: string) => (locale === 'zh-TW' ? toZhTw(s) : s);

  if (typeof api.importCustomPet !== 'function') return null;

  const handleFile = async (file: File | null | undefined) => {
    if (!file || busy) return;
    const isZip = file.name.toLowerCase().endsWith('.zip') || file.type === 'application/zip';
    const limit = isZip ? MAX_ZIP_BYTES : MAX_ATLAS_BYTES;
    if (file.size <= 0 || file.size > limit) {
      setMsg({
        text: isZh
          ? zh(isZip ? 'ZIP 压缩包需在 16 MB 以内' : 'PNG / WebP 单图需在 8 MB 以内')
          : (isZip ? 'ZIP archive must be under 16 MB.' : 'PNG / WebP atlas must be under 8 MB.'),
        err: true,
      });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const dataBase64 = await readFileAsBase64(file, isZh ? zh('文件读取失败') : 'Failed to read file');
      const res = await api.importCustomPet!({
        fileName: file.name, dataBase64, ...(physics && { physics }),
        ...(blendMode && { blendMode }), ...(fps > 0 ? { fps } : {}),
      });
      if (!res.ok || !res.characterId) {
        const fallback = isZh ? zh('导入失败，请确认图集格式') : 'Import failed — unsupported atlas format.';
        setMsg({ text: res.error ? localizeImportError(res.error, isZh, zh) : fallback, err: true });
        return;
      }
      const keyNote = res.chromakeyApplied ? (isZh ? zh(' · 已自动去除品红背景并去紫边') : ' · #FF00FF chromakey & de-spill applied') : '';
      setMsg({ text: `${isZh ? zh('已导入') : 'Imported'} ${res.manifest?.name ?? res.characterId}${keyNote}` });
      onImported(res.characterId as DesktopPetCharacter);
    } catch (err) {
      const text = err instanceof Error ? err.message : String(err);
      setMsg({ text: localizeImportError(text, isZh, zh), err: true });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div
      class="oasis-pet-import"
      data-drag={dragging ? '1' : '0'}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void handleFile(e.dataTransfer?.files?.[0]);
      }}
    >
      <div class="oasis-pet-import-copy">
        <strong>{isZh ? zh('导入自定义图集（Confirmo / Codex）') : 'Custom Sprite Atlas (Confirmo / Codex)'}</strong>
        <span>{isZh ? zh('拖拽 8×7 PNG/WebP 或 ZIP 至此，自动去品红抠图') : 'Drop 8×7 PNG/WebP or ZIP here · auto #FF00FF chromakey'}</span>
        <div class="oasis-row" style={{ gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
          <select disabled={busy} class="oasis-select" style={{ width: 'auto', minHeight: '24px', fontSize: '11px', padding: '2px 26px 2px 8px' }}
            aria-label={isZh ? zh('物理弹性') : 'Physics'} value={physics}
            onChange={(e) => setPhysics(e.currentTarget.value as OasisPetPhysics | '')}>
            <option value="">{isZh ? zh('自动物理效果') : 'Auto physics'}</option>
            <option value="chibi">Chibi</option><option value="anime">Anime</option>
            <option value="realistic">Realistic</option><option value="rigid">Rigid</option>
          </select>
          <select disabled={busy} class="oasis-select" style={{ width: 'auto', minHeight: '24px', fontSize: '11px', padding: '2px 26px 2px 8px' }}
            aria-label={isZh ? zh('帧混合') : 'Frame Blend'} value={blendMode}
            onChange={(e) => setBlendMode(e.currentTarget.value as OasisPetBlendMode | '')}>
            <option value="">{isZh ? zh('自动帧混合') : 'Auto blend'}</option>
            <option value="crisp">Crisp</option><option value="crossfade">Crossfade</option>
          </select>
          <select disabled={busy} class="oasis-select" style={{ width: 'auto', minHeight: '24px', fontSize: '11px', padding: '2px 26px 2px 8px' }}
            aria-label="FPS" value={String(fps)} onChange={(e) => setFps(Number(e.currentTarget.value) || 0)}>
            <option value="0">{isZh ? zh('自动帧率') : 'Auto FPS'}</option>
            <option value="6">6 FPS</option><option value="8">8 FPS</option>
            <option value="10">10 FPS</option><option value="12">12 FPS</option>
          </select>
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".png,.webp,.zip,image/png,image/webp,application/zip"
        style={{ display: 'none' }}
        onChange={(e) => void handleFile(e.currentTarget.files?.[0])}
      />
      <button type="button" class="oasis-btn sm" disabled={busy} onClick={() => inputRef.current?.click()}>
        {busy ? (isZh ? zh('导入中…') : 'Importing…') : (isZh ? zh('选择图集') : 'Import Atlas')}
      </button>
      {msg && <span class="oasis-pet-import-msg" data-err={msg.err ? '1' : '0'}>{msg.text}</span>}
    </div>
  );
}
