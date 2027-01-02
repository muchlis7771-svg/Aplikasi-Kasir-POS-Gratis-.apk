'use strict';
/* ============ PENJAGA LAPANGAN (v238) ============
   Satu sumber untuk: status absensi · batas rugi harga · bentrok edit dua HP · jeda kirim ulang · cicilan per nota · menu terkunci · papan ketik. */

/* ---------- absensi: satu fungsi status, dipakai semua layar. Jam selalu gNow() (jam server bila ada), bukan jam HP ---------- */
const absTol = () => gjTelatCfg().tol;                                            // toleransi menit, diatur pemilik di menu Gaji
const absMalam = (s) => !!s && tmin(s.e) <= tmin(s.s);                            // shift yang melewati tengah malam
// hari kerja pemilik absen ini: pulang jam 07.00 setelah shift malam tetap milik hari kemarin
function absKey(u, t) {
  const k = dkey(t), y = shiftFor(u, t - 864e5); if (!absMalam(y)) return k;
  const d = new Date(t), m = d.getHours() * 60 + d.getMinutes(); if (m > tmin(y.e) + 120) return k;
  const s = shiftFor(u, t); return s && m >= tmin(s.s) - 60 ? k : dkey(t - 864e5);
}
const absHari = (u, k) => { const a = new Date(k + 'T00:00:00').getTime(); return S.att.filter((x) => x.u == u && (x.k == 'in' || x.k == 'out') && x.t >= a && x.t < a + 1728e5 && absKey(u, x.t) == k).sort((x, y) => x.t - y.t); };
// menit terlambat dihitung dari jam masuk; 0 bila masih dalam toleransi atau hari itu memang libur
function absTelat(u, k, t) { if (!gjExpected(u, k)) return 0; const m = Math.floor((t - new Date(k + 'T00:00:00').getTime()) / 6e4) - tmin(jinOf(u, new Date(k + 'T12:00:00').getTime())); return m > absTol() ? m : 0; }
function absState(u, t) {
  t = t || gNow(); const k = absKey(u, t), L = absHari(u, k), i = L.find((x) => x.k == 'in') || null, last = L[L.length - 1] || null, libur = !gjExpected(u, k), o = last && last.k == 'out' ? last : null;
  const nt = new Date(k + 'T12:00:00').getTime(), sh = shiftFor(u, nt), jin = jinOf(u, nt), late = i ? absTelat(u, k, i.t) : 0, now = (t - new Date(k + 'T00:00:00').getTime()) / 6e4;
  const st = last && last.k == 'in' ? 'masuk' : o ? 'pulang' : libur ? 'libur' : now < tmin(jin) ? 'menunggu' : now > tmin(jin) + absTol() ? 'terlambat' : 'belum';
  const lb = { masuk: 'Masuk ' + (i ? hm(i.t) : ''), pulang: 'Pulang ' + (o ? hm(o.t) : ''), libur: 'Libur', menunggu: 'Belum waktunya', terlambat: 'Belum absen, terlambat', belum: 'Belum absen' }[st];
  return { k, i, o, last, libur, late, sh, jin, st, lb, tx: lb + (late && (st == 'masuk' || st == 'pulang') ? ' · terlambat ' + late + ' menit' : '') + (libur && i ? ' · hari libur' : ''), c: st == 'masuk' ? (late ? 'or' : 'gr') : st == 'terlambat' ? 'rd' : 'mu' };
}
const absJadwal = (u) => { const a = absState(u); return a.libur ? 'Hari ini jadwal Anda libur. Absen hanya bila tetap masuk kerja.' : 'Jam masuk ' + esc(a.jin) + (a.sh ? ' · shift ' + esc(a.sh.n) : '') + ' (toleransi ' + absTol() + ' menit).'; };
const almLibur = (t) => new Date(t).getDay() != 0 && !gjExpected(U.n, dkey(t));   // tanggal merah / libur shift: alarm diam. Hari Minggu tetap mengikuti pilihan pemilik

