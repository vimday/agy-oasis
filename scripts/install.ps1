#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# agy-oasis Windows installer
# Builds native C hook (when compiler available) + strict workspace bundles, stops any
# running sidecar gracefully (POST /api/shutdown + 1.2s checkpoint wait), installs into
# $HOME\.gemini\config\plugins\agy-oasis, upgrades hooks.json when native probe passes,
# and writes a UTF-8 (no BOM) $HOME\.local\bin\agy-oasis.cmd wrapper.

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir
$PluginDest = if ($env:AGY_OASIS_PLUGIN_DIR) { $env:AGY_OASIS_PLUGIN_DIR } else { Join-Path $HOME '.gemini\config\plugins\agy-oasis' }
$OasisHome = if ($env:AGY_OASIS_HOME) { $env:AGY_OASIS_HOME } else { Join-Path $HOME '.gemini\oasis' }
$BinDir = if ($env:AGY_OASIS_BIN_DIR) { $env:AGY_OASIS_BIN_DIR } else { Join-Path $HOME '.local\bin' }

function Find-OasisNode {
  $candidates = @()
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { $candidates += $cmd.Source }
  if ($env:LOCALAPPDATA) {
    $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\Antigravity\resources\app\bin\agy-node.exe')
  }
  $candidates += (Join-Path $HOME '.gemini\antigravity\bin\agy-node.exe')

  foreach ($bin in $candidates) {
    if ($bin -and (Test-Path $bin)) {
      $check = & $bin -p "const [a,b]=process.versions.node.split('.').map(Number);(a>22||(a===22&&b>=14))?'ok':'old'" 2>$null
      if ($LASTEXITCODE -eq 0 -and $check -eq 'ok') { return $bin }
    }
  }
  return $null
}

function Build-NativeHookIfAvailable {
  $hookSrc = Join-Path $RepoRoot 'native\hook-probe\agy-oasis-hook.c'
  if (-not (Test-Path $hookSrc)) { return }
  $hookDist = Join-Path $RepoRoot 'native\hook-probe\dist'
  $hookOut = Join-Path $hookDist 'agy-oasis-hook.exe'

  $clCmd = Get-Command cl -ErrorAction SilentlyContinue
  $clangCmd = Get-Command clang -ErrorAction SilentlyContinue
  $gccCmd = Get-Command gcc -ErrorAction SilentlyContinue
  if (-not $clCmd -and -not $clangCmd -and -not $gccCmd) { return }

  try {
    New-Item -ItemType Directory -Force -Path $hookDist | Out-Null
    Write-Host '[agy-oasis] Building native C hook probe...'
    if ($clCmd) {
      $objPath = Join-Path $hookDist 'agy-oasis-hook.obj'
      & $clCmd.Source /nologo /std:c11 /O2 /W4 /D_CRT_SECURE_NO_WARNINGS "/Fe:$hookOut" "/Fo:$objPath" $hookSrc | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "cl exited with code $LASTEXITCODE" }
      if (Test-Path $objPath) { Remove-Item -Force $objPath -ErrorAction SilentlyContinue }
    } elseif ($clangCmd) {
      & $clangCmd.Source -std=c11 -O2 -Wall -Wextra -Werror -D_CRT_SECURE_NO_WARNINGS $hookSrc -o $hookOut | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "clang exited with code $LASTEXITCODE" }
    } elseif ($gccCmd) {
      & $gccCmd.Source -std=c11 -O2 -Wall -Wextra -Werror -D_CRT_SECURE_NO_WARNINGS $hookSrc -o $hookOut | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "gcc exited with code $LASTEXITCODE" }
    }
  } catch {
    Write-Warning "[agy-oasis] Native C hook build skipped ($($_.Exception.Message)); keeping zero-dep JS fallback."
  }
}

function Stop-RunningDaemon {
  foreach ($infoPath in @(
    (Join-Path $OasisHome 'server_info.json'),
    (Join-Path $HOME '.gemini\antigravity\plugin_data\agy-oasis\server_info.json')
  )) {
    if (-not (Test-Path $infoPath)) { continue }
    try {
      $info = Get-Content -Raw $infoPath | ConvertFrom-Json
      $daemonPid = if ($info.pid) { [int]$info.pid } else { 0 }
      if ($info.port -and $info.token) {
        try {
          Invoke-WebRequest -UseBasicParsing -Method Post -Uri "http://127.0.0.1:$($info.port)/api/shutdown" -Headers @{ 'X-Sidecar-Token' = $info.token } -TimeoutSec 2 | Out-Null
        } catch {}
        # Poll up to 1.2s (100ms intervals) so the daemon checkpoints SQLite and exits cleanly
        if ($daemonPid -gt 0) {
          for ($i = 0; $i -lt 12; $i++) {
            $proc = Get-Process -Id $daemonPid -ErrorAction SilentlyContinue
            if (-not $proc) { break }
            Start-Sleep -Milliseconds 100
          }
        }
      }
      if ($daemonPid -gt 0) {
        $stillAlive = Get-Process -Id $daemonPid -ErrorAction SilentlyContinue
        if ($stillAlive) { Stop-Process -Id $daemonPid -ErrorAction SilentlyContinue }
      }
    } catch {}
  }
}

