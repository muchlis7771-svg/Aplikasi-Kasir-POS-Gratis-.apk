# v238: penjaga lapangan (harga, kredit, absensi, sinkron, log)

Audit lengkap: https://claude.ai/artifact/NaAU9vyr6MpJh9mXFFhTNz

| File | Isi |
|---|---|
| `public/js/jaga.js` (baru) | `absState` (satu status absensi, jam server, shift malam), `hrgGate` (harga ≤ HPP butuh PIN), `lwwE`/`lwwQ` (edit ganda), jeda kirim ulang, `cicH` (cicilan per nota), `menuLock`, papan ketik |
| `public/js/core.js` | `pu`/`cu` hanya mengirim kolom yang berubah; kelebihan bayar tidak lagi hilang |
| `public/js/prod.js`, `xls.js`, `buy.js` | Satuan wajib; impor melewati harga ≤ HPP; potongan supplier tidak bisa membuat laba Rp0 |
| `public/js/kontrol.js` | Alasan wajib untuk izin kredit; log aksi: area, pengguna, backup, izin harga |
| `public/js/team.js`, `absen.js`, `shift.js`, `gaji.js`, `dash.js`, `kirim.js`, `webcap.js` | Memakai `absState`; toleransi mengikuti pengaturan; alarm diam pada hari libur |
| `public/js/net.js`, `antrean.js` | Jeda 5–120 detik, jadwal percobaan berikutnya, peringatan jam HP, daftar edit ganda |
| `public/js/retur.js`, `pos.js`, `main.js`, `css/store.css` | Foto retur atau alasan; riwayat pembayaran; menu terkunci; satu angka jarak bawah |
| `worker/worker.js` | Izin harga (`pu.ovr`) diperiksa dengan token yang sama seperti izin kredit |
| `uji/jaga-harga.mjs` (baru) | 6 uji izin harga, hanya server lokal |

**Database:** tidak ada migrasi. **Tidak diubah:** hitungan gaji dan lembur.

---

# v237: Minta muat barang Kanvas hidup lagi

**Akar masalah.** Semua berkas js berbagi satu ruang nama. Sejak 16 Des 2026 `hub.js` (panel JKonv) punya fungsi `kvLoad()` yang menimpa `kvLoad()` milik `kanvas.js`. Tombol "Minta muat barang" dan "Muat barang" admin menjalankan fungsi yang salah, tanpa error. Bukan masalah izin: peran `kanvas` memang sudah boleh.

| File | Isi |
|---|---|
| `public/js/hub.js` | `kvLoad` JKonv menjadi `hkvLoad` |
| `public/js/muat.js` (baru) | Form minta muat terpadu, draft di HP, isi otomatis dari RKS, riwayat + badge, langkah harian, rekap barang, rincian setoran |
| `public/js/kanvas.js` | Memakai muat.js; penolakan wajib beralasan; banner tanggal |
| `public/js/core.js` | `kvr`: tanggal, kendaraan, gudang, tanda sudah dimuat. `kvl`: disetujui dua admin hanya memindah stok sekali |
| `public/js/salesto.js`, `net.js`, `css/store.css` | Tautan RKS ke form yang sama, banner tanggal RKS, badge segar setelah sinkron |
| `worker/kanvas.js` (baru), `worker/worker.js` | Pemeriksaan 401/403/404/409/422, `POST /api/kanvas/muat/cek`, `GET /api/kanvas/muat`, notifikasi HP |
| `scripts/cek-nama.mjs` (baru) | Menolak rilis bila ada nama fungsi bentrok |
| `uji/muat-kanvas.mjs` (baru) | 30 uji izin dan alur, hanya untuk server lokal |
| `.github/workflows/jpos-apk.yml` (baru) | Uji + build APK release, dipicu manual |

**Status:** draft (di HP) → pending_approval → approved (stok pindah gudang ke mobil) → loaded, atau rejected / cancelled.

