# J-POS v232: Rilis APK, JKS Fleksibel, Mesin F1–F4, Bagi Area, Sales TO

**v232:** saat JKS Fleksibel atau Statik aktif, Sales TO tidak lagi melihat F1–F4 dan W1–W4. Halaman Outlet, Beranda, Analisa, dan peta menampilkan tanggal **Kunjungan berikutnya**. Admin tetap melihat F1–F4 di Mesin F. Di mode Manual, F1–F4 tampil seperti sebelumnya. File: `salesto.js`, `mesin.js`.

## A. Rilis APK dan halaman produk (baru di v231)

Head Admin › Pengaturan › **Aplikasi & URL**. Kode: `jpos/worker/rilis.js`, `jpos/public/js/ha-rilis.js`.

**Dua jalur terpisah:** APK (`/dl/<slug>/latest`) dan web (`register_url`, `login_url`). Server menolak link daftar/masuk yang dimasukkan sebagai APK, dan sebaliknya. Produk tanpa rilis aktif memakai sumber APK lamanya.

```sql
CREATE TABLE IF NOT EXISTS app_products(slug TEXT PRIMARY KEY,name TEXT NOT NULL,parent TEXT NOT NULL DEFAULT '',download_page_slug TEXT NOT NULL UNIQUE,register_url TEXT NOT NULL DEFAULT '',login_url TEXT NOT NULL DEFAULT '',active_release_id INTEGER,downloads INTEGER NOT NULL DEFAULT 0,is_active INTEGER NOT NULL DEFAULT 1,sort INTEGER NOT NULL DEFAULT 0,updated INTEGER);
CREATE TABLE IF NOT EXISTS app_releases(id INTEGER PRIMARY KEY AUTOINCREMENT,product_slug TEXT NOT NULL,platform TEXT NOT NULL DEFAULT 'android',version_name TEXT NOT NULL,version_code INTEGER NOT NULL,source_type TEXT NOT NULL CHECK(source_type IN ('upload','external_link','hybrid')),status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('uploading','draft')),r2_key TEXT,upload_id TEXT,mirror_url TEXT,file_size_bytes INTEGER,sha256 TEXT,changelog TEXT,is_published INTEGER NOT NULL DEFAULT 0,published_at INTEGER,created_by TEXT,created_at INTEGER NOT NULL,download_count INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS apr_ver ON app_releases(product_slug,platform,version_code);
CREATE UNIQUE INDEX IF NOT EXISTS apr_live ON app_releases(product_slug,platform) WHERE is_published=1;
CREATE INDEX IF NOT EXISTS apr_hist ON app_releases(product_slug,published_at);
```

Tabel `products` tidak ada sebelumnya, jadi `app_products` yang menyimpan `download_page_slug`, `register_url`, `login_url`, dan `active_release_id`. Kolom tambahan di `app_releases`: `status`, `upload_id`, `download_count`.

| API | Kegunaan |
|---|---|
| `GET /api/admin/releases` | daftar aplikasi dan rilis |
| `PUT /api/admin/releases/product` | link daftar/masuk, alamat halaman, tampil atau tidak |
| `POST /api/admin/releases/init-upload` lalu `PUT /:id/part?n=` lalu `POST /:id/complete` | unggah per 5 MB ke R2, tiap potongan dicoba ulang bila putus |
| `POST /api/admin/releases` | rilis berisi link mirror saja |
| `POST /:id/publish` `/:id/rollback` `/:id/unpublish` | bagikan, mundur, kembali ke sumber lama |
| `PATCH` dan `DELETE /:id` | ubah catatan/mirror, hapus |
| `PUT /api/admin/releases/keep` | simpan 1 versi lama (bawaan: mati) |
| `GET /api/public/products/:slug/latest-release` | info versi terbaru |
| `GET /dl/:slug/latest`, `/apps/:slug`, `/download/:slug`, `/sitemap.xml` | publik |

- **APK lama:** begitu versi baru dibagikan, file lama dihapus dari R2 dan riwayatnya tetap ada. Untuk J-POS, APK lama yang tersimpan di database D1 ikut dibersihkan. Rollback ke file yang sudah dihapus tidak bisa; nyalakan "Simpan 1 versi lama" bila perlu.
- **SHA-256** dihitung di perangkat admin saat mengunggah. Server memeriksa ukuran, kelengkapan, dan awalan file.
- **Android menolak** pembaruan APK yang ditandatangani kunci berbeda atau berkode versi lebih rendah. Server tidak bisa memeriksa kuncinya.
- **noindex** dipasang untuk halaman masuk/daftar J-POS dan J-DATA. Halaman aplikasi lain berada di server masing-masing, jadi tautannya diberi `nofollow` saja.

