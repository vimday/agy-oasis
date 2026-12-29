import { execFile } from 'node:child_process';

function xmlEscape(s: string): string {
  return s.replace(/[&<>"']/g, (c) => (
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&apos;'
  ));
}

function isWslEnv(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): boolean {
  return platform === 'linux' && Boolean(env.WSL_DISTRO_NAME || env.WSL_INTEROP);
}

export type OsNotifyExecFn = (file: string, args: readonly string[]) => void;

/**
 * Zero-dependency cross-platform OS notification fallback for reactive rules when
 * macOS `OasisAudioCompanion` is unavailable (Linux notify-send, Windows/WSL2 WinRT Toast, macOS osascript).
 */
export function sendCrossPlatformNotification(
  title: string,
  body: string,
  opts: { platform?: NodeJS.Platform; env?: NodeJS.ProcessEnv; execFn?: OsNotifyExecFn } = {},
): boolean {
  const platform = opts.platform ?? process.platform;
  const env = opts.env ?? process.env;
  const safeTitle = String(title || 'Oasis').slice(0, 120);
  const safeBody = String(body || '').slice(0, 240);
  const run = opts.execFn ?? ((file: string, args: readonly string[]) => {
    const child = execFile(file, [...args], { timeout: 4000 }, () => {});
    child.unref?.();
  });

  if (platform === 'win32' || isWslEnv(platform, env)) {
    const tXml = xmlEscape(safeTitle);
    const bXml = xmlEscape(safeBody);
    const ps = [
      '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
      '[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null',
      `$xml = New-Object Windows.Data.Xml.Dom.XmlDocument; $xml.LoadXml('<toast><visual><binding template="ToastText02"><text id="1">${tXml}</text><text id="2">${bXml}</text></binding></visual></toast>')`,
      '$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)',
      "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Oasis').Show($toast)",
    ].join('; ');
    try {
      run('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps]);
      return true;
    } catch { return false; }
  }

  if (platform === 'linux') {
    if (!env.DISPLAY && !env.WAYLAND_DISPLAY) return false;
    try {
      run('notify-send', ['-a', 'Oasis', '--', safeTitle, safeBody]);
      return true;
    } catch { return false; }
  }

  if (platform === 'darwin') {
    const script = 'on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run';
    try {
      run('/usr/bin/osascript', ['-e', script, '--', safeTitle, safeBody]);
      return true;
    } catch { return false; }
  }

  return false;
}
