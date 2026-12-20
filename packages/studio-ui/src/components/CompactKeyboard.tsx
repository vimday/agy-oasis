import { useRef, useState } from 'preact/hooks';
import { COMPACT_KEYS, noteName } from './piano-playground-meta.js';

const keys = COMPACT_KEYS.flatMap(({ midi }, i) => {
  const notes = COMPACT_KEYS[i + 1]?.midi === midi + 2 ? [midi, midi + 1] : [midi];
  return notes.map((pitch) => ({
    pitch, name: noteName(pitch), sharp: pitch !== midi, column: i % 7 + 1, row: i < 7 ? 1 : 2,
  }));
});

export function CompactKeyboard({ label, active, play }: {
  label: string; active: number | null; play: (midi: number) => void;
}) {
  const [focused, setFocused] = useState(0);
  const move = (event: KeyboardEvent, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const next: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1,
      ArrowUp: index - 12, ArrowDown: index + 12, Home: 0, End: keys.length - 1 };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const target = next[event.key];
    if (keys[target]) (event.currentTarget as HTMLElement).parentElement?.querySelectorAll('button')[target]?.focus();
  };
  const drag = useRef<number | null>(null);
  const end = () => { drag.current = null; };
  return (
    <div class="oasis-stage-keys" role="group" aria-label={label}
      onPointerUp={end} onPointerCancel={end} onPointerLeave={end}>
      {keys.map(({ pitch, name, sharp, column, row }, i) => (
        <button key={pitch} type="button" aria-label={name} title={name}
          style={{ gridRow: row, gridColumn: column }} class={sharp ? 'oasis-sharp' : ''}
          data-struck={String(active === pitch)} tabIndex={i === focused ? 0 : -1}
          onFocus={() => setFocused(i)} onKeyDown={(event) => move(event, i)}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            drag.current = e.pointerId;
            // Touch captures a key by default, preventing slide gestures across its neighbors.
            if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            play(pitch);
          }}
          onPointerEnter={(e) => { if (drag.current === e.pointerId && e.buttons === 1) play(pitch); }}
          onClick={(e) => { if (!e.detail) play(pitch); }}>
          {!sharp && name}
        </button>
      ))}
    </div>
  );
}