/* ---------- harga: jual, grosir, atau pesan-meja yang tidak lebih tinggi dari HPP ---------- */
function hrgRugi(pr, co, T, opr) {
  if (!(co > 0) || !(pr > 0)) return []; const O = [], add = (n, p) => { p = Math.round(p); if (p <= co) O.push(n + ' ' + rp(p) + (p == co ? ' sama dengan HPP, laba Rp0' : ' di bawah HPP, rugi ' + rp(co - p)) + ' per unit'); };
  add('Harga jual', pr); if (opr > 0) add('Harga pesan-meja', opr); for (const t of (T || []).filter((x) => x.min > 1 && cfac(x.d) < 1).sort((a, b) => a.min - b.min)) add('Grosir ' + t.min + '+', pr * cfac(t.d)); return O;
}
const hrgUbah = (d, p) => !p || ('pr' in d && d.pr != p.pr) || ('co' in d && d.co != p.co) || ('tiers' in d && tierS(d.tiers) != tierS(p.tiers)) || ('opr' in d && (d.opr || 0) != (p.opr || 0));
const hrgCek = (d, p) => (hrgUbah(d, p) ? hrgRugi(d.pr ?? (p || {}).pr, d.co ?? (p || {}).co, d.tiers ?? (p || {}).tiers, d.opr ?? (p || {}).opr) : []);
// → {} boleh disimpan · { no, ovr, … } disetujui pemilik · null batal. Nomor catatan & harga ikut di token, jadi tidak bisa dipakai untuk produk lain
async function hrgGate(d, p, nm) {
  const L = hrgCek(d, p); if (!L.length) return {}; const no = 'pu-' + S.dv + TABX + '-' + S.seq++, tot = d.pr ?? p.pr;
  const r = await ovrAsk({ c: { id: d.id, n: nm }, why: ['rugi'], over: 0, od: 0 }, no, tot, { ttl: 'Harga tidak menutup modal', txt: nm + '\n' + L.join('\n'), ph: 'mis. cuci gudang, hampir kedaluwarsa' });
  return r ? { no, ovr: r, cu: d.id, tot } : null;
}

/* ---------- produk & outlet diubah di dua HP ----------
   Yang dikirim hanya kolom yang benar-benar berubah (+ vt: waktu edit, bv: versi yang dilihat pengedit). Kolom yang sama diubah dua orang:
   edit paling akhir menang di SEMUA perangkat, apa pun urutan datangnya, dan kedua pihak diberi tahu. */
const LWX = ['sl'], LWN = { n: 'nama', c: 'kategori', b: 'merek', pr: 'harga jual', co: 'HPP', sku: 'SKU', img: 'foto', tiers: 'diskon grosir', min: 'stok minimum', opr: 'harga pesan-meja', u: 'satuan', unit: 'satuan', sup: 'supplier', on: 'tampil di meja', rcp: 'resep', ph: 'telepon / foto', ad: 'alamat', lat: 'titik', lng: 'titik', term: 'cara bayar', lim: 'limit kredit', tempo: 'tempo', note: 'catatan', x: 'arsip' };
const lwEq = (a, b) => JSON.stringify(a ?? null) == JSON.stringify(b ?? null);
function lwwE(k, data) {
  const f = k == 'pu' ? 'p' : 'c', q = data[f], o = q && (k == 'pu' ? prod(q.id) : cust(q.id)); if (!o) return data;
  const full = [...(S.eq || []), ...(S.rejq || []).map((x) => x.e)].some((e) => e.k == k && e[f] && e[f].id == q.id), R = {}; for (const i in q) if (i == 'id' || full || !lwEq(q[i], o[i])) R[i] = q[i];
  return { ...data, [f]: R, vt: gNow(), bv: Object.values(o.vf || {}).reduce((a, x) => Math.max(a, x[0]), 0) };
}
function lwwQ(e, o, q) {
  if (!o || (!e.vt && !o.vf)) return q; const F = (o.vf = o.vf || {}), t = e.vt || e.t, R = {}, C = {};
  for (const f in q) {
    if (f == 'id' || LWX.includes(f) || (e.k == 'cu' && ['term', 'lim', 'tempo', 'x'].includes(f) && e.r != 'owner')) { R[f] = q[f]; continue; }
    const v = F[f], beda = v && e.vt && v[1] != e.u && v[0] > (e.bv || 0) && !lwEq(q[f], o[f]);
    if (v && e.vt && v[0] > t) { if (beda) (C[v[1]] = C[v[1]] || []).push(f); continue; }
    if (beda) (C[e.u] = C[e.u] || []).push(f); F[f] = [t, e.u]; R[f] = q[f];
  }
  for (const w in C) { const nm = [...new Set(C[w].map((f) => LWN[f] || f))].join(', '), L = (S.konf = S.konf || []); L.push({ no: e.no, t, n: o.n, f: nm, w, a: e.u }); if (L.length > 100) L.shift(); notif(e, 'konflik', '⚠ ' + o.n + ': ' + nm + ' diubah di dua HP. Yang dipakai: edit terakhir oleh ' + w); }
  return R;
}