**Checklist binding (`wrangler.toml`):** D1 `DB`, R2 `APK` → bucket `hometech-apk`, `ASSETS`, `AI`, `ADMIN_USER`, `ADMIN_PASS_HASH`.

## B. JKS Fleksibel / Statik dan rute (baru di v231)

| Pilihan | Yang terjadi |
|---|---|
| Fleksibel (bawaan) | semua jadwal dihitung ulang saat jumlah outlet, penanggung jawab, target, kalender, atau bulan berubah |
| Statik | jadwal tetap, hanya outlet tanpa jadwal yang diisi |
| Manual | berubah hanya saat admin menekan Terapkan RKS |

Outlet yang diubah sendiri lewat **Ubah frekuensi** dikunci dan tidak pernah diganti mesin. Hari kunjungan dibagi menurut arah outlet dari pusat wilayah (sweep), lalu Sales TO mendapat urutan rute terpendek (tetangga terdekat + 2-opt).

## C. Mesin F1–F4 untuk Sales TO (v230)

### File yang berubah

| File | Isi |
|---|---|
| `jpos/public/js/freq.js` (baru) | algoritma murni, dipakai server **dan** HP |
| `jpos/public/js/mesin.js` (baru) | pengumpul data outlet, tampilan, aturan, kunci, pembaruan otomatis |
| `jpos/worker/tofreq.js` (baru) | tabel D1 dan empat API |
| `jpos/worker/worker.js` | mendaftarkan tabel dan rute |
| `jpos/public/js/salesto.js` | tab Mesin F, lencana alasan, pilihan kunci di tab RKS |
| `jpos/public/js/rks.js` | kunjungan yang jatuh di hari libur digeser |
| `jpos/public/js/outlet.js` | peta Sales TO mengikuti saringan F1–F4 |
| `net.js`, `index.html`, `sw.js`, `store.css` | menyusulkan data ke HP versi lama, memuat file baru, gaya |

### 1. Skema D1

Dibuat otomatis saat server pertama kali dipanggil. Tidak ada tabel lama yang diubah.

**J-POS tidak punya tabel `outlets`.** Outlet disimpan sebagai catatan kejadian di tabel `ev`. Karena itu kolom pendukungnya menjadi field outlet yang ditulis lewat kejadian `rks`: `rks_freq`, `rks_weeks`, `rks_day`, `rks_since` (sudah ada), `frq_lock` (1 = dikunci supervisor), dan `frq` (`r` rekomendasi, `b` hasil sebelum penyesuaian kapasitas, `s` skor, `c` keyakinan, `k` kode alasan, `o` sales saat dihitung). Tabel `rks_schedules` dan baris `scope='outlet'` di `to_frequency_rules` adalah salinan untuk laporan SQL; perubahan RKS manual dari aplikasi baru masuk ke sana saat jadwal diterapkan lagi.

```sql
CREATE TABLE IF NOT EXISTS to_frequency_runs(
  store_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  period TEXT NOT NULL,
  base_seq INTEGER NOT NULL,
  summary TEXT NOT NULL,
  created_by TEXT,
  created INTEGER NOT NULL,
  applied INTEGER,
  applied_by TEXT,
  PRIMARY KEY(store_id,run_id));
CREATE INDEX IF NOT EXISTS tfr_new ON to_frequency_runs(store_id,created);
CREATE TABLE IF NOT EXISTS outlet_frequency_analysis(
  store_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  outlet_id TEXT NOT NULL,
  sales_to_id TEXT NOT NULL,
  recommended_freq TEXT NOT NULL CHECK(recommended_freq IN ('F1','F2','F3','F4')),
  base_freq TEXT NOT NULL,
  prev_freq TEXT,
  score INTEGER NOT NULL,
  confidence_score INTEGER NOT NULL,
  reason_code TEXT NOT NULL,
  parts TEXT,
  rks_weeks TEXT NOT NULL,
  rks_day INTEGER NOT NULL CHECK(rks_day BETWEEN 1 AND 6),
  locked INTEGER NOT NULL DEFAULT 0,
  changed INTEGER NOT NULL DEFAULT 0,
  missing INTEGER NOT NULL DEFAULT 0,
  note INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(store_id,run_id,outlet_id));
CREATE INDEX IF NOT EXISTS ofa_sales ON outlet_frequency_analysis(store_id,run_id,sales_to_id,recommended_freq);
CREATE TABLE IF NOT EXISTS to_frequency_rules(
  store_id TEXT NOT NULL,
  scope TEXT NOT NULL CHECK(scope IN ('store','outlet')),
  ref TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL CHECK(mode IN ('AUTO_SMART','HYBRID_CAP','MANUAL_LOCK')),
  cfg TEXT,
  updated_by TEXT,
  updated INTEGER,
  PRIMARY KEY(store_id,scope,ref));
CREATE TABLE IF NOT EXISTS rks_schedules(
  store_id TEXT NOT NULL,
  outlet_id TEXT NOT NULL,
  sales_to_id TEXT NOT NULL,
  rks_freq TEXT NOT NULL,
  rks_weeks TEXT NOT NULL,
  rks_day INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'engine',
  run_id TEXT,
  updated INTEGER NOT NULL,
  PRIMARY KEY(store_id,outlet_id));
CREATE INDEX IF NOT EXISTS rkss_day ON rks_schedules(store_id,sales_to_id,rks_day);
```

