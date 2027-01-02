'use strict';
/* ============ J-POS DI BROWSER / PWA: deteksi kemampuan, izin, dan jalan cadangan ============
   Prinsip: tidak pernah menyembunyikan batas. Yang tidak diizinkan browser / sistem HP ditulis apa adanya beserta pilihan yang tersedia. */
const uaW = navigator.userAgent || '';
const WEB = {
  ios: /iPhone|iPad|iPod/.test(uaW) || (/Macintosh/.test(uaW) && navigator.maxTouchPoints > 1), andr: /Android/i.test(uaW),
  // browser bawaan aplikasi lain (hasil pencarian Google, FB, IG, TikTok, WA, Line): kamera, cetak, Bluetooth, dan notifikasi sering dimatikan
  inapp: (/FBAN|FBAV|FB_IAB/.test(uaW) && 'Facebook') || (/Instagram/.test(uaW) && 'Instagram') || (/TikTok|musical_ly|BytedanceWebview/i.test(uaW) && 'TikTok') || (/\bGSA\//.test(uaW) && 'Google') || (/\bLine\//.test(uaW) && 'Line') || (/; wv\)/.test(uaW) && 'aplikasi lain') || '',
};
const webNat = () => typeof isNative == 'function' && isNative();
const webPwa = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
const webIn = () => (!webNat() && !webPwa() ? WEB.inapp : '');
const webBro = () => (WEB.ios ? 'Safari' : 'Chrome');
function webOut() { // pindah ke browser penuh. Di iPhone tidak ada cara resmi membukanya otomatis → salin tautan
  const u = location.origin + location.pathname; if (WEB.andr) { location.href = 'intent://' + location.host + location.pathname + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(u) + ';end'; return; }
  copyTx(u); alertBox('Tautan J-POS sudah disalin. Buka Safari, tempel di kolom alamat, lalu masuk.', 'Buka di Safari');
}
function webBar() {
  const n = webIn(); if (!n || $('#webbar')) return; let off = ''; try { off = sessionStorage.getItem('jpos:webbar'); } catch (e) { } if (off) return;
  const d = document.createElement('div'); d.id = 'webbar'; d.innerHTML = `<span>Dibuka di dalam ${esc(n)}. Cetak, scan, dan notifikasi bisa tidak jalan.</span><button onclick="webOut()">Buka di ${webBro()}</button><button aria-label="Tutup" onclick="try{sessionStorage.setItem('jpos:webbar','1')}catch(e){};this.parentNode.remove()">✕</button>`; document.body.prepend(d);
}
/* ---------- pemindai kamera ---------- */
let ZXP = null; // ZXing (336 KB) hanya diambil saat dibutuhkan: Safari, Firefox, dan Chrome laptop
const zxLoad = () => (window.ZXing ? Promise.resolve(true) : (ZXP = ZXP || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/zxing.min.js'; s.onload = () => ok(true); s.onerror = () => { ZXP = null; s.remove(); no(new Error('pustaka pemindai belum terunduh, sambungkan internet sekali')); }; document.head.appendChild(s); })));
// baca gambar kamera beberapa kali per detik; bergantian tegak dan diputar 90° supaya barcode yang miring ke samping tetap terbaca
function zxLoop(video, stopped, hit) {
  const Z = window.ZXing, k = document.createElement('canvas'), x = k.getContext('2d', { willReadFrequently: true }), rd = new Z.MultiFormatReader(), H = new Map([[Z.DecodeHintType.TRY_HARDER, true]]); let n = 0;
  const tick = () => {
    if (stopped()) return; const w = video.videoWidth, h = video.videoHeight;
    if (w && h) { const f = Math.min(1, 1280 / Math.max(w, h)), W = Math.round(w * f), T = Math.round(h * f), rot = n++ % 3 == 2; k.width = rot ? T : W; k.height = rot ? W : T; if (rot) { x.translate(T, 0); x.rotate(Math.PI / 2); } x.drawImage(video, 0, 0, W, T); let v = ''; try { v = rd.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(k))), H).getText(); } catch (e) { } if (v) hit(v); }
    setTimeout(tick, 180);
  }; tick();
}
async function bcFormats() { if (!('BarcodeDetector' in window)) return []; const fm = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'codabar', 'itf', 'qr_code', 'data_matrix']; try { const s = await BarcodeDetector.getSupportedFormats(); return s.includes('ean_13') ? fm.filter((f) => s.includes(f)) : []; } catch (e) { return []; } }
const camErr = (e) => { const n = e && e.name; return !window.isSecureContext ? 'Kamera hanya bisa di alamat https.' : n == 'NotAllowedError' ? (webIn() ? 'Kamera diblokir oleh ' + webIn() + '. Buka J-POS di ' + webBro() + '.' : 'Izin kamera ditolak. Ketuk ikon di kiri alamat situs, lalu izinkan Kamera.') : n == 'NotFoundError' ? 'Perangkat ini tidak punya kamera.' : n == 'NotReadableError' ? 'Kamera sedang dipakai aplikasi lain.' : 'Kamera tidak bisa dibuka (' + ((e && e.message) || e) + ').'; };
/* ---------- cetak ---------- */
// alasan dialog cetak sistem tidak bisa dipakai; '' = bisa
const webNoPrint = () => (webNat() ? '' : typeof window.print != 'function' ? 'Browser ini tidak punya fitur cetak.' : webIn() ? 'Cetak tidak jalan di dalam ' + webIn() + '.' : '');
function webPrintHelp(why, s, doc) {
  const m = modal(`<h3>Belum bisa mencetak dari sini</h3><p style="margin:4px 0">${esc(why)}</p><button class="pr" id="a">Buka J-POS di ${webBro()}</button><button class="gh" id="b">Simpan sebagai PDF</button><button class="gh" id="c">Bagikan sebagai teks</button><small class="mu">Printer struk 58/80 mm: Chrome Android lewat aplikasi RawBT atau Bluetooth BLE, laptop lewat driver printer. Di iPhone hanya printer AirPrint.</small>`);
  $('#a', m).onclick = () => { m.close(); webOut(); }; $('#b', m).onclick = () => { m.close(); printFaktur(s, PRN.pdf || 'a5', true, doc); }; $('#c', m).onclick = () => { m.close(); shareText('Struk ' + s.no, linesText(receiptLines(s, doc))); };
}
/* ---------- notifikasi & Web Push (pengganti alarm HP saat memakai browser) ---------- */
const ntfOk = () => 'Notification' in window && Notification.permission == 'granted';
const swReg = () => ('serviceWorker' in navigator ? navigator.serviceWorker.getRegistration().catch(() => null) : Promise.resolve(null));
async function webNotif(title, body, tag) { if (webNat() || !ntfOk()) return false; const r = await swReg(); if (!r) return false; try { await r.showNotification(title, { body, tag: tag || 'jpos', renotify: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { u: 'index.html' } }); return true; } catch (e) { return false; } }
const b64uB = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
function almNext() { // 14 hari alarm absen ke depan (jam alarm toko, tanpa Minggu bila dimatikan, tanpa hari ini bila sudah absen)
  const out = [], [h, m] = almTime().split(':').map(Number); if (!almOn()) return out;
  for (let d = 0; d < 14; d++) { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); if ((x.getDay() == 0 && S.set.almMg === false) || (d == 0 && absDone()) || almLibur(x.getTime()) || x.getTime() <= Date.now()) continue; out.push(x.getTime()); } return out;
}
let pushSig = '', pushBusy = 0;
async function pushSync(ask) {
  if (webNat() || pushBusy || !U || !S || !S.srv || !canNet() || !ntfOk() || !('PushManager' in window)) return false;
  const at = almNext(), sig = [SID, U.n, dkey(Date.now()), at.join()].join('|'); if (!ask && sig == pushSig) return true; pushBusy = 1;
  try {
    const r = await swReg(); if (!r) return false; let sub = await r.pushManager.getSubscription(); const K = await api('/api/push/key');
    if (sub && LS.get('jpos:pushk', '') != K.k) { await sub.unsubscribe().catch(() => {}); sub = null; }
    if (!sub) { sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uB(K.k) }); LS.set('jpos:pushk', K.k); }
    await post('/api/push/sub', { ep: sub.endpoint, at }); pushSig = sig; return true;
  } catch (e) { if (ask) toast('Alarm lewat server belum bisa: ' + (e.message || e), 5000); return false; } finally { pushBusy = 0; }
}
async function webNotifAsk() {
  if (!('Notification' in window)) return alertBox(WEB.ios && !webPwa() ? 'Di iPhone, notifikasi hanya bisa setelah J-POS dipasang: ketuk Bagikan lalu Tambah ke Layar Utama, dan buka dari ikonnya.' : 'Browser ini tidak mendukung notifikasi.');
  const p = await Notification.requestPermission(); if (p != 'granted') { toast('Notifikasi belum diizinkan. Bisa diubah dari pengaturan situs di browser.', 5000); return; }
  const ok = await pushSync(true); toast(ok ? 'Pengingat absen aktif, tetap masuk walau tab ditutup' : 'Notifikasi aktif selama J-POS terbuka', 4000);
}
setInterval(() => pushSync(), 6e4);
/* ---------- halaman "Cek fitur perangkat ini" ---------- */
const permQ = async (n) => { try { return (await navigator.permissions.query({ name: n })).state; } catch (e) { return 'prompt'; } };
async function capList() {
  const sec = window.isSecureContext, inn = webIn(), nat = webNat(), cam = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), pc = nat ? 'granted' : await permQ('camera'), pg = nat ? 'granted' : await permQ('geolocation'), bf = await bcFormats(), sw = nat || !!(await swReg()), bio = await bioAvail(), st = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted().catch(() => false) : false, np = webNoPrint(), P = (x) => (x == 'granted' ? 'ok' : x == 'denied' ? 'no' : 'ask');
  return [ // [nama, status ok|ask|part|no, keterangan, aksi]
    ['Kasir, produk, laporan, analisa, pengaturan', 'ok', 'Jalan penuh.'],
    ['Transaksi tanpa sinyal', nat || sw ? (st || nat ? 'ok' : 'part') : 'part', nat ? 'Antrean tersimpan di aplikasi.' : !sw ? 'Belum siap offline. Muat ulang halaman sekali saat online.' : st ? 'Antrean tersimpan dan dilindungi browser.' : 'Antrean tersimpan, tetapi browser boleh menghapusnya bila memori penuh atau lama tidak dibuka' + (WEB.ios && !webPwa() ? ' (Safari: 7 hari). Pasang ke Layar Utama.' : '. Pasang sebagai aplikasi.'), !nat && !st && sw ? ['Lindungi', 'webPersist(1)'] : null],
    ['Scan barcode kamera', !cam || !sec ? 'no' : P(pc), nat ? 'Pemindai Google / kamera.' : !cam ? 'Kamera tidak diizinkan ' + (inn ? 'di dalam ' + inn : 'browser ini') + '.' : bf.length ? 'Memakai pemindai bawaan browser.' : 'Memakai ZXing.', cam && pc != 'granted' ? ['Izinkan', 'webCam()'] : null],
    ['Scanner USB / Bluetooth', 'ok', 'Mode keyboard (HID). ' + (SCN.hid ? 'Penangkap otomatis aktif.' : 'Ketuk kolom cari dulu, atau aktifkan penangkap otomatis.'), ['Atur', 'scannerSettings()']],
    ['Struk 58 / 80 mm', nat || CAP.serial || CAP.usb ? 'ok' : 'part', nat ? 'RawBT atau Bluetooth.' : CAP.serial || CAP.usb ? 'Langsung ke printer ' + [CAP.serial && 'Bluetooth / serial', CAP.usb && 'USB'].filter(Boolean).join(' atau ') + ', atau lewat stasiun cetak.' : np || (WEB.ios ? 'iPhone tidak memberi browser akses Bluetooth. Kirim ke stasiun cetak toko, atau pakai AirPrint / PDF.' : WEB.andr ? 'Butuh aplikasi RawBT' + (navigator.bluetooth ? ', atau printer Bluetooth BLE langsung.' : '.') : 'Lewat dialog cetak: pasang driver printer, pilih kertas 58 / 80 mm, margin tanpa.'), ['Printer', 'ctkOpen()']],
    ['Faktur A4 / A5', np ? 'part' : 'ok', np ? np + ' Pakai PDF.' : nat ? 'Disimpan sebagai PDF.' : 'Dialog cetak browser atau PDF.'],
    ['Lokasi (check-in, titik absen)', !sec || !navigator.geolocation ? 'no' : P(pg), nat ? 'GPS HP. ' + posTxt() + '.' : posTxt() + '. Hanya saat halaman terbuka. Pelacakan di latar belakang hanya di aplikasi Android.', pg != 'granted' && navigator.geolocation ? ['Izinkan', "getPos(true).then((p)=>{toast(p?'Lokasi terbaca':'Lokasi ditolak / tidak terbaca');webCap()})"] : null],
    ['Alarm absen', nat ? 'ok' : ntfOk() ? 'part' : 'ask', nat ? 'Alarm HP, berbunyi walau aplikasi ditutup.' : 'Saat J-POS terbuka: bunyi penuh. Saat ditutup: hanya notifikasi biasa, bisa terlambat sampai 5 menit dan tidak menembus mode senyap.' + (WEB.ios && !webPwa() ? ' Di iPhone harus dipasang ke Layar Utama dulu.' : ''), !nat && !ntfOk() ? ['Aktifkan', 'webNotifAsk()'] : null],
    ['Masuk dengan sidik jari / wajah', bio ? 'ok' : 'no', bio ? (nat ? 'Sidik jari HP.' : 'Kunci layar perangkat (passkey). PIN tersimpan terenkripsi di browser ini.') : 'Browser atau perangkat ini belum mendukung. Pakai PIN.'],
    ['Kirim antrean saat tab ditutup', nat || !CAP.bgsync ? (nat ? 'ok' : 'part') : 'ok', nat ? 'Dikirim saat aplikasi dibuka.' : CAP.bgsync ? 'Browser mengirim sendiri begitu ada sinyal.' : 'Browser ini baru mengirim saat J-POS dibuka lagi.'],
    ['Peran lapangan (Sales, Sales TO, Kanvas, Dropping)', nat ? 'ok' : S && S.set && S.set.webField ? 'part' : 'no', nat ? 'Jalan penuh.' : S && S.set && S.set.webField ? 'Diizinkan pemilik. Check-in jalan selama layar terbuka, jejak perjalanan tidak penuh.' : 'Wajib aplikasi Android, kecuali pemilik mengizinkan browser di Pengaturan.'],
  ];
}
const CAPS = { ok: ['Siap', 'g'], ask: ['Butuh izin', 'o'], part: ['Terbatas', 'o'], no: ['Tidak bisa di sini', 'r'] };
async function webCap() {
  $$('.md.cap').forEach((m) => m.close()); const L = await capList(), m = modal(`<div class="row" style="margin:0"><h3 style="margin:0">Fitur di perangkat ini</h3><button class="gh" id="x" aria-label="Tutup">✕</button></div><small class="mu">${webNat() ? 'Aplikasi Android' : webIn() ? 'Browser di dalam ' + webIn() : webPwa() ? 'Terpasang sebagai aplikasi web' : 'Tab browser'}</small>${L.map((r) => `<div class="capr"><span><b>${r[0]}</b><small class="mu">${esc(r[2])}</small></span><span class="tor"><span class="chip ${CAPS[r[1]][1]}">${CAPS[r[1]][0]}</span>${r[3] ? `<button class="gh" onclick="${r[3][1]}">${r[3][0]}</button>` : ''}</span></div>`).join('')}${!webNat() && !webPwa() ? `<div class="wrap">${webIn() ? `<button class="gh a" onclick="webOut()">Buka di ${webBro()}</button>` : ''}${pwaReady() ? '<button class="gh a" onclick="pwaInstall()">Pasang sebagai aplikasi</button>' : `<small class="mu">${WEB.ios ? 'Pasang: ketuk Bagikan, lalu Tambah ke Layar Utama.' : 'Pasang: buka menu browser, lalu Instal aplikasi.'}</small>`}</div>` : ''}`, 'cap'); $('#x', m).onclick = () => m.close();
}
async function webCam() { try { const s = await navigator.mediaDevices.getUserMedia({ video: true }); s.getTracks().forEach((t) => t.stop()); toast('Kamera siap'); } catch (e) { alertBox(camErr(e)); return; } webCap(); }
async function webPersist(ui) { if (webNat() || !(navigator.storage && navigator.storage.persist)) return ui && toast('Browser ini tidak menyediakan perlindungan penyimpanan'); const ok = await navigator.storage.persist().catch(() => false); if (ui) { toast(ok ? 'Penyimpanan dilindungi' : 'Browser belum mengizinkan. Pasang J-POS sebagai aplikasi lalu coba lagi.', 4500); if (ok) webCap(); } }
const webCard = () => hwCard() + `<div class="cd"><div class="row" style="margin:0"><span><b>Fitur di perangkat ini</b><br><small class="mu">Cek kamera, printer, lokasi, notifikasi, dan mode offline</small></span><button class="gh a" onclick="webCap()">Cek</button></div></div>`;
/* ---------- sidik jari / wajah di browser: passkey + PRF ----------
   Kunci AES diturunkan perangkat hanya setelah sidik jari / wajah / kunci layar cocok. PIN disimpan terenkripsi dengan kunci itu; kuncinya sendiri tidak pernah disimpan.
   Bentuknya sama dengan plugin Android, jadi bio.js memakai alur yang sama. */
