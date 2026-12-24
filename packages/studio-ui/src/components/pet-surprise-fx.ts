import {
  getStyleIdsForCompanion,
  type DesktopPetStyleId,
  type VectorCompanionId,
} from '@agy-oasis/sensory-engine';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

export function usePetSurpriseMontage(opts: {
  character: VectorCompanionId;
  currentStyle: DesktopPetStyleId;
  onCommitStyle: (style: DesktopPetStyleId) => void;
  onPlayChime?: (combo: boolean) => void;
  onRockyPlay?: () => void;
}) {
  const { character, currentStyle, onCommitStyle, onPlayChime, onRockyPlay } = opts;
  const [montageStyle, setMontageStyle] = useState<DesktopPetStyleId | null>(null);
  const [rolling, setRolling] = useState(false);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const cancelMontage = useCallback(() => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current.clear();
    setMontageStyle(null);
    setRolling(false);
  }, []);

  useEffect(() => () => cancelMontage(), [character, cancelMontage]);

  const triggerSurprise = useCallback(() => {
    const all = getStyleIdsForCompanion(character).filter((s) => s !== 'auto');
    if (all.length === 0) {
      onRockyPlay?.();
      return;
    }
    cancelMontage();
    const candidates = all.filter((s) => s !== currentStyle);
    const pool = candidates.length > 0 ? candidates : all;
    const target = pool[Math.floor(Math.random() * pool.length)]!;
    const decoy1 = all[Math.floor(Math.random() * all.length)]!;
    const decoy2 = all[(all.indexOf(decoy1) + 1) % all.length]!;

    setRolling(true);
    onPlayChime?.(false);
    setMontageStyle(decoy1);

    const addTimer = (fn: () => void, ms: number) => {
      const id = setTimeout(() => { timersRef.current.delete(id); fn(); }, ms);
      (id as unknown as { unref?: () => void }).unref?.();
      timersRef.current.add(id);
    };

    const stepMs = character === 'joi' ? 230 : 170;
    addTimer(() => setMontageStyle(decoy2 === target ? decoy1 : decoy2), stepMs);
    addTimer(() => {
      setMontageStyle(null);
      setRolling(false);
      onPlayChime?.(true);
      onCommitStyle(target);
    }, stepMs * 2);
  }, [character, currentStyle, cancelMontage, onCommitStyle, onPlayChime, onRockyPlay]);

  return { montageStyle, rolling, triggerSurprise, cancelMontage };
}
