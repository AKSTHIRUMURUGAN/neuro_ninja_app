$ErrorActionPreference = "Stop"
$apkPath = Join-Path $PSScriptRoot "..\android\app\build\outputs\apk\release\app-release.apk"

if (-not (Test-Path $apkPath)) {
  Write-Host "Standalone APK not found at: $apkPath" -ForegroundColor Red
  Write-Host "Run 'npm run build:apk' first." -ForegroundColor Yellow
  exit 1
}

$devices = adb devices | Select-String -Pattern "\tdevice$"
if (-not $devices) {
  Write-Host "No Android device connected. Plug in USB or reconnect wireless ADB first." -ForegroundColor Yellow
  exit 1
}

$resolvedApk = (Resolve-Path $apkPath).Path
$sizeMb = [math]::Round((Get-Item $resolvedApk).Length / 1MB, 2)
Write-Host "Installing $resolvedApk ($sizeMb MB)..." -ForegroundColor Cyan

$installOutput = adb install -r "$resolvedApk" 2>&1 | Out-String
Write-Host $installOutput.Trim()

if ($LASTEXITCODE -ne 0 -or $installOutput -match "INSTALL_FAILED_UPDATE_INCOMPATIBLE") {
  if ($installOutput -match "INSTALL_FAILED_UPDATE_INCOMPATIBLE") {
    Write-Host "Signature mismatch detected (e.g. Play Store build installed). Uninstalling com.neuroninja.app and retrying..." -ForegroundColor Yellow
    adb uninstall com.neuroninja.app | Out-Null
    $retryOutput = adb install -r "$resolvedApk" 2>&1 | Out-String
    Write-Host $retryOutput.Trim()
    if ($LASTEXITCODE -ne 0 -or $retryOutput -notmatch "Success") {
      Write-Host "APK install failed." -ForegroundColor Red
      exit 1
    }
  } else {
    Write-Host "APK install failed." -ForegroundColor Red
    exit 1
  }
}

Write-Host "Launching com.neuroninja.app..." -ForegroundColor Cyan
adb shell am force-stop com.neuroninja.app | Out-Null
Start-Sleep -Milliseconds 400
adb shell monkey -p com.neuroninja.app -c android.intent.category.LAUNCHER 1 | Out-Null
Write-Host "Standalone APK pushed and launched successfully!" -ForegroundColor Green
