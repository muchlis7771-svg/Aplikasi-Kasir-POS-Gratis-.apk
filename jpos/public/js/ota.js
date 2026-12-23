'use strict';
/* ============ PEMBARUAN OTOMATIS TANPA INSTAL ULANG (aplikasi Android) ============
   Aplikasi memeriksa ota.json di server J-POS resmi. Bila versinya lebih baru: file yang berubah diunduh, file yang sama
   disalin dari versi yang sedang berjalan, semua disimpan di memori aplikasi, lalu WebView Capacitor diarahkan ke folder
   itu (origin tetap https://localhost → data, login & antrian offline tidak hilang). Diterapkan saat aplikasi dibuka
   berikutnya, atau langsung lewat tombol "Perbarui sekarang". Bila versi baru gagal terbuka 2×, otomatis kembali. */
const APPV = 224;
const OTAK = 'jpos:ota', OTAT = 'jpos:otaTry';
const otaFS = () => plug('Filesystem'), otaWV = () => plug('WebView');
const otaOk = () => isNative() && otaFS() && otaWV() && otaFS().downloadFile && otaWV().setServerBasePath;
// hanya dari server resmi J-POS (bukan alamat server khusus) agar kode aplikasi tidak bisa disisipi pihak lain
const otaSrc = () => { const H = [window.JPOS_API, ...(window.JPOS_API_ALT || [])].filter(Boolean).map((u) => { try { return new URL(u).origin; } catch (e) { return ''; } }); let a = ''; try { a = new URL(AP).origin; } catch (e) { } return H.includes(a) ? a : H[0]; };
let OTAW = false;
// tautan unduh APK penuh di GitHub — jalan pintas kalau pembaruan tanpa-instal-ulang (OTA) tidak bisa dipakai
const OTAGH = 'https://aplikasi-kasir-pos-gratis--apk.muchlis7771.workers.dev/gh'; // lewat server (dialihkan ke APK terbaru, tercatat) — link GitHub mentah bisa berubah
async function otaGhOpen() { const AL = typeof plug == 'function' && plug('AppLauncher'); try { if (AL) { await AL.openUrl({ url: OTAGH }); return; } } catch (e) { } window.open(OTAGH, '_blank'); }
async function otaB64Write(path, blob, first) {
  const FS = otaFS(), CH = 3 * 262144; // potongan kelipatan 3 byte agar base64 bisa disambung
  for (let i = 0; i < blob.size || (i == 0 && first); i += CH) {
    const part = blob.slice(i, i + CH), b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(part); });
    if (i == 0) await FS.writeFile({ path, data: b64, directory: 'DATA', recursive: true }); else await FS.appendFile({ path, data: b64, directory: 'DATA' });
    if (!blob.size) break;
  }
}
// Plugin Filesystem.downloadFile di Android TIDAK membuat folder tujuan (opsi recursive diabaikan) → dulu gagal "ENOENT"
// begitu file pertama di sebuah folder berubah (mis. css/app.css). Karena itu semua folder dibuat lebih dulu di sini.
async function otaDirs(FS, dir, files) {
  const set = new Set(['']); for (const f of files) { const a = f.p.split('/'); a.pop(); for (let i = 1; i <= a.length; i++) set.add(a.slice(0, i).join('/')); }
  for (const d of [...set].sort((x, y) => x.length - y.length)) {
    const path = dir + (d ? '/' + d : '');
    try { await FS.mkdir({ path, directory: 'DATA', recursive: true }); } catch (e) { /* sudah ada */ }
    await FS.stat({ path, directory: 'DATA' }); // benar-benar ada? kalau tidak, berhenti di sini
  }
}
const otaBytes = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
// cocokkan ukuran + sidik SHA-256 file hasil unduhan dengan daftar resmi, supaya file rusak/terpotong tidak pernah dipasang
async function otaVerify(FS, path, f) {
  const st = await FS.stat({ path, directory: 'DATA' }); if (f.s != null && +st.size != f.s) throw new Error('ukuran ' + f.p + ' tidak cocok');
  if (!f.h || !(window.crypto && crypto.subtle)) return;
  const r = await FS.readFile({ path, directory: 'DATA' }), d = new Uint8Array(await crypto.subtle.digest('SHA-256', otaBytes(r.data)));
  if (![...d].map((x) => x.toString(16).padStart(2, '0')).join('').startsWith(f.h)) throw new Error('isi ' + f.p + ' rusak');
}
async function otaGet(FS, url, path, f) {
  let err; for (let i = 0; i < 3; i++) {
    try { await FS.downloadFile({ url: url + (i ? '&r=' + i : ''), path, directory: 'DATA', recursive: true }); await otaVerify(FS, path, f); return; }
    catch (e) { err = e; try { await FS.deleteFile({ path, directory: 'DATA' }); } catch (x) { } await new Promise((r) => setTimeout(r, 400 * (i + 1))); }
  }
  throw err;
}
// pesan untuk pengguna: tanpa path / istilah sistem (rincian teknis hanya di console)
function otaWhy(e) {
  const m = String(e && e.message || e || '');
  if (!canNet() || /fetch|network|timeout|connect|resolve host|abort/i.test(m)) return 'Koneksi internet terputus saat mengunduh. Pastikan sinyal stabil lalu coba lagi.';
  if (/ENOSPC|no space/i.test(m)) return 'Penyimpanan HP penuh. Kosongkan sedikit ruang lalu coba lagi.';
  if (/ukuran|rusak/i.test(m)) return 'File yang diunduh tidak lengkap, jadi tidak dipasang. Silakan coba lagi.';
  return 'Pembaruan belum bisa dipasang otomatis di HP ini. Coba lagi, atau pasang lewat file APK.';
}
function otaFailBox(why) {
  const m = modal(`<h3>Pembaruan belum berhasil</h3><p style="margin:4px 0 0">${esc(why)}</p><small class="mu">Aplikasi dan data toko Anda tetap aman, dan versi sekarang (v${APPV}) masih bisa dipakai.</small><button class="pr" id="ofr">Coba lagi</button><button class="gh" id="ofg">Unduh APK terbaru dari GitHub</button><button class="gh" id="ofn">Nanti saja</button>`);
  $('#ofr', m).onclick = () => { m.close(); toast('Mengunduh pembaruan…'); otaCheck(1); }; $('#ofg', m).onclick = () => { m.close(); otaGhOpen(); }; $('#ofn', m).onclick = () => m.close();
}
async function otaCheck(force, quiet) {
  // tombol "Cek pembaruan" ditekan manual tapi OTA tidak bisa jalan (tidak ada internet / plugin tidak ada) — tawarkan APK penuh
  if (force && (!otaOk() || !canNet())) { if (!quiet) otaFailBox(canNet() ? 'Pembaruan otomatis tidak tersedia di perangkat ini. Pasang versi terbaru lewat file APK.' : 'Tidak ada koneksi internet. Sambungkan internet lalu coba lagi.'); return; }
  if (OTAW || !otaOk() || !canNet()) return; if (!force && Date.now() - LS.get('jpos:otaT', 0) < 30 * 6e4) return;
  LS.set('jpos:otaT', Date.now()); OTAW = true; let part = '';
  try {
    const src = otaSrc(), man = await (await fetch(src + '/ota.json?t=' + Date.now(), { cache: 'no-store' })).json();
    if (!(man && man.v > APPV && Array.isArray(man.files))) { if (force) toast('✓ Sudah versi terbaru (v' + APPV + ')', 3500); return; }
    const st = LS.get(OTAK, {}) || {}, bad = LS.get(OTAT, {}) || {};
    if (st.ready == man.v || (bad.v == man.v && bad.n >= 2)) { if (force) toast('✨ Pembaruan v' + man.v + ' sudah siap — ketuk "Perbarui sekarang" di bawah', 4000); return otaBar(); }
    if (navigator.connection && navigator.connection.saveData && !force) return;
    const cur = await (await fetch('ota.json?t=' + Date.now(), { cache: 'no-store' })).json().catch(() => ({ files: [] })), ch = {};
    for (const f of cur.files || []) if (f.h) ch[f.p] = f.h;
    const files = man.files.filter((f) => f.h); // entri tanpa sidik = penanda folder untuk aplikasi versi lama
    const FS = otaFS(), dir = 'ota/v' + man.v, runDir = st.v == APPV ? st.dir : '';
    try { await FS.rmdir({ path: dir, directory: 'DATA', recursive: true }); } catch (e) { }
    part = dir; await otaDirs(FS, dir, files);
    let dl = 0, cp = 0;
    for (const f of files) {
      const to = dir + '/' + f.p; let done = false;
      if (ch[f.p] == f.h) {
        if (runDir) { try { await FS.copy({ from: runDir + '/' + f.p, to, directory: 'DATA', toDirectory: 'DATA' }); await otaVerify(FS, to, { p: f.p, s: f.s }); done = true; } catch (e) { } }
        if (!done) { try { const r = await fetch(f.p, { cache: 'no-store' }); if (r.ok) { await otaB64Write(to, await r.blob(), true); await otaVerify(FS, to, { p: f.p, s: f.s }); done = true; } } catch (e) { } }
        if (done) { cp++; continue; }
      }
      await otaGet(FS, src + '/' + f.p.split('/').map(encodeURIComponent).join('/') + '?v=' + man.v, to, f); dl++;
    }
    await otaB64Write(dir + '/ota.json', new Blob([JSON.stringify(man)]), true);
    const uri = (await FS.getUri({ path: dir, directory: 'DATA' })).uri, path = decodeURI(uri.replace(/^file:\/\//, ''));
    const keep = st.v == APPV ? st : null;
    LS.set(OTAK, { v: man.v, dir, path, ready: man.v, prev: keep ? { v: keep.v, dir: keep.dir, path: keep.path } : null, note: man.note || '', dl, cp, t: Date.now() }); part = '';
    // hapus folder versi lama yang tidak dipakai
    try { const L = await FS.readdir({ path: 'ota', directory: 'DATA' }); for (const e of L.files || []) { const n = e.name || e; if (n != 'v' + man.v && !(keep && keep.dir == 'ota/' + n)) await FS.rmdir({ path: 'ota/' + n, directory: 'DATA', recursive: true }).catch(() => { }); } } catch (e) { }
    otaBar();
    if (force) toast('✨ Berhasil unduh pembaruan v' + man.v + ' — ketuk "Perbarui sekarang" di bawah untuk menerapkan', 4500);
  } catch (e) {
    console.warn('OTA gagal', e && e.message);
    if (part) otaFS().rmdir({ path: part, directory: 'DATA', recursive: true }).catch(() => { }); // buang unduhan setengah jadi
    if (force && !quiet) otaFailBox(otaWhy(e));
  } finally { OTAW = false; }
}
// ============ paksa update (hanya untuk rilis kritis yang menyertakan "min" di ota.json) ============
// Beda dengan otaBar (tawaran update, bisa ditutup): ini layar penuh yang TIDAK BISA ditutup sampai
// pengguna memperbarui — dipakai sewaktu-waktu saja oleh pemilik aplikasi untuk pembaruan keamanan/bug fatal.
async function otaMinCheck() {
  if (!canNet() || $('#otaf')) return;
  try {
    const src = otaSrc() || '', man = await (await fetch((src || '.') + '/ota.json?t=' + Date.now(), { cache: 'no-store' })).json();
    if (!(man && man.min > APPV)) return;
    const f = document.createElement('div'); f.id = 'otaf'; f.className = 'otaf';
    f.innerHTML = `<div class="otafc"><h2>🚨 Update wajib</h2><p>Versi aplikasi ini (v${APPV}) sudah tidak didukung — ada pembaruan penting (keamanan/perbaikan) yang harus dipasang dulu sebelum lanjut memakai J-POS.</p><p class="mu">${esc(man.note || '')}</p><button class="pr" id="otafu" style="font-size:16px;padding:14px">⬇️ Perbarui sekarang</button><button class="gh" id="otafr">Sudah update? Coba lagi</button></div>`;
    document.body.appendChild(f);
    $('#otafu', f).onclick = async () => { $('#otafu', f).textContent = 'Memproses…'; if (otaOk()) { await otaCheck(true, true); const st = LS.get(OTAK, {}) || {}; if (st.ready >= man.min) return otaApply(true); } otaGhOpen(); };
    $('#otafr', f).onclick = () => location.reload();
  } catch (e) { /* offline/gagal — jangan kunci aplikasi karena tidak bisa cek */ }
}
function otaBar() {
  const st = LS.get(OTAK, {}) || {}; if (!(st.ready > APPV) || $('#otab')) return;
  const b = document.createElement('div'); b.id = 'otab'; b.className = 'otab';
  b.innerHTML = `<span><b>✨ Versi baru J-POS siap</b><small>${esc(st.note || 'Pembaruan fitur & perbaikan')} · diterapkan otomatis saat aplikasi dibuka lagi</small></span><button class="gh pri">Perbarui sekarang</button><button class="gh" aria-label="Nanti">✕</button>`;
  b.children[1].onclick = () => otaApply(true); b.children[2].onclick = () => b.remove(); document.body.appendChild(b);
}
async function otaApply(now) {
  const st = LS.get(OTAK, {}) || {}; if (!(st.ready > APPV) || !otaOk()) return;
  if (now && S && (S.eq || []).length && canNet()) { try { await sync(); } catch (e) { } }
  const t = LS.get(OTAT, {}) || {}; LS.set(OTAT, { v: st.ready, n: t.v == st.ready ? (t.n || 0) + 1 : 1, t: Date.now() });
  try { await otaWV().setServerBasePath({ path: st.path }); } catch (e) { console.warn('OTA apply', e); }
}
// saat aplikasi dibuka
(function otaBoot() {
  // cek update wajib jalan di SEMUA platform (APK maupun web/desktop), terlepas dari apakah OTA tanpa-instal-ulang
  // tersedia di perangkat ini — kalau tidak tersedia, tombol di layar paksa akan arahkan unduh APK penuh dari GitHub.
  otaMinCheck(); setInterval(otaMinCheck, 10 * 6e4);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState == 'visible') otaMinCheck(); });
  if (!otaOk()) return; const st = LS.get(OTAK, {}) || {}, t = LS.get(OTAT, {}) || {};
  if (st.ready == APPV) { // versi baru berhasil terbuka → kunci agar dipakai seterusnya
    setTimeout(async () => { try { await otaWV().persistServerBasePath(); LS.set(OTAT, {}); LS.set(OTAK, { ...st, ready: 0, v: APPV }); } catch (e) { } }, 6000);
  } else if (st.ready > APPV && !(t.v == st.ready && t.n >= 2)) { otaApply(false); return; }
  else if (st.ready > APPV) LS.set(OTAK, { ...st, ready: 0 }); // gagal 2× → lewati versi ini
  setTimeout(() => otaCheck(), 15000); setInterval(() => otaCheck(), 30 * 6e4);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState == 'visible') otaCheck(); });
})();
