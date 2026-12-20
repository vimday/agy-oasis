import { deleteCustomCssTheme, resetBuiltinThemeCss, upsertThemeCss } from '@agy-oasis/theme-engine/node.js';
import type { DaemonRpcDeps } from './types.js';

type ThemeStore = Pick<DaemonRpcDeps, 'paths' | 'settings'>;

export function saveStudioCss(
  { paths, settings }: ThemeStore,
  { id, css, name, reset }: { id: string; css: string; name?: string; reset?: boolean },
) {
  const result = reset
    ? resetBuiltinThemeCss(paths.themePacksDir, id)
    : upsertThemeCss(paths.themePacksDir, id, css, name);
  settings.updateConfig({ theme: { customCssThemeId: result.themeId } });
  return result;
}

export function deleteStudioCss({ paths, settings }: ThemeStore, id: string) {
  const result = deleteCustomCssTheme(paths.themePacksDir, id);
  const { theme } = settings.getConfig();
  // Older profiles may still resolve the selection from theme.params.
  if (theme.customCssThemeId === id || theme.params.customCssThemeId === id) {
    settings.updateConfig({
      theme: {
        ...(theme.customCssThemeId === id ? { customCssThemeId: null } : {}),
        params: { customCssThemeId: null },
      },
    });
  }
  return result;
}