### 2. Algoritma

`fqRun({ period, cal, cfg, outlets })` di `freq.js`:

1. **Kapasitas** = hari kerja efektif × target kunjungan per hari. RKS memakai 4 minggu, jadi yang dihitung tanggal 1–28, dikurangi hari libur dan hari non-kerja di Kalender kerja.
2. **Skor 0–100**: nilai order 40, irama order 30, order terakhir 10, ragam produk 10, piutang lewat tempo 10.
3. **Frekuensi dasar**: skor 68 ke atas F4, 48 F3, 26 F2, sisanya F1. Ambang bergeser −8 sampai +12 mengikuti rasio jumlah outlet sales terhadap median tim. Bila hanya ada satu Sales TO, pembandingnya kapasitas ÷ 2,5.
4. **Batas**: frekuensi tidak lebih dari satu tingkat di atas irama order aslinya. Piutang lewat tempo mencapai batas (bawaan 14 hari) minimal F3; di bawah batas minimal F2.
5. **Kapasitas penuh**: F4→F3, lalu F3→F2, lalu F2→F1, dari skor terendah. Outlet terkunci tidak disentuh; outlet penagihan diturunkan paling akhir. **Kapasitas longgar** (di bawah 50%): outlet aktif dinaikkan sampai 50%.
6. **Sebaran**: merata ke 6 hari × 4 minggu, outlet sekecamatan diusahakan di hari yang sama, jadwal lama dipertahankan bila frekuensinya tetap.

Contoh hasil menjalankan `freq.js` dengan **data buatan** (Januari 2027, 1 Januari libur, 23 hari × 25 = kapasitas 575):

| Outlet | Kebutuhan awal | Setelah disesuaikan | Terpakai | F1 / F2 / F3 / F4 | Kunjungan per hari |
|---|---|---|---|---|---|
| 30 | 67 | 85 (dinaikkan) | 15% | 7 / 3 / 8 / 12 | 3–4 |
| 80 | 201 | 246 (dinaikkan) | 43% | 12 / 8 / 22 / 38 | 9–12 |
| 150 | 376 | 376 | 65% | 17 / 65 / 43 / 25 | 14–17 |
| 250 | 585 | 575 (diturunkan) | 100% | 43 / 110 / 76 / 21 | 21–25 |

Hitungan untuk 250 outlet: 43×1 + 110×2 + 76×3 + 21×4 = 575.

### 3. API

Semua butuh login admin atau pemilik; peran lain mendapat 403.

| API | Kiriman | Balasan |
|---|---|---|
| `POST /api/jpos/to-freq/analyze` | `{period:"2027-01", cal:{wd,off}, ec, outlets:[…]}` | `run_id`, ringkasan per sales, jumlah `unassigned` dan `no_rks` |
| `GET /api/jpos/to-freq/preview` | `?run_id=&sales=&freq=&offset=` | hasil per outlet, 500 per halaman |
| `POST /api/jpos/to-freq/apply-rks` | `{run_id, only:"all"|"missing"}` | `{ok, changed}`, atau `already:1` bila sudah pernah |
| `PATCH /api/jpos/to-freq/override` | kunci: `{outlet_id, mode:"MANUAL_LOCK", freq, weeks, day}`; lepas: `{outlet_id, mode:"AUTO_SMART"}`; aturan toko: `{scope:"store", cfg}` | keadaan terbaru |

