import { createContext, type ComponentChildren } from 'preact';
import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GeneratedThemeTokens } from '@agy-oasis/theme-engine';
import { useStudioApi } from '../studio-context.js';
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
  const {
    preset, mode, hue, chroma, lightness, contrast, surfaceHue, surfaceChroma, warmth, inkWarmth, stepDeltaL,
    radiusScale, circadianWarmth, compactLayout, userBubbleTint, flatBorderless, surfaceStyle, glassMaterial, ambientWash, syntaxStyle, composerFocusStyle, proseAccent, surfaceGrain,
  } = theme;
  return {
    preset, mode, hue, chroma, lightness, contrast, surfaceHue, surfaceChroma, warmth, inkWarmth, stepDeltaL,
    radiusScale, circadianWarmth, compactLayout, userBubbleTint, flatBorderless: Boolean(flatBorderless),
    surfaceStyle, glassMaterial, ambientWash, syntaxStyle, composerFocusStyle, proseAccent, surfaceGrain: Boolean(surfaceGrain),
  };
}
export type Palette = ReturnType<typeof paletteOf>;
interface Comparison {
  baseline: Palette;
  tokens: GeneratedThemeTokens;
  candidate: Palette;
}

function useSessionState(theme: ThemeParams) {
  const [editor, setEditor] = useState<Editor>({ open: false, busy: false, drafts: new Map() });
  const [undo, setUndo] = useState<Palette | null>(null);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [draft, setDraft] = useState<Partial<ThemeParams>>({});
  const [filter, setFilter] = useState<'all' | 'light' | 'dark'>('all');
  const queue = useMemo(() => ({
    drafts: new Set<Partial<ThemeParams>>(), writes: Promise.resolve(), latest: theme, disposed: false,
  }), []);
  // A palette save may finish on a different page. Preserve concurrent host and CSS changes.
  useLayoutEffect(() => { queue.latest = theme; }, [queue, theme]);
  useLayoutEffect(() => () => { queue.disposed = true; }, [queue]);
  return { editor, setEditor, undo, setUndo, queue, draft, setDraft, filter, setFilter, comparison, setComparison };
}

const Session = createContext<ReturnType<typeof useSessionState> | null>(null);

interface Props { theme: ThemeParams; children: ComponentChildren }

function HostSession({ children, theme }: Props) {
  return <Session.Provider value={useSessionState(theme)}>{children}</Session.Provider>;
}

// Drafts, undo and outstanding writes belong to one host, even if the window is reused.
export function AppearanceSession(props: Props) {
  const api = useStudioApi();
  const sequence = useRef(0);
  const key = useMemo(() => ++sequence.current, [api]);
  return <HostSession key={key} {...props} />;
}

export function useAppearanceSession() {
  const session = useContext(Session);
  if (!session) throw new Error('AppearanceSession is missing');
  return session;
}
