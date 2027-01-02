'use strict';
/* ============ KONTROL KEUANGAN & ANTI-FRAUD (v227) ============
   Legenda diskon bertingkat · peringatan & gerbang kredit (override PIN pemilik) · penyebab saldo kas minus. */

/* ---------- legenda diskon bertingkat ---------- */
const tierAny = () => actProds().find((p) => (p.tiers || []).length > 1) || actProds().find((p) => (p.tiers || []).length);
const tierBtn = () => (tierAny() ? `<button class="gh tgb" type="button" onclick="tierHelp()" title="Contoh: 20+ −10% artinya beli 20 atau lebih, harga turun 10%">${ico('info')} Cara baca grosir</button>` : '');
function tierHelp() {
  const p = tierAny(); if (!p) return; const T = p.tiers.slice().sort((a, b) => a.min - b.min);
  const m = modal(`<h3>Cara baca diskon grosir</h3><p style="margin:0">Angka di depan adalah jumlah minimal, angka di belakang potongan harganya. Contoh <b>${esc(p.n)}</b>, harga normal ${rp(p.pr)}:</p><div class="tleg">${T.map((t) => `<div><i>${t.min}+ −${esc(String(t.d))}%</i><span>Beli ${t.min} atau lebih, harga jadi <b>${rp(Math.round(p.pr * cfac(t.d)))}</b> per unit</span></div>`).join('')}</div><small class="mu">Potongan dihitung otomatis di keranjang dari jumlah satu barang yang sama. Yang dipakai hanya tingkat tertinggi yang tercapai, tidak dijumlah. Tulisan seperti 10+5% berarti dipotong 10%, lalu sisanya dipotong 5% lagi.</small><button class="pr" id="ok">Mengerti</button>`);
  $('#ok', m).onclick = () => m.close();
}

/* ---------- kredit: peringatan di keranjang ---------- */
function credWarnH() {
  if (!cCu) return ''; const items = cart.filter((i) => prod(i.id)), tot = items.length && cPay == 'Piutang' ? calc(cartItems(), cCd, cCdRp).tot : 0, K = credChk(cCu, Math.max(0, tot - Math.min(cDp || 0, tot)), crXo(cCu)); if (!K || (!K.over && !K.od)) return '';
  const lock = K.why.length && cPay == 'Piutang';
  return `<div class="mwarn ${K.why.length ? 'b' : ''}" role="alert" style="margin-top:6px">${ico('warn')}<span>${credMsg(K).split('\n').map(esc).join('<br>')}${lock ? '<br>' + (U.r == 'owner' ? 'Anda bisa tetap melanjutkan; keputusan ini dicatat.' : 'Order kredit perlu PIN pemilik. Bayar tunai tetap bisa.') : ''}</span></div>`;
}
/* ---------- kredit: gerbang sebelum nota disimpan ----------
   Hasil: {} = boleh lanjut · { ovr, no, crw } = lanjut dengan catatan · null = batal.
   Toko online: PIN diperiksa SERVER lalu diberi token yang terikat ke nomor nota ini, jadi tidak bisa dipakai ulang.
   Tanpa internet: hanya bisa bila pemilik pernah login di HP ini (sidik PIN tersimpan lokal). */