`ec` adalah nomor sinkron terakhir di HP. Bila ada perubahan outlet yang lebih baru, server menjawab 409 dan aplikasi mengulang setelah sinkron. Ciri outlet (jumlah order, nilai, piutang) dihitung di HP admin; server menghitung ulang frekuensinya, bukan ciri tersebut.

### 4. Tampilan

- **Menu › Antrean TO › Mesin F** (admin, pemilik): peringatan outlet tanpa penanggung jawab dan tanpa RKS, kartu beban per sales, tombol Terapkan RKS, Aturan Sales TO, daftar rekomendasi dengan alasan. Ketuk outlet untuk rincian skor; tombol gembok untuk mengunci.
- **Outlet** (Sales TO): lencana F dan alasannya di tiap kartu. Hitungan F1–F4, urutan jadwal, dan peta memakai jadwal yang sama.

| Kode | Arti |
|---|---|
| `HIGH_VALUE` `ROUTINE` `MID_VALUE` `LOW_VALUE` | dari skor |
| `NEW_OUTLET` `NO_ORDER_YET` `WIN_BACK` | baru, belum pernah order, berhenti order |
| `AR_COLLECT` | piutang lewat tempo |
| `CAP_DOWN` `CAP_UP` | disesuaikan kapasitas |
| `RULE_LIMIT` `MANUAL_LOCK` | aturan supervisor |

### 5. Kasus khusus

| Kasus | Yang terjadi |
|---|---|
| Outlet baru, 0 transaksi | F2 sampai umur 45 hari (atau 4 kunjungan), keyakinan paling tinggi 45%. Sesudahnya F1 |
| Pindah sales | dijadwalkan ulang untuk sales barunya; outlet lain tidak bergeser |
| Sales TO dihapus / ganti peran | outletnya masuk hitungan "belum punya penanggung jawab" |
| Libur nasional | tidak dihitung kapasitas; kunjungan digeser ke hari kerja terdekat di minggu yang sama. **Tanggal libur harus diisi di Kalender kerja** |
| Terapkan ditekan dua kali | tidak menggandakan jadwal; data sama = 0 perubahan |
| Semua sudah F1 tapi tetap kelebihan | tampil "Kelebihan N"; mesin tidak membuang outlet |
| Offline | pratinjau tetap jalan; menerapkan dan mengunci butuh internet |

Mesin tidak mengubah jadwal apa pun sampai admin menekan **Terapkan RKS** pertama kali. Sesudah itu HP admin memperbarui outlet baru dan pindahan secara otomatis, dan semua outlet tiap ganti bulan, selama aplikasinya terbuka dan online. Bisa dimatikan di Aturan Sales TO.


## 0. Bagi Area (baru di v229)

Menu **Bagi Area** (pemilik & admin): outlet dikelompokkan provinsi › kabupaten/kota › kecamatan. Centang satu kabupaten atau kecamatan, pilih orang, lalu tugaskan sekaligus. Bisa untuk Sales, Sales TO, dan Kanvas, dan pembagian terakhir bisa dibatalkan dalam 24 jam.

| Field outlet | Isi |
|---|---|
| `wil` | kode Kemendagri, misalnya `75.01.01` |
| `prov`, `kab`, `kec`, `desa` | nama wilayah |
| `wsrc` | `gps`, `alamat`, atau `manual` |

- **Punya titik GPS:** diisi otomatis. Bila alamat jelas menyebut kecamatan sebelah yang berjarak sekitar 1 km, alamat yang dipakai.
- **Tanpa GPS:** tombol "Kenali dari alamat". Hasilnya diperiksa dulu sebelum disimpan. Nama yang ada di beberapa kecamatan harus dipilih sendiri.
- **Manual:** centang outlet, lalu "Ubah area". Pilihan manual tidak pernah ditimpa otomatis.
- Data batas wilayah: `cahyadsn/wilayah_boundaries` (Kepmendagri 300.2.2-2430 Tahun 2025, lisensi MIT) di `jpos/public/wil/`, satu file per provinsi, diunduh hanya saat dipakai.
- Kejadian baru `wil` di tabel `ev`. Tidak ada tabel baru.

## 1. Sales TO

### Hak akses

