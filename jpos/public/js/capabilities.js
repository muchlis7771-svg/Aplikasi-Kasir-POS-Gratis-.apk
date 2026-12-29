'use strict';
/* ============ KEMAMPUAN BROWSER: satu sumber untuk semua tombol "tanpa APK" ============
   Dibaca dari fitur yang benar-benar ada, bukan dari nama browser. Pilihan yang tidak didukung disembunyikan oleh capGate(). */
const CAP = (() => {
  const n = navigator, w = window, ua = n.userAgent || '', nat = isNative(), ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && n.maxTouchPoints > 1), cv = +((ua.match(/Chrome\/(\d+)/) || [])[1] || 0), saf = !cv && /Safari\//.test(ua) && !/Android/.test(ua), sec = w.isSecureContext;
  return {
    nat, ios, andr: /Android/i.test(ua), win: /Windows/.test(ua), cv,
    serial: !nat && sec && 'serial' in n, usb: !nat && sec && 'usb' in n, ble: nat || (sec && !!n.bluetooth), bleWeb: !nat,
    loop: !nat && !ios && !saf, // program cetak di komputer yang sama (127.0.0.1). Safari memblokirnya dari halaman https
    lan: !nat && (cv >= 142 || location.protocol == 'http:'), // komputer lain satu jaringan: butuh izin "jaringan lokal" yang baru ada di Chrome 142
    idb: 'indexedDB' in w, bgsync: !nat && 'SyncManager' in w, push: 'PushManager' in w, detector: 'BarcodeDetector' in w, cam: !!(n.mediaDevices && n.mediaDevices.getUserMedia), gps: sec && !!n.geolocation, locks: !!n.locks,
  };
})();
const capGate = (k, html) => (CAP[k] ? html : '');
const isLoop = (u) => { try { return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(u).hostname); } catch (e) { return false; } };
/* ---------- lokasi terakhir: hanya waktu & akurasi yang diingat di HP ini, bukan titiknya ---------- */
const posMark = (p) => { if (p) LS.set('jpos:lastpos', { t: Date.now(), acc: Math.round(p.acc || 0) }); };
const agoT = (t) => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'baru saja' : m < 60 ? m + ' menit lalu' : m < 1440 ? Math.floor(m / 60) + ' jam lalu' : Math.floor(m / 1440) + ' hari lalu'; };
const posTxt = () => { const p = LS.get('jpos:lastpos', null); return p ? 'Terakhir terbaca ' + agoT(p.t) + (p.acc ? ', akurasi ±' + p.acc + ' m' : '') : 'Belum pernah dibaca di perangkat ini'; };
/* ---------- geser kiri / kanan untuk pindah tab (hanya deretan tab bertanda data-sw) ---------- */
(() => {
  let x = 0, y = 0, t = 0, ok = false; const stuck = (e) => { for (; e && e != document.body; e = e.parentElement) { if (/^(INPUT|TEXTAREA|SELECT|CANVAS|VIDEO|TABLE)$/.test(e.tagName) || e.closest('.leaflet-container,.md,.scan,.bn,header')) return true; if (e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true; } return false; };
  document.addEventListener('touchstart', (e) => { ok = e.touches.length == 1 && !!document.querySelector('main [data-sw]') && !stuck(e.target); x = e.touches[0].clientX; y = e.touches[0].clientY; t = Date.now(); if (x < 24 || x > innerWidth - 24) ok = false; }, { passive: true }); // tepi layar = gerakan "kembali" bawaan HP
  document.addEventListener('touchend', (e) => {
    if (!ok) return; ok = false; const c = e.changedTouches[0], dx = c.clientX - x, dy = c.clientY - y; if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.45 || Date.now() - t > 600) return;
    const L = [...document.querySelectorAll('main [data-sw]')][0], B = L ? [...L.querySelectorAll('button:not([disabled])')] : [], i = B.findIndex((b) => b.classList.contains('a')), b = B[i + (dx < 0 ? 1 : -1)]; if (i >= 0 && b) { b.click(); const a = document.querySelector('main [data-sw] button.a'); if (a) a.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  }, { passive: true });
})();
