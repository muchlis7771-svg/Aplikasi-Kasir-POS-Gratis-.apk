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
| Kembalikan aplikasi di HP | `mundur-hp` | `bash jpos-lokal.sh mundur-hp` |
| Kembalikan server dan web | `mundur` | `bash jpos-lokal.sh mundur` |
| Simpan di laptop | `simpan "catatan"` | `bash jpos-lokal.sh simpan "catatan"` |
| Arsip kode | `backup` | `bash jpos-lokal.sh backup` |
| Salinan database | `backup-data` | `bash jpos-lokal.sh backup-data` |

- Mode `coba` dan `hp` memakai database percobaan di laptop. Toko asli tidak tersentuh.
- Alamat dari `hp` bisa dibuka siapa pun yang tahu alamatnya selama perintah berjalan. Tekan Ctrl+C setelah selesai.
- `ota` wajib dijalankan setelah mengubah file di `jpos/public`. Tanpa itu HP tidak mengambil versi baru.
- `hp` memakai kabel USB kalau `adb` terpasang dan USB debugging HP menyala. Kalau tidak, dibuat alamat https sementara.
- Tanpa `git`, `simpan` membuat arsip. Dengan `git`, `simpan` hanya di laptop dan tidak pernah push.
- `mundur` memakai titik kembali dari `deploy` terakhir. Database tidak diubah.
- HP yang sudah v227 tidak turun dengan `mundur`, karena HP hanya mau naik versi. Untuk HP pakai `mundur-hp`.
- Termux: Wrangler tidak berjalan langsung di Android. Pakai laptop, atau Ubuntu di dalam Termux (`proot-distro`), belum diuji.

## Tutup-buka atau APK baru?

| Yang berubah | Yang dilakukan |
|---|---|
| Tampilan, menu, kasir, PO, laporan, struk, antrean, semua isi `jpos/public` | `deploy`, lalu tutup-buka |
| Server, notifikasi, gateway, `jpos/worker` | `deploy`. HP tidak perlu apa-apa |
| Izin Android baru, plugin baru / versi plugin, ikon atau nama aplikasi, target Android | APK baru |

v227 cukup tutup-buka. APK terpasang harus v134 atau lebih baru; yang lebih lama akan diminta memperbarui.

Cara HP mengambil versi baru:

1. Buka J-POS dengan internet, tunggu sekitar 15 detik ditambah waktu unduh, sampai muncul "Versi baru J-POS siap".
2. Ketuk "Perbarui sekarang", atau tutup penuh (geser dari daftar aplikasi) lalu buka lagi.
3. HP hanya memeriksa sekali per 30 menit. Untuk memaksa: menu Cek pembaruan. Mode hemat data Android menahan unduhan otomatis.

**Jangan hapus aplikasi atau bersihkan datanya untuk memperbarui.** Antrean yang belum terkirim ikut hilang.

## Membuat APK baru di laptop

Butuh Node 22, JDK 21, Android SDK (`ANDROID_HOME`, dengan build-tools), Python + Pillow.

```powershell
powershell -ExecutionPolicy Bypass -File .\apk-lokal\buat-apk.ps1 -VersionCode 2 -Keystore C:\kunci\NAMA.p12 -Alias NAMA_ALIAS
```

- **Keystore wajib sama** dengan APK resmi. SHA-256: `94:46:28:E9:C2:5D:27:53:ED:2B:34:34:DD:2B:4C:2E:C0:6D:E1:09:80:D5:0D:5A:69:53:C7:26:B6:8B:9C:89`. Kunci tidak ada di paket ini. Memeriksa file kuncimu: `keytool -list -v -keystore NAMA.p12`.
- Kalau kunci hilang, HP pelanggan tidak bisa menimpa APK lama. Mereka harus hapus lalu pasang, setelah semua antrean terkirim.
- **versionCode** APK resmi sekarang 1. Pakai 2, lalu 3, dan seterusnya. Angka lebih kecil ditolak Android. Angka yang sama bisa terpasang, tetapi HP tetap membuka isi lama dari pembaruan sebelumnya.
- Skrip menolak dan menghapus hasilnya kalau kuncinya berbeda.
