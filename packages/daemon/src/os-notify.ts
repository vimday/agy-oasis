import { execFile } from 'node:child_process';
import path from 'node:path';

const WIN_TOAST_PS = [
  '$t64 = [Console]::In.ReadLine(); $b64 = [Console]::In.ReadLine()',
  "$t = if ($t64) { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($t64)) } else { 'Oasis' }",
  "$b = if ($b64) { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64)) } else { '' }",
  "if ($t.Length -eq 0) { $t = 'Oasis' }",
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

function sanitizeToastText(raw: string, maxCodePoints: number): string {
  const cleaned = raw.replace(/[\x00-\x1f\x7f]+/g, ' ');
  return Array.from(cleaned).slice(0, maxCodePoints).join('');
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
  const safeTitle = sanitizeToastText(String(title || 'Oasis'), 120) || 'Oasis';
  const safeBody = sanitizeToastText(String(body || ''), 240);
  const run = opts.execFn ?? ((file: string, args: readonly string[], stdin?: string) => {
    const child = execFile(file, [...args], { timeout: 4000, windowsHide: true }, () => {});
    if (stdin !== undefined) {
      child.stdin?.on('error', () => {});
      child.stdin?.end(stdin, 'utf8');
    }
    child.unref?.();
  });

  if (platform === 'win32' || isWslEnv(platform, env)) {
    const psBin = platform === 'win32'
      ? path.win32.join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
      : 'powershell.exe';
    try {
      run(
        psBin,
        ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', WIN_TOAST_ENCODED],
        `${Buffer.from(safeTitle, 'utf8').toString('base64')}\n${Buffer.from(safeBody, 'utf8').toString('base64')}\n`,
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
