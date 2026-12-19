import type { TranslatorFn } from '../App.js';
import type { StudioSnapshot } from '../types.js';
import { PowerAiCard } from './PowerAiCard.js';
import { PowerSyncCard } from './PowerSyncCard.js';

interface PowerAiSyncSectionProps {
  snapshot: StudioSnapshot;
  onLocalPatch: (patch: Partial<StudioSnapshot>) => void;
  onStatus: (msg: string) => void;
  showSync: boolean;
  showAi: boolean;
  t: TranslatorFn;
}

export function PowerAiSyncSection({ snapshot, onLocalPatch, onStatus, showSync, showAi, t }: PowerAiSyncSectionProps) {
  return (
    <>
      {showSync && <PowerSyncCard snapshot={snapshot} onStatus={onStatus} t={t} />}
      {showAi && <PowerAiCard snapshot={snapshot} onLocalPatch={onLocalPatch} onStatus={onStatus} t={t} />}
    </>
  );
}