async function credGate(tot) {
  if (cPay != 'Piutang' || !cCu) return {}; const K = credChk(cCu, Math.max(0, tot - Math.min(cDp || 0, tot)), crXo(cCu)); if (!K) return {};
  const crw = K.od > 0 ? { crw: { od: K.od, n: K.nOd, d: K.days } } : {};
  if (U.r == 'owner') return !K.over && !K.od ? {} : ovrAsk({ ...K, why: K.why.length ? K.why : ['tempo'] }, '', tot, { self: 1, ttl: 'Tetap beri kredit?' }).then((r) => (r ? { ovr: r, ...crw } : null));
  if (!K.why.length) return K.od > 0 ? (confirm(credMsg(K) + '\n\nTetap simpan order kredit ini? Peringatan ini dicatat di log.') ? crw : null) : {};
  const no = (U.r == 'sales_to' ? 'to-' : 'sale-') + S.dv + TABX + '-' + S.seq++, r = await ovrAsk(K, no, tot); return r ? { ovr: r, no, ...crw } : null;
}
// PIN pemilik tanpa internet. Hanya di HP yang PIN pemiliknya pernah dibenarkan server dalam OVD hari terakhir, paling banyak OVM persetujuan menunggu kirim.
// Bersama nota ikut bukti (HMAC dari PIN + nomor nota + outlet + total). Server memeriksanya dengan PIN pemilik yang berlaku; PIN sendiri tidak pernah dikirim / disimpan.
const OVD = 7, OVM = 5, b64u = (u) => b64e(new Uint8Array(u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function ovrProof(pin, own, no, cu, tot) { const E = new TextEncoder(), k = await crypto.subtle.importKey('raw', E.encode(String(pin)), 'PBKDF2', false, ['deriveBits']), H = b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: E.encode(SID + ':' + own.toLowerCase()), iterations: 20000 }, k, 256)); const h = await crypto.subtle.importKey('raw', E.encode(H), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', h, E.encode([no, cu, tot].join('|')))); }
function ovrFail(cu) { const F = (S.ovf = S.ovf || { n: 0, t: [] }); F.n++; F.t = [...F.t, Date.now()].slice(-20); save(); flushSave(); if (F.n % 3 == 0) emit('sec', { w: 'pin', d: F.n, cu }); }
async function ovrLocal(pin, K, no, tot) {
  const F = S.ovf || { n: 0, t: [] }, now = Date.now(); if (F.t.filter((t) => t > now - 6e5).length >= 5) throw new Error('Terlalu banyak percobaan. Coba lagi 10 menit lagi.');
  if (S.srv && F.n >= 15) throw new Error('PIN pemilik terlalu sering salah. Persetujuan tanpa internet dikunci sampai HP ini tersambung.');
  if (S.srv && S.lt && now < S.lt - 3e5) throw new Error('Jam HP mundur dari waktu sinkron terakhir. Betulkan jam HP dulu.');
  if (S.srv && S.eq.filter((e) => e.ovr && e.ovr.off).length >= OVM) throw new Error('Sudah ada ' + OVM + ' persetujuan tanpa internet yang belum terkirim. Sambungkan internet dulu.');
  const O = S.users.filter((x) => x.r == 'owner' && x.h && (!S.srv || (x.hv && x.hv <= now + 3e5 && now - x.hv < OVD * 864e5)));
  if (!O.length) throw new Error('Tanpa internet, PIN pemilik hanya bisa dipakai di HP tempat pemilik masuk dalam ' + OVD + ' hari terakhir. Sambungkan internet, atau minta bayar tunai.');
  for (const o of O) if (o.h == (await sha(SID + ':' + o.n.toLowerCase() + ':' + pin))) { if (S.ovf) S.ovf.t = []; return { by: o.n, off: 1, ...(S.srv ? { prf: await ovrProof(pin, o.n, no, K.c.id, tot) } : {}) }; }
  ovrFail(K.c.id); throw new Error('PIN pemilik salah');
}
function ovrAsk(K, no, tot, o = {}) { // o: { ttl, txt, ph, self } — self = pemilik sendiri yang sedang masuk (nota kredit): cukup alasan, tanpa PIN
  return new Promise((res) => {
    const m = modal(`<h3>${esc(o.ttl || 'Butuh persetujuan pemilik')}</h3><div class="mwarn b">${ico('warn')}<span>${(o.txt || credMsg(K)).split('\n').map(esc).join('<br>')}</span></div><div class="fm nofl"><label><small class="mu">Alasan (wajib)</small><input id="ovw" maxlength="120" placeholder="${esc(o.ph || 'mis. sudah janji bayar Jumat')}" autocomplete="off"></label><label ${o.self ? 'hidden' : ''}><small class="mu">PIN pemilik</small><input id="ovp" type="password" inputmode="numeric" maxlength="8" autocomplete="one-time-code" placeholder="4–8 angka"></label></div><small class="mu">${o.self ? '' : 'Pemilik mengetik PIN sendiri. '}Nama, waktu, dan alasan tersimpan di log aksi sensitif.</small><small class="rd" id="ove" role="alert"></small><div class="fm2"><button class="gh" id="ovx">Batal</button><button class="pr" id="ok">Setujui</button></div>`);
    let done = 0; const end = (v) => { if (done) return; done = 1; m.close(); res(v); }; m.onclose = () => end(null); $('#ovx', m).onclick = () => end(null); $('#ovw', m).focus();
    $('#ovp', m).onkeydown = (e) => { if (e.key == 'Enter') $('#ok', m).click(); };
    $('#ok', m).onclick = () => busy($('#ok', m), async () => {
      const pin = $('#ovp', m).value.trim(), note = $('#ovw', m).value.trim(), er = $('#ove', m); er.textContent = ''; if (note.length < 4) { er.textContent = 'Tulis alasannya dulu'; $('#ovw', m).focus(); return; } if (o.self) return end({ by: U.n, self: 1, why: K.why, over: K.over, od: K.od, note }); if (!/^\d{4,8}$/.test(pin)) { er.textContent = 'Isi PIN pemilik, 4–8 angka'; return; }
      try {
        let v; if (S.srv && canNet()) { try { v = await post('/api/ovr/auth', { pin, no, cu: K.c.id, amt: tot }); v = { by: v.by, tok: v.tok }; S.ovf = null; } catch (e) { if (!e.net) { if (e.status == 400) ovrFail(K.c.id); throw e; } v = await ovrLocal(pin, K, no, tot); } } else v = await ovrLocal(pin, K, no, tot);
        end({ ...v, why: K.why, over: K.over, od: K.od, note });
      } catch (e) { er.textContent = e.message; $('#ovp', m).value = ''; $('#ovp', m).focus(); }
    });
  });
}

/* ---------- Kas + Bank: kenapa minus, dan ke mana uangnya ---------- */
const KGRP = { beli: ['Pembelian dibayar langsung', 'PO & restok tunai / transfer, uang muka supplier'], utang: ['Bayar utang supplier', 'pelunasan PO kredit'], retur: ['Retur pelanggan', 'uang yang dikembalikan ke outlet'], beban: ['Beban operasional', 'gaji, listrik, sewa, dan lainnya'], prive: ['Prive & pinjaman', 'uang diambil pemilik / bayar pinjaman'], koreksi: ['Koreksi nota', 'nota diedit atau dihapus'], jual: ['Penjualan & pelunasan', 'uang masuk dari pelanggan'], modal: ['Modal & uang masuk lain', 'setoran modal, saldo awal, pinjaman'], lain: ['Lain-lain', 'jurnal manual, pindah dana, dan lainnya'] };
function kasGrp(e) {
  const k = e.k; if (k == 'stk' || k == 'rcv' || k == 'po') return 'beli'; if (k == 'apay') return 'utang'; if (k == 'retur') return 'retur'; if (k == 'sale' || k == 'pay') return 'jual'; if (k == 'saleEdit' || k == 'saleDelete') return 'koreksi';
  const o = e.l.filter((x) => x[0] != '1101' && x[0] != '1102'), a = o.map((x) => String(x[0])); if (a.some((x) => /^6/.test(x))) return 'beban'; const out = e.l.reduce((s, x) => s + (x[0] == '1101' || x[0] == '1102' ? x[1] - x[2] : 0), 0) < 0;
  if (a.includes('3102') || (a.includes('2103') && out)) return 'prive'; if (a.includes('3101') || a.includes('4201') || a.includes('2103')) return 'modal'; return 'lain';
}
// ringkasan sejak buku kas dimulai: total keluar per penyebab, tanggal pertama saldo minus, dan apakah saldo awal pernah diisi
function kasWhy() {
  const K = kasRows(0, 1e15, 'all'), G = {}; let neg = null, sal = 0;
  for (const r of K.rows) { const g = kasGrp(r.e); if (r.d < 0) { const x = (G[g] = G[g] || { v: 0, n: 0 }); x.v -= r.d; x.n++; } if (r.e.l.some((x) => String(x[0]) == '3101' && x[2] > 0)) sal += r.d; if (r.sd < 0 && !neg) neg = r; if (r.sd >= 0) neg = null; }
  return { G, neg, sal, inn: K.inn, out: K.out, saldo: K.close };
}
function kasOpen() { kAcc = 'all'; kGrp = ''; kQ = ''; if (bal('1101') + bal('1102') < 0) { PF = 0; PT = 1e15; PER = 'all'; } go('kas'); }
function kasPick(g) { kGrp = kGrp == g ? '' : g; kAcc = 'all'; kQ = ''; PF = 0; PT = 1e15; PER = 'all'; R(); }
function jurGrp(g) { if (!can('jur')) return; jG = g; jQ = ''; PF = 0; PT = 1e15; PER = 'all'; go('jur'); }
function kasWhyH() {
  const kc = bal('1101'), kb = bal('1102'), minus = kc + kb < 0; if (kc >= 0 && kb >= 0) return ''; const W = kasWhy(), L = Object.entries(W.G).sort((a, b) => b[1].v - a[1].v);
  const tip = !W.sal && minus ? 'Saldo awal belum pernah diisi. Uang yang sudah ada sebelum memakai aplikasi belum dihitung, dan ini penyebab paling umum.' : !minus && kc < 0 ? 'Kas tunai minus padahal bank cukup. Biasanya pembayaran dari bank tercatat sebagai Tunai. Pakai Pindah dana untuk membetulkannya.' : !minus && kb < 0 ? 'Saldo bank minus padahal kas tunai cukup. Biasanya setoran ke bank belum dicatat. Pakai Pindah dana.' : 'Uang keluar yang tercatat lebih besar dari uang masuk. Periksa catatan terbesar di bawah.';
  return `<div class="cd warn"><h3 style="margin:0">${minus ? 'Kenapa Kas + Bank minus?' : 'Saldo ' + (kc < 0 ? 'kas tunai' : 'bank') + ' minus'}</h3><small>${tip}${W.neg && minus ? ` Mulai minus <b>${dstr(W.neg.e.t)}</b> setelah “${esc(W.neg.e.d)}” (${rp(Math.abs(W.neg.d))}).` : ''}</small>
${row('Uang masuk tercatat', rp(W.inn))}${row('Uang keluar tercatat', '−' + rp(W.out))}${row('Saldo awal / modal disetor', W.sal ? rp(W.sal) : '<b class="rd">belum diisi</b>')}
<div class="kwhy">${L.map(([g, x]) => `<button type="button" class="${kGrp == g ? 'a' : ''}" aria-pressed="${kGrp == g}" onclick="kasPick('${g}')"><span><b>${esc(KGRP[g][0])}</b><small>${esc(KGRP[g][1])} · ${x.n} catatan</small></span><b>−${rp(x.v)}</b></button>`).join('')}</div><small class="mu">Ketuk salah satu untuk menyaring Buku Kas di bawah.</small>
<div class="wrap">${U.r == 'owner' ? '<button class="gh a" onclick="saldoAwal()">Isi saldo awal</button>' : ''}<button class="gh" onclick="kasTf()">Pindah dana</button><button class="gh" onclick="kasCount()">Hitung kas fisik</button></div></div>`;
}

/* ============ LOG AKSI SENSITIF ============
   Disusun otomatis dari kejadian yang sudah ada (tidak ada tabel baru), jadi sama di semua perangkat dan TIDAK ikut terhapus saat reset data.
   alogPre(e) dipanggil apply() sebelum kejadian diterapkan; mengembalikan fungsi yang dijalankan sesudahnya untuk mencatat perubahan nyata. */
const ALC = { harga: 'Harga & diskon', kredit: 'Kredit outlet', nota: 'Koreksi nota', reset: 'Reset data', area: 'Area & pembagian outlet', akses: 'Pengguna & hak akses', data: 'Backup & pemulihan', setelan: 'Pengaturan', retur: 'Retur supplier' };
const tierS = (T) => (T || []).slice().sort((a, b) => a.min - b.min).map((t) => t.min + '+ −' + t.d + '%').join(', ') || 'tanpa grosir';
function alogAdd(e, c, m) { S.alog = S.alog || []; S.alog.push({ no: e.no, t: e.t, u: e.u, r: e.r || '', c, m: String(m).slice(0, 400) }); if (S.alog.length > 1500) S.alog = S.alog.slice(-1500); }
function alogPre(e) {
  const k = e.k, q = e.p || {}, cc = e.c || {};
  if (k == 'pu') {
    const rg = () => { const p = prod(q.id), L = p && ['pr', 'co', 'tiers', 'opr'].some((f) => f in q) && (e.vt || e.ovr) ? hrgRugi(p.pr, p.co, p.tiers, p.opr) : [], v = e.ovr; if (L.length) alogAdd(e, 'harga', '⚠ ' + p.n + ': ' + L.join('; ') + ' · ' + (!v ? 'TANPA persetujuan pemilik' : v.bad ? 'persetujuan TIDAK SAH' : 'disetujui PIN ' + v.by + (v.off ? ' (tanpa internet)' : '')) + (v && v.note ? ' · alasan: ' + v.note : '')); };
    const p = prod(q.id); if (!p) return e.vt || e.ovr ? rg : null; const o = { pr: p.pr, co: p.co, t: tierS(p.tiers), x: !!p.x, n: p.n };
    return () => { const n = [], t = tierS(p.tiers); if (p.pr != o.pr) n.push('harga jual ' + rp(o.pr) + ' → ' + rp(p.pr)); if (p.co != o.co) n.push('HPP ' + rp(o.co) + ' → ' + rp(p.co)); if (t != o.t) n.push('diskon grosir ' + o.t + ' → ' + t); if (!!p.x != o.x) n.push(p.x ? 'diarsipkan' : 'diaktifkan lagi'); if (n.length) alogAdd(e, 'harga', p.n + ': ' + n.join(' · ')); rg(); };
  }
  if (k == 'bdl') { const b = (S.bundle || []).find((x) => x.id == (e.id || (e.bundle || {}).id)), nm = (e.bundle || {}).n || (b || {}).n || '-'; return () => alogAdd(e, 'harga', 'Promo "' + nm + '" ' + ({ del: 'dihapus', approve: 'disetujui', reject: 'ditolak' }[e.op] || (b ? 'diubah' : 'dibuat'))); }
  if (k == 'cu') {
    const c = cust(cc.id); if (!c) return null; const o = { term: c.term, lim: c.lim || 0, tempo: c.tempo, x: !!c.x, sl: c.sl || '' };
    return () => { const n = []; if (c.term != o.term) n.push(c.term == 'kredit' ? 'jadi boleh kredit' : 'jadi tunai saja'); if ((c.lim || 0) != o.lim) n.push('limit ' + rp(o.lim) + ' → ' + rp(c.lim || 0)); if (c.tempo != o.tempo) n.push('tempo ' + (o.tempo || '-') + ' → ' + c.tempo + ' hari'); if (!!c.x != o.x) n.push(c.x ? 'outlet diarsipkan' : 'outlet diaktifkan lagi'); if (n.length) alogAdd(e, 'kredit', c.n + ': ' + n.join(' · ')); if ((c.sl || '') != o.sl) alogAdd(e, 'area', c.n + ': penanggung jawab ' + (o.sl || 'kosong') + ' → ' + (c.sl || 'kosong')); };
  }
  if (k == 'cred' && e.op) { const r = (S.creq || []).find((x) => x.id == e.id), c = r && cust(r.cid); return () => { if (r && r.st != 'pending') alogAdd(e, 'kredit', 'Pengajuan kredit ' + (c ? c.n : r.cid) + ' dari ' + r.by + (r.st == 'ok' ? ' disetujui, limit ' + rp(r.lim) : ' ditolak')); }; }
  if (k == 'sale') return () => {
    const s = S.sales.find((x) => x.no == e.no), o = e.ovr; if (!s) return;
    if (o) alogAdd(e, 'kredit', (o.bad ? '⚠ Persetujuan TIDAK SAH di nota ' : o.self ? 'Pemilik meloloskan nota ' : 'Disetujui PIN ' + o.by + (o.off ? ' (tanpa internet)' : '') + ' untuk nota ') + s.no + ' · ' + (s.cn || '-') + ' · ' + rp(s.tot) + (o.over > 0 ? ' · lewat limit ' + rp(o.over) : '') + (o.od > 0 ? ' · tunggakan ' + rp(o.od) : '') + (o.note ? ' · alasan: ' + o.note : ''));
    else if (e.crw) alogAdd(e, 'kredit', 'Nota kredit ' + s.no + ' · ' + (s.cn || '-') + ' tetap dibuat walau ada ' + e.crw.n + ' faktur lewat tempo ' + rp(e.crw.od));
  };
  if (k == 'saleEdit') { const s = S.sales.find((x) => x.no == e.sale); if (!s) return null; const o = { tot: s.tot, pay: s.pay, cn: s.cn, n: s.edited || 0 }; return () => alogAdd(e, 'nota', 'Nota ' + s.no + ((s.edited || 0) == o.n ? ': percobaan edit gagal' : ' diedit: ' + rp(o.tot) + ' → ' + rp(s.tot) + (o.pay != s.pay ? ' · ' + o.pay + ' → ' + s.pay : '') + (o.cn != s.cn ? ' · outlet ' + (o.cn || '-') + ' → ' + (s.cn || '-') : ''))); }
  if (k == 'saleDelete') { const s = S.sales.find((x) => x.no == e.sale); if (!s) return null; const o = sOut(s); return () => alogAdd(e, 'nota', 'Nota ' + s.no + (S.sales.some((x) => x.no == e.sale) ? ': percobaan hapus gagal' : ' dihapus · ' + (s.cn || 'umum') + ' · ' + rp(s.tot) + (o ? ' (piutang ' + rp(o) + ')' : ''))); }
  if (k == 'rst' || k == 'rstAll' || k == 'rstSel') {
    const NM = { akun: 'akuntansi & kas', stok: 'stok', piutang: 'piutang', utang: 'utang', penjualan: 'penjualan', po: 'PO', kanvas: 'kanvas' };
    const b = 'Nilai sebelum reset: Kas+Bank ' + rp(bal('1101') + bal('1102')) + ', piutang ' + rp(S.sales.reduce((a, x) => a + sOut(x), 0)) + ', utang ' + rp(S.ap.reduce((a, x) => a + apOut(x), 0)) + ', stok ' + rp(stockValue()) + ', ' + S.sales.length + ' nota';
    return () => alogAdd(e, 'reset', (k == 'rstSel' ? 'Reset sebagian: ' + (e.parts || []).map((x) => NM[x] || x).join(', ') : k == 'rst' ? 'Reset buku akuntansi & kas' : 'Reset total') + '. ' + b);
  }
  if (k == 'set') {
    const F = { od: 'Blokir kredit saat ada tunggakan', ppn: 'PPN', tempo: 'Tempo bawaan', qn: 'Nama merchant QRIS', qris: 'Gambar QRIS', bank: 'Rekening toko', rsig: 'Wajib tanda tangan retur', jin: 'Jam masuk', absReq: 'Wajib absen', onReq: 'Absen wajib online', glat: 'Titik absensi toko' }, o = {}; for (const f in F) o[f] = JSON.stringify(S.set[f] ?? null);
    return () => { const n = []; for (const f in F) if (JSON.stringify(S.set[f] ?? null) != o[f]) n.push(f == 'qris' || f == 'bank' || f == 'glat' ? F[f] + ' diganti' : F[f] + ': ' + (S.set[f] === true ? 'aktif' : S.set[f] === false ? 'mati' : S.set[f] === '' || S.set[f] == null ? 'kosong' : S.set[f])); if (n.length) alogAdd(e, 'setelan', n.join(' · ')); };
  }
  if (k == 'sec' && e.w == 'pin') { const c = cust(e.cu); return () => alogAdd(e, 'kredit', '⚠ PIN pemilik salah ' + e.d + '× di HP ' + e.u + (c ? ' · outlet ' + c.n : '')); }
  if (k == 'sec' && (e.w == 'staff' || e.w == 'data') && (e.r == 'owner' || e.r == 'admin')) return () => alogAdd(e, e.w == 'data' ? 'data' : 'akses', e.d);
  if ((k == 'wil' || k == 'rks') && Array.isArray(e.L)) { // pindah area / pembagian outlet: dicatat per tujuan, bukan per outlet
    const P = e.L.map((x) => cust(x.id)).filter(Boolean).map((c) => [c, c.sl || '', c.sales_to_id || '', c.wil || '', c.kec || c.kab || '']);
    return () => { const G = {}, add = (t, c) => (G[t] = G[t] || []).push(c.n); for (const [c, a, b, w, d] of P) { if ((c.sl || '') != a) add('penanggung jawab ' + (a || 'kosong') + ' → ' + (c.sl || 'kosong'), c); if ((c.sales_to_id || '') != b) add('Sales TO ' + (b || 'kosong') + ' → ' + (c.sales_to_id || 'kosong'), c); if (w && (c.wil || '') != w && c.wsrc == 'manual') add('area ' + (d || w) + ' → ' + (c.kec || c.kab || c.wil), c); } for (const t in G) alogAdd(e, 'area', G[t].length + ' outlet pindah ' + t + ': ' + G[t].slice(0, 8).join(', ') + (G[t].length > 8 ? ', dan lainnya' : '')); };
  }
  if (k == 'pay') return () => { const s = S.sales.find((x) => x.no == e.sale), l = s && (s.lebih || []).find((x) => x.t == e.t && x.u == e.u); if (l) alogAdd(e, 'nota', '⚠ Kelebihan bayar ' + rp(l.amt) + ' di nota ' + s.no + ' · ' + (s.cn || '-') + ' · diterima ' + e.u); };
  if (k == 'rtb') return () => { const r = (S.rtb || []).find((x) => x.no == e.no); if (r) alogAdd(e, 'retur', 'Retur ke ' + r.sn + (r.pn ? ' · ' + r.pn : '') + ' · ' + r.L.map((l) => l.n + ' ×' + l.q).join(', ') + ' · ' + rp(r.val)); };
  return null;
}
const alogCard = () => { const n = (S.alog || []).length, l = (S.alog || [])[n - 1]; return `<div class="cd"><div class="row" style="margin:0"><h3 style="margin:0">Log aksi sensitif</h3><button class="gh a" onclick="alogOpen()">Buka log</button></div><small class="mu">${l ? n + ' catatan · terakhir ' + tstr(l.t) + ' oleh ' + esc(l.u) : 'Mencatat perubahan harga & diskon, limit kredit, koreksi nota, reset data, dan persetujuan PIN. Belum ada catatan.'}</small></div>`; };
function alogOpen() {
  if (U.r != 'owner') return; let c = '', t = '', lim = 60;
  const m = modal(`<h3>Log aksi sensitif</h3><div class="fm2 nofl"><select id="alc" aria-label="Jenis"><option value="">Semua jenis</option>${Object.entries(ALC).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><input id="alq" placeholder="Cari nama, nota, outlet"></div><div id="alb"></div><small class="mu">Log ini tidak ikut terhapus saat reset data. Kejadian sebelum versi ini tidak tercatat di perangkat lama.</small><div class="wrap"><button class="gh" id="alx">Unduh Excel</button><button class="gh" id="alz">Tutup</button></div>`, 'w');
  const rows = () => (S.alog || []).filter((x) => (!c || x.c == c) && (!t || (x.m + ' ' + x.u).toLowerCase().includes(t))).sort((a, b) => b.t - a.t);
  const draw = () => { const L = rows(); $('#alb', m).innerHTML = L.slice(0, lim).map((x) => `<div class="alg"><small>${tstr(x.t)} · <b>${esc(x.u)}</b> · ${esc(ROLE[x.r] || x.r)} · ${ALC[x.c]}</small><p>${esc(x.m)}</p></div>`).join('') + (L.length > lim ? '<button class="gh" id="alm">Tampilkan lagi</button>' : L.length ? '' : '<p class="mu">Belum ada catatan yang cocok.</p>'); const b = $('#alm', m); if (b) b.onclick = () => { lim += 60; draw(); }; };
  $('#alc', m).onchange = (e) => { c = e.target.value; draw(); }; $('#alq', m).oninput = (e) => { t = e.target.value.toLowerCase(); draw(); }; $('#alz', m).onclick = () => m.close();
  $('#alx', m).onclick = () => { if (!window.XLSX) return toast('Pustaka Excel belum termuat'); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Waktu', 'Pengguna', 'Peran', 'Jenis', 'Keterangan'], ...rows().map((x) => [tstr(x.t), x.u, ROLE[x.r] || x.r, ALC[x.c], x.m])]), 'Log'); saveFile(FNAME(S.name) + '-log-aksi-' + dkey(Date.now()) + '.xlsx', new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/octet-stream' })); };
  draw();
}

