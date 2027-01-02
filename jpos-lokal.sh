#!/usr/bin/env bash
# J-POS: coba, periksa, deploy, dan simpan langsung dari laptop (Linux / WSL / macOS). Tanpa GitHub Actions.
# Pakai:  bash jpos-lokal.sh <perintah>     Lihat daftar:  bash jpos-lokal.sh
set -euo pipefail
cd "$(dirname "$0")"
URL="https://aplikasi-kasir-pos-gratis--apk.muchlis7771.workers.dev"
export WRANGLER_HIDE_BANNER=true
if [ -x node_modules/.bin/wrangler ]; then W="$PWD/node_modules/.bin/wrangler"; elif command -v wrangler >/dev/null && wrangler --version 2>/dev/null | grep -qE "(^| )4\."; then W="wrangler"; else W="npx --yes wrangler@4"; fi
export JPOS_WRANGLER="$W"
bantu() { node jpos/scripts/lokal.mjs "$1"; }
tanya() { [ "${YA:-}" = 1 ] && return; read -r -p "$1 Ketik YA untuk lanjut: " j; [ "$j" = YA ] || { echo "Dibatalkan. Tidak ada yang berubah."; exit 1; }; }
arsip() { mkdir -p "$OUT"; tar --exclude=node_modules --exclude=.wrangler --exclude=apk-lokal/android --exclude=apk-lokal/public -czf "$OUT/kode-$NOW.tar.gz" jpos wrangler.toml jpos-lokal.sh jpos-lokal.ps1 PANDUAN-LOKAL.md CATATAN-v237.md apk-lokal; echo "Arsip kode: $OUT/kode-$NOW.tar.gz"; }
OUT="../jpos-backup"; NOW=$(date +%Y%m%d-%H%M)
ver_lokal() { node -p "JSON.parse(require('fs').readFileSync('jpos/public/ota.json','utf8')).v"; }
ver_live() { node -e "fetch('$URL/ota.json?t='+Date.now(),{cache:'no-store'}).then(r=>r.json()).then(j=>console.log(j.v)).catch(()=>console.log('tidak terbaca'))"; }
butuh_node() { command -v node >/dev/null || { echo "Node.js belum ada. Pasang versi 22 dari https://nodejs.org lalu ulangi."; exit 1; }; }
cek() {
  butuh_node; echo "1/3 Periksa tulisan kode"
  for f in jpos/public/js/*.js jpos/worker/*.js; do node --check "$f"; done
  echo "2/3 Periksa paket pembaruan (ota.json cocok dengan isi file)"; node jpos/scripts/cek-ota.mjs; node jpos/scripts/cek-nama.mjs
  echo "3/3 Uji susun server tanpa mengirim"; $W deploy --dry-run --outdir "$(mktemp -d)" >/dev/null; echo "Semua pemeriksaan lolos."
}
status() { butuh_node; echo "Versi di laptop : v$(ver_lokal)"; echo "Versi yang live : v$(ver_live)"; node -e "fetch('$URL/api/ping').then(r=>console.log('Server         :',r.ok?'hidup':'error '+r.status)).catch(e=>console.log('Server          : tidak terjangkau'))"; }
case "${1:-}" in
  coba) butuh_node; echo "Buka http://localhost:8788/index.html?m=demo  (Ctrl+C untuk berhenti)"; $W dev --port 8788 --local ;;
  hp) butuh_node; echo "Tunggu alamat https://....trycloudflare.com muncul, lalu buka di HP dan tambahkan /index.html?m=demo"; $W dev --port 8788 --local --tunnel ;;
  ota) butuh_node; node jpos/scripts/rilis.mjs "${2:-Perbaikan}" ;;
  cek) cek ;;
  deploy) cek; $W whoami | grep -q "not authenticated" && $W login; status; bantu catat; arsip; tanya "Kirim v$(ver_lokal) ke toko asli?"
    echo "Memperbarui info APK di website (paling lama 3 menit, boleh gagal)"; bantu apk-info || true
    $W deploy; echo "Mencocokkan yang live dengan laptop..."; bantu cek-live; echo "SELESAI. Kalau ada masalah di HP: mundur-hp. Kalau server bermasalah: mundur" ;;
  cek-live) butuh_node; bantu cek-live ;;
  mundur) butuh_node; ID=$(bantu versi-lama) || { echo "Titik kembali belum ada. Lihat: $W deployments list, lalu: $W rollback <version-id>"; exit 1; }
    cat "$OUT/sebelum-deploy.json"; echo; tanya "Kembalikan server dan web ke versi di atas? Database tidak diubah."; $W rollback "$ID" --yes --message "mundur lewat jpos-lokal"; sleep 6; status ;;
  mundur-hp) butuh_node; echo "Aplikasi di HP dikembalikan ke versi sebelum deploy, dengan nomor versi baru. Server dan database tidak diubah."
    tanya "Siapkan dan kirim ke semua HP?"; bantu web-lama; cek; $W deploy; bantu cek-live ;;
  rekon) butuh_node; bantu rekon ;;
  status) status ;;
  simpan) [ -d .git ] || git init -q; git add -A jpos wrangler.toml jpos-lokal.sh jpos-lokal.ps1 PANDUAN-LOKAL.md CATATAN-v237.md apk-lokal .gitignore .gitattributes; git commit -m "${2:-Simpan perubahan $NOW} [skip ci]" || echo "Tidak ada perubahan baru."; git log --oneline -3 ;;
  backup) arsip ;;
  backup-data) mkdir -p "$OUT"; $W d1 export jpos --remote --output "$OUT/data-toko-$NOW.sql"; echo "Tersimpan: $OUT/data-toko-$NOW.sql (berisi data semua toko, jangan dibagikan)" ;;
  *) cat <<'T'
Perintah:
  coba          jalankan di laptop, data percobaan terpisah dari toko asli
  hp            sama seperti coba, plus alamat https sementara untuk dibuka di HP
  ota "catatan" buat ulang daftar pembaruan setelah mengubah file di jpos/public
  cek           periksa semuanya tanpa mengirim
  deploy        cek, lalu kirim langsung ke Cloudflare
  status        bandingkan versi laptop dengan yang live
  cek-live      cocokkan semua file kode yang live dengan laptop
  mundur        kembali ke versi sebelum deploy terakhir
  mundur-hp     kembalikan aplikasi di HP ke versi sebelum deploy
  rekon         periksa jejak nota yang pernah ditolak server (hanya membaca)
  simpan "..."  simpan di git laptop saja (tidak push)
  backup        arsip kode ke folder ../jpos-backup
  backup-data   salinan database produksi ke ../jpos-backup
T
  ;;
esac
