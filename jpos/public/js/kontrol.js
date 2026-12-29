'use strict';
/* ============ KONTROL KEUANGAN & ANTI-FRAUD (v227) ============
   Legenda diskon bertingkat · peringatan & gerbang kredit (override PIN pemilik) · penyebab saldo kas minus. */

/* ---------- legenda diskon bertingkat ---------- */
const tierAny = () => actProds().find((p) => (p.tiers || []).length > 1) || actProds().find((p) => (p.tiers || []).length);
const tierBtn = () => (tierAny() ? `<button class="gh tgb" type="button" onclick="tierHelp()" title="Contoh: 20+ −10% artinya beli 20 atau lebih, harga turun 10%">${ico('info')} Arti 20+ −10%</button>` : '');
function tierHelp() {
  const p = tierAny(); if (!p) return; const T = p.tiers.slice().sort((a, b) => a.min - b.min);
  const m = modal(`<h3>Cara baca diskon grosir</h3><p style="margin:0">Angka di depan adalah jumlah minimal, angka di belakang potongan harganya. Contoh <b>${esc(p.n)}</b>, harga normal ${rp(p.pr)}:</p><div class="tleg">${T.map((t) => `<div><i>${t.min}+ −${esc(String(t.d))}%</i><span>Beli ${t.min} atau lebih, harga jadi <b>${rp(Math.round(p.pr * cfac(t.d)))}</b> per unit</span></div>`).join('')}</div><small class="mu">Potongan dihitung otomatis di keranjang dari jumlah satu barang yang sama. Yang dipakai hanya tingkat tertinggi yang tercapai, tidak dijumlah. Tulisan seperti 10+5% berarti dipotong 10%, lalu sisanya dipotong 5% lagi.</small><button class="pr" id="ok">Mengerti</button>`);
  $('#ok', m).onclick = () => m.close();
}

/* ---------- kredit: peringatan di keranjang ---------- */
function credWarnH() {
  if (!cCu) return ''; const items = cart.filter((i) => prod(i.id)), tot = items.length && cPay == 'Piutang' ? calc(cartItems(), cCd, cCdRp).tot : 0, K = credChk(cCu, Math.max(0, tot - Math.min(cDp || 0, tot))); if (!K || (!K.over && !K.od)) return '';
  const lock = K.why.length && cPay == 'Piutang';
  return `<div class="mwarn ${K.why.length ? 'b' : ''}" role="alert" style="margin-top:6px">${ico('warn')}<span>${credMsg(K).split('\n').map(esc).join('<br>')}${lock ? '<br>' + (U.r == 'owner' ? 'Anda bisa tetap melanjutkan; keputusan ini dicatat.' : 'Order kredit perlu PIN pemilik. Bayar tunai tetap bisa.') : ''}</span></div>`;
}
/* ---------- kredit: gerbang sebelum nota disimpan ----------
   Hasil: {} = boleh lanjut · { ovr, no, crw } = lanjut dengan catatan · null = batal.
   Toko online: PIN diperiksa SERVER lalu diberi token yang terikat ke nomor nota ini, jadi tidak bisa dipakai ulang.
   Tanpa internet: hanya bisa bila pemilik pernah login di HP ini (sidik PIN tersimpan lokal). */
async function credGate(tot) {
  if (cPay != 'Piutang' || !cCu) return {}; const K = credChk(cCu, Math.max(0, tot - Math.min(cDp || 0, tot))); if (!K) return {};
  const crw = K.od > 0 ? { crw: { od: K.od, n: K.nOd, d: K.days } } : {};
  if (U.r == 'owner') return !K.over && !K.od ? {} : confirm(credMsg(K) + '\n\nSebagai pemilik, tetap lanjutkan? Keputusan ini dicatat di log.') ? { ovr: { by: U.n, self: 1, why: K.why.length ? K.why : ['tempo'], over: K.over, od: K.od }, ...crw } : null;
  if (!K.why.length) return K.od > 0 ? (confirm(credMsg(K) + '\n\nTetap simpan order kredit ini? Peringatan ini dicatat di log.') ? crw : null) : {};
  const no = 'sale-' + S.dv + '-' + S.seq++, r = await ovrAsk(K, no); return r ? { ovr: r, no, ...crw } : null;
}
const ovrTry = () => { const a = (LS.get('jpos:ovt:' + SID, []) || []).filter((t) => t > Date.now() - 6e5); return a; };
async function ovrLocal(pin) { // cek ke sidik PIN pemilik yang tersimpan di HP ini
  const O = S.users.filter((x) => x.r == 'owner' && x.h); if (!O.length) throw new Error('PIN pemilik tidak bisa diperiksa tanpa internet di HP ini. Sambungkan internet, atau minta bayar tunai.');
  const a = ovrTry(); if (a.length >= 5) throw new Error('Terlalu banyak percobaan. Coba lagi 10 menit lagi.');
  for (const o of O) if (o.h == (await sha(SID + ':' + o.n.toLowerCase() + ':' + pin))) return { by: o.n, off: 1 };
  LS.set('jpos:ovt:' + SID, [...a, Date.now()]); throw new Error('PIN pemilik salah');
}
function ovrAsk(K, no) {
  return new Promise((res) => {
    const m = modal(`<h3>Butuh persetujuan pemilik</h3><div class="mwarn b">${ico('warn')}<span>${credMsg(K).split('\n').map(esc).join('<br>')}</span></div><div class="fm nofl"><label><small class="mu">Alasan</small><input id="ovw" maxlength="120" placeholder="mis. sudah janji bayar Jumat" autocomplete="off"></label><label><small class="mu">PIN pemilik</small><input id="ovp" type="password" inputmode="numeric" maxlength="8" autocomplete="one-time-code" placeholder="4–8 angka"></label></div><small class="mu">Pemilik mengetik PIN sendiri. Nama pemilik, waktu, dan alasan tersimpan di nota dan log aksi sensitif.</small><small class="rd" id="ove" role="alert"></small><div class="fm2"><button class="gh" id="ovx">Batal</button><button class="pr" id="ok">Setujui</button></div>`);
    let done = 0; const end = (v) => { if (done) return; done = 1; m.close(); res(v); }; m.onclose = () => end(null); $('#ovx', m).onclick = () => end(null); $('#ovp', m).focus();
    $('#ovp', m).onkeydown = (e) => { if (e.key == 'Enter') $('#ok', m).click(); };
    $('#ok', m).onclick = () => busy($('#ok', m), async () => {
      const pin = $('#ovp', m).value.trim(), note = $('#ovw', m).value.trim(), er = $('#ove', m); er.textContent = ''; if (!/^\d{4,8}$/.test(pin)) { er.textContent = 'Isi PIN pemilik, 4–8 angka'; return; }
      try {
        let v; if (S.srv && canNet()) { try { v = await post('/api/ovr/auth', { pin, no, cu: K.c.id }); v = { by: v.by, tok: v.tok }; } catch (e) { if (!e.net) throw e; v = await ovrLocal(pin); } } else v = await ovrLocal(pin);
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