/* ============ RETUR KE SUPPLIER ============ */
const RTB = { po: '', sn: '', L: [], q: '', m: 'Potong utang', why: 'Rusak / cacat', note: '' };
const rtbPo = () => (S.po || []).find((x) => x.id == RTB.po);
const rtbFree = (p, src) => (src == 'bad' ? p.bad || 0 : Math.max(0, p.st - vanAll(p.id)));
function rtbMax(l) { const p = prod(l.p), po = rtbPo(), x = po && po.L.find((y) => y.p == l.p); return p ? Math.min(rtbFree(p, l.src), x ? x.rq - (x.rt || 0) : 1e9) : 0; }
function rtbStart(id) { const p = (S.po || []).find((x) => x.id == id); if (!p) return; Object.assign(RTB, { po: id, sn: p.sn || '', L: [], q: '', m: 'Potong utang', note: '' }); RTO.tab = 'beli'; go('retur'); }
function rtbAdd(pid) { if (RTB.L.some((x) => x.p == pid)) return; const p = prod(pid), po = rtbPo(), l = po && po.L.find((x) => x.p == pid); RTB.L.push({ p: pid, q: 1, c: l ? l.c : p.co, src: (p.bad || 0) > 0 ? 'bad' : 'good' }); R(); }
const rtbOfPo = (p) => { const L = (S.rtb || []).filter((r) => r.po == p.id); return L.length ? '<b>Retur ke supplier</b>' + L.map((r) => `<div class="row"><small>${tstr(r.t)} · ${esc(r.u)} · ${r.L.map((l) => esc(l.n) + ' ×' + l.q).join(', ')}</small><b>−${rp(r.val)}</b></div>`).join('') : ''; };
const rtbOwe = () => S.ap.filter((a) => apOut(a) > 0 && String(a.sup || '').trim().toLowerCase() == RTB.sn.trim().toLowerCase()).reduce((a, x) => a + apOut(x), 0);
function rtbView() {
  const P = (S.po || []).filter((x) => x.L.some((l) => l.rq > (l.rt || 0))).sort((a, b) => b.t - a.t).slice(0, 80), po = rtbPo(), sups = [...new Set([...(S.sup || []).filter((s) => !s.x).map((s) => s.n), ...S.ap.map((a) => a.sup)].filter((x) => x && x != '-'))].sort();
  const t = RTB.q.toLowerCase(), cand = po ? po.L.filter((l) => l.rq > (l.rt || 0)).map((l) => prod(l.p)).filter(Boolean) : S.p.filter((p) => !p.x && (t ? (p.n + ' ' + (p.kd || '') + ' ' + (p.sku || '')).toLowerCase().includes(t) : (p.bad || 0) > 0)).slice(0, 12);
  const val = RTB.L.reduce((a, l) => a + l.q * l.c, 0), owe = rtbOwe(), sisa = Math.max(0, val - owe), bad = RTB.L.some((l) => l.q > rtbMax(l) || l.q < 1);
  let h = `<div class="cd"><h3>1. Dari pembelian mana?</h3><div class="fm"><select onchange="Object.assign(RTB,{po:this.value,L:[],sn:((S.po||[]).find((x)=>x.id==this.value)||{}).sn||''});R()"><option value="">Tanpa PO (pilih supplier sendiri)</option>${P.map((x) => `<option value="${esc(x.id)}" ${x.id == RTB.po ? 'selected' : ''}>${esc(x.no)} · ${esc(x.sn || '-')} · ${dstr(x.t)}</option>`).join('')}</select>${po ? '' : `<select onchange="RTB.sn=this.value;R()"><option value="">Pilih supplier</option>${sups.map((s) => `<option ${s == RTB.sn ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`}</div>${RTB.sn ? `<small class="mu">Utang berjalan ke ${esc(RTB.sn)}: ${rp(owe)}</small>` : ''}</div>`;
  if (!RTB.sn) return h + rtbHist();
  h += `<div class="cd"><h3>2. Barang yang dikembalikan</h3>${po ? '' : `<input placeholder="Cari nama / kode / barcode" value="${esc(RTB.q)}" oninput="RTB.q=this.value;clearTimeout(RTB.tm);RTB.tm=setTimeout(R,300)">`}<div class="wrap" style="margin-top:8px">${cand.map((p) => `<button class="gh ${RTB.L.some((l) => l.p == p.id) ? 'a' : ''}" onclick="rtbAdd('${esc(p.id)}')">${esc(p.n)}${p.bad > 0 ? ' <small class="rd">rusak ' + p.bad + '</small>' : ''}</button>`).join('') || '<small class="mu">' + (t ? 'Tidak ada barang yang cocok.' : 'Ketik nama barang untuk mencari.') + '</small>'}</div>
${RTB.L.map((l, i) => { const p = prod(l.p) || {}, mx = rtbMax(l); return `<div class="cd" style="margin:10px 0 0;padding:12px"><div class="row" style="margin:0"><b>${esc(p.n)}</b><button class="gh d" aria-label="Hapus ${esc(p.n)}" onclick="RTB.L.splice(${i},1);R()">✕</button></div><label><small class="mu">Diambil dari</small><select onchange="RTB.L[${i}].src=this.value;R()"><option value="good" ${l.src == 'good' ? 'selected' : ''}>Stok layak jual (${rtbFree(p, 'good')})</option><option value="bad" ${l.src == 'bad' ? 'selected' : ''}>Bad stock (${p.bad || 0})</option></select></label><div class="fm2"><label><small class="mu">Jumlah (maks ${mx})</small><input type="number" min="1" max="${mx}" value="${l.q}" onchange="RTB.L[${i}].q=Math.max(0,num(this.value));R()"></label><label><small class="mu">Harga di faktur /unit</small><input type="number" min="0" value="${l.c}" onchange="RTB.L[${i}].c=Math.max(0,num(this.value));R()"></label></div>${l.q > mx ? `<small class="rd">Maksimal ${mx}${po ? ' (yang diterima dari PO ini dan masih ada)' : ''}.</small>` : ''}</div>`; }).join('')}</div>`;
  if (RTB.L.length) h += `<div class="cd"><h3>3. Penyelesaian</h3><div class="fm"><select onchange="RTB.why=this.value">${['Rusak / cacat', 'Expired', 'Salah kirim', 'Kelebihan kirim', 'Lainnya'].map((w) => `<option ${RTB.why == w ? 'selected' : ''}>${w}</option>`).join('')}</select><select onchange="RTB.m=this.value;R()"><option value="Potong utang" ${RTB.m == 'Potong utang' ? 'selected' : ''}>Potong utang ke supplier</option><option value="Tunai" ${RTB.m == 'Tunai' ? 'selected' : ''}>Uang kembali tunai (kas)</option><option value="Transfer" ${RTB.m == 'Transfer' ? 'selected' : ''}>Uang kembali transfer (bank)</option></select><input placeholder="Catatan (opsional)" value="${esc(RTB.note)}" onchange="RTB.note=this.value"></div>${row('Nilai retur', rp(val), 'bo')}${RTB.m == 'Potong utang' ? row('Memotong utang', rp(Math.min(val, owe))) + (sisa ? (po ? row('Sisa jadi saldo uang muka ' + esc(po.no), rp(sisa)) : '<small class="rd">Nilai retur melebihi utang ' + rp(sisa) + '. Pilih uang kembali tunai / transfer, atau pilih PO asalnya.</small>') : '') : row(RTB.m == 'Tunai' ? 'Kas bertambah' : 'Bank bertambah', rp(val))}<button class="pr" ${bad || (RTB.m == 'Potong utang' && sisa && !po) ? 'disabled' : ''} onclick="rtbSave()">Simpan retur ke supplier</button></div>`;
  return h + rtbHist();
}
const rtbHist = () => { const L = (S.rtb || []).slice(-30).reverse(); return `<div class="cd"><h3>Riwayat retur ke supplier</h3>${L.map((r) => `<div class="alg"><small>${tstr(r.t)} · ${esc(r.u)} · ${esc(r.sn)}${r.pn ? ' · ' + esc(r.pn) : ''}</small><p>${r.L.map((l) => esc(l.n) + ' ×' + l.q + (l.bad ? ' (bad stock)' : '')).join(', ')}</p><small><b>${rp(r.val)}</b>${r.cut ? ' · potong utang ' + rp(r.cut) : ''}${r.dp ? ' · jadi uang muka ' + rp(r.dp) : ''}${r.cash ? ' · uang kembali ' + rp(r.cash) : ''}${r.why ? ' · ' + esc(r.why) : ''}</small></div>`).join('') || '<small class="mu">Belum ada. Barang rusak dari outlet yang sudah masuk bad stock bisa dikembalikan ke supplier dari sini.</small>'}</div>`; };
function rtbSave() {
  const L = RTB.L.filter((l) => l.q > 0 && l.q <= rtbMax(l)); if (!L.length) return; const val = L.reduce((a, l) => a + l.q * l.c, 0);
  if (!confirm('Kembalikan ' + L.reduce((a, l) => a + l.q, 0) + ' barang ke ' + RTB.sn + ' senilai ' + rp(val) + '?\nStok langsung berkurang.')) return;
  emit('rtb', { po: RTB.po || '', sn: RTB.sn, L: L.map((l) => ({ p: l.p, q: l.q, c: l.c, src: l.src })), m: RTB.m, why: RTB.why, note: RTB.note }); Object.assign(RTB, { L: [], q: '', note: '' }); R(); toast('Retur ke supplier dicatat');
}

/* ============ BACKUP JSON: versi, checksum, sandi opsional ============
   Bentuk file: { fmt, v, schema, app, sid, name, t, counts, sum, data } atau data diganti enc (AES-256-GCM, kunci dari sandi lewat PBKDF2).
   File lama (isi data langsung) tetap bisa dipulihkan. Sidik PIN & sesi login tidak pernah ikut diekspor. */
const BKV = 2, b64e = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function bkKey(pw, salt, it) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
function bkLog(d, w) { try { emit('sec', { w: w || 'data', d: String(d).slice(0, 200) }); } catch (e) { } } // jejak backup, pemulihan, dan perubahan pengguna di log aksi sensitif
async function bkMake(pw) {
  const D = { ...S, users: (S.users || []).map(({ h, hv, pin, ...u }) => u), eq: S.eq || [] }, data = JSON.stringify(D);
  const f = { fmt: 'jpos-backup', v: BKV, schema: 4, app: 'J-POS', sid: SID, name: S.name, t: Date.now(), counts: { produk: S.p.length, outlet: S.c.length, nota: S.sales.length, jurnal: S.j.length, po: (S.po || []).length }, sum: await sha(data) };
  if (!pw) return JSON.stringify({ ...f, data }); const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), it = 210000;
  return JSON.stringify({ ...f, enc: { alg: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', it, salt: b64e(salt), iv: b64e(iv), ct: b64e(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await bkKey(pw, salt, it), new TextEncoder().encode(data)))) } });
}
async function bkRead(txt, pw) { // → { d, meta } atau lempar pesan yang jelas
  let f; try { f = JSON.parse(txt); } catch (e) { throw new Error('File ini bukan backup J-POS atau isinya terpotong'); }
  if (f.fmt != 'jpos-backup') { if (!f.p || !f.j || !f.sales) throw new Error('File ini bukan backup J-POS'); return { d: f, meta: { old: 1, name: f.name, counts: { produk: f.p.length, outlet: (f.c || []).length, nota: f.sales.length } } }; }
  if (f.v > BKV) throw new Error('Backup ini dibuat aplikasi yang lebih baru. Perbarui aplikasi dulu'); let data = f.data;
  if (f.enc) { if (!pw) { const e = new Error('Butuh sandi'); e.pw = 1; throw e; } try { data = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(f.enc.iv) }, await bkKey(pw, b64d(f.enc.salt), f.enc.it), b64d(f.enc.ct))); } catch (e) { throw new Error('Sandi salah atau file rusak'); } }
  if (typeof data != 'string' || (await sha(data)) != f.sum) throw new Error('Isi backup berubah atau rusak (checksum tidak cocok). Data toko tidak disentuh');
  const d = JSON.parse(data); if (!d.p || !d.j || !d.sales) throw new Error('Isi backup tidak lengkap'); return { d, meta: f };
}
const bkName = () => FNAME(S.name) + '-backup-' + dkey(Date.now());
function expBackup(now) { // now=true: langsung unduh tanpa tanya (dipakai otomatis sebelum reset data)
  if (now === true) return bkMake('').then((t) => { bkLog('Backup diunduh tanpa sandi'); saveFile(bkName() + '.json', new Blob([t], { type: 'application/json' })); toast('Backup siap'); });
  const m = modal(`<h3>Backup JSON</h3><small class="mu">Berisi produk, outlet, nota, dan pembukuan. PIN tidak ikut, jadi bila dipulihkan di HP lain PIN karyawan perlu dibuat ulang.</small><div class="fm nofl"><label><small class="mu">Sandi file (opsional, minimal 6 huruf / angka)</small><input id="bkp" type="password" autocomplete="new-password" placeholder="Kosongkan bila tidak perlu"></label><label><small class="mu">Ulangi sandi</small><input id="bkq" type="password" autocomplete="new-password"></label></div><small class="mu">Bila sandi lupa, file tidak bisa dibuka siapa pun, termasuk kami.</small><button class="pr" id="ok">Unduh backup</button>`);
  $('#ok', m).onclick = () => busy($('#ok', m), async () => { const a = $('#bkp', m).value, b = $('#bkq', m).value; if (a && a.length < 6) throw new Error('Sandi minimal 6 huruf / angka'); if (a != b) throw new Error('Kedua sandi belum sama'); const t = await bkMake(a); bkLog('Backup diunduh ' + (a ? 'dengan sandi' : 'tanpa sandi')); saveFile(bkName() + (a ? '-terkunci' : '') + '.json', new Blob([t], { type: 'application/json' })); m.close(); toast(a ? 'Backup terkunci sandi siap' : 'Backup siap'); });
}
async function restoreBackup(el) {
  const f = el.files[0]; el.value = ''; if (!f) return; if (S.srv) return toast('Toko online: data tersimpan di server, restore lokal tidak diperlukan.');
  const txt = await f.text(); let pw = '';
  const next = async () => {
    const { d, meta } = await bkRead(txt, pw), n = meta.counts || {}; if (!confirm('Pulihkan backup "' + (meta.name || '-') + '"' + (meta.t ? ' tanggal ' + tstr(meta.t) : ' (format lama)') + '?\n' + Object.entries(n).map(([k, v]) => k + ' ' + v).join(', ') + '\n\nSeluruh data toko di perangkat ini akan ditimpa.')) return;
    const H = {}; S.users.forEach((u) => (H[u.n.toLowerCase()] = u)); const dv = S.dv, seq = S.seq; d.id = SID; d.srv = false;
    d.users = (d.users || []).map((u) => (u.h || u.pin ? u : { ...u, ...(H[u.n.toLowerCase()] ? { h: H[u.n.toLowerCase()].h, hv: H[u.n.toLowerCase()].hv, pin: H[u.n.toLowerCase()].pin } : {}) })); if (!d.users.some((u) => u.n == U.n)) d.users.push(S.users.find((u) => u.n == U.n)); // PIN perangkat ini tetap dipakai
    LS.set('jpos:s:' + SID, d); if (!loadStore(SID)) throw new Error('Backup gagal dimuat'); if (S.dv == dv) S.seq = Math.max(S.seq || 0, seq || 0); bkLog('Backup dipulihkan: ' + (meta.name || '-') + (meta.t ? ' tanggal ' + tstr(meta.t) : ' (format lama)')); save(); flushSave(); R(); toast('Backup dipulihkan');
  };
  try { await next(); } catch (e) {
    if (!e.pw) return toast(e.message, 6000);
    const m = modal(`<h3>Backup ini terkunci</h3><div class="fm nofl"><label><small class="mu">Sandi file</small><input id="bkp" type="password" autocomplete="off"></label></div><button class="pr" id="ok">Buka</button>`); $('#ok', m).onclick = () => busy($('#ok', m), async () => { pw = $('#bkp', m).value; if (!pw) throw new Error('Isi sandi file'); await next(); m.close(); });
  }
}
