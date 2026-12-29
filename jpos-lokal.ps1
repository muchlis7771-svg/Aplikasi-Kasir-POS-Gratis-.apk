# J-POS: coba, periksa, deploy, dan simpan langsung dari laptop Windows. Tanpa GitHub Actions.
# Pakai:  powershell -ExecutionPolicy Bypass -File .\jpos-lokal.ps1 <perintah>
param([string]$Perintah = '', [string]$Catatan = '')
Set-Location $PSScriptRoot
$Url = 'https://aplikasi-kasir-pos-gratis--apk.muchlis7771.workers.dev'
$env:WRANGLER_HIDE_BANNER = 'true'
$Out = Join-Path $PSScriptRoot '..\jpos-backup'; $Now = Get-Date -Format 'yyyyMMdd-HHmm'
function Berhenti($t) { Write-Host $t -ForegroundColor Red; exit 1 }
function W { & npx.cmd --yes wrangler@4 @args; if ($LASTEXITCODE -ne 0) { Berhenti 'Wrangler berhenti dengan error. Baca pesan di atas.' } }
function ButuhNode { if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Berhenti 'Node.js belum ada. Pasang versi 22 dari https://nodejs.org lalu buka ulang PowerShell.' } }
function VerLokal { (& node -p "JSON.parse(require('fs').readFileSync('jpos/public/ota.json','utf8')).v") }
function VerLive { try { (Invoke-RestMethod "$Url/ota.json?t=$(Get-Random)" -TimeoutSec 20).v } catch { 'tidak terbaca' } }
function Cek {
  ButuhNode; Write-Host '1/3 Periksa tulisan kode'
  Get-ChildItem jpos\public\js\*.js, jpos\worker\*.js | ForEach-Object { & node --check $_.FullName; if ($LASTEXITCODE -ne 0) { Berhenti "Ada kesalahan di $($_.Name)" } }
  Write-Host '2/3 Periksa paket pembaruan (ota.json cocok dengan isi file)'; & node jpos/scripts/cek-ota.mjs; if ($LASTEXITCODE -ne 0) { Berhenti 'Jalankan dulu: ota "catatan"' }
  Write-Host '3/3 Uji susun server tanpa mengirim'; W deploy --dry-run --outdir (Join-Path $env:TEMP 'jpos-dry') | Out-Null; Write-Host 'Semua pemeriksaan lolos.' -ForegroundColor Green
}
function Status { ButuhNode; Write-Host "Versi di laptop : v$(VerLokal)"; Write-Host "Versi yang live : v$(VerLive)"; try { Invoke-RestMethod "$Url/api/ping" -TimeoutSec 20 | Out-Null; Write-Host 'Server          : hidup' } catch { Write-Host 'Server          : tidak terjangkau' } }
switch ($Perintah) {
  'coba' { ButuhNode; Write-Host 'Buka http://localhost:8788/index.html?m=demo  (Ctrl+C untuk berhenti)'; W dev --port 8788 --local }
  'hp' { ButuhNode; Write-Host 'Tunggu alamat https://....trycloudflare.com muncul, buka di HP dan tambahkan /index.html?m=demo'; W dev --port 8788 --local --tunnel }
  'ota' { ButuhNode; if (-not $Catatan) { $Catatan = 'Perbaikan' }; & node jpos/scripts/rilis.mjs $Catatan }
  'cek' { Cek }
  'deploy' {
    Cek; Write-Host 'Memperbarui info APK di website (boleh gagal)'; & node jpos/scripts/apk-info.mjs | Out-Null
    W deploy; Start-Sleep 6; Status
    if ("$(VerLokal)" -eq "$(VerLive)") { Write-Host 'SELESAI: versi baru sudah live.' -ForegroundColor Green } else { Write-Host 'Versi live belum sama. Tunggu 1 menit lalu jalankan perintah status.' -ForegroundColor Yellow }
  }
  'mundur' { W rollback }
  'status' { Status }
  'simpan' { if (-not $Catatan) { $Catatan = "Simpan perubahan $Now" }; git add -A jpos wrangler.toml jpos-lokal.sh jpos-lokal.ps1 PANDUAN-LOKAL.md CATATAN-v227.md .gitignore .gitattributes; git commit -m "$Catatan [skip ci]"; git log --oneline -3 }
  'backup' { New-Item -ItemType Directory -Force $Out | Out-Null; $z = Join-Path $Out "kode-$Now.zip"; Compress-Archive -Path jpos, wrangler.toml, jpos-lokal.sh, jpos-lokal.ps1, PANDUAN-LOKAL.md, CATATAN-v227.md -DestinationPath $z; Write-Host "Tersimpan: $z" }
  'backup-data' { New-Item -ItemType Directory -Force $Out | Out-Null; $s = Join-Path $Out "data-toko-$Now.sql"; W d1 export jpos --remote --output $s; Write-Host "Tersimpan: $s (berisi data semua toko, jangan dibagikan)" }
  default { Write-Host 'Perintah: coba | hp | ota "catatan" | cek | deploy | status | mundur | simpan "catatan" | backup | backup-data' }
}
