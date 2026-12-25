import type { DesktopPetCharacter } from '@agy-oasis/protocol/browser';
import { useRef, useState } from 'preact/hooks';
import { useStudioApi } from '../studio-context.js';

export interface PetCustomAtlasPanelProps {
  isZh: boolean;
  onImported: (characterId: DesktopPetCharacter) => void;
}

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const idx = raw.indexOf(',');
      resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
    };
    reader.readAsDataURL(file);
  });
}

export function PetCustomAtlasPanel({ isZh, onImported }: PetCustomAtlasPanelProps) {
  const api = useStudioApi();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);

  if (typeof api.importCustomPet !== 'function') return null;

  const handleFile = async (file: File | null | undefined) => {
    if (!file || busy) return;
    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      setMsg({ text: isZh ? '文件大小需在 12 MB 以内（PNG / WebP / ZIP）' : 'File must be under 12 MB (PNG / WebP / ZIP).', err: true });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await api.importCustomPet!({ fileName: file.name, dataBase64 });
      if (!res.ok || !res.characterId) {
        setMsg({ text: res.error || (isZh ? '导入失败，请确认图集格式' : 'Import failed — unsupported atlas format.'), err: true });
        return;
      }
      const keyNote = res.chromakeyApplied ? (isZh ? ' · 已自动去除品红背景并去紫边' : ' · #FF00FF chromakey & de-spill applied') : '';
      setMsg({ text: `${isZh ? '已导入' : 'Imported'} ${res.manifest?.name ?? res.characterId}${keyNote}` });
      onImported(res.characterId as DesktopPetCharacter);
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : String(err), err: true });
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
        <strong>{isZh ? '导入自定义精灵图集（Confirmo / Codex）' : 'Import Custom Sprite Atlas (Confirmo / Codex)'}</strong>
        <span>{isZh ? '拖拽 8×7 品红抠图 PNG/WebP、Codex 8×9/8×11 或 ZIP 压缩包到此处' : 'Drop an 8×7 Confirmo PNG/WebP, Codex 8×9/8×11, or ZIP bundle'}</span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".png,.webp,.zip,image/png,image/webp,application/zip"
        style={{ display: 'none' }}
        onChange={(e) => void handleFile(e.currentTarget.files?.[0])}
      />
      <button type="button" class="oasis-btn sm" disabled={busy} onClick={() => inputRef.current?.click()}>
        {busy ? (isZh ? '导入中…' : 'Importing…') : (isZh ? '选择图集' : 'Import Atlas')}
      </button>
      {msg && <span class="oasis-pet-import-msg" data-err={msg.err ? '1' : '0'}>{msg.text}</span>}
    </div>
  );
}
