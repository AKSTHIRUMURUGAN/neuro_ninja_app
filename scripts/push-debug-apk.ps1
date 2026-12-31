$ErrorActionPreference = "Stop"
$apkPath = Join-Path $PSScriptRoot "..\android\app\build\outputs\apk\debug\app-debug.apk"

if (-not (Test-Path $apkPath)) {
  Write-Host "Debug APK not found at: $apkPath" -ForegroundColor Red
  Write-Host "Run 'npm run build:debug' first." -ForegroundColor Yellow
  exit 1
}

$devices = adb devices | Select-String -Pattern "\tdevice$"
if (-not $devices) {
  Write-Host "No Android device connected. Plug in USB or reconnect wireless ADB first." -ForegroundColor Yellow
  exit 1
}

$resolvedApk = (Resolve-Path $apkPath).Path
$sizeMb = [math]::Round((Get-Item $resolvedApk).Length / 1MB, 2)
Write-Host "Installing Debug APK $resolvedApk ($sizeMb MB)..." -ForegroundColor Cyan

$ErrorActionPreference = "Continue"
$installOutput = (adb install -r "$resolvedApk" 2>&1 | Out-String)
$installExit = $LASTEXITCODE
$ErrorActionPreference = "Stop"
Write-Host $installOutput.Trim()

if ($installExit -ne 0 -or $installOutput -match "INSTALL_FAILED_UPDATE_INCOMPATIBLE") {
  if ($installOutput -match "INSTALL_FAILED_UPDATE_INCOMPATIBLE") {
    Write-Host "Signature mismatch detected (release APK currently installed). Uninstalling com.neuroninja.app and retrying..." -ForegroundColor Yellow
    $ErrorActionPreference = "Continue"
    adb uninstall com.neuroninja.app 2>&1 | Out-Null
    $retryOutput = (adb install -r "$resolvedApk" 2>&1 | Out-String)
    $retryExit = $LASTEXITCODE
    $ErrorActionPreference = "Stop"
    Write-Host $retryOutput.Trim()
    if ($retryExit -ne 0 -or $retryOutput -notmatch "Success") {
      Write-Host "Debug APK install failed." -ForegroundColor Red
      exit 1
    }
  } else {
    Write-Host "Debug APK install failed." -ForegroundColor Red
    exit 1
  }
}

Write-Host "Setting up port 8081 reverse and launching com.neuroninja.app..." -ForegroundColor Cyan
adb reverse tcp:8081 tcp:8081 | Out-Null
adb shell am force-stop com.neuroninja.app | Out-Null
Start-Sleep -Milliseconds 400
adb shell monkey -p com.neuroninja.app -c android.intent.category.LAUNCHER 1 | Out-Null
Write-Host "Debug APK installed and launched! Run 'npm run relaunch' to start/connect Metro." -ForegroundColor Green
