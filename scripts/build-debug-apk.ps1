$ErrorActionPreference = "Stop"
$env:SENTRY_DISABLE_AUTO_UPLOAD = "true"
$env:CMAKE_BUILD_PARALLEL_LEVEL = "2"

Write-Host "Building Debug APK (arm64-v8a, Metro dev-client)..." -ForegroundColor Cyan

Push-Location (Join-Path $PSScriptRoot "..\android")
try {
  .\gradlew.bat assembleDebug --max-workers=2 --build-cache -PreactNativeArchitectures=arm64-v8a
  $gradleExit = $LASTEXITCODE
  Write-Host "GRADLE_EXIT:$gradleExit"
} finally {
  Pop-Location
}

if ($gradleExit -ne 0) {
  exit $gradleExit
}

$apkPath = Join-Path $PSScriptRoot "..\android\app\build\outputs\apk\debug\app-debug.apk"
if (-not (Test-Path $apkPath)) {
  Write-Host "Debug APK not found at expected path: $apkPath" -ForegroundColor Red
  exit 1
}

$resolvedApk = (Resolve-Path $apkPath).Path
$sizeMb = [math]::Round((Get-Item $resolvedApk).Length / 1MB, 2)
Write-Host "Debug APK ready: $resolvedApk ($sizeMb MB)" -ForegroundColor Green

$devices = adb devices | Select-String -Pattern "\tdevice$"
if ($devices) {
  Write-Host "Connected device detected. Installing debug APK..." -ForegroundColor Cyan
  & (Join-Path $PSScriptRoot "push-debug-apk.ps1")
} else {
  Write-Host "No Android device connected. Plug in USB and run 'npm run push:debug' to install." -ForegroundColor Yellow
}