$NodeBin = Find-OasisNode
if (-not $NodeBin) {
  Write-Error '[agy-oasis] Node.js >= 22.14.0 or Antigravity agy-node is required.'
  exit 1
}
Write-Host "[agy-oasis] Using Node runtime: $NodeBin"

if ($env:AGY_OASIS_SKIP_BUILD -ne '1') {
  $esbuildDir = Join-Path $RepoRoot 'node_modules\esbuild'
  $tscBin = Join-Path $RepoRoot 'node_modules\typescript\bin\tsc'
  if (-not (Test-Path $esbuildDir) -or -not (Test-Path $tscBin)) {
    throw "[agy-oasis] Workspace dependencies missing in $RepoRoot\node_modules. Run 'npm install' first (or set AGY_OASIS_SKIP_BUILD=1 if dist\plugin is prebuilt)."
  }
  Build-NativeHookIfAvailable
  Write-Host '[agy-oasis] Building workspace bundles (--strict)...'
  Push-Location $RepoRoot
  try {
    & $NodeBin 'scripts\build.mjs' '--strict' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "[agy-oasis] Workspace build failed (exit code $LASTEXITCODE)." }
  } finally {
    Pop-Location
  }
}

$SourceDir = Join-Path $RepoRoot 'dist\plugin'
if (-not (Test-Path (Join-Path $SourceDir 'plugin.json'))) {
  Write-Error "[agy-oasis] Missing plugin.json in $SourceDir"
  exit 1
}

$StagingRoot = Join-Path $OasisHome 'staging'
New-Item -ItemType Directory -Force -Path $OasisHome | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $OasisHome 'packs') | Out-Null
New-Item -ItemType Directory -Force -Path $StagingRoot | Out-Null
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $PluginDest) | Out-Null
New-Item -ItemType Directory -Force -Path $BinDir | Out-Null

# Stage strictly OUTSIDE plugins dir so Antigravity's watcher never indexes a temp dir
$StageDir = Join-Path $StagingRoot ("stage-$PID")
if (Test-Path $StageDir) { Remove-Item -Recurse -Force $StageDir }
Copy-Item -Recurse -Force $SourceDir $StageDir

$NativeHook = Join-Path $StageDir 'bin\agy-oasis-hook.exe'
if (Test-Path $NativeHook) {
  $probeOut = & $NativeHook --probe 2>$null
  if ($LASTEXITCODE -eq 0 -and $probeOut -match '"ok":true') {
    Write-Host '[agy-oasis] Native C hook probe passed; upgrading hooks.json...'
    $hooksPath = Join-Path $StageDir 'hooks.json'
    $upgradeHooksJs = @'
const fs = require('node:fs');
const p = process.argv[2];
const cfg = JSON.parse(fs.readFileSync(p, 'utf8'));
const up = (o) => {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { o.forEach(up); return; }
  if (typeof o.command === 'string' && o.command.includes('hook-fallback.mjs')) {
    o.command = o.command.replace(/node\s+[^\s]*hook-fallback\.mjs/, './bin/agy-oasis-hook.exe');
  }
  Object.values(o).forEach(up);
};
up(cfg);
fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
'@
    $upgradeHooksJs | & $NodeBin - $hooksPath
    if ($LASTEXITCODE -ne 0) { throw "[agy-oasis] Failed to upgrade hooks.json (exit code $LASTEXITCODE)." }
  }
}

