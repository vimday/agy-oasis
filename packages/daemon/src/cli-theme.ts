import type { ThemeConfig } from '@agy-oasis/protocol';
import { syncAgyCliThemes } from '@agy-oasis/theme-engine/node.js';

// Both workspace transports follow exactly the files opted into by 'theme cli-sync'.
export function refreshExportedTheme(cliDataDir: string, currentTheme: ThemeConfig) {
  try {
    syncAgyCliThemes({ cliDataDir, currentTheme, action: 'refresh' });
  } catch {
    // An unavailable CLI theme directory must not roll back a saved workspace theme.
  }
}