**Database:** tidak ada migrasi. Semua memakai tabel `ev` di D1 `jpos`. D1 `salescanvasto` milik aplikasi lain dan tidak disentuh.

---

# v236: fitur Sales TO untuk peran Sales dan Kanvas

Layar yang sama (RKS harian, peta rute, potensi, terlewat, No Order, Hit Rate, saran produk, draft order), transaksinya berbeda:

| Peran | Transaksi | Stok yang berkurang |
|---|---|---|
| Sales TO | Taking Order, diproses admin | belum berubah saat order |
| Sales | nota | gudang, tanpa barang di mobil kanvas |
| Kanvas | nota | mobil kanvas itu sendiri |

| File | Isi |
|---|---|
| `public/js/salesto.js` | `isFS/isRK/FW`, `fqOwn` (penanggung jawab rute), `fsTop/fsMid/fsTiles/fsSeg`; potensi menjelaskan stok kosong |
| `public/js/dash.js`, `outlet.js`, `ana.js` | Bagian baru disisipkan ke Beranda, tab "Rute saya" di Outlet, tab "Potensi rute" di Analisa. Isi lama tetap |
| `public/js/pos.js`, `core.js` | `posAv`: batas jual per peran. Sales tidak bisa menjual barang yang ada di mobil kanvas |
| `public/js/mesin.js`, `area.js`, `main.js` | Mesin jadwal ikut menghitung outlet Sales dan Kanvas; menu admin tampil di toko tanpa Sales TO dengan nama "Jadwal rute" |
| `worker/tofreq.js` | Server menerima Sales dan Kanvas sebagai penanggung jawab |

Outlet yang dipegang Sales TO tetap memakai jadwal Sales TO, juga saat dilihat Kanvas.

---

# v235: RKS harian di Beranda Sales TO

| File | Isi |
|---|---|
| `public/js/salesto.js` | `rkBuild/rkDay/rkRow/rkDraw`: pilihan hari, jumlah outlet, potensi omzet per outlet dan total, peta rute bernomor, daftar outlet lengkap. Menggantikan kartu "RKS hari ini" yang hanya 6 baris |
| `public/js/rks.js` | `rksSlots`: jadwal minggu ke-4 yang dibuat setelah hari rute pertamanya lewat memakai hari rute kedua (tgl 29-31), jadi "Hari Ini" tidak kosong sampai bulan depan |
| `public/js/dash.js` | Memanggil `rkDraw()` setelah Beranda Sales TO tampil |
| `public/css/store.css` | Gaya `.rkc .rkhd .rkhr .rkn .rkd .rkp` |

Worker dan database tidak berubah. Peran lain tidak berubah.

---

# v234: cetak, scan, GPS, dan notifikasi tanpa APK

## File
| File | Isi |
|---|---|
| `public/js/capabilities.js` (baru) | `CAP` = kemampuan browser, `capGate(k, html)` = sembunyikan pilihan yang tidak didukung, lokasi terakhir, geser tab |
| `public/js/cetak.js` (baru) | Jalur Serial/Bluetooth klasik, USB, PC kasir (LAN), relay, stasiun cetak, layar Printer & antrean |
| `public/js/idbq.js` (baru) | Salinan antrean di IndexedDB: `pending / synced / conflict`, pemulihan, Background Sync |
| `public/bridge/jpos-bridge.mjs` (baru) | Program cetak PC kasir, Node.js 18+, tanpa paket tambahan |
| `worker/cetak.js` (baru) | `print_jobs`, `print_devices`, `receipt_links`, API, halaman `/struk/:tok`, cron |
| `worker/push.js`, `worker/worker.js`, `public/sw.js` | Notifikasi selain absen, sambungan rute, `sync` |
| `print.js`, `barcode.js`, `native.js`, `team.js`, `webcap.js`, `main.js`, `ha-vault.js`, `ha-tenant.js`, `worker/agent.js` | Tempelan kecil. Jalur lama (RawBT, BLE, driver, A4/A5, PDF, teks) tidak diubah |

