import { execFile } from 'node:child_process';

const WIN_TOAST_PS = [
  '$t = [Console]::In.ReadLine(); $b = [Console]::In.ReadLine()',
  "if ($null -eq $t -or $t.Length -eq 0) { $t = 'Oasis' }; if ($null -eq $b) { $b = '' }",
  '$tXml = [Security.SecurityElement]::Escape($t); $bXml = [Security.SecurityElement]::Escape($b)',
  '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
  '[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null',
  '$xml = New-Object Windows.Data.Xml.Dom.XmlDocument',
  '$xml.LoadXml("<toast><visual><binding template=`"ToastText02`"><text id=`"1`">$tXml</text><text id=`"2`">$bXml</text></binding></visual></toast>")',
  '$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)',
  "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Oasis').Show($toast)",
].join('\n');
const WIN_TOAST_ENCODED = Buffer.from(WIN_TOAST_PS, 'utf16le').toString('base64');

function isWslEnv(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): boolean {
  return platform === 'linux' && Boolean(env.WSL_DISTRO_NAME || env.WSL_INTEROP);
}

export type OsNotifyExecFn = (file: string, args: readonly string[], stdin?: string) => void;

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
  const safeTitle = String(title || 'Oasis').replace(/[\r\n\0]+/g, ' ').slice(0, 120);
  const safeBody = String(body || '').replace(/[\r\n\0]+/g, ' ').slice(0, 240);
  const run = opts.execFn ?? ((file: string, args: readonly string[], stdin?: string) => {
    const child = execFile(file, [...args], { timeout: 4000 }, () => {});
    if (stdin !== undefined) {
      child.stdin?.on('error', () => {});
      child.stdin?.end(stdin, 'utf8');
    }
    child.unref?.();
  });

  if (platform === 'win32' || isWslEnv(platform, env)) {
    try {
      run(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', WIN_TOAST_ENCODED],
        `${safeTitle}\n${safeBody}\n`,
      );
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
