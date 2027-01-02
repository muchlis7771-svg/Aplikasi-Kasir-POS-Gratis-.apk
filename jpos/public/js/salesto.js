'use strict';
/* ============ SALES TO (Taking Order murni) ============
   Kejadian (disimpan di tabel ev yang sudah ada, tanpa tabel baru):
   to  = order dari sales_to. TIDAK mengurangi stok, tidak membuat piutang / jurnal.
   top = admin menandai status cetak · tox = TO dibatalkan · nor = No Order · rks = penugasan & jadwal outlet
   Dua status yang berdiri sendiri:
   status_cetak_admin : belum_dicetak | sudah_dicetak           → disimpan di S.to[].status_cetak_admin
   status_order       : to_tersimpan | diproses_dropping | terkirim | batal → toStat(t), dibaca dari nota & pengantarannya
   Admin memproses TO → jadi nota penjualan biasa bernomor 'sale-'+nomor TO. Nomor yang pasti ini mencegah satu TO menjadi dua nota. */
const TOC = { belum_dicetak: ['Belum dicetak admin', 'o'], sudah_dicetak: ['Sudah dicetak admin', 'g'] };
const TOS = { to_tersimpan: ['TO tersimpan', ''], diproses_dropping: ['Diproses dropping', 'o'], terkirim: ['Terkirim', 'g'], batal: ['Batal', 'r'] };
const RKST = { scheduled_today: ['Jadwal hari ini', 'o'], completed: ['Sudah dikunjungi', 'g'], no_order_valid: ['No order (sah)', 'g'], overdue: ['Terlewat', 'r'], upcoming: ['Belum waktunya', ''], unset: ['RKS belum diatur', ''] };
const TOK = ['to', 'top', 'tox', 'nor', 'rks', 'wil'];
const lc = (s) => String(s || '').toLowerCase(), isTO = () => !!U && U.r == 'sales_to', isFS = () => !!U && (U.r == 'sales' || U.r == 'kanvas'), isRK = () => isTO() || isFS(), toBoss = () => !!U && (U.r == 'owner' || U.r == 'admin');
const toBump = () => { S.toV = (S.toV || 0) + 1; TOX = null; };
let TOX = null, TOMUTE = 0;
/* Sales & Kanvas memakai layar yang sama dengan Sales TO (RKS harian, peta, potensi, No Order, terlewat). Bedanya hanya transaksinya:
   Sales TO = Taking Order, stok belum berubah · Sales = nota, stok GUDANG berkurang · Kanvas = nota, stok MOBIL berkurang */
const FW = () => (isTO() ? { b: 'Buat TO', k: 'Keranjang TO', v: 'nilai TO', s: 'stok gudang' } : U && U.r == 'kanvas' ? { b: 'Jual', k: 'keranjang', v: 'nilai penjualan', s: 'stok mobil Anda' } : { b: 'Order', k: 'keranjang', v: 'nilai order', s: 'stok gudang' });
const toFind = (no) => (S.to || []).find((x) => x.no == no);

Ap.to = (e) => {
  S.to = S.to || []; if (e.r != 'sales_to' || !Array.isArray(e.L) || S.to.some((x) => x.no == e.no)) return;
  S.to.push({ ...e, pa: 0, status_cetak_admin: 'belum_dicetak' }); toBump();
  if (!TOMUTE) notif(e, 'to', '📝 TO baru ' + (e.cn || '') + ' ' + rp(e.tot) + ' dari ' + e.u + ' — menunggu cetak admin');
};
Ap.top = (e) => { if (e.r != 'owner' && e.r != 'admin') return; const t = toFind(e.to); if (!t) return; t.status_cetak_admin = e.v ? 'sudah_dicetak' : 'belum_dicetak'; t.pby = e.v ? e.u : ''; t.pt = e.v ? e.t : 0; toBump(); };
// batal oleh admin / pembuatnya. Bila nota sudah terbit, notanya yang berlaku (lihat toStat), apa pun urutan kedatangannya
Ap.tox = (e) => { const t = toFind(e.to); if (!t || !(e.r == 'owner' || e.r == 'admin' || lc(e.u) == lc(t.u))) return; t.x = 1; t.xby = e.u; t.xt = e.t; t.xw = String(e.why || '').slice(0, 120); toBump(); if (!TOMUTE) notif(e, 'to', '❌ TO ' + (t.cn || '') + ' ' + rp(t.tot) + ' dibatalkan ' + e.u + (t.xw ? ' — ' + t.xw : '')); };
Ap.nor = (e) => { S.nor = S.nor || []; if (!NORW[e.why] || !e.cid || S.nor.some((x) => x.no == e.no)) return; S.nor.push({ no: e.no, t: e.t, u: e.u, cid: e.cid, cn: e.cn, why: e.why, note: String(e.note || '').slice(0, 160), ci: e.ci || '' }); toBump(); };
Ap.rks = (e) => {
  const boss = e.r == 'owner' || e.r == 'admin';
  for (const x of Array.isArray(e.L) ? e.L : []) {
    const c = cust(x.id); if (!c || (!boss && !(e.r == 'sales_to' && lc(c.by) == lc(e.u) && !c.rks_freq))) continue;
    if ('to' in x) c.sales_to_id = boss ? (x.to === null ? undefined : String(x.to || '')) : e.u;
    if ('f' in x) { const a = [c.rks_freq, c.rks_day, rksWeeksOf(c).join()].join('|'); c.rks_freq = RKSF[x.f] ? x.f : ''; c.rks_weeks = Array.isArray(x.w) ? x.w.map(Number) : []; c.rks_weeks = rksWeeksOf(c); c.rks_day = +x.d >= 1 && +x.d <= 6 ? +x.d : 0; if (a != [c.rks_freq, c.rks_day, rksWeeksOf(c).join()].join('|') || !c.rks_since) c.rks_since = e.t; }
  }
  if (boss) fqApply(e);
  toBump();
};
// perangkat yang baru diperbarui: susun ulang catatan TO yang lewat saat masih memakai versi lama (dipanggil sekali dari sync)
async function toCatchup() {
  const S0 = S, A = []; let since = 0;
  for (let more = true; more;) { const r = await api('/api/ev?k=to&since=' + since); if (S !== S0) return; if (r.items.some((e) => !TOK.includes(e.k) && !/^rst/.test(e.k))) return; A.push(...r.items); since = r.cur; more = r.more; }
  const own = S.eq.filter((e) => TOK.includes(e.k) && !A.some((x) => x.no == e.no)); S.to = []; S.nor = []; TOMUTE = 1;
  try { for (const e of [...A, ...own]) { if (/^rst/.test(e.k)) { if (e.k == 'rstAll' || (e.parts || []).includes('penjualan')) S.to = []; continue; } S.done[e.no] = 1; try { Ap[e.k](e); } catch (x) { console.error('TO', e.no, x); } } } finally { TOMUTE = 0; }
  S.toCk = 3; toBump(); return A.length;
}

