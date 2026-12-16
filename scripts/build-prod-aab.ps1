$ErrorActionPreference = "Stop"
$env:SENTRY_DISABLE_AUTO_UPLOAD = "true"
$env:CMAKE_BUILD_PARALLEL_LEVEL = "2"

Push-Location (Join-Path $PSScriptRoot "..\android")
try {
  .\gradlew.bat bundleRelease -PenableR8=true "-PreactNativeArchitectures=arm64-v8a,armeabi-v7a" --max-workers=2 --build-cache -x uploadCrashlyticsMappingFileRelease
  Write-Host "GRADLE_EXIT:$LASTEXITCODE"
} finally {
  Pop-Location
}
