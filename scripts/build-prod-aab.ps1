$ErrorActionPreference = "Stop"
$env:SENTRY_DISABLE_AUTO_UPLOAD = "true"
$env:CMAKE_BUILD_PARALLEL_LEVEL = "1"

Write-Host "[build-prod-aab] Checking Play Store / deployed versionCode..."
node "$PSScriptRoot\check-play-version.js"
if ($LASTEXITCODE -ne 0) {
  throw "Pre-build version check failed with exit code $LASTEXITCODE"
}

Push-Location (Join-Path $PSScriptRoot "..\android")
try {
  .\gradlew.bat --stop
  .\gradlew.bat bundleRelease -PenableR8=true "-PreactNativeArchitectures=arm64-v8a,armeabi-v7a" --max-workers=2 --build-cache -x uploadCrashlyticsMappingFileRelease "-Dorg.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=768m"
  $gradleExit = $LASTEXITCODE
  Write-Host "GRADLE_EXIT:$gradleExit"
  if ($gradleExit -ne 0) {
    exit $gradleExit
  }
} finally {
  Pop-Location
}

node "$PSScriptRoot\check-play-version.js" --mark-built
$aabPath = Join-Path $PSScriptRoot "..\android\app\build\outputs\bundle\release\app-release.aab"
if (Test-Path $aabPath) {
  $info = Get-Item $aabPath
  Write-Host "[build-prod-aab] Output AAB: $($info.FullName) ($([math]::Round($info.Length / 1MB, 2)) MB)"
}
