# J-POS tanpa GitHub Actions

Semua perintah dijalankan di folder ini. Windows memakai `jpos-lokal.ps1`, WSL / Linux / Mac memakai `jpos-lokal.sh`.
Syarat: Node.js 22 dari https://nodejs.org.

## Deploy hari ini (Windows PowerShell)

```powershell
npx.cmd --yes wrangler@4 login
powershell -ExecutionPolicy Bypass -File .\jpos-lokal.ps1 deploy
```

Perintah pertama cukup sekali; browser terbuka, pilih akun Cloudflare `muchlis7771`, lalu Allow.

`deploy` berjalan berurutan: periksa kode, simpan titik kembali dan arsip ke `..\jpos-backup`, minta ketik `YA`, kirim, lalu mencocokkan setiap file kode yang live dengan laptop. Kalau satu langkah gagal, langkah berikutnya tidak dijalankan.

Wrangler dicari dari folder ini, lalu yang terpasang global, lalu diunduh. Kalau unduhan gagal: `npm.cmd install -g wrangler@4`, lalu ulangi.

## Deploy hari ini (WSL / Linux / Mac)

```bash
npx --yes wrangler@4 login
bash jpos-lokal.sh deploy
```

## Mengubah lalu mengirim

| Langkah | Windows (awali dengan `powershell -ExecutionPolicy Bypass -File .\jpos-lokal.ps1`) | WSL / Linux |
|---|---|---|
| Coba di laptop | `coba` | `bash jpos-lokal.sh coba` |
| Coba di HP | `hp` | `bash jpos-lokal.sh hp` |
| Buat versi baru | `ota "isi perubahan"` | `bash jpos-lokal.sh ota "isi perubahan"` |
| Kirim | `deploy` | `bash jpos-lokal.sh deploy` |
| Cek versi | `status` | `bash jpos-lokal.sh status` |
| Cocokkan live dengan laptop | `cek-live` | `bash jpos-lokal.sh cek-live` |
| Jejak nota yang pernah ditolak (hanya membaca) | `rekon` | `bash jpos-lokal.sh rekon` |
| Batal, kembali ke versi sebelum deploy | `mundur` | `bash jpos-lokal.sh mundur` |
| Simpan di laptop | `simpan "catatan"` | `bash jpos-lokal.sh simpan "catatan"` |
| Arsip kode | `backup` | `bash jpos-lokal.sh backup` |
| Salinan database | `backup-data` | `bash jpos-lokal.sh backup-data` |

- Mode `coba` dan `hp` memakai database percobaan di laptop. Toko asli tidak tersentuh.
- Alamat dari `hp` bisa dibuka siapa pun yang tahu alamatnya selama perintah berjalan. Tekan Ctrl+C setelah selesai.
- `ota` wajib dijalankan setelah mengubah file di `jpos/public`. Tanpa itu HP tidak mengambil versi baru.
- `hp` memakai kabel USB kalau `adb` terpasang dan USB debugging HP menyala. Kalau tidak, dibuat alamat https sementara.
- Tanpa `git`, `simpan` membuat arsip. Dengan `git`, `simpan` hanya di laptop dan tidak pernah push.
- `mundur` memakai titik kembali dari `deploy` terakhir. Database tidak diubah.
- `mundur` mengembalikan server dan web. HP yang sudah mengambil versi baru tetap memakai versi itu sampai ada versi yang lebih tinggi.
- Termux: Wrangler tidak berjalan langsung di Android. Pakai laptop, atau Ubuntu di dalam Termux (`proot-distro`), belum diuji.

## APK

Tidak perlu membuat APK baru. APK yang terpasang mengambil versi web lewat pembaruan otomatis saat dibuka.

Bila suatu saat butuh APK baru (izin Android atau plugin berubah), sumbernya ada di branch `jpos`. Butuh JDK 21, Android SDK, Python + Pillow:

```bash
git clone --depth 1 -b jpos https://github.com/muchlis7771-svg/Aplikasi-Kasir-POS-Gratis-.apk.git jpos-apk
cd jpos-apk
npm install
pip install pillow
npx cap add android
node scripts/patch-android.js && python3 scripts/make-icons.py
npx cap sync android
cp ci/debug.keystore android/app/debug.keystore
cd android && ./gradlew assembleDebug
```

Di Windows baris terakhir menjadi `cd android` lalu `.\gradlew.bat assembleDebug`.
Hasil: `android/app/build/outputs/apk/debug/app-debug.apk`. APK debug ini memakai kunci debug. HP yang memasang APK rilis resmi menolak menimpanya, jadi pakai hanya di HP percobaan.
