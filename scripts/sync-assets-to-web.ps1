$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$WebPublic = Join-Path $Root "neuro_ninja_web\neuro_ninja\public\assets"

if (-not (Test-Path (Join-Path $Root "neuro_ninja_web\neuro_ninja\public"))) {
  throw "Web public directory not found at $WebPublic"
}

$Mappings = @(
  @{ Src = "assets\icon-grid";         Dst = "icons\grid" },
  @{ Src = "assets\icon-detail";       Dst = "icons\detail" },
  @{ Src = "assets\game\cozy-weapons"; Dst = "cozy-weapons" },
  @{ Src = "assets\game\cozy-chests";  Dst = "cozy-chests" },
  @{ Src = "assets\game\cozy-bosses";  Dst = "cozy-bosses" },
  @{ Src = "assets\arena-icons";       Dst = "arena-icons" },
  @{ Src = "assets\chess-pieces";      Dst = "chess-pieces" },
  @{ Src = "assets\chess-anims";       Dst = "chess-anims" },
  @{ Src = "assets\moscot-sm";         Dst = "mascot\sm" },
  @{ Src = "assets\moscot-lg";         Dst = "mascot\lg" },
  @{ Src = "assets\nav";               Dst = "nav" },
  @{ Src = "assets\sky";               Dst = "sky" },
  @{ Src = "assets\game\castle";       Dst = "castle" },
  @{ Src = "assets\game\items";        Dst = "items" }
)

$TotalFiles = 0
$TotalBytes = 0

foreach ($m in $Mappings) {
  $srcDir = Join-Path $Root $m.Src
  $dstDir = Join-Path $WebPublic $m.Dst
  if (-not (Test-Path $srcDir)) {
    Write-Host "SKIP missing: $($m.Src)" -ForegroundColor Yellow
    continue
  }
  New-Item -ItemType Directory -Force -Path $dstDir | Out-Null

  # Copy ONLY optimized .webp assets (never raw PNG/JPEG source sheets)
  $files = Get-ChildItem -Path $srcDir -Recurse -File -Filter "*.webp"
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($srcDir.Length).TrimStart('\')
    $target = Join-Path $dstDir $rel
    $targetParent = Split-Path -Parent $target
    if (-not (Test-Path $targetParent)) {
      New-Item -ItemType Directory -Force -Path $targetParent | Out-Null
    }
    Copy-Item -LiteralPath $f.FullName -Destination $target -Force
    $TotalFiles++
    $TotalBytes += $f.Length
  }
  Write-Host ("Synced {0,-26} -> public/assets/{1,-16} ({2,3} webp)" -f $m.Src, $m.Dst, $files.Count)
}

$Mb = [math]::Round($TotalBytes / 1MB, 2)
Write-Host "DONE: Synced $TotalFiles optimized .webp assets ($Mb MB total) to neuro_ninja_web." -ForegroundColor Green
