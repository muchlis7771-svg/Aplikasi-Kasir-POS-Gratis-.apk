# J-POS v227: dampak, risiko, dan cara mengecek

Tabel D1 tidak berubah. Tidak ada kolom baru dan tidak ada data yang dihapus. v226 (dashboard terang) ikut terkirim bersama v227.

## Dampak dan risiko per bagian

| Bagian | Yang berubah | File | Risiko |
|---|---|---|---|
| Tombol chat, jarak bawah | Chat pindah ke bar atas, isi halaman diberi ruang di atas menu bawah | team.js, main.js, store.css | Rendah. Karyawan perlu tahu letak barunya |
| QRIS & rekening | Di HP tiap rekening jadi satu kartu berlabel | pay.js, store.css | Rendah. Data tersimpan sama |
| Arti diskon grosir | Tombol "Arti 20+ −10%" di Kasir dan Produk | pos.js, prod.js, kontrol.js | Rendah |
| Alamat server | Disamarkan. Semua peran bisa uji koneksi, hanya pemilik bisa membuka alamat | team.js | Rendah |
| Masa aktif | Badge kecil, banner penuh hanya mulai H-3 atau sudah habis | main.js | Rendah |
| Limit kredit & tempo | Lewat limit butuh PIN pemilik. Tunggakan memperingatkan, dan mengunci bila "Blokir kredit" dinyalakan | core.js, pos.js, kontrol.js, worker.js | Sedang. Karyawan tidak bisa lagi melewati limit sendiri |
| Kas + Bank | Kartu membuka Buku Kas. Bila minus tampil penyebab dan saringan ke Jurnal | dash.js, kas.js, report.js, kontrol.js | Rendah. Hanya membaca data |
| Log aksi sensitif | Harga, diskon, limit, koreksi nota, reset, rekening, override | core.js, kontrol.js, guard.js | Rendah. Aksi lama di HP lama tidak muncul |
| Retur ke supplier | Tab "Ke supplier" dan tombol di detail PO | core.js, retur.js, buy.js, kontrol.js | Sedang. Mengubah stok, utang, dan jurnal |
| Terima PO sebagian | Diskon, ongkir, PPN dibagi menurut nilai barang yang datang | buy.js | Sedang. HPP penerimaan sebagian berbeda dari cara lama |
| Backup JSON | Ada versi, checksum, dan sandi opsional. File lama tetap bisa dipulihkan | kontrol.js, export.js | Rendah. PIN tidak ikut diekspor |
| Koreksi nota | Edit / hapus nota dan pengajuan kredit sekarang diterima server | worker.js, lapor.js | Sedang. Ini perbaikan kesalahan lama |

## Perubahan server

- `POST /api/ovr/auth`: memeriksa PIN pemilik, menghasilkan izin untuk satu nomor nota. Dibatasi 5 percobaan per 10 menit.
- `POST /api/ev`: menerima jenis catatan `saleEdit`, `saleDelete`, `cred`, `rtb`. Semua masuk tabel `ev` yang sudah ada.
- `GET /api/ev?k=rtb`: dipakai sekali per perangkat untuk menyusul retur supplier.
- Nota yang diedit / dihapus ikut memperbarui kolom `tot` milik nota itu. Isi catatan aslinya tetap.

## Tambahan: antrean, rekonsiliasi, PIN tanpa internet, deploy

| Bagian | Masalah yang ditemukan | Sekarang | File | Risiko |
|---|---|---|---|---|
| Catatan ditolak server | Dibuang dari antrean, hanya muncul pesan 5 detik | Masuk daftar "Ditolak", bisa dikirim ulang atau disimpan ke file | antrean.js, net.js | Rendah |
| Aplikasi mati mendadak | Transaksi 0,4 detik terakhir bisa hilang | Ditulis ke jurnal saat itu juga, dipulihkan saat dibuka | antrean.js, core.js | Rendah |
| Ganti pengguna saat offline | Data kasir A terkirim atas nama B, dan peran B bisa berubah mengikuti A | Setiap data dikirim dengan sesi pembuatnya | antrean.js, core.js, net.js | Sedang. Karyawan yang sesinya tidak ada di HP itu diminta masuk ulang sekali |
| Sinyal lemah | 100 catatan sekaligus, gagal terus diulang | Kiriman mengecil sendiri. Satu catatan bermasalah tidak menahan yang lain | antrean.js | Rendah |
| Dua tab / dua HP bernomor sama | Nota kedua dianggap sudah terkirim | Tab kedua memakai nomor sendiri. Server melaporkan nomor bentrok | antrean.js, worker.js | Rendah |
| Ganti toko di tengah sinkron | Jawaban toko lama bisa masuk ke toko baru | Jawaban dibuang | net.js | Rendah |
| PIN pemilik tanpa internet | Berlaku tanpa batas waktu, dan server menandainya tidak sah | Lihat di bawah | kontrol.js, worker.js | Sedang. Pemilik harus masuk online sekali di HP itu setelah update |
| Skrip deploy | Langsung kirim, mundur ke versi yang ditebak Wrangler | Titik kembali, konfirmasi, pencocokan file | jpos-lokal.ps1, jpos-lokal.sh, lokal.mjs | Rendah |

PIN pemilik tanpa internet:

- Hanya di HP tempat pemilik masuk secara online dalam 7 hari terakhir.
- Paling banyak 5 persetujuan yang belum terkirim. Salah 5 kali dikunci 10 menit, salah 15 kali dikunci sampai online.
- Nota membawa bukti yang terikat ke nomor nota, outlet, dan total. Server mencocokkannya dengan PIN yang berlaku. Kalau tidak cocok, nota tetap masuk tetapi ditandai "TIDAK SAH" di log.
- PIN tidak pernah disimpan atau dikirim lewat antrean. Setiap 3 kali salah dicatat di log pemilik.
- Batasnya: orang yang menguasai HP dan paham teknis masih bisa menebak PIN 4 angka dari data di HP itu. Pakai PIN 6 sampai 8 angka untuk pemilik.