| | sales | sales_to | kanvas | admin / owner |
|---|---|---|---|---|
| Hasil order | langsung nota | Taking Order (TO) | langsung nota, stok mobil | nota, dan memproses TO |
| Stok & piutang berubah | saat order | saat admin memproses | saat order | saat order |
| Tandai cetak | tidak | tidak | tidak | ya |
| Atur RKS & penugasan | tidak | hanya outlet yang baru ia tambah | tidak | ya |
| Batalkan TO | tidak | miliknya, selama belum dicetak | tidak | ya, selama belum jadi nota |

Aturan ini diperiksa di aplikasi dan di server. Fitur `sales_to` sama dengan `sales`, ditambah halaman **Riwayat TO**. Admin dan owner mendapat halaman **Antrean TO**.

### Field

| Tempat | Field | Isi |
|---|---|---|
| Outlet | `sales_to_id` | nama Sales TO. Kosong berarti memakai `sl` lama bila orang itu sudah menjadi Sales TO |
| Outlet | `rks_freq`, `rks_weeks`, `rks_day`, `rks_since` | `F1`–`F4`, `[1..4]`, 1 Senin – 6 Sabtu, mulai berlaku |
| Dihitung | `last_visit_at`, `overdue_flag` | selalu dari catatan kunjungan, tidak disimpan |
| TO | `status_cetak_admin` | `belum_dicetak`, `sudah_dicetak` |
| TO | `status_order` lewat `toStat(t)` | `to_tersimpan`, `diproses_dropping`, `terkirim`, `batal` |

Kejadian baru di tabel `ev`: `to` (order), `top` (status cetak), `tox` (batal), `nor` (No Order), `rks` (jadwal dan penugasan).

### Rumus (`js/rks.js`)

| Fungsi | Hasil |
|---|---|
| `rksWeek(t)` | W1 1–7, W2 8–14, W3 15–21, W4 22–akhir bulan |
| `rksState(c, kunjungan, now)` | `scheduled_today`, `completed`, `overdue`, `no_order_valid`, ditambah `upcoming` dan `unset` |
| `rksMetric(kunjungan)` | kunjungan valid, EC, Hit Rate = EC ÷ kunjungan valid. Satu outlet dihitung sekali per hari |
| `rksPotential(c, order, now)` | rata-rata maksimal 6 order terakhir × (hari sejak order ÷ siklus), dibatasi 25%–125% |

- Bila hari rute muncul dua kali di W4 (misalnya 22 dan 29), yang kedua hanya jadi jadwal bila minggu itu belum dikunjungi.
- Jadwal sebelum `rks_since` tidak dianggap terlewat.
- TO batal tidak dihitung EC. Kunjungannya tetap dihitung bila ada check-in.
- Target rupiah dan insentif di menu Target dihitung setelah TO menjadi nota. Jumlah transaksi (EC) dan outlet aktif sudah dihitung sejak TO dibuat.

### Alur

1. Sales TO check-in, lalu menyimpan TO atau No Order.
2. Admin membuka **Antrean TO**, lalu **Cetak**. Hanya status cetak yang berubah.
3. Admin menekan **Proses**. TO menjadi nota atas nama salesnya dengan harga saat order. Stok, piutang, dan pengantaran mulai berjalan.
4. Nomor nota selalu `sale-` + nomor TO, jadi dua admin yang memproses bersamaan tetap menghasilkan satu nota.

### Layar (`js/salesto.js`)

| Tab | Fungsi |
|---|---|
| Beranda | `dashTO` |
| Outlet | `toOutlet`, `toCard`, `toNor` |
| Analisa | `toAna`, `toGap`, `toPut` |
| Buat TO | `toBayar`, `mkTO`, `toDiscH`, `toShare` |
| Riwayat TO | `VW.toh` |
| Antrean TO | `VW.toq`, `toPrint`, `toProses`, `rkView` |

## 2. Saat dibuka dari browser

Di aplikasi: **Pengaturan › Fitur di perangkat ini › Cek**. Statusnya dibaca langsung dari perangkat.

### a. Jalan penuh

Profil dan pajak toko, server, log aksi sensitif, tema dan huruf, model beranda, QRIS dan rekening, laporan WA/email/Telegram (dikirim server), mitra distributor, Analisa, kasir, produk, laporan, scanner USB/Bluetooth mode keyboard.

### b. Butuh izin, https, atau dipasang

| Fitur | Syarat |
|---|---|
| Scan kamera | izin kamera |
| Lokasi absensi | izin lokasi, halaman harus terbuka |
| Buka tanpa sinyal | pernah dibuka sekali saat online |
| Antrean offline tahan lama | dipasang ke layar utama. Safari bisa menghapus data situs yang 7 hari tidak dibuka |
| Notifikasi | izin notifikasi. iPhone: iOS 16.4+ dan harus dipasang dulu |

