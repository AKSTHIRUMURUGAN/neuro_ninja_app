$devices = adb devices | Select-String -Pattern "\tdevice$"
if (-not $devices) {
  Write-Host "No Android device connected. Plug in USB or reconnect wireless ADB first." -ForegroundColor Yellow
  exit 1
}

adb reverse tcp:8081 tcp:8081 | Out-Null
adb shell am force-stop com.neuroninja.app | Out-Null
Start-Sleep -Milliseconds 400
adb shell monkey -p com.neuroninja.app -c android.intent.category.LAUNCHER 1 | Out-Null
Write-Host "Relaunched com.neuroninja.app (port 8081 reversed)." -ForegroundColor Green