const wbBuf = (u) => btoa(String.fromCharCode(...new Uint8Array(u))), wbGet = (k) => LS.get('jpos:wb:' + k, null);
const wbSalt = async () => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('jpos-pin-v1')));
async function wbKey(id) {
  const r = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: b64uB(id) }], userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: await wbSalt() } } } } });
  const p = r.getClientExtensionResults().prf, k = p && p.results && p.results.first; if (!k) throw new Error('perangkat ini belum mendukung kunci terenkripsi (PRF)'); return crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const WBIO = {
  web: 1,
  async isAvailable() { let ok = false; try { ok = window.isSecureContext && !!window.PublicKeyCredential && !webIn() && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); if (ok && PublicKeyCredential.getClientCapabilities) { const c = await PublicKeyCredential.getClientCapabilities(); if (c['extension:prf'] === false) ok = false; } } catch (e) { ok = false; } return { isAvailable: ok }; },
  async verifyIdentity() { }, // pemeriksaan terjadi saat kunci diminta di bawah
  async setCredentials({ username, password, server }) {
    const c = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'J-POS' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: username, displayName: username }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' }, timeout: 60000, extensions: { prf: {} } } });
    const id = wbBuf(c.rawId), k = await wbKey(id), iv = crypto.getRandomValues(new Uint8Array(12)); LS.set('jpos:wb:' + server, { id, iv: wbBuf(iv), u: username, d: wbBuf(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(password))) });
  },
  async getCredentials({ server }) { const w = wbGet(server); if (!w) throw new Error('belum terdaftar'); const k = await wbKey(w.id); return { username: w.u, password: new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64uB(w.iv) }, k, b64uB(w.d))) }; },
  async deleteCredentials({ server }) { LS.del('jpos:wb:' + server); },
};
