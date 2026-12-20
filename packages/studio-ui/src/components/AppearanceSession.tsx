import { createContext, type ComponentChildren } from 'preact';
import { useContext, useMemo, useState } from 'preact/hooks';
import type { GeneratedThemeTokens } from '@agy-oasis/theme-engine';
import type { ThemeParams } from '../types.js';

interface CssDraft { css: string; newId: string }
interface Editor {
  open: boolean;
  selected?: string;
  busy: boolean;
  drafts: ReadonlyMap<string, CssDraft>;
}

// Palette edits must never restore host opt-in or CSS selections with the colors.
export function paletteOf(theme: ThemeParams) {
  const { preset, mode, hue, chroma, lightness, contrast, surfaceHue, surfaceChroma, warmth, stepDeltaL } = theme;
  return { preset, mode, hue, chroma, lightness, contrast, surfaceHue, surfaceChroma, warmth, stepDeltaL };
}
export type Palette = ReturnType<typeof paletteOf>;
interface Comparison {
  baseline: Palette;
  tokens: GeneratedThemeTokens;
  candidate: Palette;
}

function useSessionState() {
  const [editor, setEditor] = useState<Editor>({ open: false, busy: false, drafts: new Map() });
  const [undo, setUndo] = useState<Palette | null>(null);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [draft, setDraft] = useState<Partial<ThemeParams>>({});
  const [filter, setFilter] = useState<'all' | 'light' | 'dark'>('all');
  const queue = useMemo(() => ({ revision: 0, writes: Promise.resolve(), latest: undefined as ThemeParams | undefined }), []);
  return { editor, setEditor, undo, setUndo, queue, draft, setDraft, filter, setFilter, comparison, setComparison };
}

const Session = createContext<ReturnType<typeof useSessionState> | null>(null);

// No CSS or edit history leaves the current window until the user explicitly saves.
export function AppearanceSession({ children }: { children: ComponentChildren }) {
  return <Session.Provider value={useSessionState()}>{children}</Session.Provider>;
}

export function useAppearanceSession() {
  const session = useContext(Session);
  if (!session) throw new Error('AppearanceSession is missing');
  return session;
}