# Rewrite manifest runtimes from bare `node` to the detected >=22.14.0 runtime so
# Antigravity can launch the sidecar, MCP server, and JS hook fallback even when node is not on PATH.
$mcpCfgPath = Join-Path $StageDir 'mcp_config.json'
$sidecarCfgPath = Join-Path $StageDir 'sidecars\oasis\sidecar.json'
$hooksCfgPath = Join-Path $StageDir 'hooks.json'
$rewriteRuntimeJs = @'
const fs = require('node:fs');
const bin = process.argv[2];
const shellBin = /\s/.test(bin) ? '"' + bin + '"' : bin;
for (const p of process.argv.slice(3)) {
  if (!fs.existsSync(p)) continue;
  const cfg = JSON.parse(fs.readFileSync(p, 'utf8'));
  let changed = false;
  const fix = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(fix); return; }
    if (o.command === 'node') {
      o.command = bin;
      changed = true;
    } else if (typeof o.command === 'string' && /^node\s+/.test(o.command)) {
      o.command = o.command.replace(/^node(?=\s)/, () => shellBin);
      changed = true;
    }
    Object.values(o).forEach(fix);
  };
  fix(cfg);
  if (changed) fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
}
'@
$rewriteRuntimeJs | & $NodeBin - $NodeBin $mcpCfgPath $sidecarCfgPath $hooksCfgPath
if ($LASTEXITCODE -ne 0) { throw "[agy-oasis] Failed to rewrite sidecar/MCP/hook runtimes (exit code $LASTEXITCODE)." }

Stop-RunningDaemon

$BackupDir = $null
if (Test-Path $PluginDest) {
  $ts = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  $BackupDir = Join-Path $OasisHome ("backup-$ts-$PID")
  Move-Item -Force $PluginDest $BackupDir
  # Give Antigravity's sidecar manager a clean removal edge to reset backoff before re-indexing
  $SwapSleepMs = if ($env:AGY_OASIS_SWAP_SLEEP_MS) { [int]$env:AGY_OASIS_SWAP_SLEEP_MS } else { 1500 }
  Start-Sleep -Milliseconds $SwapSleepMs
}

try {
  Move-Item -Force $StageDir $PluginDest
  $agyCmd = Get-Command agy -ErrorAction SilentlyContinue
  if ($agyCmd) {
    & $agyCmd.Source plugin validate $PluginDest --strict --json 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "[agy-oasis] Plugin strict validation failed (exit code $LASTEXITCODE)." }
  }
  if ($BackupDir -and (Test-Path $BackupDir)) { Remove-Item -Recurse -Force $BackupDir }
  if ((Test-Path $StagingRoot) -and (@(Get-ChildItem -Force $StagingRoot -ErrorAction SilentlyContinue).Count -eq 0)) {
    Remove-Item -Force $StagingRoot -ErrorAction SilentlyContinue
  }
  $SidecarJson = Join-Path $PluginDest 'sidecars\oasis\sidecar.json'
  if (Test-Path $SidecarJson) { (Get-Item $SidecarJson).LastWriteTime = Get-Date }
  $CliTarget = Join-Path $PluginDest 'dist\agy-oasis.mjs'
  if (Test-Path $CliTarget) {
    $CmdShim = Join-Path $BinDir 'agy-oasis.cmd'
    $ShimContent = "@echo off`r`nchcp 65001 >nul 2>&1`r`n`"$NodeBin`" `"$CliTarget`" %*`r`n"
    $Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($CmdShim, $ShimContent, $Utf8NoBom)
    Write-Host "[agy-oasis] Created CLI shim (UTF-8): $CmdShim"
    $cliHome = if ($env:AGY_CLI_HOME) { $env:AGY_CLI_HOME } else { Join-Path $HOME '.gemini\antigravity-cli' }
    if ($agyCmd -or (Test-Path $cliHome)) {
      & $NodeBin $CliTarget theme cli-sync 2>$null | Out-Null
      if ($LASTEXITCODE -eq 0) {
        Write-Host "[agy-oasis] Synced 14 OKLCH themes + Oasis Current to agy CLI (/theme)"
      }
    }
    $normBin = $BinDir.TrimEnd('\').ToLowerInvariant()
    $pathEntries = ($env:PATH -split ';') | ForEach-Object { $_.Trim().TrimEnd('\').ToLowerInvariant() }
    if ($pathEntries -notcontains $normBin) {
      Write-Host "[agy-oasis] Hint: add $BinDir to your user PATH to run 'agy-oasis' globally."
    }
  }
  Write-Host "[agy-oasis] Installed cleanly to $PluginDest"
  Write-Host "[agy-oasis] Shared state directory: $OasisHome"
} catch {
  Write-Warning '[agy-oasis] Install swap failed; rolling back...'
  if (Test-Path $PluginDest) { Remove-Item -Recurse -Force $PluginDest -ErrorAction SilentlyContinue }
  if ($BackupDir -and (Test-Path $BackupDir)) {
    Move-Item -Force $BackupDir $PluginDest
  }
  if (Test-Path $StageDir) { Remove-Item -Recurse -Force $StageDir }
  throw
}
