# J-POS: coba, periksa, deploy, dan simpan langsung dari laptop Windows. Tanpa GitHub Actions.
# Pakai:  powershell -ExecutionPolicy Bypass -File .\jpos-lokal.ps1 <perintah>      (tambah -Ya untuk melewati pertanyaan)
param([string]$Perintah = '', [string]$Catatan = '', [switch]$Ya)
Set-Location $PSScriptRoot
$Url = 'https://aplikasi-kasir-pos-gratis--apk.muchlis7771.workers.dev'
$env:WRANGLER_HIDE_BANNER = 'true'
$Out = Join-Path $PSScriptRoot '..\jpos-backup'; $Now = Get-Date -Format 'yyyyMMdd-HHmm'
$Isi = @('jpos', 'wrangler.toml', 'jpos-lokal.sh', 'jpos-lokal.ps1', 'PANDUAN-LOKAL.md', 'CATATAN-v237.md', 'apk-lokal', '.gitignore', '.gitattributes') | Where-Object { Test-Path $_ }
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }
function Ada($n) { [bool](Get-Command $n -ErrorAction SilentlyContinue) }
function Berhenti($t) { Write-Host $t -ForegroundColor Red; exit 1 }
function Tanya($t) { if ($Ya) { return }; if ((Read-Host "$t Ketik YA untuk lanjut") -cne 'YA') { Berhenti 'Dibatalkan. Tidak ada yang berubah.' } }
# Wrangler: 1) yang terpasang di folder ini  2) yang terpasang global (versi 4)  3) unduh lewat npx
$script:Wr = $null
function CariWrangler {
  if ($script:Wr) { return }
  $l = '.\node_modules\.bin\wrangler.cmd'
  if (Test-Path $l) { $script:Wr = @((Resolve-Path $l).Path) }
  elseif ((Ada 'wrangler.cmd') -and ("$(& wrangler.cmd --version 2>$null)" -match '(^|\s)4\.\d')) { $script:Wr = @('wrangler.cmd') }
  else {
    if (-not (Ada 'npx.cmd')) { Berhenti 'npx tidak ditemukan. Pasang ulang Node.js 22 dari https://nodejs.org, buka ulang PowerShell, lalu ulangi.' }
    & npx.cmd --yes wrangler@4 --version *> $null
    if ($LASTEXITCODE -ne 0) { Berhenti "Wrangler tidak bisa diunduh. Cek internet, lalu coba pasang sendiri:`n  npm.cmd install -g wrangler@4`nSesudah itu ulangi perintah tadi." }
    $script:Wr = @('npx.cmd', '--yes', 'wrangler@4')
  }
  $env:JPOS_WRANGLER = if ($script:Wr.Count -eq 1) { '"' + $script:Wr[0] + '"' } else { $script:Wr -join ' ' }
}
function W { CariWrangler; $x = @($script:Wr | Select-Object -Skip 1) + $args; & $script:Wr[0] @x; if ($LASTEXITCODE -ne 0) { Berhenti 'Wrangler berhenti dengan error. Baca pesan di atas.' } }
function Bantu($n) { CariWrangler; & node jpos/scripts/lokal.mjs $n; if ($LASTEXITCODE -ne 0) { exit 1 } }
function ButuhNode { if (-not (Ada 'node')) { Berhenti 'Node.js belum ada. Pasang versi 22 dari https://nodejs.org lalu buka ulang PowerShell.' }; if ([int]("$(& node -p 'process.versions.node')".Split('.')[0]) -lt 22) { Berhenti 'Node.js terlalu lama. Pasang versi 22 atau lebih baru.' } }
function ButuhLogin { $t = W whoami | Out-String; if ($t -match 'not authenticated') { Write-Host 'Belum login Cloudflare. Browser akan terbuka, pilih Allow.'; W login } }
function VerLokal { (& node -p "JSON.parse(require('fs').readFileSync('jpos/public/ota.json','utf8')).v") }
function VerLive { try { (Invoke-RestMethod "$Url/ota.json?t=$(Get-Random)" -TimeoutSec 20).v } catch { 'tidak terbaca' } }
function Cek {
  ButuhNode; Write-Host '1/3 Periksa tulisan kode'
  Get-ChildItem jpos\public\js\*.js, jpos\worker\*.js | ForEach-Object { & node --check $_.FullName; if ($LASTEXITCODE -ne 0) { Berhenti "Ada kesalahan di $($_.Name)" } }
  Write-Host '2/3 Periksa paket pembaruan (ota.json cocok dengan isi file)'; & node jpos/scripts/cek-nama.mjs; if ($LASTEXITCODE -ne 0) { Berhenti 'Ada nama fungsi yang bentrok' }; & node jpos/scripts/cek-ota.mjs; if ($LASTEXITCODE -ne 0) { Berhenti 'Jalankan dulu: ota "catatan"' }
  Write-Host '3/3 Uji susun server tanpa mengirim'; W deploy --dry-run --outdir (Join-Path ([IO.Path]::GetTempPath()) 'jpos-dry') | Out-Null; Write-Host 'Semua pemeriksaan lolos.' -ForegroundColor Green
}
function Backup { New-Item -ItemType Directory -Force $Out | Out-Null; $z = Join-Path $Out "kode-$Now.zip"; Compress-Archive -Path ($Isi | Where-Object { $_ -notlike '.*' }) -DestinationPath $z -Force; Write-Host "Arsip kode: $z" }
function Status { ButuhNode; Write-Host "Versi di laptop : v$(VerLokal)"; Write-Host "Versi yang live : v$(VerLive)"; try { Invoke-RestMethod "$Url/api/ping" -TimeoutSec 20 | Out-Null; Write-Host 'Server          : hidup' } catch { Write-Host 'Server          : tidak terjangkau' } }
switch ($Perintah) {
  'coba' { ButuhNode; Write-Host 'Buka http://localhost:8788/index.html?m=demo  (Ctrl+C untuk berhenti). Data percobaan, bukan toko asli.'; W dev --port 8788 --local }
  'hp' {
    ButuhNode; Write-Host 'Data percobaan di laptop ini, bukan toko asli. Ctrl+C setelah selesai.'
    if ((Ada 'adb') -and ("$(& adb devices)" -match "\tdevice|\sdevice\b(?!s)")) { & adb reverse tcp:8788 tcp:8788 | Out-Null; Write-Host 'HP terdeteksi lewat kabel USB. Buka di Chrome HP: http://localhost:8788/index.html?m=demo' -ForegroundColor Green; W dev --port 8788 --local }
    else { Write-Host 'Tunggu alamat https://....trycloudflare.com muncul, buka di HP dan tambahkan /index.html?m=demo' -ForegroundColor Green; W dev --port 8788 --local --tunnel }
  }
  'ota' { ButuhNode; if (-not $Catatan) { $Catatan = 'Perbaikan' }; & node jpos/scripts/rilis.mjs $Catatan }
  'cek' { Cek }
  'deploy' {
    Cek; ButuhLogin; Status; Bantu 'catat'; Backup
    Tanya "Kirim v$(VerLokal) ke toko asli?"
    Write-Host 'Memperbarui info APK di website (paling lama 3 menit, boleh gagal)'; Bantu 'apk-info'
    W deploy; Write-Host 'Mencocokkan yang live dengan laptop...'; Bantu 'cek-live'
    Write-Host 'SELESAI. Kalau ada masalah di HP: mundur-hp. Kalau server bermasalah: mundur.' -ForegroundColor Green
  }
  'cek-live' { ButuhNode; Bantu 'cek-live' }
  'mundur' {
    ButuhNode; CariWrangler; $id = & node jpos/scripts/lokal.mjs versi-lama
    if ($LASTEXITCODE -ne 0 -or -not $id) { Berhenti 'Titik kembali belum ada. Lihat daftar versi dengan: npx.cmd wrangler@4 deployments list, lalu: npx.cmd wrangler@4 rollback <version-id>' }
    Get-Content (Join-Path $Out 'sebelum-deploy.json') | Write-Host
    Tanya 'Kembalikan server dan web ke versi di atas? Database tidak diubah.'
    W rollback $id --yes --message 'mundur lewat jpos-lokal'; Start-Sleep 6; Status
  }
  'mundur-hp' {
    ButuhNode; ButuhLogin; Write-Host 'Aplikasi di HP dikembalikan ke versi sebelum deploy, dengan nomor versi baru. Server tetap versi sekarang. Database tidak diubah.'
    Tanya 'Siapkan dan kirim ke semua HP?'; Bantu 'web-lama'; Cek; W deploy; Bantu 'cek-live'
    Write-Host 'SELESAI. Di HP: buka J-POS, tunggu "Versi baru J-POS siap", tutup penuh, buka lagi.' -ForegroundColor Green
  }
  'rekon' { ButuhNode; ButuhLogin; Bantu 'rekon' }
  'status' { Status }
  'simpan' {
    if (-not (Ada 'git')) { Write-Host 'Git tidak ada di laptop ini, jadi disimpan sebagai arsip.'; Backup; break }
    if (-not (Test-Path .git)) { git init -q; git config core.autocrlf false }
    if (-not "$(git config user.email)") { git config user.email 'lokal@jpos'; git config user.name 'J-POS lokal' }
    if (-not $Catatan) { $Catatan = "Simpan perubahan $Now" }; git add -A $Isi; git commit -q -m "$Catatan [skip ci]"; git log --oneline -3; Write-Host 'Tersimpan di laptop ini saja, tidak dikirim ke GitHub.'
  }
  'backup' { Backup }
  'backup-data' { ButuhLogin; New-Item -ItemType Directory -Force $Out | Out-Null; $s = Join-Path $Out "data-toko-$Now.sql"; W d1 export jpos --remote --output $s; Write-Host "Tersimpan: $s (berisi data semua toko, jangan dibagikan)" }
  default { Write-Host 'Perintah: coba | hp | ota "catatan" | cek | deploy | cek-live | mundur | mundur-hp | rekon | status | simpan "catatan" | backup | backup-data' }
}