### c. Butuh jalan cadangan

| Fitur | Jalan cadangan | Yang tetap tidak bisa |
|---|---|---|
| Struk 58/80 mm | Android: RawBT atau Bluetooth BLE di Chrome. Laptop: driver printer dan dialog cetak | iPhone: tidak ada Bluetooth dari browser, hanya AirPrint, PDF, teks |
| Faktur A4/A5 | dialog cetak atau PDF | browser di dalam aplikasi lain: PDF saja |
| Alarm absen | bunyi saat terbuka, Web Push saat tertutup | menembus mode senyap, tepat di menitnya (bisa terlambat 5 menit) |
| Sidik jari / wajah | passkey perangkat, PIN tersimpan terenkripsi | perangkat tanpa dukungan PRF tetap memakai PIN |
| Sales, Sales TO, Kanvas, Dropping | aplikasi Android | sengaja dikunci, karena wajib GPS latar belakang |

### Yang diperbaiki

- Pustaka ZXing tidak pernah dimuat, jadi scan kamera gagal di Safari, Firefox, dan Chrome laptop.
- Aplikasi yang dipasang dari browser membuka halaman promo. Sekarang langsung ke J-POS.
- Cache dulu ikut menyimpan halaman promo dan alamat yang berisi teks bagikan. Sekarang hanya berkas aplikasi, sama untuk semua peran. Data toko dan `/api/` tidak pernah masuk cache.
- Pilihan "Buka di Chrome/Safari", PDF, atau teks muncul saat cetak tidak didukung.

### Server

- Masuk memakai token di header, bukan cookie, jadi situs lain tidak bisa menumpang sesi. Untuk membatasi asal, isi variabel `ORIGIN` (dipisah koma) dan sertakan `https://localhost` untuk aplikasi Android.
- Kunci Web Push dibuat sendiri oleh server saat pertama dipakai. Tidak ada yang perlu diisi.
- Jadwal baru `*/5 * * * *` di `wrangler.toml` untuk pengingat absen.

## 3. Checklist uji

Kolom "Sudah" = lulus di Chrome pada komputer uji. Sisanya perlu perangkat asli.

| Uji | Langkah | Sudah | Chrome Android | Safari iPhone | Laptop |
|---|---|---|---|---|---|
| Masuk & kasir | buka `/index.html?m=login`, simpan nota | ya | [ ] | [ ] | [ ] |
| Offline | mode pesawat, buka ulang, simpan nota, sambungkan | ya | [ ] | [ ] | [ ] |
| Scan kamera | Kasir › ikon scan, barcode tegak lalu miring | ya, kamera tiruan | [ ] | [ ] | [ ] |
| Scanner USB/BT | Pengaturan › Scanner › Tes scan | ya, ketikan tiruan | [ ] | [ ] | [ ] |
| Struk 58 mm | Pengaturan › Printer › Cetak tes | belum | [ ] RawBT | tidak bisa | [ ] |
| Faktur A5 | Riwayat › Cetak › A5 | dialog saja | [ ] | [ ] | [ ] |
| Alarm terbuka | jam alarm 2 menit lagi | belum | [ ] | [ ] | [ ] |
| Alarm tertutup | Cek › Aktifkan, tutup tab | server saja | [ ] | [ ] dipasang | [ ] |
| Passkey | Pengaturan › Aktifkan login sidik jari | ya, sensor tiruan | [ ] | [ ] | [ ] |
| Dari Instagram/TikTok | buka tautan di aplikasinya | ya, penyamaran | [ ] | [ ] | - |
| Sales TO | check-in, TO, cetak, proses, terkirim | ya, 3 perangkat | [ ] APK | - | [ ] admin |

## 4. Memasang

1. Ekstrak ZIP di laptop, buka PowerShell di folder itu.
2. `.\jpos-lokal.ps1 cek`, lalu `.\jpos-lokal.ps1 deploy`.
3. Di HP: buka J-POS, ketuk **Perbarui sekarang**. APK tidak perlu dibuat ulang.
4. Pastikan HP sales sudah v228 **sebelum** perannya diubah ke Sales TO. Versi lama belum mengenal peran ini.
5. Menu **Pengguna**: tambah Sales TO, atau **Pindahkan Sales lama**. Lalu **Antrean TO › RKS outlet** untuk membagi outlet.

Mundur: `mundur` untuk server, `mundur-hp` untuk aplikasi di HP.