## Tabel D1 (dibuat otomatis, tidak ada tabel lama yang diubah)
- `print_jobs(store_id,id,title,sale,kind,paper,copies,body,dev,status,maker,created,lease,claim,printer,tries,done,err,alerted)`; `status` hanya `queued / printed / failed`
- `print_devices(store_id,id,name,kind,key_hash,info,seen,maker,created)`; `kind` = `bridge / station`
- `receipt_links(tok,store_id,title,paper,body,created,exp)`; `push_msg(id,ep,title,body,tag,t)`

## API
| Rute | Siapa | Isi |
|---|---|---|
| `POST /api/print/jobs` | pengguna toko | `{id,title,sale,paper,copies,dev?,lines|raw}` → `{status,on}`. `id` sama = diabaikan |
| `GET /api/print`, `GET /api/print/jobs/:id` | pengguna toko | daftar job dan stasiun / status satu job |
| `POST /api/print/jobs/:id/retry`, `/cancel` | pengguna toko | |
| `POST /api/print/claim`, `/done`, `/off` | tab stasiun | `wait:1-20` menunggu, `wait:0` mengambil satu job |
| `POST /api/print/devices`, `DELETE …/:id` | pemilik, admin | kunci `pd_…` tampil sekali, server menyimpan SHA-256 |
| `POST /api/print/agent/claim`, `/done` | bridge (`Bearer pd_…`) | sama dengan stasiun, hanya untuk tokonya |
| `POST /api/print/link` → `GET /struk/:tok` | pengguna toko → siapa pun yang punya tautan | struk 58/80 mm, mati setelah 30 hari |
| `POST http://127.0.0.1:9123/print` | J-POS di PC itu | `{id,raw}` base64 ESC/POS, `Bearer pd_…`, hanya dari alamat J-POS |

## Aturan
- Job yang sudah diambil tetapi tidak ada kabar 90 detik menjadi `failed` "cek kertas", tidak dicetak ulang sendiri. Yang aman diulang hanya kegagalan sebelum ada data terkirim (`clean`).
- Job menunggu lebih dari 5 menit: notifikasi browser ke pembuat dan pemilik, serta WA / email / Telegram yang sudah diatur di laporan otomatis. Lebih dari 12 jam: kedaluwarsa.
- Bridge memakai HTTP, bukan WebSocket.

## Batas yang tidak bisa dilewati
- iPhone tidak memberi browser akses Bluetooth / USB: pakai stasiun cetak atau AirPrint.
- USB langsung di Windows biasanya ditolak karena drivernya sudah memegang printer: pakai driver atau bridge.
- PC lain lewat LAN butuh Chrome 142+; Background Sync hanya Chrome / Edge.
- Browser tidak bisa melacak GPS saat layar tertutup. Peran lapangan di browser mati secara bawaan (`set.webField`).

## Mundur
`npx wrangler rollback 7243096f-1259-4a3c-826b-3a4f51bca072` (v233). Tabel baru boleh dibiarkan.

Alamat Head Admin tiap aplikasi: JCOFFE `/admin`, JParc `/admin`, JKam `/?app=headadmin`, JVC `/#/login`, JTRADING `/#/admin`, Jpres `/`.

## Peluang order mengikuti stok
- Bawaan pemilik / admin: gudang + kanvas (dirinci "gudang x, kanvas y"). Sales dan Sales TO: gudang tanpa barang di mobil kanvas. Kanvas: mobilnya sendiri.
- Potensi hanya menghitung jumlah yang bisa dipenuhi; peluang dikalikan bagian SKU yang masih ada; semua kosong = 3% dan Rp0. Stok dibagi berurutan sepanjang rute. Kelas A/B/C tetap dari nilai belanja.
- Sales TO: tab Saran order, pintasan Riwayat TO, Stok, Target, Peta kios, serta pengaturan printer dan scanner.
