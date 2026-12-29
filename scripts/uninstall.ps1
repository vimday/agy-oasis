#Requires -Version 5.1
param([switch]$Purge)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# agy-oasis Windows uninstaller
function Find-OasisNode {
  $candidates = @()
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { $candidates += $cmd.Source }
  if ($env:LOCALAPPDATA) {
    $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\Antigravity\resources\bin\agy-node.exe')
    $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\Antigravity\resources\app\bin\agy-node.exe')
  }
  if ($env:ProgramFiles) {
    $candidates += (Join-Path $env:ProgramFiles 'Antigravity\resources\bin\agy-node.exe')
    $candidates += (Join-Path $env:ProgramFiles 'Antigravity\resources\app\bin\agy-node.exe')
  }
  $candidates += (Join-Path $HOME '.gemini\antigravity\bin\agy-node.exe')

  foreach ($bin in $candidates) {
    if ($bin -and (Test-Path $bin)) {
      $prevPref = $ErrorActionPreference
      $ErrorActionPreference = 'Continue'
      try {
        $check = & $bin -p "const [a,b]=process.versions.node.split('.').map(Number);(a>22||(a===22&&b>=14))?'ok':'old'" 2>$null
        if ($LASTEXITCODE -eq 0 -and $check -eq 'ok') { return $bin }
      } catch {
      } finally {
        $ErrorActionPreference = $prevPref
      }
    }
  }
  return $null
}

$NodeBin = Find-OasisNode
if (-not $NodeBin) {
  Write-Error '[agy-oasis] Node.js >= 22.14.0 or Antigravity agy-node is required.'
  exit 1
}
$ArgsList = @('uninstall')
if ($Purge) { $ArgsList += '--purge' }
& $NodeBin (Join-Path $PSScriptRoot 'plugin-transaction.mjs') @ArgsList
exit $LASTEXITCODE
