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

## Cek setelah live

1. Dashboard: omzet, laba kotor, bulan ini, hadir, Kas + Bank, laba bulan ini, piutang, stok, 8 pintasan, "Perlu perhatian", menu bawah.
2. Kasir: jual tunai 1 barang, cetak struk.
3. Piutang: dengan akun karyawan, buat order kredit melewati limit. Harus muncul permintaan PIN pemilik.
4. Offline: matikan internet, jual tunai, nyalakan lagi. Antrean harus kembali kosong.
5. PO: terima sebagian, cek stok, HPP, dan utang supplier.
6. Retur ke supplier: stok berkurang dan utang terpotong.
7. Edit satu nota percobaan dari akun pemilik, lalu buka di HP lain. Totalnya harus sama.
8. Pengaturan: buka log aksi sensitif, unduh backup.
