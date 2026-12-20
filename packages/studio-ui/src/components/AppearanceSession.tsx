import { createContext, type ComponentChildren } from 'preact';
import { useContext, useMemo, useState } from 'preact/hooks';
import type { ThemeParams } from '../types.js';

interface CssDraft { css: string; newId: string }
interface Editor {
  open: boolean;
  selected?: string;
  busy: boolean;
  drafts: ReadonlyMap<string, CssDraft>;
}

function useSessionState() {
  const [editor, setEditor] = useState<Editor>({ open: false, busy: false, drafts: new Map() });
  const [undo, setUndo] = useState<(Partial<ThemeParams> & Pick<ThemeParams, 'preset'>) | null>(null);
  const queue = useMemo(() => ({ writes: Promise.resolve(), latest: undefined as ThemeParams | undefined }), []);
  return { editor, setEditor, undo, setUndo, queue };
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