/* ---------- indeks (dihitung ulang paling sering tiap 2 detik) ---------- */
function toIdx() {
  const k = [SID, U ? U.n + U.r : '', S.toV || 0, S.sales.length, S.att.length, S.c.length, (S.staff || []).length].join('|'), now = Date.now(); if (TOX && TOX.k == k && now - TOX.at < 2000) return TOX;
  const X = { k, at: now, sale: {}, V: {}, H: {}, P: {}, nO: 0, who: new Set(), st: {}, mem: {} }, V = (cid, o) => (X.V[cid] = X.V[cid] || []).push(o), H = (cid, o) => (X.H[cid] = X.H[cid] || []).push(o);
  for (const s of S.sales) if (s.to) X.sale[s.to] = s;
  (S.staff || []).forEach((u) => u.role == 'sales_to' && X.who.add(u.name)); (S.users || []).forEach((u) => u.r == 'sales_to' && ![...X.who].some((n) => lc(n) == lc(u.n)) && X.who.add(u.n)); X.low = new Set([...X.who].map(lc)); X.fs = new Map(); (S.staff || []).forEach((u) => (u.role == 'sales' || u.role == 'kanvas') && X.fs.set(lc(u.name), u.name)); (S.users || []).forEach((u) => (u.r == 'sales' || u.r == 'kanvas') && !X.fs.has(lc(u.n)) && !X.low.has(lc(u.n)) && X.fs.set(lc(u.n), u.n)); X.my = isFS() ? new Set(S.sales.filter((s) => s.cu && s.u == U.n).map((s) => s.cu)) : null;
  for (const t of S.to || []) { const st = (X.st[t.no] = toStat(t, X)); if (st == 'batal') continue; V(t.cu, { t: t.t, u: t.u, k: 'to', cid: t.cu }); H(t.cu, { t: t.t, tot: t.tot, net: t.sub - t.disc, L: t.L, u: t.u }); }
  for (const s of S.sales) { if (!s.cu || s.to) continue; H(s.cu, { t: s.t, tot: s.tot - (s.rtot || 0), net: netSale(s), L: s.L, u: s.asu || s.u }); if (SLSR.includes(s.r)) V(s.cu, { t: s.t, u: s.u, k: 'to', cid: s.cu }); } // order lama sebelum pindah ke Sales TO tetap ikut riwayat
  for (const a of S.att) if (a.k == 'visit' && a.cid) V(a.cid, { t: a.t, u: a.u, k: 'visit', cid: a.cid });
  for (const n of S.nor || []) V(n.cid, { t: n.t, u: n.u, k: 'nor', cid: n.cid, why: n.why });
  for (const c in X.H) { X.nO++; X.H[c].sort((a, b) => a.t - b.t); for (const h of X.H[c]) for (const i of h.L || []) { const q = i.q - (i.rq || 0); if (i.free || q <= 0) continue; const p = (X.P[i.id] = X.P[i.id] || {}); (p[c] = p[c] || []).push({ t: h.t, q }); } }
  return (TOX = X);
}
function toStat(t, X) {
  const s = (X || toIdx()).sale[t.no]; if (s) return s.kirim && !(s.dl && s.dl.st == 'selesai') ? 'diproses_dropping' : 'terkirim';
  return t.x || (S.done || {})['sale-' + t.no] ? 'batal' : 'to_tersimpan'; // nota pernah terbit lalu dihapus pemilik = batal
}
/* ---------- satu-satunya penentu "outlet milik siapa" (dipakai Beranda, Outlet, Analisa, dan admin) ---------- */
function toOwner(c) { if (isFS() && (lc(c.sl) == lc(U.n) || toIdx().my.has(c.id) || (!c.sl && lc(c.by) == lc(U.n)))) return U.n; /* Sales / Kanvas: sama dengan "Outlet saya" di Beranda mereka */ if (c.sales_to_id != null) return c.sales_to_id; return c.sl && (toIdx().low.has(lc(c.sl)) || (isTO() && lc(c.sl) == lc(U.n))) ? c.sl : ''; } // sales_id lama (sl) tetap berlaku sampai admin mengganti
// penanggung jawab rute: Sales TO, atau Sales / Kanvas bila outlet itu tidak dipegang Sales TO
function fqOwn(c) { const o = toOwner(c); if (o) return o; const F = toIdx().fs; return F.get(lc(c.sl || c.by)) || ''; }
const toMine = (c, n) => !!c && lc(fqOwn(c)) == lc(n || U.n) && !!(n || U.n);
const toOuts = (n) => S.c.filter((c) => !c.x && !c.tbl && toMine(c, n));
const toFree = () => S.c.filter((c) => !c.x && !c.tbl && !fqOwn(c) && !c.sl); // belum ada penanggung jawab sama sekali
const toAv = (p) => (U && U.r == 'kanvas' ? vanQ(U.n, p.id) : Array.isArray(p.rcp) && p.rcp.length ? pStock(p) : Math.min(pStock(p), whFree(p.id))); // stok gudang tanpa barang di mobil kanvas; untuk peran Kanvas = stok mobilnya sendiri
// bagian belanja outlet yang bisa dipenuhi stok gudang (TO selalu dikirim dari gudang)
function toFill(c, X) { const L = []; for (const id in X.P) { const h = X.P[id][c.id]; if (!h) continue; const p = prod(id); if (!p || p.x) continue; const l = h.slice(-3), q = Math.max(1, Math.round(l.reduce((a, x) => a + x.q, 0) / l.length)); L.push({ q, val: q * (p.pr || 0), av: toAv(p) }); } return L.length ? kjFit(L).fill : 1; }
function toRks(c) { const X = toIdx(), m = X.mem; if (m[c.id]) return m[c.id]; const o = lc(fqOwn(c)), H = X.H[c.id] || [], V = (X.V[c.id] || []).filter((v) => !o || lc(v.u) == o); const P0 = rksPotential(c, H, X.at); return (m[c.id] = { ...rksState(c, V, X.at, fqOff), ...P0, pot0: P0.pot, pot: Math.round((P0.pot * toFill(c, X)) / 1000) * 1000, H }); }
const toVis = (f, t, u) => Object.values(toIdx().V).flat().filter((v) => v.t >= f && v.t <= t && (!u || lc(v.u) == lc(u)));
const toVal = (f, t, u) => Object.values(toIdx().H).flat().filter((h) => h.t >= f && h.t <= t && lc(h.u) == lc(u)).reduce((a, h) => a + h.net, 0);
function toDay(u) { const [f, t] = todayR(), O = toOuts(u), V = toVis(f, t, u), seen = new Set(V.map((v) => v.cid)), plan = O.filter((c) => toRks(c).today); return { O, plan, done: plan.filter((c) => seen.has(c.id)).length, left: plan.filter((c) => !seen.has(c.id)), late: O.filter((c) => toRks(c).overdue_flag), ...rksMetric(V), val: toVal(f, t, u) }; }
const toOpenCr = (cid) => (S.to || []).filter((t) => t.cu == cid && t.pay == 'Piutang' && toStat(t) == 'to_tersimpan').reduce((a, t) => a + t.tot, 0);
const crXo = (cid) => (isTO() && cid ? toOpenCr(cid) : 0); // TO kredit yang belum jadi nota ikut dihitung ke limit
const toHist = (cid) => (toIdx().H[cid] || []).slice().reverse();
/* ---------- SKU gap ---------- */
function toGap(c, n = 6) {
  const X = toIdx(), now = X.at, R0 = toRks(c), nO = R0.H.length, cyc = R0.cyc || 14, out = [];
  for (const p of S.p) {
    if (p.x || p.ing) continue; const av = toAv(p); if (av <= 0) continue; const P = X.P[p.id]; if (!P) continue; const h = P[c.id];
    if (h) { const l = h.reduce((a, x) => (x.t > a.t ? x : a), h[0]), f = Math.min(...h.map((x) => x.t)), int = h.length > 1 ? Math.max(1, (l.t - f) / 864e5 / (h.length - 1)) : cyc, due = (l.t + int * 864e5 - now) / 864e5; if (due > 3) continue; const q = Math.max(1, Math.round(h.slice(-3).reduce((a, x) => a + x.q, 0) / Math.min(3, h.length))), few = nO >= 3 && h.length / nO <= 1 / 3; out.push({ id: p.id, n: p.n, q: Math.min(q, av), av, why: few ? 'jarang' : 'waktunya', r: few ? 1 : 0, val: Math.min(q, av) * p.pr, tx: few ? 'jarang dibeli, ' + h.length + ' dari ' + nO + ' order' : due <= -0.5 ? 'lewat ' + Math.round(-due) + ' hari dari kebiasaan' : 'sudah waktunya' }); }
    else { const k = Object.keys(P).length, pen = X.nO ? k / X.nO : 0; if (k < 2 || pen < 0.25) continue; const Q = Object.values(P).map((L) => L[L.length - 1].q).sort((a, b) => a - b), q = Math.max(1, Q[Q.length >> 1]); out.push({ id: p.id, n: p.n, q: Math.min(q, av), av, why: 'belum', r: 2 - pen, val: Math.min(q, av) * p.pr, tx: 'belum pernah beli, dibeli ' + Math.round(pen * 100) + '% outlet lain' }); }
  }
  const pick = (w) => out.filter((x) => x.why == w).sort((a, b) => a.r - b.r || b.val - a.val), W = pick('waktunya'), G = [...pick('belum'), ...pick('jarang')], g = Math.min(G.length, Math.max(2, n - W.length)); return [...W.slice(0, n - g), ...G.slice(0, g)];
}
/* ---------- keranjang TO ---------- */
function toPut(cid, L) {
  if (cart.length && cCu != cid) { if (!confirm('Keranjang berisi order outlet lain dan akan diganti. Lanjutkan?')) return; resetCart(); }
  const skip = []; let n = 0;
  for (const i of L) { const p = prod(i.id), mx = !p || p.x ? 0 : toAv(p), x = cart.find((y) => y.id == i.id && !y.free), q = Math.min(i.q, mx); if (q < 1) { skip.push(p ? p.n : i.id); continue; } if (x) x.q = Math.max(x.q, q); else cart.push({ id: i.id, q, ld: '' }); n++; }
  orderFor(cid); setTimeout(() => cartOpen(true), 100); toast(n + ' produk masuk ke ' + FW().k + (skip.length ? ' · stok kosong: ' + skip.join(', ') : ''), 3500);
}
const toPutGap = (cid, one) => { const c = cust(cid); if (!c) return; const G = toGap(c); toPut(cid, one ? G.filter((x) => x.id == one) : G); };
const toDK = () => 'jpos:todr:' + SID + ':' + lc(U && U.n); let TODL = '';
function toDraftSave() { if (!isRK() || TODL != toDK()) return; if (cart.length) LS.set(toDK(), { cart, cCd, cCdRp, cPay, cCu, cNote, t: Date.now() }); else LS.del(toDK()); }
function toDraftLoad() { if (!isRK() || TODL == toDK()) return; TODL = toDK(); const d = LS.get(TODL, null); if (!d || cart.length || !Array.isArray(d.cart) || !d.cart.length) return; ({ cart, cCd, cPay, cCu, cNote } = d); cCdRp = d.cCdRp || 0; toast((isTO() ? 'Draft TO' : 'Draft order') + (cCu && cust(cCu) ? ' ' + cust(cCu).n : '') + ' dipulihkan', 3500); }
document.addEventListener('visibilitychange', () => { if (document.hidden) toDraftSave(); });
function mkTO(o, t, by) { // {items,cd,cdRp,pay,cu,note,ovr,crw,no}
  const a = by || U; if (a.r != 'sales_to') throw new Error('Hanya untuk peran Sales TO'); if (!o.items.length) throw new Error('Keranjang kosong'); const c = o.cu ? cust(o.cu) : null; if (!c) throw new Error('Pilih outlet pelanggan dulu');
  for (const i of o.items) { const p = prod(i.id); if (!p) throw new Error('Produk tidak ditemukan'); if (!by && pStock(p) < i.q) throw new Error('Stok ' + p.n + ' kurang (sisa ' + pStock(p) + ')'); }
  let ci = ''; if (!by) { const cur = openCI(a.n); if (ciNeeded() && (!cur || cur.cid != c.id)) throw new Error('Check-in dulu di outlet ' + c.n + ' (radius ' + distStr(CIR()) + ') sebelum membuat TO'); if (cur && cur.cid == c.id) ci = cur.no; }
  const r = calc(o.items, o.cd, o.cdRp);
  if (o.pay == 'Piutang') { if (c.term != 'kredit') throw new Error('Outlet ini hanya boleh bayar tunai (belum diberi fasilitas kredit oleh pemilik)'); const K = credChk(c.id, r.tot, toOpenCr(c.id)); if (!by && K.why.length && !o.ovr) throw new Error(credMsg(K) + ' — butuh persetujuan pemilik'); }
  const tm = t || Date.now(), ev = emit('to', { tot: r.tot, sub: r.sub, disc: r.disc, cdA: r.cdA, cd: o.cd || '', cdRp: r.cdFlat || 0, tax: r.tax, L: r.lines.map(({ hc, ...l }) => l), pay: o.pay, cu: c.id, cn: c.n, due: o.pay == 'Piutang' ? tm + (c.tempo || 30) * 864e5 : 0, note: o.note || '', ppn: S.set.ppn || 0, ...(ci ? { ci } : {}), ...(o.ovr ? { ovr: o.ovr } : {}), ...(o.crw ? { crw: o.crw } : {}), ...(o.no ? { no: o.no } : {}) }, tm, by);
  return toFind(ev.no);
}
async function toBayar() {
  if (!(await stkLiveWarn(cartItems()))) return; const gate = await credGate(calc(cartItems(), cCd, cCdRp).tot); if (!gate) return;
  const t = mkTO({ items: cartItems(), cd: cCd, cdRp: cCdRp, pay: cPay, cu: cCu, note: cNote, ...gate }); resetCart(); toDraftSave(); LS.del(toDK()); R(); toDone(t);
}
function toDone(t) {
  const m = modal(`<div class="tocn">${ico('check')}<h3>TO tersimpan</h3><b>${esc(t.cn)}</b><small class="mu">${esc(t.no)} · ${t.L.reduce((a, i) => a + i.q, 0)} item</small><h2>${rp(t.tot)}</h2>${toChips(t)}</div><small class="mu">${S.srv && (!canNet() || S.eq.some((e) => e.no == t.no)) ? 'Tersimpan di HP dan terkirim otomatis saat ada sinyal. ' : ''}TO ini sudah dihitung sebagai kunjungan dan EC Anda, walau admin belum mencetaknya.</small>
<button class="pr" id="tw">${ico('wa')} Bagikan ringkasan TO</button><div class="fm2"><button class="gh" id="th">Riwayat TO</button><button class="gh" id="tx">Selesai</button></div>`);
  $('#tw', m).onclick = () => toShare(t.no); $('#th', m).onclick = () => { m.close(); go('toh'); }; $('#tx', m).onclick = () => m.close();
}
const toDisc = (l) => [l.tier ? 'grosir ' + l.tier + '%' : '', l.ld ? 'sales ' + l.ld + '%' : ''].filter(Boolean).join(' + ');
const toDiscH = (r) => { const D = r.lines.filter((l) => l.dd > 0); return D.length || r.cdA ? `<details class="todc" open><summary>Ringkasan diskon <b class="gr">−${rp(r.disc)}</b></summary>${D.map((l) => `<div class="row"><small>${esc(l.n)} <span class="mu">${esc(toDisc(l))}</span></small><small>−${rp(l.dd)}</small></div>`).join('')}${r.cdPct ? `<div class="row"><small>Diskon nota ${esc(cCd)}%</small><small>−${rp(r.cdPct)}</small></div>` : ''}${r.cdFlat ? `<div class="row"><small>Diskon nota / promo</small><small>−${rp(r.cdFlat)}</small></div>` : ''}</details>` : ''; };
const toText = (t) => ['*Taking Order ' + (S.name || '') + '*', t.no + ' · ' + tstr(t.t), 'Outlet: ' + t.cn, 'Sales: ' + t.u, '-'.repeat(24), ...t.L.map((i) => i.n + '\n  ' + i.q + ' × ' + rp(i.p) + (i.free ? ' (bonus)' : (i.dd ? ' −' + rp(i.dd) + (toDisc(i) ? ' (' + toDisc(i) + ')' : '') : '') + ' = ' + rp(i.p * i.q - i.dd))), '-'.repeat(24), 'Subtotal ' + rp(t.sub), t.disc ? 'Diskon −' + rp(t.disc) : '', t.tax ? 'PPN ' + rp(t.tax) : '', '*TOTAL ' + rp(t.tot) + '*', 'Rencana bayar: ' + (t.pay == 'Piutang' ? 'Kredit' : t.pay), t.note ? 'Catatan: ' + t.note : '', 'Ini ringkasan pesanan, belum faktur.'].filter(Boolean).join('\n');
function toShare(no) { const t = toFind(no); if (!t) return; const c = cust(t.cu); if (c && c.ph) { const m = modal(`<h3>Bagikan ringkasan TO</h3><button class="pr" id="a">${ico('wa')} WhatsApp ${esc(c.n)}</button><button class="gh" id="b">Aplikasi lain / salin teks</button>`); $('#a', m).onclick = () => { m.close(); window.open(waLink(c.ph, toText(t)), '_blank'); }; $('#b', m).onclick = () => { m.close(); shareText('Taking Order', toText(t)); }; } else shareText('Taking Order', toText(t)); }
/* ---------- No Order ---------- */
function toNor(cid) {
  const c = cust(cid); if (!c) return; const cur = openCI(U.n); if (ciNeeded() && (!cur || cur.cid != cid)) return alertBox('Check-in dulu di ' + c.n + '. No Order hanya sah bila Anda benar-benar ada di outlet.');
  const m = modal(`<h3>No Order · ${esc(c.n)}</h3><small class="mu">Tetap dihitung kunjungan valid, tidak dihitung EC.</small><div class="tonr">${Object.entries(NORW).map(([k, n]) => `<button class="gh" data-w="${k}">${n}</button>`).join('')}</div><input id="nn" maxlength="160" placeholder="Catatan (opsional), mis. harga pesaing 34.000"><button class="pr" id="ok" disabled>Simpan No Order</button>`); let w = '';
  $$('[data-w]', m).forEach((b) => (b.onclick = () => { w = b.dataset.w; $$('[data-w]', m).forEach((x) => x.classList.toggle('a', x == b)); $('#ok', m).disabled = false; }));
  $('#ok', m).onclick = () => { if (!w) return; emit('nor', { cid, cn: c.n, why: w, note: $('#nn', m).value.trim(), ci: cur && cur.cid == cid ? cur.no : '' }); m.close(); toast('No Order dicatat: ' + NORW[w]); R(); };
}
/* ---------- potongan tampilan ---------- */
const chip = (x) => `<span class="chip ${x[1]}">${x[0]}</span>`, toChips = (t) => `<span class="tochs">${chip(TOC[t.status_cetak_admin])}${chip(TOS[toStat(t)])}</span>`;
// JKS otomatis: Sales TO cukup melihat tanggal kunjungan, F1–F4 hanya untuk admin
const toAuto = () => isRK() && !!(S.frc && S.frc.on && S.frc.jks != 'manual');
const rksWhen = (c) => { if (!rksOk(c)) return 'Belum dijadwalkan'; const r = toRks(c); if (r.today) return 'Hari ini'; const d = r.next && new Date(r.next.d); return d ? RKSD[d.getDay()] + ', ' + d.getDate() + ' ' + d.toLocaleDateString('id-ID', { month: 'short' }) : 'Setiap ' + RKSD[c.rks_day]; };
const rksTx = (c) => (toAuto() ? rksWhen(c) : rksOk(c) ? c.rks_freq + ' · ' + rksWeeksOf(c).map((w) => 'W' + w).join(', ') + ' · ' + RKSD[c.rks_day] : 'RKS belum diatur');
const rksChip = (c) => { const r = toRks(c), x = RKST[r.st]; return chip(r.st == 'overdue' && r.late ? ['Terlewat ' + r.late + ' hari', 'r'] : x); };
function toNet() { // status koneksi & antrean milik pengguna ini
  if (!S.srv) return ''; const q = S.eq.filter((e) => e.k != 'loc' && lc(e.u) == lc(U.n)), n = {}, N = { to: 'TO', sale: 'order', visit: 'check-in', vout: 'check-out', nor: 'No Order', kvr: 'permintaan barang' }; q.forEach((e) => { const k = N[e.k] || 'catatan lain'; n[k] = (n[k] || 0) + 1; }); const on = canNet() && SY.state != 'off';
  return `<button class="tonet ${on ? (q.length ? 'w' : 'g') : 'r'}" onclick="toSync()">${ico(on ? (q.length ? 'wait' : 'wifi') : 'wifi0')}<span>${on ? (q.length ? 'Mengirim ' : 'Online, semua data terkirim') : 'Offline' + (q.length ? '. Tersimpan di HP: ' : ', order tetap bisa disimpan')}${Object.entries(n).map(([k, v]) => v + ' ' + k).join(', ')}</span></button>`;
}
async function toSync() { if (!canNet()) return toast('Belum ada sinyal. Data aman di HP dan terkirim otomatis.'); await sync(); R(); toast(S.eq.length ? S.eq.length + ' data masih menunggu' : 'Semua data terkirim'); }
for (const ev of ['online', 'offline']) addEventListener(ev, () => { if (S && isRK() && V == 'dash' && !$('.md')) setTimeout(R, 50); });
function toBan(O) {
  const free = toFree().length, no = O.filter((c) => !rksOk(c)).length, L = [];
  if (!O.length) L.push('<b>Belum ada outlet atas nama Anda.</b> Minta admin membagikan outlet di menu Bagi Area.');
  if (free) L.push(`<b>${free} outlet belum punya penanggung jawab</b>, jadi tidak masuk target, Beranda, dan Analisa siapa pun. <button class="lnk" onclick="TOF.v=1;TOF.f='free';go('outlet')">Lihat</button>`);
  if (no) L.push(`<b>${no} outlet Anda belum punya jadwal RKS.</b> <button class="lnk" onclick="TOF.v=1;TOF.f='unset';go('outlet')">Lihat</button>`);
  return L.length ? `<div class="mwarn" style="margin-bottom:12px">${ico('warn')}<span>${L.join('<br>')}</span></div>` : '';
}
function toAct(c, full) {
  const cur = openCI(U.n), here = cur && cur.cid == c.id;
  return `<div class="toact">${here ? `<button class="gh a" onclick="orderFor('${c.id}')">${FW().b}</button><button class="gh" onclick="toNor('${c.id}')">No Order</button><button class="gh" onclick="checkOut()">Check-out</button>` : `<button class="gh a" onclick="checkIn('${c.id}')">Check-in</button><button class="gh" onclick="orderFor('${c.id}')">${FW().b}</button>${full ? `<button class="gh" onclick="toNor('${c.id}')">No Order</button>` : ''}`}${c.lat != null ? `<a class="gh" href="${esc(mapsUrl(c))}" target="_blank" rel="noopener">${ico('nav')} Maps</a>` : full ? '<button class="gh" disabled title="Outlet belum punya titik GPS">Tanpa titik</button>' : ''}${full && toRks(c).H.length ? `<button class="gh" onclick="reOrder('${c.id}')">${ico('redo')} Ulangi order</button>` : ''}</div>`;
}
const toLine = (c) => { const r = toRks(c); return `<div class="tol"><button class="toh" onclick="outletDetail('${c.id}')"><span><b>${esc(c.n)}</b><small class="mu">${esc(rksTx(c))}</small></span><span class="tor">${rksChip(c)}<small>${r.pot ? 'Potensi ' + rp(r.pot) : r.pot0 ? 'Potensi ' + rp(r.pot0) + ', stok kosong' : 'Belum ada order'}</small></span></button>${toAct(c)}</div>`; };
/* ---------- RKS harian di Beranda: outlet per hari, potensi omzet, dan peta rute ---------- */
const RKH = { d: 0, all: false, n: 6 }; let rkMap = null, rkNow = null;
const rkTx = (t, l) => new Date(t).toLocaleDateString('id-ID', l ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric' });
function rkPlan(O, T) { // outlet yang jadwalnya jatuh di tanggal T; aturannya sama dengan "Hari Ini" (rksState)
  const X = toIdx(), t0 = rksDay0(X.at), at = T == t0 ? X.at : T + 432e5;
  return O.filter((c) => { if (T == t0) return toRks(c).today; if (!rksOk(c)) return false; const o = lc(fqOwn(c)); return rksState(c, (X.V[c.id] || []).filter((v) => !o || lc(v.u) == o), at, fqOff).today; });
}
function rkPot(c, T) { const r = toRks(c), X = toIdx(); if (T == rksDay0(X.at)) return { pot: r.pot, full: r.pot0 }; const p = rksPotential(c, r.H, T + 432e5).pot; return { pot: Math.round((p * toFill(c, X)) / 1000) * 1000, full: p }; }
function rkBuild(D) {
  const t0 = rksDay0(Date.now()), days7 = []; for (let i = 0; i < 8; i++) { const d = new Date(t0); d.setDate(d.getDate() + i); const t = d.getTime(), L = rkPlan(D.O, t); if (!i || L.length) days7.push({ t, L }); }
  let sel = days7.find((x) => x.t == RKH.d); if (!sel) sel = days7[0].L.length ? days7[0] : days7[1] || days7[0]; const today = sel.t == t0, seen = today ? new Set(toVis(t0, Date.now(), U.n).map((v) => v.cid)) : new Set();
  const left = sel.L.filter((c) => !seen.has(c.id)), r = toRoute(left), go = left.slice().sort((a, b) => (r.i[a.id] ?? 1e9) - (r.i[b.id] ?? 1e9)), A = go.map((c, i) => ({ c, i: i + 1, ...rkPot(c, sel.t) })).concat(sel.L.filter((c) => seen.has(c.id)).map((c) => ({ c, done: 1, ...rkPot(c, sel.t) })));
  const S1 = {}; if (today) for (const x of A) if (x.done) S1[x.c.id] = (toIdx().H[x.c.id] || []).filter((h) => h.t >= t0 && lc(h.u) == lc(U.n)).reduce((a, h) => a + h.net, 0);
  return { days: days7, sel, today, A, r, got: S1, sum: A.reduce((a, x) => a + x.pot, 0), full: A.reduce((a, x) => a + (x.done ? x.pot : x.full), 0), left: A.filter((x) => !x.done).length, nogps: left.filter((c) => c.lat == null).length };
}
function rkRow(x, P) {
  const c = x.c, r = toRks(c), d = dTo(c), G = x.done ? [] : toGap(c, 3), out = outOf(c.id), od = out ? overdue(c.id) : 0, ad = [c.kec, c.ad].filter(Boolean)[0] || 'Alamat belum diisi', g = P.got[c.id];
  return `<div class="rkhr ${x.done ? 'dn' : ''}"><button class="toh" onclick="outletDetail('${c.id}')"><i class="rkn">${x.done ? '✓' : x.i}</i><span><b>${esc(c.n)}</b><small class="mu">${esc(ad)}${d != null ? ' · ' + distStr(d) : c.lat == null ? ' · tanpa titik GPS' : ''}</small></span><span class="tor"><b>${x.done ? (g ? rp(g) : 'Tanpa order') : x.pot || x.full ? rp(x.pot || x.full) : 'Belum ada order'}</b><small class="mu">${x.done ? (g ? FW().v : 'sudah dikunjungi') : x.pot ? 'potensi omzet' : x.full ? '<span class="or">potensi, stok kosong</span>' : 'tawarkan produk'}</small></span></button>
${x.done ? '' : `<div class="rkd">${r.H.length ? `<small>Order terakhir ${r.gap ? r.gap + ' hari lalu' : 'hari ini'}, rata-rata ${rp(r.avg)}${x.full > x.pot && x.pot ? '. <span class="or">Stok membatasi, bisa ' + rp(x.full) + '</span>' : ''}</small>` : ''}${G.length ? `<small>Tawarkan: ${G.map((i) => esc(i.n) + ' <b>×' + i.q + '</b>').join(', ')}</small>` : ''}${out ? `<small class="${od ? 'rd' : ''}">Piutang ${rp(out)}${od ? ', lewat tempo ' + rp(od) : ''}</small>` : ''}</div>${P.today ? toAct(c) : c.lat != null ? `<div class="toact"><a class="gh" href="${esc(mapsUrl(c))}" target="_blank" rel="noopener">${ico('nav')} Maps</a></div>` : ''}`}</div>`;
}
function rkDay(D) {
  if (!D.O.length) return ''; const P = (rkNow = rkBuild(D)), t0 = rksDay0(Date.now()), rt = P.r.list, shift = !P.today && !P.days[0].L.length && RKH.d != P.sel.t;
  return `<div class="cd rkc"><div class="row" style="margin:0"><h3 style="margin:0">RKS harian</h3><small class="mu">${rkTx(P.sel.t, 1)}</small></div>
<div class="fchips tofc rkhd" role="group" aria-label="Pilih hari">${P.days.map((x) => `<button class="${x.t == P.sel.t ? 'a' : ''}" aria-pressed="${x.t == P.sel.t}" onclick="RKH.d=${x.t};RKH.all=false;R()">${x.t == t0 ? 'Hari ini' : rkTx(x.t)} <b>${x.L.length}</b></button>`).join('')}</div>
${P.today ? '' : `<div class="mwarn rkwarn" role="status">${ico('warn')}<span><b>Ini rute ${rkTx(P.sel.t, 1)}, bukan hari ini.</b> ${shift ? (new Date().getDay() ? 'Hari ini tidak ada jadwal. ' : 'Hari Minggu libur rute. ') : ''}Check-in dan ${isTO() ? 'TO' : 'order'} yang dibuat sekarang tetap tercatat ${rkTx(t0, 1)}.</span></div>`}
${P.A.length ? `<div class="hwg"><div><small>Outlet</small><b>${P.A.length}</b></div><div><small>Potensi omzet</small><b>${P.sum || P.full ? rp(P.sum || P.full) : '-'}</b></div><div><small>${P.today ? 'Dikunjungi' : 'Jarak rute'}</small><b>${P.today ? P.A.length - P.left + ' / ' + P.A.length : P.r.km ? '± ' + P.r.km.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' km' : '-'}</b></div></div>
${P.full > P.sum ? `<div class="mwarn" style="margin:8px 0">${ico('warn')}<span>${P.sum ? 'Potensi penuh ' + rp(P.full) + ', tetapi ' + FW().s + ' belum cukup.' : 'Potensi ini belum bisa dijual karena ' + FW().s + ' kosong untuk barang yang biasa dibeli.'}${U.r == 'kanvas' ? ' <button class="lnk" onclick="mtForm({d:' + P.sel.t + ',rks:1})">Muat barang ke mobil</button>' : ''}</span></div>` : ''}${P.A.some((x) => x.c.lat != null) ? `<div class="map" id="rkmap" style="height:290px"></div><div class="wrap" style="margin:8px 0 4px">${rt.length ? `<a class="gh a" href="${esc(kjNavUrl(rt.slice(0, 10)))}" target="_blank" rel="noopener">${ico('nav')} Buka rute di Google Maps${rt.length > 10 ? ' (10 pertama)' : ''}</a>` : ''}<button class="gh" onclick="rkLoc(this)">${MYPOS ? 'Perbarui lokasi saya' : 'Mulai dari lokasi saya'}</button></div>` : ''}
<small class="mu">${rt.length > 1 ? 'Nomor mengikuti urutan rute terpendek' + (MYPOS ? ' dari lokasi Anda' : '') + (P.r.km ? ', ± ' + P.r.km.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' km garis lurus' : '') + '. ' : ''}${P.nogps ? P.nogps + ' outlet belum punya titik GPS, ditaruh paling akhir. ' : ''}Potensi mengikuti riwayat order dan ${FW().s}.</small>
${(RKH.all ? P.A : P.A.slice(0, RKH.n)).map((x) => rkRow(x, P)).join('')}${P.A.length > RKH.n ? `<button class="gh" style="width:100%" onclick="RKH.all=!RKH.all;R()">${RKH.all ? 'Ringkas' : 'Tampilkan ' + (P.A.length - RKH.n) + ' outlet lagi'}</button>` : ''}` : '<p class="mu">Belum ada jadwal rute 7 hari ke depan. Minta admin menerapkan RKS.</p>'}</div>`;
}
async function rkLoc(b) { b.disabled = true; b.textContent = 'Mencari lokasi…'; const p = await getPos(true); if (p) { p.t = Date.now(); MYPOS = p; } else toast('Lokasi tidak terbaca. Aktifkan GPS dan izin lokasi.', 4000); if (V == 'dash') R(); }
function rkDraw() {
  const el = $('#rkmap'), P = rkNow; if (!el || !P) return; if (!leafletOk()) { el.innerHTML = '<p class="mu" style="padding:14px">Peta tidak tersedia.</p>'; return; } if (rkMap) { try { rkMap.remove(); } catch (e) { } rkMap = null; }
  const G = P.A.filter((x) => x.c.lat != null), at = P.r.list.map((p) => [p.lat, p.lng]); rkMap = L.map(el, { scrollWheelZoom: false }).setView([G[0].c.lat, G[0].c.lng], 13); tiles(rkMap); const lay = [];
  if (at.length > 1 || (MYPOS && at.length)) lay.push(L.polyline(MYPOS ? [[MYPOS.lat, MYPOS.lng], ...at] : at, { color: '#2563eb', weight: 3, opacity: 0.75, dashArray: '6 6' }));
  for (const x of G.slice().reverse()) { const bg = x.done ? '#10b981' : toRks(x.c).overdue_flag ? '#dc2626' : '#22366e'; lay.push(L.marker([x.c.lat, x.c.lng], { icon: L.divIcon({ className: '', html: `<div class="rkp" style="background:${bg}">${x.done ? '✓' : x.i}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }) }).bindPopup(() => `<div class="jwp"><b>${x.done ? '' : x.i + '. '}${esc(x.c.n)}</b><div class="m">${x.done ? 'Sudah dikunjungi' : x.pot || x.full ? 'Potensi ' + rp(x.pot || x.full) + (x.pot ? '' : ', stok kosong') : 'Belum pernah order'}</div><div class="bt">${P.today && !x.done ? `<button class="gh a" onclick="checkIn('${x.c.id}')">Check-in</button>` : ''}<button class="gh" onclick="outletDetail('${x.c.id}')">Detail</button><a class="gh" target="_blank" rel="noopener" href="${esc(mapsUrl(x.c))}">Maps</a></div></div>`, { maxWidth: 230, minWidth: 170, className: 'jwpop' })); }
  if (MYPOS) lay.push(L.circleMarker([MYPOS.lat, MYPOS.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).bindPopup('Lokasi saya')); const g = L.featureGroup(lay).addTo(rkMap); rkMap.fitBounds(g.getBounds().pad(0.15), { maxZoom: 15 }); setTimeout(() => { try { rkMap && document.body.contains(rkMap._container) && rkMap.invalidateSize(); } catch (e) { } }, 200);
}
/* ---------- Beranda ---------- */
function dashTO() {
  toDraftLoad();
  return arScope(() => {
    const D = toDay(U.n), [m0, m1] = monthR(), mv = toVal(m0, m1, U.n), M = rksMetric(toVis(m0, m1, U.n)), tg = tgtOf(ymNow(), U.n).filter((x) => x.ty == 'omzet').reduce((a, x) => a + x.v, 0), wi = workInfo(ymNow()), pct = tg ? Math.round(mv / tg * 100) : 0, need = tg && wi.left ? Math.max(0, tg - (mv - D.val)) / wi.left : 0;
    const wait = (S.to || []).filter((t) => lc(t.u) == lc(U.n) && t.status_cetak_admin == 'belum_dicetak' && toStat(t) != 'batal').length, pot = D.left.reduce((a, c) => a + toRks(c).pot, 0), cur = openCI(U.n), late = D.late.slice().sort((a, b) => toRks(b).late - toRks(a).late);
    return toNet() + (cur && cust(cur.cid) ? `<div class="cd tocur"><small>Sedang check-in sejak ${hm(cur.t)}</small><b>${esc(cur.cn)}</b>${toAct(cust(cur.cid))}</div>` : '')
      + rkDay(D) + heroCard('Realisasi TO bulan ini', rp(mv), tg ? pct + '% dari target ' + rp(tg) : 'Target omzet bulan ini belum diatur admin', null, [['TO hari ini', rp(D.val)], ['Perlu per hari', tg ? rp(Math.round(need)) : '-'], ['Outlet saya', D.O.length]], days(7).map((d) => { const x = new Date(d.k + 'T00:00:00').getTime(); return { l: d.l, v: toVal(x, x + 864e5 - 1, U.n) }; })) + (tg ? `<div class="tobar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100, pct)}%"></i></div>` : '')
      + toBan(D.O)
      + `<div class="kpx">${kpi([['Kunjungan valid', D.visits + ' / ' + D.plan.length, D.done + ' dari jadwal RKS hari ini', "TOF.v=1;TOF.f='today';go('outlet')"], ['Effective Call', D.ec, 'outlet yang order'], ['Hit Rate', D.hit + '%', 'EC ÷ kunjungan valid'], ['Potensi hari ini', rp(pot), D.left.length + ' outlet belum didatangi', "ANA.tab='to';TOA.f='today';go('ana')"], ['Belum dicetak admin', wait, wait ? 'tetap sah & dihitung' : 'tidak ada antrean', "TOH.c='belum_dicetak';TOH.s='';go('toh')", wait > 0], ['Terlewat', late.length, 'outlet lewat jadwal', "TOF.v=1;TOF.f='overdue';go('outlet')"]])}</div>`
      + tiles2([['outlet', '📍', 'RKS hari ini', "TOF.v=1;TOF.f='today';go('outlet')", '#22366e', D.left.length || ''], ['outlet', '🚩', 'Check-in', 'toNear()', '#00b894'], ['pos', '📝', 'Buat TO', 0, '#ff9f43'], ['ana', '🎯', 'Saran order', "ANA.to=1;ANA.tab='order';go('ana')", '#4f46e5'], ['toh', '📋', 'Riwayat TO', 0, '#0891b2'], ['prod', '📦', 'Stok produk', 0, '#b45309'], ['tgt', '🏁', 'Target saya', 0, '#7c3aed'], ['kiosMap', '🗺️', 'Peta kios', 0, '#0f766e'], ['retur', '↩️', 'Retur', 0, '#ef4444'], ['abs', '🕒', 'Absen', 0, '#20bf6b']])
      + (late.length ? `<div class="cd"><h3>Terlewat, perlu dikejar</h3>${late.slice(0, 4).map(toLine).join('')}</div>` : '')
      + `<div class="cd"><h3>Bulan ini</h3>${row('Kunjungan valid', M.visits)}${row('Effective Call', M.ec)}${row('Hit Rate', M.hit + '%')}${row('Piutang outlet saya', rp(D.O.reduce((a, c) => a + outOf(c.id), 0)))}<small class="mu">Realisasi = nilai TO setelah diskon, tanpa PPN dan tanpa TO batal.</small></div>`;
  });
}
// tambahan di Beranda Sales & Kanvas (js/dash.js › dashSales). Isi Beranda lama tetap ada, ini hanya disisipkan.
function fsTop() {
  toDraftLoad(); return arScope(() => { const D = toDay(U.n), cur = openCI(U.n), c = cur && cust(cur.cid); return toNet() + (c ? `<div class="cd tocur"><small>Selesaikan kunjungan</small><b>${esc(c.n)}</b>${toAct(c)}</div>` : '') + rkDay(D) + toBan(D.O); });
}
function fsMid() {
  return arScope(() => {
    const D = toDay(U.n), M = rksMetric(toVis(...monthR(), U.n)), pot = D.left.reduce((a, c) => a + toRks(c).pot, 0), late = D.late.slice().sort((a, b) => toRks(b).late - toRks(a).late); if (!D.O.length) return '';
    return `<div class="kpx">${kpi([['Kunjungan valid', D.visits + ' / ' + D.plan.length, D.done + ' dari jadwal RKS hari ini', "TOF.v=1;TOF.f='today';go('outlet')"], ['Effective Call', D.ec, 'outlet yang order'], ['Hit Rate', D.hit + '%', 'EC ÷ kunjungan valid'], ['Potensi hari ini', rp(pot), D.left.length + ' outlet belum didatangi', "ANA.tab='to';TOA.f='today';go('ana')"], ['Nilai order hari ini', rp(D.val), 'setelah diskon, tanpa PPN'], ['Terlewat', late.length, 'outlet lewat jadwal', "TOF.v=1;TOF.f='overdue';go('outlet')"]])}</div>`
      + (late.length ? `<div class="cd"><h3>Terlewat, perlu dikejar</h3>${late.slice(0, 4).map(toLine).join('')}</div>` : '')
      + `<div class="cd"><h3>Kunjungan bulan ini</h3>${row('Kunjungan valid', M.visits)}${row('Effective Call', M.ec)}${row('Hit Rate', M.hit + '%')}</div>`;
  });
}
const fsTiles = () => { const D = toDay(U.n); return [['outlet', '📍', 'RKS hari ini', "TOF.v=1;TOF.f='today';go('outlet')", '#22366e', D.left.length || ''], ['outlet', '🚩', 'Check-in terdekat', 'toNear()', '#00b894'], ['ana', '🎯', 'Saran order', "ANA.tab='order';go('ana')", '#4f46e5'], ['prod', '📦', 'Stok produk', 0, '#b45309'], ['tgt', '🏁', 'Target saya', 0, '#7c3aed'], ['kiosMap', '🗺️', 'Peta kios', 0, '#0f766e']]; };
const fsSeg = () => `<div class="seg" style="margin-top:0"><button class="${TOF.v ? '' : 'a'}" aria-pressed="${!TOF.v}" onclick="TOF.v=0;R()">Semua outlet</button><button class="${TOF.v ? 'a' : ''}" aria-pressed="${!!TOF.v}" onclick="TOF.v=1;R()">Rute saya</button></div>`;
async function toNear() { TOF.v = 1; TOF.f = 'today'; go('outlet'); toast('Mengurutkan dari yang terdekat…', 1500); const p = await getPos(); if (p) { p.t = Date.now(); MYPOS = p; TOF.near = 1; if (V == 'outlet') R(); } }
/* ---------- Outlet F1–F4 ---------- */
const TOF = { v: 0, f: 'all', q: '', n: 30, near: 0 };
const TOFLT = { all: () => 1, F1: (c) => c.rks_freq == 'F1', F2: (c) => c.rks_freq == 'F2', F3: (c) => c.rks_freq == 'F3', F4: (c) => c.rks_freq == 'F4', today: (c) => toRks(c).today, overdue: (c) => toRks(c).overdue_flag, ar: (c) => outOf(c.id) > 0, unset: (c) => !rksOk(c) };
function toCard(c) {
  const r = toRks(c), out = outOf(c.id), od = overdue(c.id), d = dTo(c);
  return `<div class="cd toc"><button class="toh" onclick="outletDetail('${c.id}')"><span><b>${esc(c.n)}</b><small class="mu">${[d != null ? distStr(d) : '', c.ad || 'Alamat belum diisi'].filter(Boolean).map(esc).join(' · ')}</small></span><span class="tor">${rksChip(c)}</span></button>${fqBadge(c)}
<div class="tom"><span><small>${toAuto() ? 'Kunjungan berikutnya' : 'RKS'}</small><b>${esc(rksTx(c))}</b></span><span><small>Kunjungan terakhir</small><b>${r.last_visit_at ? dstr(r.last_visit_at) : 'Belum pernah'}</b></span><span><small>Potensi order</small><b>${r.pot ? rp(r.pot) : r.pot0 ? rp(r.pot0) + ' <small class="or">stok kosong</small>' : '-'}</b></span><span><small>Piutang</small><b class="${od ? 'rd' : ''}">${out ? rp(out) + (od ? ' · lewat tempo' : '') : '-'}</b></span></div>${toMine(c) ? toAct(c, 1) : '<small class="mu">Belum ada penanggung jawab. Minta admin menugaskannya.</small>'}</div>`;
}
function toOutlet() {
  toDraftLoad();
  return arScope(() => {
    const mine = toOuts(U.n), free = toFree(), q = lc(TOF.q), n = (k) => mine.filter(TOFLT[k]).length; if (TOF.f == 'free' && !free.length) TOF.f = 'all'; if (toAuto() && /^F\d$/.test(TOF.f)) TOF.f = 'all';
    const F = [['all', 'Semua', mine.length], ['today', 'Hari Ini', n('today'), 'o'], ['overdue', 'Overdue', n('overdue'), 'r'], ...(toAuto() ? [] : ['F1', 'F2', 'F3', 'F4'].map((f) => [f, f, n(f)])), ['ar', 'Piutang/Jatuh Tempo', n('ar')], ...(n('unset') ? [['unset', 'Tanpa RKS', n('unset')]] : []), ...(free.length ? [['free', 'Belum di-assign', free.length, 'r']] : [])];
    const rank = { scheduled_today: 0, overdue: 1, upcoming: 2, unset: 3, no_order_valid: 4, completed: 5 }, cur = openCI(U.n); let L = (TOF.f == 'free' ? free : mine.filter(TOFLT[TOF.f] || TOFLT.all)).filter((c) => arHit(c) && (!q || lc([c.n, c.kd, c.ad, c.kec, c.kab].join(' ')).includes(q)));
    TOF.L = L.map((c) => c.id); const rt = TOF.f == 'today' && !TOF.near ? toRoute(L.filter((c) => toRks(c).st == 'scheduled_today')).i : null, far = (c) => dTo(c) ?? 1e12; L = L.sort((a, b) => (cur ? (b.id == cur.cid) - (a.id == cur.cid) : 0) || (TOF.f == 'ar' ? overdue(b.id) - overdue(a.id) || outOf(b.id) - outOf(a.id) : TOF.near ? far(a) - far(b) : rank[toRks(a).st] - rank[toRks(b).st] || (rt ? (rt[a.id] ?? 1e9) - (rt[b.id] ?? 1e9) : 0)) || a.n.localeCompare(b.n));
    const ar = mine.reduce((a, c) => a + outOf(c.id), 0), odt = mine.reduce((a, c) => a + overdue(c.id), 0);
    return toBan(mine) + `<div class="kpx">${kpi([['Outlet saya', mine.length], ['Total piutang', rp(ar), odt ? 'lewat tempo ' + rp(odt) : 'tidak ada yang lewat tempo', "TOF.f='ar';R()", TOF.f == 'ar']])}</div>
<div class="cd"><div class="pbar2"><button class="gh pri" onclick="outletForm()">+ Outlet</button><button class="gh ${TOF.near ? 'on2' : ''}" onclick="TOF.near=TOF.near?0:1;TOF.near?updMyLoc():R()">${ico('nav')} ${TOF.near ? 'Urut jadwal' : 'Urut terdekat'}</button></div><input id="toq" placeholder="Cari nama, kode, atau alamat" value="${esc(TOF.q)}" oninput="TOF.q=this.value;clearTimeout(window.toqT);window.toqT=setTimeout(()=>{R();const i=$('#toq');if(i){i.focus();i.setSelectionRange(99,99)}},300)">
<div class="fchips tofc" role="group" aria-label="Filter outlet">${F.map((x) => `<button class="${TOF.f == x[0] ? 'a' : ''} ${x[2] ? x[3] || '' : ''}" aria-pressed="${TOF.f == x[0]}" onclick="TOF.f='${x[0]}';TOF.n=30;R()">${x[1]} <b>${x[2]}</b></button>`).join('')}</div>${arFilH(mine)}<button class="gh" style="width:100%" onclick="oMap=!oMap;R()">${ico('kiosMap')} ${oMap ? 'Sembunyikan peta' : 'Tampilkan peta outlet'}</button>${oMap ? '<div class="map" id="omap" style="margin-top:8px;height:340px"></div>' : ''}${TOF.f == 'today' ? toRtH(L.filter((c) => toRks(c).st == 'scheduled_today')) : ''}</div>
<div class="tog">${L.slice(0, TOF.n).map(toCard).join('') || '<div class="cd mu">Tidak ada outlet di filter ini.</div>'}</div>${L.length > TOF.n ? `<button class="gh" style="width:100%" onclick="TOF.n+=30;R()">Tampilkan lagi (${L.length - TOF.n})</button>` : ''}`;
  });
}
/* ---------- Analisa potensi ---------- */
const TOA = { f: 'today', n: 12 };
function toAna() {
  const O = toOuts(U.n), X = O.map((c) => ({ c, r: toRks(c) })), T = X.filter((x) => x.r.today), sum = (L) => L.reduce((a, x) => a + x.r.pot, 0), sel = TOA.f == 'today' ? T : TOA.f == 'overdue' ? X.filter((x) => x.r.overdue_flag) : TOA.f == 'all' ? X : X.filter((x) => x.c.rks_day == +TOA.f), L = sel.slice().sort((a, b) => b.r.pot - a.r.pot || b.r.late - a.r.late);
  const day = [1, 2, 3, 4, 5, 6].map((d) => [d, X.filter((x) => rksOk(x.c) && x.c.rks_day == d)]).filter((x) => x[1].length), mx = Math.max(1, ...day.map((x) => sum(x[1])));
  return toBan(O) + `<div class="kpx">${kpi([['Potensi hari ini', rp(sum(T)), T.length + ' outlet di jadwal', "TOA.f='today';R()", TOA.f == 'today'], ['Potensi terlewat', rp(sum(X.filter((x) => x.r.overdue_flag))), X.filter((x) => x.r.overdue_flag).length + ' outlet', "TOA.f='overdue';R()", TOA.f == 'overdue'], ['Semua outlet saya', rp(sum(X)), X.length + ' outlet', "TOA.f='all';R()", TOA.f == 'all']])}</div>`
    + (day.length ? `<div class="cd"><h3>Potensi per rute</h3>${day.map(([d, D]) => `<button class="tort ${TOA.f == d ? 'a' : ''}" onclick="TOA.f='${d}';R()"><span><b>${RKSD[d]}</b><small class="mu">${D.length} outlet · ${D.filter((x) => x.r.overdue_flag).length} terlewat</small></span><i><u style="width:${Math.round(sum(D) / mx * 100)}%"></u></i><b>${rp(sum(D))}</b></button>`).join('')}</div>` : '')
    + (L.slice(0, TOA.n).map(({ c, r }) => { const G = toGap(c); return `<div class="cd toc"><button class="toh" onclick="outletDetail('${c.id}')"><span><b>${esc(c.n)}</b><small class="mu">${r.H.length ? 'Rata-rata ' + rp(r.avg) + ' · order terakhir ' + (r.gap ? r.gap + ' hari lalu' : 'hari ini') + ' · siklus ' + r.cyc + ' hari' : 'Belum pernah order'}</small></span><span class="tor">${rksChip(c)}<b>${r.pot ? rp(r.pot) : '-'}</b>${r.pot < r.pot0 ? `<small class="or">stok membatasi, dari ${rp(r.pot0)}</small>` : ''}</span></button>${G.map((i) => `<div class="togp"><span>${esc(i.n)}<small class="${i.why == 'belum' ? 'or' : 'mu'}">${esc(i.tx)}</small></span><b>${i.q}</b><button class="gh" aria-label="Masukkan ${esc(i.n)} ke ${FW().k}" onclick="toPutGap('${c.id}','${i.id}')">${ico('plus')}</button></div>`).join('') || '<small class="mu">Belum ada saran produk.</small>'}${G.length ? `<button class="gh a" style="width:100%;margin-top:8px" onclick="toPutGap('${c.id}')">Masukkan ${G.length} produk ke ${FW().k}</button>` : ''}</div>`; }).join('') || `<div class="cd mu">${TOA.f == 'today' ? 'Tidak ada jadwal rute hari ini. Pilih rute lain di atas.' : 'Tidak ada outlet di pilihan ini.'}</div>`) + (L.length > TOA.n ? `<button class="gh" style="width:100%" onclick="TOA.n+=12;R()">Tampilkan lagi (${L.length - TOA.n})</button>` : '')
    + '<div class="cd info"><small>Potensi = rata-rata maksimal 6 order terakhir × (hari sejak order terakhir ÷ ' + (toAuto() ? 'jarak kunjungan' : 'siklus F1–F4') + '), dibatasi 25%–125%, lalu dikurangi SKU yang ' + FW().s + ' tidak cukup. Ini perkiraan, bukan target.</small></div>';
}
/* ---------- Riwayat TO saya ---------- */
const TOH = { c: '', s: '', n: 20 };
const toSeg = (o, k, L, v) => `<div class="fchips" role="group">${L.map(([x, n]) => `<button class="${v == x ? 'a' : ''}" aria-pressed="${v == x}" onclick="${o}.${k}='${x}';${o}.n=20;R()">${n}</button>`).join('')}</div>`;
const toFil = (F) => toSeg(F, 'c', [['', 'Semua cetak'], ...Object.entries(TOC).map(([k, x]) => [k, x[0]])], F == 'TOH' ? TOH.c : TOQ.c) + toSeg(F, 's', [['', 'Semua status'], ...Object.entries(TOS).map(([k, x]) => [k, x[0]])], F == 'TOH' ? TOH.s : TOQ.s);
const toRow = (t, act) => `<div class="cd toc"><button class="toh" onclick="toView('${esc(t.no)}')"><span><b>${esc(t.cn)}</b><small class="mu">${tstr(t.t)}${toBoss() ? ' · ' + esc(t.u) : ''} · ${t.L.length} produk · ${t.pay == 'Piutang' ? 'Kredit' : esc(t.pay)}</small></span><span class="tor"><b>${rp(t.tot)}</b></span></button>${toChips(t)}${t.x && t.xw ? `<small class="mu">Alasan batal: ${esc(t.xw)}</small>` : ''}<div class="toact">${act}</div></div>`;
VW.toh = () => {
  const A = (S.to || []).filter((t) => lc(t.u) == lc(U.n)), L = A.filter((t) => (!TOH.c || t.status_cetak_admin == TOH.c) && (!TOH.s || toStat(t) == TOH.s)).sort((a, b) => b.t - a.t);
  return toNet() + `<div class="cd"><b>Status cetak & status order berdiri sendiri</b><br><small class="mu">TO yang belum dicetak admin tetap sah dan tetap dihitung kunjungan serta EC Anda.</small><div style="height:10px"></div>${toFil('TOH')}</div>${L.slice(0, TOH.n).map((t) => toRow(t, `<button class="gh a" onclick="toAgain('${esc(t.no)}')">${ico('redo')} Order lagi</button><button class="gh" onclick="toShare('${esc(t.no)}')">Bagikan</button>${toStat(t) == 'to_tersimpan' && t.status_cetak_admin == 'belum_dicetak' ? `<button class="gh d" onclick="toCancel('${esc(t.no)}')">Batalkan</button>` : ''}`)).join('') || `<div class="cd mu">${A.length ? 'Tidak ada TO dengan status ini.' : 'Belum ada TO. Mulai dari RKS hari ini di Beranda.'}</div>`}${L.length > TOH.n ? `<button class="gh" style="width:100%" onclick="TOH.n+=20;R()">Tampilkan lagi (${L.length - TOH.n})</button>` : ''}`;
};
const toAgain = (no) => { const t = toFind(no); if (t) toPut(t.cu, t.L.filter((l) => !l.free).map((l) => ({ id: l.id, q: l.q }))); };
function toView(no) {
  const t = toFind(no); if (!t) return; const s = toIdx().sale[no];
  const m = modal(`<h3>${esc(t.cn)}</h3><small class="mu">${esc(t.no)} · ${tstr(t.t)} · ${esc(t.u)}</small>${toChips(t)}${t.L.map((i) => `<div class="row"><span>${esc(i.n)}<br><small class="mu">${i.q} × ${rp(i.p)}${i.free ? ' · bonus' : i.dd ? ' · diskon ' + rp(i.dd) + (toDisc(i) ? ' (' + esc(toDisc(i)) + ')' : '') : ''}</small></span><b>${rp(i.p * i.q - i.dd)}</b></div>`).join('')}${row('Subtotal', rp(t.sub))}${t.disc ? row('Diskon', '−' + rp(t.disc)) : ''}${t.tax ? row('PPN', rp(t.tax)) : ''}${row('Total', rp(t.tot), 'bo')}${row('Rencana bayar', t.pay == 'Piutang' ? 'Kredit' : esc(t.pay))}${t.note ? row('Catatan', esc(t.note)) : ''}${t.ovr ? row('Persetujuan kredit', t.ovr.bad ? '<span class="rd">belum terbukti</span>' : esc(t.ovr.by || 'pemilik')) : ''}${t.pt ? row('Dicetak', esc(t.pby) + ' · ' + tstr(t.pt)) : ''}${s ? row('Nota', esc(s.no)) + (s.tot != t.tot ? `<small class="or">Total nota ${rp(s.tot)}, berbeda dari TO karena jumlah atau harga disesuaikan admin.</small>` : '') : ''}${t.x && !s ? row('Dibatalkan', esc(t.xby) + (t.xw ? ' · ' + esc(t.xw) : '')) : ''}<div class="fm2"><button class="gh" id="a">Bagikan</button><button class="gh" id="b">Tutup</button></div>`);
  $('#a', m).onclick = () => toShare(no); $('#b', m).onclick = () => m.close();
}
function toCancel(no) {
  const t = toFind(no); if (!t || toStat(t) != 'to_tersimpan') return toast('TO ini sudah diproses');
  const m = modal(`<h3>Batalkan TO ${esc(t.cn)}?</h3><small class="mu">TO ${rp(t.tot)} tidak lagi dihitung sebagai EC. Kunjungannya tetap tercatat.</small><input id="w" maxlength="120" placeholder="Alasan batal"><button class="pr" id="ok">Batalkan TO</button><button class="gh" id="b">Kembali</button>`);
  $('#b', m).onclick = () => m.close(); $('#ok', m).onclick = () => { const w = $('#w', m).value.trim(); if (!w) return toast('Isi alasan batal dulu'); emit('tox', { to: no, why: w }); m.close(); toast('TO dibatalkan'); R(); };
}
/* ---------- Admin: antrean cetak, proses, monitoring, RKS ---------- */
const TOQ = { tab: 'antre', c: 'belum_dicetak', s: '', u: '', n: 20 };
const toNew = () => (S.to || []).filter((t) => t.status_cetak_admin == 'belum_dicetak' && toStat(t) != 'batal').length;
const toHas = () => !!((S.to || []).length || toIdx().who.size || toIdx().fs.size), toOnlyFS = () => !(S.to || []).length && !toIdx().who.size; // toko tanpa Sales TO: menu ini hanya untuk jadwal rute Sales / Kanvas
VW.toq = () => {
  if (toOnlyFS() && TOQ.tab == 'antre' && !TOQ.ck) { TOQ.ck = 1; TOQ.tab = 'mesin'; } const nav = `<div class="seg" data-sw style="margin-top:0">${[['antre', 'Antrean' + (toNew() ? ' (' + toNew() + ')' : '')], ['tim', 'Tim'], ['mesin', 'Mesin F'], ['rks', 'RKS']].map(([k, n]) => `<button class="${TOQ.tab == k ? 'a' : ''}" onclick="TOQ.tab='${k}';R()">${n}</button>`).join('')}</div>`, who = [...toIdx().who].sort();
  const fsN = [...toIdx().fs.values()].sort(), none = who.length || (fsN.length && TOQ.tab != 'antre') ? '' : `<div class="mwarn" style="margin-bottom:12px">${ico('warn')}<span>Belum ada pengguna Sales TO. ${can('usr') ? '<button class="lnk" onclick="go(\'usr\')">Tambah pengguna</button>' : 'Minta pemilik menambahkannya di menu Pengguna.'}</span></div>`;
  if (TOQ.tab == 'rks') return nav + none + rkView(who, fsN);
  if (TOQ.tab == 'mesin') return nav + none + fqView(who);
  if (TOQ.tab == 'tim') return nav + none + [...who, ...fsN].map((n) => { const D = toDay(n), M = rksMetric(toVis(...monthR(), n)); return `<div class="cd toc"><div class="row" style="margin:0"><b>${esc(n)}</b><b>${rp(D.val)}</b></div><div class="tom"><span><small>Kunjungan valid</small><b>${D.visits} / ${D.plan.length}</b></span><span><small>EC</small><b>${D.ec}</b></span><span><small>Hit Rate</small><b>${D.hit}%</b></span><span><small>Terlewat</small><b class="${D.late.length ? 'rd' : ''}">${D.late.length} outlet</b></span></div><small class="mu">Bulan ini: ${M.visits} kunjungan, ${M.ec} EC, Hit Rate ${M.hit}% · ${D.O.length} outlet</small></div>`; }).join('');
  const L = (S.to || []).filter((t) => (!TOQ.c || t.status_cetak_admin == TOQ.c) && (!TOQ.s || toStat(t) == TOQ.s) && (!TOQ.u || t.u == TOQ.u) && (TOQ.s || TOQ.c != 'belum_dicetak' || toStat(t) != 'batal')).sort((a, b) => (TOQ.c == 'belum_dicetak' ? a.t - b.t : b.t - a.t)), us = [...new Set((S.to || []).map((t) => t.u))].sort();
  return nav + none + `<div class="cd"><small class="mu">Mencetak hanya mengubah status cetak. Stok, piutang, dan pengantaran baru berjalan setelah Anda menekan <b>Proses</b>.</small><div style="height:10px"></div>${toFil('TOQ')}${us.length > 1 ? `<select onchange="TOQ.u=this.value;R()"><option value="">Semua Sales TO</option>${us.map((n) => `<option ${TOQ.u == n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}</div>`
    + (L.slice(0, TOQ.n).map((t) => { const st = toStat(t), q = esc(t.no), pr = t.status_cetak_admin == 'sudah_dicetak'; return toRow(t, st == 'batal' ? '' : `<button class="gh ${pr ? '' : 'a'}" onclick="toPrint('${q}')">${pr ? 'Cetak ulang' : 'Cetak'}</button>${st == 'to_tersimpan' ? `<button class="gh ${pr ? 'a' : ''}" onclick="toProses('${q}')">Proses</button>` : ''}<button class="gh" onclick="toMark('${q}',${pr ? 0 : 1})">${pr ? 'Tandai belum dicetak' : 'Tandai sudah dicetak'}</button>${st == 'to_tersimpan' ? `<button class="gh d" onclick="toCancel('${q}')">Batalkan</button>` : ''}`); }).join('') || `<div class="cd mu">${TOQ.c == 'belum_dicetak' && !TOQ.s ? 'Tidak ada TO yang menunggu dicetak.' : 'Tidak ada TO dengan status ini.'}</div>`) + (L.length > TOQ.n ? `<button class="gh" style="width:100%" onclick="TOQ.n+=20;R()">Tampilkan lagi (${L.length - TOQ.n})</button>` : '');
};
function toMark(no, v) { const t = toFind(no); if (!t || !toBoss() || (t.status_cetak_admin == 'sudah_dicetak') == !!v) return; emit('top', { to: no, v: v ? 1 : 0 }); if (V == 'toq' && !$('.scan')) R(); }
// nota sudah terbit → cetak notanya; belum → cetak lembar TO. Status berubah setelah printer / PDF benar-benar dipilih (printReceipt)
function toPrint(no) { const t = toFind(no); if (!t) return; const s = toIdx().sale[no]; quickPrint(s || { ...t, kto: 1, note: ['TAKING ORDER, belum faktur', t.note].filter(Boolean).join(' · ') }, 'faktur'); }
const toPrinted = (s) => { const no = s.kto ? s.no : s.to; if (no && toBoss()) toMark(no, 1); };
// susun barang TO dengan harga & diskon saat order dibuat, walau harga / promo hari ini sudah berubah
function toItems(t, part) {
  const it = t.L.map((l) => { const p = prod(l.id), av = p ? pStock(p) : 0; return { id: l.id, q: part ? Math.min(l.q, av) : l.q, want: l.q, n: l.n, av, ...(l.free ? { free: 1 } : { pp: l.p, ld: [l.tier, l.ld].filter(Boolean).join('+') }) }; }).filter((i) => i.q > 0);
  const now = it.map((i) => ({ ...i })), cl = (L) => L.map(({ want, n, av, ...i }) => i); return { items: cl(now), cd: t.cd || '', cdRp: Math.max(0, (t.cdRp || 0) - bundleAutoDisc(cl(now)).disc) };
}
async function toProses(no) {
  const t = toFind(no); if (!t || !toBoss()) return; if (toStat(t) != 'to_tersimpan') return toast('TO ini sudah diproses atau batal');
  const c = cust(t.cu); if (!c || c.x) return alertBox('Outlet TO ini sudah dihapus.'); const need = {}; t.L.forEach((l) => (need[l.id] = (need[l.id] || 0) + l.q)); const kur = Object.keys(need).filter((id) => { const p = prod(id); return !p || pStock(p) < need[id]; }), o = toItems(t, kur.length > 0), r = o.items.length ? calc(o.items, o.cd, o.cdRp) : null, kir = pkgHas('kirim') && !!S.srv;
  if (!r) return alertBox('Semua barang di TO ini sedang habis. Tambah stok dulu, TO tetap tersimpan.');
  const m = modal(`<h3>Proses TO ${esc(t.cn)}</h3><small class="mu">Menjadi nota penjualan atas nama ${esc(t.u)}. Stok berkurang dan ${t.pay == 'Piutang' ? 'piutang tercatat' : S.srv && pkgHas('kirim') ? 'pembayaran ditagih saat barang tiba' : 'pembayaran dicatat'} mulai sekarang.</small>${kur.length ? `<div class="mwarn b">${ico('warn')}<span><b>Stok kurang</b><br>${kur.map((id) => { const p = prod(id); return esc((p || { n: id }).n) + ': diminta ' + need[id] + ', ada ' + (p ? pStock(p) : 0); }).join('<br>')}<br>Yang diproses hanya sebanyak stok yang ada.</span></div>` : ''}${row('Total TO', rp(t.tot))}${row('Total nota', rp(r.tot), 'bo')}${r.tot != t.tot && !kur.length ? '<small class="or">Total berbeda karena PPN atau promo toko berubah sejak TO dibuat.</small>' : ''}${kir ? '<label class="row"><span>Diantar tim dropping</span><input type="checkbox" id="kr" checked style="width:22px;height:22px"></label>' : '<small class="mu">Paket ini tanpa pengantaran, jadi nota langsung berstatus terkirim.</small>'}<button class="pr" id="ok">Proses jadi nota</button><button class="gh" id="b">Kembali</button>`);
  $('#b', m).onclick = () => m.close();
  $('#ok', m).onclick = () => busy($('#ok', m), async () => {
    const n = 'sale-' + t.no, kirim = kir && $('#kr', m).checked; let g = {}; if (toStat(t) != 'to_tersimpan') throw new Error('TO ini baru saja diproses di perangkat lain');
    if (t.pay == 'Piutang') { const K = credChk(t.cu, r.tot); if (K.why.length) { if (t.ovr && !t.ovr.bad && r.tot <= t.tot) g = { ovr: { by: t.ovr.by, to: 1, why: K.why, over: K.over, od: K.od } }; else if (U.r == 'owner') { if (!confirm(credMsg(K) + '\n\nSebagai pemilik, tetap proses?')) return; g = { ovr: { by: U.n, self: 1, why: K.why, over: K.over, od: K.od } }; } else { const v = await ovrAsk(K, n, r.tot); if (!v) return; g = { ovr: v }; } } }
    const s = mkSale({ ...o, pay: t.pay, cu: t.cu, note: t.note, kirim, no: n, to: t.no, asu: t.u, toT: t.t, ...g }); toBump(); m.close(); R(); toast('Nota dibuat dari TO ' + t.cn); orderDone(s);
  });
}
/* ---------- RKS outlet (owner / admin) ---------- */
const RKM = { q: '', f: 'kurang', sel: new Set(), n: 40 };
function rkView(who, fsN) {
  const A = S.c.filter((c) => !c.x && !c.tbl), q = lc(RKM.q), bad = (c) => !fqOwn(c) || !rksOk(c), L = A.filter((c) => (RKM.f == 'kurang' ? bad(c) : RKM.f == 'semua' ? 1 : lc(fqOwn(c)) == lc(RKM.f)) && (!q || lc([c.n, c.kd, c.ad, c.sl].join(' ')).includes(q))).sort((a, b) => a.n.localeCompare(b.n)); RKM.L = L;
  const nT = A.filter((c) => !fqOwn(c)).length, nR = A.filter((c) => fqOwn(c) && !rksOk(c)).length;
  return `<button class="gh a" style="width:100%;margin-bottom:12px" onclick="go('area')">Bagi outlet per area (kabupaten / kecamatan)</button>` + (nT || nR ? `<div class="mwarn" style="margin-bottom:12px">${ico('warn')}<span>${[nT ? `<b>${nT} outlet belum punya penanggung jawab rute.</b>` : '', nR ? `<b>${nR} outlet belum punya jadwal RKS.</b>` : ''].filter(Boolean).join(' ')} Outlet ini tidak masuk target kunjungan.</span></div>` : '')
    + `<div class="cd"><h3>Atur ${RKM.sel.size ? RKM.sel.size + ' outlet terpilih' : 'outlet (centang dulu di bawah)'}</h3>${rkForm(who.length ? who : null, null, 'RK')}<button class="pr" ${RKM.sel.size ? '' : 'disabled'} onclick="rkSave()">Terapkan ke ${RKM.sel.size} outlet</button></div>
<div class="cd"><input id="rkq" placeholder="Cari outlet" value="${esc(RKM.q)}" oninput="RKM.q=this.value;clearTimeout(window.rkT);window.rkT=setTimeout(()=>{R();const i=$('#rkq');if(i){i.focus();i.setSelectionRange(99,99)}},300)"><div class="fchips" style="margin-top:10px">${[['kurang', 'Belum lengkap', A.filter(bad).length], ['semua', 'Semua', A.length], ...[...who, ...fsN].map((n) => [n, n, A.filter((c) => lc(fqOwn(c)) == lc(n)).length])].map(([k, n, x]) => `<button class="${RKM.f == k ? 'a' : ''}" data-f="${esc(k)}" onclick="RKM.f=this.dataset.f;RKM.sel.clear();RKM.n=40;R()">${esc(n)} <b>${x}</b></button>`).join('')}</div>
<label class="rkr"><input type="checkbox" ${L.length && L.every((c) => RKM.sel.has(c.id)) ? 'checked' : ''} onchange="RKM.L.forEach((c)=>this.checked?RKM.sel.add(c.id):RKM.sel.delete(c.id));R()"><span><b>Pilih semua (${L.length})</b></span></label>
${L.slice(0, RKM.n).map((c) => `<label class="rkr"><input type="checkbox" ${RKM.sel.has(c.id) ? 'checked' : ''} onchange="this.checked?RKM.sel.add('${c.id}'):RKM.sel.delete('${c.id}');R()"><span><b>${esc(c.n)}</b><small class="mu">${esc(fqOwn(c) || (c.sl ? 'Sales: ' + c.sl + ', belum ada Sales TO' : 'Belum ada penanggung jawab'))}</small></span><small class="${rksOk(c) ? '' : 'or'}">${esc(rksTx(c))}</small></label>`).join('') || '<p class="mu">Semua outlet sudah lengkap.</p>'}${L.length > RKM.n ? `<button class="gh" style="width:100%" onclick="RKM.n+=40;R()">Tampilkan lagi (${L.length - RKM.n})</button>` : ''}</div>`;
}
const RKV = { to: '=', f: '=', w: '', d: '=' };
function rkForm(who, c, id) { // who=null: tanpa pilihan Sales TO (dipakai Sales TO saat menambah outlet sendiri)
  const v = c ? { to: toOwner(c), f: c.rks_freq || '', w: rksWeeksOf(c).join(), d: c.rks_day || '' } : id == 'RK' ? RKV : { to: '', f: '', w: '', d: '' }, keep = id == 'RK' ? '<option value="=">Tidak diubah</option>' : '', op = (L, x) => L.map(([k, n]) => `<option value="${esc(k)}" ${String(x) == String(k) ? 'selected' : ''}>${esc(n)}</option>`).join(''), F = RKSF[v.f], on = id == 'RK' ? "rkPick(this,'RK')" : "rkPick(this)";
  return `<div class="rkf" data-rk>${who ? `<label><small>Sales TO</small><select name="to" onchange="${on}">${keep}<option value="" ${v.to === '' ? 'selected' : ''}>Belum ada</option>${op(who.map((n) => [n, n]), v.to)}</select></label>` : ''}<label><small>Frekuensi RKS</small><select name="f" onchange="${on}">${keep}<option value="" ${v.f === '' ? 'selected' : ''}>Belum diatur</option>${op([['F1', 'F1, 1× sebulan'], ['F2', 'F2, 2× sebulan'], ['F3', 'F3, 3× sebulan'], ['F4', 'F4, tiap minggu']], v.f)}</select></label><label><small>Minggu</small><select name="w" onchange="${on}" ${F ? '' : 'disabled'}>${op(F ? F.o.map((w) => [w.join(), w.map((x) => 'W' + x).join(', ')]) : [['', '-']], v.w)}</select></label><label><small>Hari rute</small><select name="d" onchange="${on}">${keep}<option value="" ${v.d === '' ? 'selected' : ''}>Belum diatur</option>${op(RKSD.slice(1).map((n, i) => [i + 1, n]), v.d)}</select></label>${toBoss() && id != 'AR' ? `<label class="rklk"><input type="checkbox" name="lk" ${c && c.frq_lock ? 'checked' : ''}><span>Kunci jadwal ini, jangan diubah Mesin F1–F4</span></label>` : ''}</div>`;
}
function rkPick(el, k) { const b = el.closest('[data-rk]'), f = $('[name=f]', b), w = $('[name=w]', b); if (el == f) { const F = RKSF[f.value]; w.disabled = !F; w.innerHTML = F ? F.o.map((x) => `<option value="${x.join()}">${x.map((y) => 'W' + y).join(', ')}</option>`).join('') : '<option value="">-</option>'; } if (k == 'RK') { const t = $('[name=to]', b); Object.assign(RKV, { to: t ? t.value : '=', f: f.value, w: w.value, d: $('[name=d]', b).value }); } }
const rkRead = (b) => { const g = (n) => { const e = $(`[name=${n}]`, b); return e ? e.value : null; }; return { to: g('to'), f: g('f'), w: g('w') ? g('w').split(',').map(Number) : [], d: g('d'), lk: !!($('[name=lk]', b) || {}).checked }; };
function rkSave() {
  const v = rkRead($('[data-rk]')); if (v.to == null) v.to = '='; if (v.to == '=' && v.f == '=' && v.d == '=') return toast('Pilih Sales TO, frekuensi, atau hari dulu');
  const L = [...RKM.sel].map((id) => { const c = cust(id); if (!c) return null; const x = { id }; if (v.to != '=') x.to = v.to; if (v.f != '=' || v.d != '=') Object.assign(x, { f: v.f == '=' ? c.rks_freq || '' : v.f, w: v.f == '=' ? rksWeeksOf(c) : v.w, d: v.d == '=' ? c.rks_day || '' : v.d }); if (v.lk) x.lk = 1; return x; }).filter(Boolean), mv = v.to && v.to != '=' ? L.filter((x) => { const o = toOwner(cust(x.id)); return o && lc(o) != lc(v.to); }).length : 0;
  if (mv && !confirm(mv + ' outlet akan pindah dari Sales TO lain ke ' + v.to + '. Lanjutkan?')) return; for (let i = 0; i < L.length; i += 200) emit('rks', { L: L.slice(i, i + 200) }); RKM.sel.clear(); toast('RKS ' + L.length + ' outlet disimpan'); R();
}
// bagian RKS di formulir outlet
const toFormH = (c) => (toBoss() ? (toHas() || rksOk(c || {}) ? `<b>Jadwal kunjungan${toIdx().who.size ? ' Sales TO' : ''}</b>${rkForm(toIdx().who.size ? [...toIdx().who].sort() : null, c, 'of')}` : '') : isFS() ? (c ? '' : '<small class="mu">Outlet ini masuk rute Anda setelah jadwalnya dibuat admin atau mesin jadwal.</small>') : isTO() && !c && toAuto() ? '<small class="mu">Outlet ini otomatis menjadi tanggung jawab Anda. Jadwal kunjungannya dibuat otomatis.</small>' : isTO() && !c ? `<b>Jadwal kunjungan</b>${rkForm(null, null, 'of')}<small class="mu">Outlet ini otomatis menjadi tanggung jawab Anda. Perubahan jadwal berikutnya lewat admin.</small>` : '');
function toFormSave(m, id) { if (isFS()) return; if (toAuto()) { const c = cust(id); if (c && !toOwner(c)) emit('rks', { L: [{ id, to: U.n }] }); return; } const b = $('[data-rk]', m); if (!b) return; const c = cust(id), v = rkRead(b); if (!c) return; if (v.to == null) v.to = toOwner(c) || ''; if (isTO()) return emit('rks', { L: [{ id, to: U.n, f: v.f, w: v.w, d: v.d }] }); if ((toOwner(c) || '') == (v.to || '') && (c.rks_freq || '') == (v.f || '') && String(c.rks_day || '') == String(v.d || '') && rksWeeksOf(c).join() == v.w.join() && !!c.frq_lock == v.lk) return; emit('rks', { L: [{ id, ...((toOwner(c) || '') != (v.to || '') ? { to: v.to || '' } : {}), f: v.f, w: v.w, d: v.d, lk: v.lk && v.f && v.d ? 1 : 0 }] }); }
const toDetH = (c) => (!isTO() && !fqOwn(c) && !rksOk(c) ? '' : `<div class="tom" style="margin:6px 0"><span><small>${isFS() || (!toOwner(c) && fqOwn(c)) ? 'Penanggung jawab' : 'Sales TO'}</small><b>${esc(fqOwn(c) || 'Belum ada')}</b></span><span><small>${toAuto() ? 'Kunjungan berikutnya' : 'RKS'}</small><b>${esc(rksTx(c))}</b></span><span><small>Kunjungan terakhir</small><b>${toRks(c).last_visit_at ? dstr(toRks(c).last_visit_at) : 'Belum pernah'}</b></span><span><small>Status</small>${rksChip(c)}</span></div>${fqBadge(c)}${toBoss() && fqOwn(c) ? `<button class="gh" style="width:100%" onclick="this.closest('.md').close();fqLock('${c.id}')">Ubah frekuensi</button>` : ''}`);
/* ---------- pindah peran sales → sales_to (sukarela, satu per satu) ---------- */
function toMigH() { const L = staffList().map((u, i) => [u, i]).filter(([u]) => u.role == 'sales'); return L.length && lowRoles().includes('sales_to') ? `<details class="legd"><summary>Pindahkan Sales lama ke Sales TO</summary><small class="mu">Peran Sales tetap berjalan seperti sekarang. Pindahkan hanya orang yang tugasnya taking order untuk dicetak admin. Outlet, kunjungan, dan nota lamanya ikut terbaca. Pastikan HP orang itu sudah versi ${esc(typeof APPV != 'undefined' ? APPV : '')} atau lebih baru.</small>${L.map(([u, i]) => `<div class="row"><b>${esc(u.name)}</b><button class="gh" onclick="toMig(${i})">Jadikan Sales TO</button></div>`).join('')}</details>` : ''; }
async function toMig(i) { const u = staffList()[i]; if (!confirm(u.name + ' menjadi Sales TO?\n\nOrder berikutnya masuk antrean admin dulu, tidak langsung menjadi nota. Bisa dikembalikan ke Sales kapan saja.')) return; if (S.srv) { if (!canNet()) return toast('Butuh internet untuk mengubah peran'); await setRole(i, 'sales_to'); } else { const x = S.users.find((y) => y.n == u.name); if (x) x.r = 'sales_to'; save(); toast('Peran diubah'); } TOX = null; R(); }
