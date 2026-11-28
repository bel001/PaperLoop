# Driver for the offline acceptance: builds the production app and starts or
# stops `vite preview` on port 4173. Run from the repository root, for example:
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File apps/web/acceptance/preview.ps1 -Action build -BuildId e2e-1
#   powershell -NoProfile -ExecutionPolicy Bypass -File apps/web/acceptance/preview.ps1 -Action start
#   powershell -NoProfile -ExecutionPolicy Bypass -File apps/web/acceptance/preview.ps1 -Action stop
#
# Logs go to .playwright-mcp/tmp/ (ignored by Git). Nothing else is touched.

param(
  [Parameter(Mandatory = $true)][ValidateSet('build', 'start', 'stop', 'status')][string]$Action,
  [string]$BuildId = 'dev'
)

# Native tools write progress to stderr; failures are detected from exit codes instead.
$ErrorActionPreference = 'Continue'
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
$port = 4173
$logs = '.playwright-mcp/tmp'
New-Item -ItemType Directory -Force $logs | Out-Null

function Get-Listener { Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue }

switch ($Action) {
  'build' {
    if (Get-Listener) { throw "Stop the preview server on port $port before building." }
    $env:PAPERLOOP_BUILD_ID = $BuildId
    corepack pnpm --filter '@paperloop/web' build *> "$logs/preview-build-$BuildId.log"
    if ($LASTEXITCODE -ne 0) { throw "Build failed, see $logs/preview-build-$BuildId.log" }
    Select-String -Path "$logs/preview-build-$BuildId.log" -Pattern 'precache total|check-precache OK|sw.js \(' | ForEach-Object { $_.Line.Trim() }
    "built with PAPERLOOP_BUILD_ID=$BuildId"
  }
  'start' {
    if (Get-Listener) { 'already listening'; return }
    Start-Process cmd.exe -ArgumentList '/c', "corepack pnpm --filter @paperloop/web preview > $logs\preview-server.log 2>&1" -WindowStyle Hidden
    for ($i = 0; $i -lt 60 -and -not (Get-Listener); $i++) { Start-Sleep -Milliseconds 500 }
    if (-not (Get-Listener)) { throw 'Preview server did not start.' }
    "listening on http://localhost:$port"
  }
  'stop' {
    $listeners = Get-Listener
    if (-not $listeners) { 'not listening'; return }
    $listeners | ForEach-Object { taskkill /PID $_.OwningProcess /T /F | Out-Null }
    for ($i = 0; $i -lt 20 -and (Get-Listener); $i++) { Start-Sleep -Milliseconds 250 }
    if (Get-Listener) { throw 'Could not stop the preview server.' }
    'stopped'
  }
  'status' { if (Get-Listener) { "listening on $port" } else { 'not listening' } }
}