## Rekonsiliasi nota lama

1. Di laptop: `rekon`. Hanya membaca database.
2. Di tiap HP yang pernah mengedit / menghapus nota atau mengajukan kredit: Pengaturan > Cocokkan data dengan server > Periksa. Pemeriksaan tidak mengubah apa pun.
3. Simpan laporan, centang yang benar, lalu kirim. Edit dan hapus hanya bisa dikirim pemilik.

- Edit hanya bisa dikirim bila hitungan ulangnya persis sama. HPP di HP lain memakai HPP saat ini.
- Nota yang sudah punya pembayaran / retur di server ditandai "periksa manual".
- Kalau aplikasi di HP itu sudah dihapus atau datanya dibersihkan, koreksinya tidak bisa ditemukan lagi.

## Notifikasi & gateway WA

Tidak disentuh. Notifikasi dikirim server setelah nota tersimpan, jadi gateway yang mati tidak menahan kasir atau antrean.

## Uji lapangan di HP asli

Pakai toko percobaan, bukan toko pelanggan.

| No | Uji | Harus terjadi |
|---|---|---|
| 1 | Buka J-POS, tunggu pembaruan, buka lagi | Pengaturan menampilkan kartu "Cocokkan data dengan server" |
| 2 | Lihat bar atas di Beranda, Kasir, Pembelian | Tombol chat di atas. "Lihat", nominal, dan Simpan tidak tertutup |
| 3 | Bandingkan Beranda dengan sebelumnya | Kartu ringkasan, 8 pintasan, "Perlu perhatian", menu bawah lengkap |
| 4 | Jual tunai, cetak struk ke printer Bluetooth | Struk keluar utuh, total sama dengan layar |
| 5 | Mode pesawat, jual 3 nota, tutup paksa aplikasi, buka lagi | Ketiga nota masih ada, status "Offline · 3" |
| 6 | Matikan mode pesawat | Status jadi online. Ketiga nota muncul di HP lain, tidak dobel |
| 7 | Mode pesawat, kasir jual, keluar, pemilik masuk, online lagi | Nota tetap atas nama kasir |
| 8 | Karyawan buat order kredit lewat limit, online | Diminta PIN pemilik. PIN salah ditolak, PIN benar lolos |
| 9 | Sama, tanpa internet, setelah pemilik pernah masuk di HP itu | PIN benar lolos. Setelah online, log pemilik menulis "(tanpa internet)" |
| 10 | PO 10 barang, terima 4 | Stok +4, status sebagian, diskon dan ongkir terbagi, utang sesuai |
| 11 | Terima sisa 6 | Status diterima, sisa diskon dan ongkir habis |
| 12 | Absen, QRIS, unduh backup | Berjalan seperti biasa |

## Kalau gagal: langkah mundur

Sebelum mengirim, `deploy` menyimpan ke `..\jpos-backup`: versi server lama, salinan aplikasi lama, dan arsip kode. Kalau salah satu gagal disimpan, deploy tidak jalan.

| Masalah | Perintah | Akibat |
|---|---|---|
| Tampilan, kasir, atau printer bermasalah di HP | `mundur-hp` | Isi aplikasi lama dikirim dengan nomor lebih tinggi (v228). Server tetap v227 |
| Server error / tidak bisa sinkron | `mundur` | Server dan web kembali ke v225. HP v227 tetap jalan |

1. Jangan hapus aplikasi di HP. Biarkan antrean tersimpan.
2. Printer: uji cetak dulu dari HP lain dan nyalakan ulang printer. Kalau hanya v227 yang gagal, pakai `mundur-hp`.
3. Setelah `mundur-hp`: buka J-POS, tunggu "Versi baru J-POS siap", tutup penuh, buka lagi.
4. Setelah `mundur`: edit / hapus nota, pengajuan kredit, dan retur supplier dari HP v227 masuk daftar "Ditolak". Tekan Kirim ulang setelah server v227 lagi. Persetujuan PIN pemilik online juga tidak tersedia.
5. Untuk rilis berikutnya, perbaiki dari paket ini lalu jalankan `ota "catatan"`. Nomornya naik otomatis.

Database tidak ikut mundur di kedua cara.

## Sebelum menyatakan v227 live

- [ ] `status`: versi laptop dan live sama-sama v227
- [ ] `cek-live`: semua file kode sama persis
- [ ] Uji 1 sampai 12 lolos di minimal 1 HP
- [ ] Tidak ada status "ditolak" di HP karyawan
- [ ] `..\jpos-backup\sebelum-deploy.json` ada
- [ ] Kalau ada yang gagal: `mundur-hp` atau `mundur`

## Cek setelah live

1. Dashboard: omzet, laba kotor, bulan ini, hadir, Kas + Bank, laba bulan ini, piutang, stok, 8 pintasan, "Perlu perhatian", menu bawah.
2. Kasir: jual tunai 1 barang, cetak struk.
3. Piutang: dengan akun karyawan, buat order kredit melewati limit. Harus muncul permintaan PIN pemilik.
4. Offline: matikan internet, jual tunai, nyalakan lagi. Antrean harus kembali kosong.
5. PO: terima sebagian, cek stok, HPP, dan utang supplier.
6. Retur ke supplier: stok berkurang dan utang terpotong.
7. Edit satu nota percobaan dari akun pemilik, lalu buka di HP lain. Totalnya harus sama.
8. Pengaturan: buka log aksi sensitif, unduh backup.