/* ---------- jeda kirim ulang: 5, 10, 20, 40, 80, paling lama 120 detik, diacak sedikit supaya banyak HP tidak menyerbu bersamaan ---------- */
const bkfMs = (n) => Math.min(120000, 5000 * 2 ** Math.min(8, n - 1));
function syFail() { SY.fail = (SY.fail || 0) + 1; const d = Math.round(bkfMs(SY.fail) * (1 + Math.random() * 0.25)); SY.next = Date.now() + d; clearTimeout(SY.tm); SY.tm = setTimeout(() => { if (U) sync(); }, d); }
function syOk() { SY.fail = 0; SY.next = 0; clearTimeout(SY.tm); }
const syAuto = () => { if (SY.next && SY.next > Date.now() && SY.next - Date.now() <= 150000) return; sync(); };   // pemicu otomatis menunggu jeda; tombol "Kirim sekarang" tidak
const syNextTx = () => (SY.fail && SY.next > Date.now() ? 'Percobaan ke-' + SY.fail + ' gagal (' + (SY.err || 'tidak ada sinyal') + '). Dicoba lagi otomatis ' + new Date(SY.next).toLocaleTimeString('id-ID') + '.' : '');
const syJam = () => { const t = trustNow(), d = t ? Math.round((Date.now() - t) / 1000) : 0; return Math.abs(d) > 120 ? 'Jam HP ' + (d > 0 ? 'lebih cepat ' : 'lebih lambat ') + skTxt(d) + ' dari jam server. Nyalakan "Tanggal & waktu otomatis" di pengaturan HP.' : ''; };
const konfH = () => { const L = (S.konf || []).slice(-10).reverse(); return L.length ? `<h3>Diubah di dua HP</h3>${L.map((x) => `<div class="alg"><small>${tstr(x.t)} · ${esc(x.n)}</small><p>${esc(x.f)}: yang dipakai edit ${esc(x.w)}</p></div>`).join('')}` : ''; };

/* ---------- cicilan per nota ---------- */
function cicH(s) {
  const P = s.pays || [], dp = (s.pa || 0) - P.reduce((a, p) => a + p.amt, 0); if (!P.length && !(s.lebih || []).length) return ''; let sisa = s.tot - (s.rtot || 0) - dp;
  return `<div class="cic"><b>Riwayat pembayaran</b>${dp > 0 ? `<div><span>Dibayar di awal<small>${tstr(s.t)} · ${esc(s.u)}</small></span><b>${rp(dp)}</b></div>` : ''}${P.map((p, i) => { sisa -= p.amt; return `<div><span>Cicilan ${i + 1} · ${esc(p.m)}<small>${tstr(p.t)} · diterima ${esc(p.u)}</small></span><span><b>${rp(p.amt)}</b><small>sisa ${rp(Math.max(0, sisa))}</small></span></div>`; }).join('')}${(s.lebih || []).map((p) => `<div class="rd"><span>Kelebihan bayar, belum dibukukan<small>${tstr(p.t)} · diterima ${esc(p.u)}</small></span><b>${rp(p.amt)}</b></div>`).join('')}</div>`;
}

/* ---------- foto produk ---------- */
const fotoP = (p) => (p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" onerror="this.replaceWith(${esc(JSON.stringify(inisial(p.n)))})">` : inisial(p.n));
const inisial = (n) => esc((String(n || '').match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase());

/* ---------- menu yang jadi hak peran ini tapi sedang mati: tampil terkunci beserta alasannya. Menu peran lain tidak disebut sama sekali ---------- */
function menuLock() {
  const bh = BIZHIDE[S.set.biz || 'retail'] || new Set(), D = new Set((U.r == 'owner' ? PKGHI : DEFPERM[U.r] || '').split(' '));
  const L = ORDER.filter((k) => D.has(k) && !can(k) && !bh.has(k)).map((k) => [k, pkgHas(k) ? 'Dimatikan pemilik' : 'Tidak ada di paket ini']); if (!L.length) return '';
  return `<details class="mlk"><summary>${ico('lock')} ${L.length} menu terkunci</summary>${L.map(([k, w]) => `<div><i>${pIco(k)}</i><span><b>${esc(pgName(k))}</b><small>${w}</small></span></div>`).join('')}</details>`;
}

/* ---------- papan ketik terbuka: bar bawah, keranjang & chat minggir supaya tidak menutupi kolom yang diisi ---------- */
(() => {
  let H = 0, W = 0; const vv = window.visualViewport;
  const f = () => { const h = vv ? vv.height * (vv.scale || 1) : innerHeight, a = document.activeElement; if (W != innerWidth) { W = innerWidth; H = 0; } H = Math.max(H, h); document.documentElement.classList.toggle('kbo', !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|file|button|range)$/.test(a.type) && H - h > 140); };
  (vv || window).addEventListener('resize', f); addEventListener('resize', f); addEventListener('focusin', () => setTimeout(f, 250)); addEventListener('focusout', () => setTimeout(f, 120)); f(); // tinggi layar penuh dicatat sebelum papan ketik pertama kali muncul
})();
