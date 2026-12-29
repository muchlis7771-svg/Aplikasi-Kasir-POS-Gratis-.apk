# Membuat APK J-POS resmi di laptop ini. HANYA bila izin Android / plugin / ikon / target Android berubah. Perubahan biasa cukup lewat deploy.
# Pakai:  powershell -ExecutionPolicy Bypass -File .\apk-lokal\buat-apk.ps1 -VersionCode 2 -Keystore C:\kunci\jpos.p12 -Alias <alias>
# Butuh: Node 22, JDK 21, Android SDK (ANDROID_HOME) dengan build-tools, Python + Pillow.
param([Parameter(Mandatory)][int]$VersionCode, [Parameter(Mandatory)][string]$Keystore, [Parameter(Mandatory)][string]$Alias, [switch]$SiapkanSaja)
$ErrorActionPreference = 'Stop'; Set-Location $PSScriptRoot
$Kunci = '944628e9c25d2753ed2b3434dd2b4c2ec06de10980d50d5a6953c726b68b9c89' # sidik kunci APK resmi yang terpasang di HP pelanggan
function Berhenti($t) { Write-Host $t -ForegroundColor Red; exit 1 }
function Jalan($t) { if ($LASTEXITCODE -ne 0) { Berhenti "Gagal: $t" } }
if ($VersionCode -lt 2) { Berhenti 'APK resmi sekarang memakai versionCode 1. Pakai 2 atau lebih, dan selalu lebih besar dari APK terakhir yang dibagikan.' }
if (-not $SiapkanSaja -and -not (Test-Path $Keystore)) { Berhenti "Keystore tidak ditemukan: $Keystore" }
$v = & node -p "JSON.parse(require('fs').readFileSync('../jpos/public/ota.json','utf8')).v"; Jalan 'baca versi'
Write-Host "1/5 Salin isi aplikasi v$v"
if (Test-Path public) { Remove-Item public -Recurse -Force }; Copy-Item ../jpos/public public -Recurse
foreach ($d in 'promo', 'report', 'jdata-web') { if (Test-Path "public/$d") { Remove-Item "public/$d" -Recurse -Force } }
Write-Host '2/5 Siapkan proyek Android'
& npm.cmd install --no-audit --no-fund; Jalan 'npm install'
if (Test-Path android) { Remove-Item android -Recurse -Force }
& npx.cmd cap add android; Jalan 'cap add'
& node scripts/patch-android.js; Jalan 'patch-android'
& python scripts/make-icons.py; Jalan 'ikon (pip install pillow)'
& npx.cmd cap sync android; Jalan 'cap sync'
$g = 'android/app/build.gradle'; $t = [IO.File]::ReadAllText((Resolve-Path $g).Path)
$t = $t -replace 'versionCode\s+\d+', "versionCode $VersionCode" -replace 'versionName\s+"[^"]*"', "versionName `"$v`""; [IO.File]::WriteAllText((Resolve-Path $g).Path, $t)
if ($t -notmatch "versionCode $VersionCode\b") { Berhenti 'versionCode gagal ditulis' }
if ($SiapkanSaja) { Write-Host "Proyek siap: versionCode $VersionCode, versionName $v"; exit 0 }
Write-Host '3/5 Bangun APK'
Push-Location android; & .\gradlew.bat assembleRelease --no-daemon; $k = $LASTEXITCODE; Pop-Location; if ($k -ne 0) { Berhenti 'Gradle gagal. Periksa JDK 21 dan ANDROID_HOME.' }
$bt = Get-ChildItem (Join-Path $env:ANDROID_HOME 'build-tools') -Directory | Sort-Object { [version]($_.Name -replace '[^0-9.].*$', '') } | Select-Object -Last 1
$out = "J-POS-v$v.apk"
Write-Host '4/5 Tanda tangan (ketik sandi keystore saat diminta)'
& (Join-Path $bt.FullName 'zipalign.exe') -f -p 4 android/app/build/outputs/apk/release/app-release-unsigned.apk $out; Jalan 'zipalign'
& (Join-Path $bt.FullName 'apksigner.bat') sign --ks $Keystore --ks-key-alias $Alias $out; Jalan 'apksigner'
Write-Host '5/5 Cocokkan kunci dengan APK resmi'
$s = (& (Join-Path $bt.FullName 'apksigner.bat') verify --print-certs $out | Out-String); Jalan 'verifikasi'
if ($s -notmatch $Kunci) { Remove-Item $out; Berhenti 'KUNCI BERBEDA dari APK resmi, jadi HP pelanggan akan menolak. File dihapus.' }
Write-Host "SELESAI: apk-lokal\$out (versionCode $VersionCode). Uji pasang di atas APK lama di 1 HP dulu." -ForegroundColor Green
