#Requires -Version 5.1
param([switch]$Purge)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# agy-oasis Windows uninstaller
$PluginDest = if ($env:AGY_OASIS_PLUGIN_DIR) { $env:AGY_OASIS_PLUGIN_DIR } else { Join-Path $HOME '.gemini\config\plugins\agy-oasis' }
$OasisHome = if ($env:AGY_OASIS_HOME) { $env:AGY_OASIS_HOME } else { Join-Path $HOME '.gemini\oasis' }
$BinDir = if ($env:AGY_OASIS_BIN_DIR) { $env:AGY_OASIS_BIN_DIR } else { Join-Path $HOME '.local\bin' }

$infoPaths = @(
  (Join-Path $OasisHome 'server_info.json'),
  (Join-Path $HOME '.gemini\antigravity\plugin_data\agy-oasis\server_info.json')
)
foreach ($infoPath in $infoPaths) {
  if (Test-Path $infoPath) {
    try {
      $info = Get-Content -Raw $infoPath | ConvertFrom-Json
      if ($info.port -and $info.token) {
        try {
          Invoke-WebRequest -UseBasicParsing -Method Post -Uri "http://127.0.0.1:$($info.port)/api/shutdown" -Headers @{ 'X-Sidecar-Token' = $info.token } -TimeoutSec 2 | Out-Null
        } catch {}
      }
      if ($info.pid) {
        Stop-Process -Id ([int]$info.pid) -ErrorAction SilentlyContinue
      }
    } catch {}
  }
}

$CmdShim = Join-Path $BinDir 'agy-oasis.cmd'
if (Test-Path $CmdShim) {
  Remove-Item -Force $CmdShim
  Write-Host "[agy-oasis] Removed CLI shim: $CmdShim"
}

if (Test-Path $PluginDest) {
  Remove-Item -Recurse -Force $PluginDest
  Write-Host "[agy-oasis] Removed plugin directory: $PluginDest"
} else {
  Write-Host "[agy-oasis] Plugin directory not present: $PluginDest"
}

if ($Purge) {
  if (Test-Path $OasisHome) {
    Remove-Item -Recurse -Force $OasisHome
    Write-Host "[agy-oasis] Purged data directory: $OasisHome"
  }
} else {
  Write-Host "[agy-oasis] Preserved user data & packs in $OasisHome (use -Purge to remove)."
}
