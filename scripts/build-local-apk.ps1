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
  adb -s ZD2228X6QH install -r $apkPath
  Write-Host "ADB_EXIT:$LASTEXITCODE"
}
