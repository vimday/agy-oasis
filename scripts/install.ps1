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

function Build-NativeHookIfAvailable {
  $hookSrcs = @(
    (Join-Path $RepoRoot 'native\hook-probe\agy-oasis-hook.c'),
    (Join-Path $RepoRoot 'native\hook-probe\hook-json.c'),
    (Join-Path $RepoRoot 'native\hook-probe\hook-transport.c')
  )
  if ($hookSrcs | Where-Object { -not (Test-Path $_) }) { return }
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
      & $clCmd.Source /nologo /std:c11 /O2 /W4 /D_CRT_SECURE_NO_WARNINGS "/Fe:$hookOut" "/Fo:$hookDist\" @hookSrcs /link advapi32.lib | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "cl exited with code $LASTEXITCODE" }
      Get-ChildItem -Path $hookDist -Filter '*.obj' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
    } elseif ($clangCmd) {
      $clangStatic = if ((& $clangCmd.Source -dumpmachine 2>$null) -match 'mingw') { @('-static') } else { @() }
      & $clangCmd.Source -std=c11 -O2 @clangStatic -Wall -Wextra -Werror -D_CRT_SECURE_NO_WARNINGS @hookSrcs -o $hookOut -ladvapi32 | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "clang exited with code $LASTEXITCODE" }
    } elseif ($gccCmd) {
      & $gccCmd.Source -std=c11 -O2 -static -Wall -Wextra -Werror -D_CRT_SECURE_NO_WARNINGS @hookSrcs -o $hookOut -ladvapi32 | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "gcc exited with code $LASTEXITCODE" }
    }
  } catch {
    Write-Warning "[agy-oasis] Native C hook build skipped ($($_.Exception.Message)); keeping zero-dep JS fallback."
  }
}

$NodeBin = Find-OasisNode
if (-not $NodeBin) {
  Write-Error '[agy-oasis] Node.js >= 22.14.0 or Antigravity agy-node is required.'
  exit 1
}
Write-Host "[agy-oasis] Using Node runtime: $NodeBin"

$SkipBuild = ($env:AGY_OASIS_SKIP_BUILD -eq '1')
if (-not $SkipBuild) {
  $esbuildDir = Join-Path $RepoRoot 'node_modules\esbuild'
  $tscBin = Join-Path $RepoRoot 'node_modules\typescript\bin\tsc'
  if (-not (Test-Path $esbuildDir) -or -not (Test-Path $tscBin)) {
    $standaloneOk = (Test-Path (Join-Path $RepoRoot 'plugin.json')) -and
      (Test-Path (Join-Path $RepoRoot 'dist\stage-ui.js')) -and
      (Test-Path (Join-Path $RepoRoot 'dist\studio-ui.js')) -and
      (Test-Path (Join-Path $RepoRoot 'dist\agy-oasis.mjs')) -and
      (Test-Path (Join-Path $RepoRoot 'sidecars\oasis\main.mjs'))
    $prebuiltOk = (Test-Path (Join-Path $RepoRoot 'dist\plugin\plugin.json')) -and
      (Test-Path (Join-Path $RepoRoot 'dist\plugin\dist\stage-ui.js')) -and
      (Test-Path (Join-Path $RepoRoot 'dist\plugin\dist\studio-ui.js')) -and
      (Test-Path (Join-Path $RepoRoot 'dist\plugin\dist\agy-oasis.mjs')) -and
      (Test-Path (Join-Path $RepoRoot 'dist\plugin\sidecars\oasis\main.mjs'))
    if ($standaloneOk -or $prebuiltOk) {
      Write-Host '[agy-oasis] Using prebuilt plugin bundle (no node_modules required).'
      $SkipBuild = $true
    } else {
      throw "[agy-oasis] Workspace dependencies missing in $RepoRoot\node_modules. Run 'npm install' first (or use a prebuilt release bundle)."
    }
  }
}
if (-not $SkipBuild) {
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

# Validate the staging copy before swapping the active plugin or CLI shim.
$Agy = Get-Command agy -ErrorAction SilentlyContinue
$Validator = if ($Agy) { $Agy.Source } else { '' }
& $NodeBin (Join-Path $ScriptDir 'plugin-transaction.mjs') install $Validator
exit $LASTEXITCODE
