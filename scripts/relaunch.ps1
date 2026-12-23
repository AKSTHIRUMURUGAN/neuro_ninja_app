$ErrorActionPreference = "Stop"
$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")

# 1. Check for connected Android device
$devices = adb devices | Select-String -Pattern "\tdevice$"
if (-not $devices) {
  Write-Host "No Android device connected. Plug in USB or reconnect wireless ADB first." -ForegroundColor Yellow
  exit 1
}

# 2. Check if Metro is already listening on port 8081; if not, start it automatically
$listening = Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue
if (-not $listening) {
  Write-Host "Metro not running on port 8081. Starting Metro dev server..." -ForegroundColor Cyan
  Start-Process -FilePath "powershell.exe" `
    -ArgumentList "-NoExit", "-Command", "Set-Location '$projectRoot'; npx expo start --dev-client --port 8081" `
    -WorkingDirectory $projectRoot | Out-Null

  # Wait up to 90s for Metro to bind port 8081
  $ready = $false
  for ($i = 0; $i -lt 45; $i++) {
    Start-Sleep -Seconds 2
    $listening = Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue
    if ($listening) {
      $ready = $true
      break
    }
  }
  if (-not $ready) {
    Write-Host "Warning: Metro did not bind port 8081 within 90s. Check the Metro terminal window." -ForegroundColor Yellow
  } else {
    Write-Host "Metro is now listening on port 8081." -ForegroundColor Green
  }
} else {
  Write-Host "Metro already running on port 8081." -ForegroundColor Green
}

# 3. Reverse port 8081 and relaunch app
adb reverse tcp:8081 tcp:8081 | Out-Null
adb shell am force-stop com.neuroninja.app | Out-Null
Start-Sleep -Milliseconds 400
adb shell monkey -p com.neuroninja.app -c android.intent.category.LAUNCHER 1 | Out-Null
Write-Host "Relaunched com.neuroninja.app (port 8081 reversed)." -ForegroundColor Green
