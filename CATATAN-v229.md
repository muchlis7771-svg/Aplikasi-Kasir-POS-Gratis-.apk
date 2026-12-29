# J-POS v229: Bagi Area, Sales TO, dan mode web/PWA

Tidak ada kolom tabel lama yang diubah. Ada satu tabel baru, `push_sub`, untuk pengingat absen di browser. Tabel itu dibuat otomatis.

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
