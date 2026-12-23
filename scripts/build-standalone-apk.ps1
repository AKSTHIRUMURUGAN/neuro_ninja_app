$ErrorActionPreference = "Stop"
$env:SENTRY_DISABLE_AUTO_UPLOAD = "true"
$env:CMAKE_BUILD_PARALLEL_LEVEL = "2"

Push-Location (Join-Path $PSScriptRoot "..\android")
try {
  .\gradlew.bat assembleRelease --max-workers=2 --build-cache
  $gradleExit = $LASTEXITCODE
  Write-Host "GRADLE_EXIT:$gradleExit"
} finally {
  Pop-Location
}

if ($gradleExit -eq 0) {
  $apkPath = Join-Path $PSScriptRoot "..\android\app\build\outputs\apk\release\app-release.apk"
  if (Test-Path $apkPath) {
    $sizeMb = [math]::Round((Get-Item $apkPath).Length / 1MB, 2)
    Write-Host "Standalone APK ready: $apkPath ($sizeMb MB)" -ForegroundColor Green
  }
} else {
  exit $gradleExit
}
