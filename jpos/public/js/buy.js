'use strict';
/* ============ PEMBELIAN STOK KE SUPPLIER / PABRIK / DISTRIBUTOR ============
   Alur: Supplier → Buat PO (multi-barang) → kirim ke supplier (WA) → Terima barang (bisa sebagian)
   → stok & HPP rata-rata naik, jurnal otomatis: Dr Persediaan / Cr Kas-Bank atau Utang Usaha (bila kredit, ada tempo & DP). */
let bTab = 'po', bFil = '', POD = null, SPQ = '';
const supOf = (id) => (S.sup || []).find((s) => s.id == id);
const poNo = () => 'PO-' + String((S.po || []).length + 1).padStart(4, '0');
const poTot = (po) => poSum(po).tot; // termasuk diskon / ongkir / PPN bila diisi
let bSup = '', bQ = '', bPay = ''; // filter daftar PO
const poRecv = (po) => po.L.reduce((a, l) => a + l.rq * l.c, 0);
const poLeft = (po) => po.L.reduce((a, l) => a + (l.q - l.rq), 0);
const POST = { dipesan: ['Dipesan', 'o'], sebagian: ['Sebagian', ''], diterima: ['Diterima', 'g'], batal: ['Batal', 'r'] };
const supList = () => (S.sup || []).filter((s) => !s.x).sort((a, b) => a.n.localeCompare(b.n));
const supStat = (s) => { const pos = (S.po || []).filter((p) => p.sup == s.id && p.st != 'batal'), ut = S.ap.filter((a) => a.sup == s.n).reduce((t, a) => t + apOut(a), 0); return { n: pos.length, tot: pos.reduce((t, p) => t + poRecv(p), 0), ut }; };
const lowStock = () => actProds().filter((p) => p.st <= (p.min ?? 10)).sort((a, b) => a.st - b.st);

VW.beli = () => VW.beli0();
VW.beli0 = () => {
  const now = Date.now(), act = (S.po || []).filter((p) => p.st == 'dipesan' || p.st == 'sebagian'), apl = S.ap.filter((a) => apOut(a) > 0).sort((a, b) => a.due - b.due);
  const wait = act.reduce((t, p) => t + (poTot(p) - poRecv(p)), 0), ut = apl.reduce((t, a) => t + apOut(a), 0), od = apl.filter((a) => a.due < now).reduce((t, a) => t + apOut(a), 0);
  let body = '';
  if (bTab == 'po') {
    const DR = S.pod || [], q = bQ.trim().toLowerCase(), hit = (p) => (!bSup || p.sup == bSup) && (!q || ((p.no || '') + ' ' + (p.sn || '') + ' ' + p.L.map((l) => l.n).join(' ')).toLowerCase().includes(q));
    const L = bFil == 'draft' ? [] : (S.po || []).filter((p) => (!bFil || p.st == bFil) && hit(p) && (!bPay || (poPaySt(p) || [])[2] == bPay)).slice().reverse(), D = !bFil || bFil == 'draft' ? DR.filter((d) => !bPay && hit(d)).slice().reverse() : [];
    body = `<div class="cd"><div class="seg" data-sw style="margin-top:0">${[['', 'Semua'], ...(DR.length ? [['draft', 'Draft (' + DR.length + ')']] : []), ['dipesan', 'Dipesan'], ['sebagian', 'Sebagian'], ['diterima', 'Diterima'], ['batal', 'Batal']].map((x) => `<button class="${bFil == x[0] ? 'a' : ''}" onclick="bFil='${x[0]}';R()">${x[1]}</button>`).join('')}</div>
<div class="frow" style="margin-bottom:0"><input placeholder="Cari nomor PO / barang" value="${esc(bQ)}" onchange="bQ=this.value;R()"><select aria-label="Supplier" onchange="bSup=this.value;R()"><option value="">Semua supplier</option>${supList().map((s) => `<option value="${esc(s.id)}" ${bSup == s.id ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}</select><select aria-label="Status bayar" onchange="bPay=this.value;R()">${[['', 'Semua status bayar'], ['ln', 'Lunas'], ['tp', 'Tempo'], ['jt', 'Jatuh tempo'], ['bt', 'Belum ditagih']].map((x) => `<option value="${x[0]}" ${bPay == x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></div></div>`
      + D.map((d) => `<div class="cd"><div class="row" style="margin:0;cursor:pointer" onclick="podOpen('${d.id}')"><b>Draft · ${esc(d.sn || 'supplier belum dipilih')}</b><span class="chip o">Belum dipesan</span></div><small class="mu">${dstr(d.t)} · ${d.L.length} barang · oleh ${esc(d.u)}</small><div class="row" style="margin:6px 0 0"><b>${rp(poTot(d))}</b><span class="wrap"><button class="gh d" onclick="podDel('${d.id}')">Hapus</button><button class="gh a" onclick="podOpen('${d.id}')">Lanjutkan</button></span></div></div>`).join('')
      + (L.map((p) => { const ps = poPaySt(p); return `<div class="cd" onclick="poDetail('${p.id}')" style="cursor:pointer"><div class="row" style="margin:0"><b>${esc(p.no)} · ${esc(p.sn || '-')}</b><span class="wrap" style="justify-content:flex-end"><span class="chip ${POST[p.st][1]}">${POST[p.st][0]}</span>${ps ? `<span class="chip ${ps[1]}">${ps[0]}</span>` : ''}</span></div><small class="mu">${dstr(p.t)} · ${p.L.length} barang · oleh ${esc(p.u)}${p.eta ? ' · tiba ' + dstr(p.eta) : ''}</small><div class="row" style="margin:6px 0 0"><span>Total</span><b>${rp(poTot(p))}</b></div>${p.st == 'sebagian' ? `<small class="or">Terima ${rp(poRecv(p))} · sisa ${poLeft(p)} unit</small>` : ''}</div>`; }).join('') || (D.length ? '' : `<div class="cd mu">${(S.po || []).length || DR.length ? 'Tidak ada PO yang cocok dengan filter ini.' : 'Belum ada pesanan. Ketuk “+ Buat PO” untuk memesan stok ke supplier.'}</div>`));
  } else if (bTab == 'sup') {
    const q = SPQ.toLowerCase(), L = supList().filter((s) => !q || s.n.toLowerCase().includes(q));
    body = `<div class="cd"><input placeholder="Cari supplier" value="${esc(SPQ)}" onchange="SPQ=this.value;R()"></div>` + (L.map((s) => { const st = supStat(s); return `<div class="cd"><div class="row" style="margin:0"><b>${esc(s.n)}</b><span>${s.ph ? `<a class="gh" style="text-decoration:none;color:inherit" href="https://wa.me/${esc(waNum(s.ph))}" target="_blank" rel="noopener">WA</a>` : ''}</span></div><small class="mu">${esc(s.ad || 'Alamat belum diisi')}${s.ph ? ' · ' + esc(s.ph) : ''} · tempo ${s.tempo || 30} hr</small><div class="row" style="margin:6px 0 0"><small>${st.n} PO · beli ${rp(st.tot)}</small>${st.ut ? `<b class="or">Utang ${rp(st.ut)}</b>` : '<small class="gr">Tidak ada utang</small>'}</div><div class="wrap" style="margin-top:8px"><button class="gh a" onclick="poForm(null,'${s.id}')">Buat PO</button><button class="gh" onclick="supForm('${s.id}')">Edit</button></div></div>`; }).join('') || '<div class="cd mu">Belum ada supplier. Tambahkan pabrik / distributor / grosir langganan.</div>');
  } else if (bTab == 'low') {
    body = ordView();
  } else {
    body = `<div class="cd"><h3>Utang ke supplier</h3>${apl.map((a) => `<div class="row"><span><b>${esc(a.sup)}</b><br><small>${esc(a.d)} · tempo ${dstr(a.due)}${a.due < now ? ' <b class="rd">lewat ' + Math.floor((now - a.due) / 864e5) + ' hr</b>' : ''}</small></span><span><b>${rp(apOut(a))}</b> <button class="gh" onclick="apayModal('${esc(a.id)}')">Bayar</button></span></div>`).join('') || '<small class="mu">Tidak ada utang 🎉</small>'}</div>`;
  }
  return `${kpi([['PO aktif', act.length, 'menunggu barang', "bTab='po';bFil='dipesan';R()", bTab == 'po' && bFil == 'dipesan'], ['Nilai menunggu', rp(wait), 'lihat PO aktif', "bTab='po';bFil='dipesan';R()"], ['Utang supplier', rp(ut), od ? 'lewat tempo ' + rp(od) : 'lihat rincian', "bTab='ut';R()", bTab == 'ut'], ['Perlu restok', lowStock().length, (() => { const o = lowStock().filter((p) => p.st <= 0).length; return o ? o + ' habis · ' + (lowStock().length - o) + ' menipis' : 'stok menipis'; })(), "bTab='low';R()", bTab == 'low']])}
<div class="cd"><div class="pbar2"><button class="gh pri" onclick="poForm()">+ Buat PO</button><button class="gh" onclick="supForm()">+ Supplier</button>${pkgHas('xls') && can('xls') ? '<button class="gh" onclick="expPO()">⬇ Excel</button>' : ''}</div><div class="seg">${[['po', 'Pesanan'], ['sup', 'Supplier'], ['low', 'Analisa order'], ['ut', 'Utang']].map((x) => `<button class="${bTab == x[0] ? 'a' : ''}" onclick="bTab='${x[0]}';R()">${x[1]}</button>`).join('')}</div></div>${body}`;
};
const waNum = (p) => { let n = String(p || '').replace(/\D/g, ''); if (n.startsWith('0')) n = '62' + n.slice(1); return n; };

/* ---------- supplier ---------- */
function supForm(id) {
  const s = id ? supOf(id) : null;
  const m = modal(`<h3>${s ? 'Edit' : 'Tambah'} supplier</h3><div class="fm"><input id="sn" placeholder="Nama pabrik / distributor / grosir" value="${esc(s ? s.n : '')}"><input id="sp" placeholder="No. WhatsApp / telepon" value="${esc(s ? s.ph : '')}" inputmode="tel"><input id="sa" placeholder="Alamat" value="${esc(s ? s.ad : '')}"><label><small class="mu">Tempo pembayaran default (hari)</small><input id="st" type="number" value="${s ? s.tempo || 30 : 30}"></label><input id="sc" placeholder="Catatan (sales, rekening, dll)" value="${esc(s ? s.note : '')}"></div><button class="pr" id="ok">Simpan</button>${s && U.r == 'owner' ? '<button class="gh d" id="del">Hapus supplier</button>' : ''}`);
  $('#ok', m).onclick = () => { const n = $('#sn', m).value.trim(); if (!n) return toast('Nama supplier wajib'); emit('sup', { s: { id: s ? s.id : 's' + uid(), n, ph: $('#sp', m).value.trim(), ad: $('#sa', m).value.trim(), tempo: num($('#st', m).value) || 30, note: $('#sc', m).value.trim() } }); m.close(); toast('Supplier disimpan'); R(); };
  const d = $('#del', m); if (d) d.onclick = () => { if (confirm('Hapus supplier ' + s.n + '? (PO lama tetap tersimpan)')) { emit('sup', { s: { id: s.id, x: 1 } }); m.close(); R(); } };
}

/* ---------- buat / edit PO ---------- */
function poForm(id, supId, fromLow) {
  const old = id ? (S.po || []).find((p) => p.id == id) : null;
  if (!supList().length && !old) { toast('Tambahkan supplier dulu'); return supForm(); }
  POD = old ? { id: old.id, no: old.no, sup: old.sup, L: old.L.map((l) => ({ ...l })), note: old.note, tempo: old.tempo, eta: old.eta, disc: old.disc || 0, ship: old.ship || 0, ppn: old.ppn || 0 } : { id: 'po-' + S.dv + '-' + uid(), no: poNo(), sup: supId || '', L: [], note: '', tempo: 0, eta: 0 };
  if (!old && fromLow == 'ana') POD.L = ordPOLines();
  else if (!old && fromLow) POD.L = lowStock().map((p) => ({ p: p.id, n: p.n, q: Math.max(1, (p.min ?? 10) * 2 - p.st), c: p.co, rq: 0 }));
  const m = modal('<div id="pob"></div>', 'w'); poPaint(m); return m;
}
const poSum = (d) => { const sub = d.L.reduce((a, l) => a + l.q * l.c, 0), disc = Math.min(sub, Math.max(0, +d.disc || 0)), tax = Math.round((sub - disc) * Math.max(0, +d.ppn || 0) / 100), ship = Math.max(0, +d.ship || 0); return { sub, disc, tax, ship, tot: sub - disc + tax + ship }; };
function poPaint(m) {
  const d = POD, ss = supList(), sp = supOf(d.sup), T = poSum(d), isOrd = (S.po || []).some((p) => p.id == d.id);
  const q = ($('#ppq', m) || {}).value || '', sc = $('.dg', m) ? $('.dg', m).scrollTop : 0, op = $('#poex', m) ? $('#poex', m).open : !!(d.disc || d.ship || d.ppn);
  $('#pob', m).innerHTML = `<div class="row" style="margin:0"><h3 style="margin:0">${isOrd ? 'Ubah ' : ''}${d.no}</h3>${d.dr ? '<span class="chip o">Draft</span>' : ''}</div>
<label><small class="mu">Supplier / pabrik / distributor</small><select id="pos" onchange="POD.sup=this.value;POD.tempo=(supOf(this.value)||{}).tempo||0;poPaint(this.closest('.md'))">${'<option value="">— pilih supplier —</option>' + ss.map((s) => `<option value="${s.id}" ${d.sup == s.id ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}</select></label>
<div class="fm2"><label><small class="mu">Tempo bayar (hari)</small><input id="pot" type="number" value="${d.tempo || (sp && sp.tempo) || 30}" onchange="POD.tempo=num(this.value)"></label><label><small class="mu">Estimasi tiba</small><input id="poe" type="date" value="${d.eta ? dkey(d.eta) : ''}" onchange="POD.eta=this.value?new Date(this.value+'T12:00:00').getTime():0"></label></div>
<div class="pohd"><b>Barang</b><small>${d.L.length ? d.L.length + ' SKU · ' + d.L.reduce((a, l) => a + l.q, 0).toLocaleString('id-ID') + ' unit' : 'Belum ada barang. Cari produk di bawah.'}</small></div>
${d.L.map((l, i) => { const p = prod(l.p); return `<div class="poi"><div class="row" style="margin:0"><span><b>${esc(l.n)}</b><br><small class="mu">Stok sekarang ${p ? p.st.toLocaleString('id-ID') : '-'}${p && p.u ? ' ' + esc(p.u) : ''}</small></span><button class="gh d" aria-label="Hapus ${esc(l.n)}" onclick="POD.L.splice(${i},1);poPaint(this.closest('.md'))">✕</button></div><div class="r3"><label><small class="mu">Jumlah</small><input type="number" min="1" value="${l.q}" onchange="POD.L[${i}].q=Math.max(1,num(this.value));poPaint(this.closest('.md'))"></label><label><small class="mu">Harga beli /unit</small><input type="number" value="${l.c}" onchange="POD.L[${i}].c=Math.max(0,num(this.value));poPaint(this.closest('.md'))"></label><span><small>Subtotal</small><b>${rp(l.q * l.c)}</b></span></div>${p && p.pr > 0 && l.c > p.pr ? mgnH([{ lv: 'b', t: 'Harga beli lebih tinggi dari harga jual ' + rp(p.pr) }]) : ''}</div>`; }).join('')}
<input id="ppq" placeholder="Cari produk atau SKU untuk ditambahkan" value="${esc(q)}" oninput="poSearch(this.value)"><div id="pol" style="display:grid;gap:4px"></div>
<div class="wrap" style="margin-top:8px"><button class="gh" onclick="poScan()">▣ Scan</button><button class="gh" onclick="poAddLow()">+ Semua stok menipis${sp ? ' dari ' + esc(sp.n) : ''}</button></div>
<details id="poex" class="casw" style="padding:0 12px" ${op ? 'open' : ''}><summary><span>Diskon, ongkir, PPN (opsional)</span><u>Isi</u></summary><div class="fm3x"><label><small class="mu">Diskon (Rp)</small><input type="number" min="0" value="${d.disc || ''}" onchange="POD.disc=Math.max(0,num(this.value));poPaint(this.closest('.md'))"></label><label><small class="mu">Ongkir (Rp)</small><input type="number" min="0" value="${d.ship || ''}" onchange="POD.ship=Math.max(0,num(this.value));poPaint(this.closest('.md'))"></label><label><small class="mu">PPN (%)</small><input type="number" min="0" max="100" step="0.5" value="${d.ppn || ''}" onchange="POD.ppn=Math.max(0,Math.min(100,parseFloat(this.value)||0));poPaint(this.closest('.md'))"></label></div><small class="mu" style="display:block;margin-top:6px">Terisi otomatis saat barang diterima. PPN dan ongkir ikut dihitung ke HPP.</small></details>
<input id="pon" placeholder="Catatan untuk supplier" value="${esc(d.note || '')}" onchange="POD.note=this.value" style="margin-top:8px">
${T.disc || T.ship || T.tax ? row('Subtotal', rp(T.sub)) + (T.disc ? row('Diskon', '−' + rp(T.disc)) : '') + (T.tax ? row('PPN ' + String(d.ppn).replace('.', ',') + '%', rp(T.tax)) : '') + (T.ship ? row('Ongkir', rp(T.ship)) : '') : ''}<div class="row"><span>Total pesanan</span><b style="font-size:18px">${rp(T.tot)}</b></div>
<div class="pofoot"><button class="gh" onclick="this.closest('.md').close()">Batal</button>${isOrd ? '<span></span>' : '<button class="gh" id="pdr">Simpan draft</button>'}<button class="pr" id="pok">${isOrd ? 'Simpan perubahan' : 'Simpan & pesan'}</button></div>`;
  if ($('.dg', m)) $('.dg', m).scrollTop = sc;
  $('#pok', m).onclick = () => {
    if (!d.sup) return toast('Pilih supplier'); if (!d.L.length) return toast('Tambahkan minimal 1 barang');
    const s = supOf(d.sup), ex = d.disc || d.ship || d.ppn || (isOrd && ['disc', 'ship', 'ppn'].some((f) => f in (S.po.find((p) => p.id == d.id) || {}))) ? { disc: d.disc || 0, ship: d.ship || 0, ppn: d.ppn || 0 } : {};
    if (!isOrd) d.no = poNo(); // nomor diambil saat benar-benar dipesan, jadi draft tidak memakan nomor
    emit('po', { po: { id: d.id, no: d.no, sup: d.sup, sn: s ? s.n : '', L: d.L.map((l) => ({ p: l.p, n: l.n, q: l.q, c: l.c })), note: d.note, tempo: d.tempo || (s && s.tempo) || 30, eta: d.eta, ...ex } });
    if (d.dr) emit('po', { po: { id: '' }, dr: { id: d.dr, x: 1 } });
    m.close(); toast(d.no + ' tersimpan'); bTab = 'po'; R(); const po = (S.po || []).find((p) => p.id == d.id); if (po) poDetail(po.id);
  };
  const dr = $('#pdr', m); if (dr) dr.onclick = () => { if (!d.L.length) return toast('Tambahkan minimal 1 barang'); podSave(d); m.close(); toast('Draft PO disimpan'); bTab = 'po'; bFil = 'draft'; R(); };
  if (q) poSearch(q);
}
// draft PO ikut tersinkron ke semua perangkat toko (lihat Ap.po di core.js)
function podSave(d) { const s = supOf(d.sup); emit('po', { po: { id: '' }, dr: { id: d.dr || 'dr-' + S.dv + '-' + uid(), sup: d.sup || '', sn: s ? s.n : d.sn || '', L: d.L.map((l) => ({ p: l.p, n: l.n, q: l.q, c: l.c })), note: d.note || '', tempo: d.tempo || 0, eta: d.eta || 0, disc: d.disc || 0, ship: d.ship || 0, ppn: d.ppn || 0 } }); }
function podOpen(id) { const d = (S.pod || []).find((x) => x.id == id); if (!d) return; const m = poForm(null, d.sup); if (!POD || !m || !$('#pob', m)) return; Object.assign(POD, { dr: d.id, sup: supOf(d.sup) ? d.sup : '', L: d.L.map((l) => ({ ...l, rq: 0 })), note: d.note, tempo: d.tempo, eta: d.eta, disc: d.disc, ship: d.ship, ppn: d.ppn }); poPaint(m); }
function podDel(id) { if (confirm('Hapus draft ini?')) { emit('po', { po: { id: '' }, dr: { id, x: 1 } }); R(); } }
// status bayar PO: lunas · tempo · jatuh tempo · belum ada tagihan
function poPaySt(p) {
  if (p.st == 'batal') return null; const rc = p.rc || [], aps = S.ap.filter((a) => a.po == p.id || rc.some((r) => r.no == a.id)).filter((a) => apOut(a) > 0);
  if (aps.length) return aps.some((a) => a.due < Date.now()) ? ['Jatuh tempo', 'r', 'jt'] : ['Tempo ' + dstr(Math.min(...aps.map((a) => a.due))), 'o', 'tp'];
  return rc.length ? ['Lunas', 'g', 'ln'] : p.dpBal > 0 ? ['Uang muka ' + rp(p.dpBal), '', 'dp'] : ['Belum ditagih', '', 'bt'];
}
function poSearch(v) {
  const t = String(v || '').toLowerCase(), el = $('#pol'); if (!el) return;
  // produk yang sudah ada di daftar pesanan di-freeze (tidak muncul lagi) supaya tidak kepilih dobel — ubah jumlahnya langsung di baris yang sudah ada
  const L = t ? actProds().filter((p) => !POD.L.some((x) => x.p == p.id) && (p.n.toLowerCase().includes(t) || String(p.sku || '').toLowerCase().includes(t))).slice(0, 8) : [];
  el.innerHTML = L.map((p) => `<button class="gh" style="text-align:left" onclick="poAdd('${p.id}')">${esc(p.n)} <small class="mu">· stok ${p.st} · HPP ${rp(p.co)}</small></button>`).join('') || (t ? '<small class="mu">Tidak ada produk lain yang cocok (yang sudah di daftar tidak ditampilkan lagi)</small>' : '');
}
function poAdd(pid) { const p = prod(pid); if (!p) return; if (!POD.L.some((x) => x.p == pid)) POD.L.push({ p: pid, n: p.n, q: Math.max(1, (p.min ?? 10) * 2 - p.st), c: p.co, rq: 0 }); const q = $('#ppq'); if (q) q.value = ''; poPaint($('.md')); }
// satu kali scan = satu baris baru di PO. Produk yang SAMA kalau discan lagi tidak menambah qty — cukup diberi tahu qty-nya
// sekarang, ubah manual di kolom jumlah. Dipakai baik oleh kamera (scanCode) maupun scanner eksternal (lihat hidDispatch di native.js).
function poScanHandle(v) {
  const p = bySku(v);
  if (p) {
    const existing = POD.L.find((x) => x.p == p.id);
    if (existing) return p.n + ' sudah di daftar PO · Qty ' + existing.q + ' — ubah manual';
    poAdd(p.id); const added = POD.L.find((x) => x.p == p.id);
    return '+ ' + p.n + ' · Qty ' + (added ? added.q : 1) + ' (ketuk jumlah untuk mengubah)';
  }
  skuUnknown(v, (id) => poAdd(id)); return false;
}
function poScan() { scanCode(poScanHandle, { multi: true }); }
// hanya produk milik supplier terpilih; bila supplier belum dipilih atau produknya belum diberi supplier, tanya dulu
function poAddLow() {
  const all = lowStock().filter((p) => !POD.L.some((x) => x.p == p.id)), sp = supOf(POD.sup); if (!all.length) return toast('Tidak ada lagi stok menipis di luar daftar ini');
  let L = all; const same = (p) => sp && (p.sup || '').trim().toLowerCase() == sp.n.trim().toLowerCase();
  if (sp) { L = all.filter(same); if (!L.length) { if (!confirm('Tidak ada produk menipis yang tercatat dari ' + sp.n + '.\n\nMasukkan semua ' + all.length + ' produk menipis dari supplier lain / tanpa supplier?')) return; L = all; } }
  else if (!confirm('Supplier belum dipilih. Masukkan semua ' + all.length + ' produk menipis dari semua supplier?')) return;
  L.forEach((p) => POD.L.push({ p: p.id, n: p.n, q: Math.max(1, (p.min ?? 10) * 2 - p.st), c: p.co, rq: 0 })); poPaint($('#pob').closest('.md')); toast(L.length + ' produk ditambahkan');
}

/* ---------- detail & aksi PO ---------- */
function poText(p) {
  const s = supOf(p.sup);
  return `*PURCHASE ORDER ${p.no}*\n${S.name || ''}${S.set.addr ? '\n' + S.set.addr : ''}${S.set.tel ? '\nTelp ' + S.set.tel : ''}\nTanggal: ${dstr(p.t)}\nKepada: ${p.sn || (s && s.n) || '-'}\n\n` + p.L.map((l, i) => `${i + 1}. ${l.n} — ${l.q} × ${rp(l.c)} = ${rp(l.q * l.c)}`).join('\n') + ((T) => (T.disc || T.tax || T.ship ? '\n\nSubtotal ' + rp(T.sub) + (T.disc ? '\nDiskon −' + rp(T.disc) : '') + (T.tax ? '\nPPN ' + rp(T.tax) : '') + (T.ship ? '\nOngkir ' + rp(T.ship) : '') : ''))(poSum(p)) + `\n\n*Total ${rp(poTot(p))}*\nTempo pembayaran: ${p.tempo || 30} hari${p.eta ? '\nEstimasi tiba: ' + dstr(p.eta) : ''}${p.note ? '\nCatatan: ' + p.note : ''}\n\nMohon konfirmasi ketersediaan & jadwal kirim. Terima kasih 🙏`;
}
function poDetail(id) {
  const p = (S.po || []).find((x) => x.id == id); if (!p) return; const s = supOf(p.sup), can2 = p.st == 'dipesan' || p.st == 'sebagian';
  const m = modal(`<div class="row" style="margin:0"><h3 style="margin:0">${esc(p.no)}</h3><span class="chip ${POST[p.st][1]}">${POST[p.st][0]}</span></div><small class="mu">${esc(p.sn || '-')} · ${tstr(p.t)} · ${esc(p.u)}${p.eta ? ' · tiba ' + dstr(p.eta) : ''}</small>
<div class="ov"><table><tr><th>Barang<th class="n">Pesan<th class="n">Terima<th class="n">Harga</tr>${p.L.map((l) => `<tr><td>${esc(l.n)}<td class="n">${l.q}<td class="n ${l.rq >= l.q ? 'gr' : l.rq ? 'or' : ''}">${l.rq}<td class="n">${rp(l.c)}</tr>`).join('')}</table></div>
${((T) => (T.disc || T.tax || T.ship ? row('Subtotal', rp(T.sub)) + (T.disc ? row('Diskon', '−' + rp(T.disc)) : '') + (T.tax ? row('PPN', rp(T.tax)) : '') + (T.ship ? row('Ongkir', rp(T.ship)) : '') : ''))(poSum(p))}${row('Total pesanan', rp(poTot(p)), 'bo')}${p.rc && p.rc.length ? '<b>Riwayat penerimaan</b>' + p.rc.map((r) => `<div class="row"><small>${tstr(r.t)} · ${esc(r.u)}${r.inv ? ' · faktur ' + esc(r.inv) : ''} · ${esc(r.pay)}${r.ship ? ' · ongkir ' + rp(r.ship) : ''}${r.disc ? ' · diskon supplier ' + rp(r.disc) : ''}${r.bonus ? ' · ' + r.bonus + ' bonus barang' : ''}</small><b>${rp(r.tot)}</b></div>`).join('') : ''}${rtbOfPo(p)}${poPayH(p)}${p.note ? `<small>Catatan: ${esc(p.note)}</small>` : ''}
<div class="wrap">${can2 ? '<button class="pr" id="b1" style="flex:1">📥 Terima barang</button>' : ''}<button class="gh a" id="b2">Bagikan PO</button>${p.L.some((l) => l.rq > (l.rt || 0)) ? '<button class="gh" id="b5">Retur ke supplier</button>' : ''}${s && s.ph ? `<a class="gh" style="text-decoration:none;color:inherit" href="https://wa.me/${esc(waNum(s.ph))}?text=${encodeURIComponent(poText(p))}" target="_blank" rel="noopener">Kirim WA</a>` : ''}${p.st == 'dipesan' ? '<button class="gh" id="b3">Edit</button><button class="gh d" id="b4">Batalkan</button>' : ''}<button class="gh" id="bx">Tutup</button></div>`, 'w');
  const g = (i) => $('#' + i, m);
  if (g('b1')) g('b1').onclick = () => { m.close(); rcvForm(id); };
  g('b2').onclick = () => shareText('PO ' + p.no, poText(p));
  if (g('b5')) g('b5').onclick = () => { m.close(); rtbStart(p.id); };
  if (g('b3')) g('b3').onclick = () => { m.close(); poForm(id); };
  if (g('b4')) g('b4').onclick = () => { if (confirm('Batalkan ' + p.no + '?')) { emit('po', { po: { id: p.id, st: 'batal' } }); m.close(); R(); } };
  g('bx').onclick = () => m.close();
}

// status pembayaran PO — fleksibel: bayar di depan (uang muka), bayar saat barang diterima, dan/atau kredit (utang usaha)
function poPayH(p) {
  const rc = p.rc || [], dps = p.dps || [], dpIn = dps.reduce((t, x) => t + (x.m == 'Retur' ? 0 : Math.max(0, x.amt)), 0), dpBack = dps.reduce((t, x) => t + Math.max(0, -x.amt), 0), dpBal = Math.max(0, p.dpBal || 0);
  const aps = S.ap.filter((a) => a.po == p.id || rc.some((r) => r.no == a.id)), sisa = aps.reduce((t, a) => t + apOut(a), 0), tot = rc.reduce((t, r) => t + r.tot, 0);
  const open = p.st == 'dipesan' || p.st == 'sebagian', mw = (m) => (m == 'Retur' ? 'potongan retur' : m == 'Tunai' ? 'kas' : 'bank');
  return `<div class="cd" style="padding:10px"><b>💸 Pembayaran pembelian</b>
${row('Nilai PO', rp(poTot(p)))}${dpIn ? row('Dibayar di depan (uang muka)', rp(dpIn)) : ''}${dpBack ? row('Uang muka dikembalikan', rp(dpBack)) : ''}${dpBal ? row('<b>Sisa uang muka</b> <small class="mu">dipotong saat barang diterima</small>', rp(dpBal)) : ''}
${rc.length ? row('Tagihan barang diterima', rp(tot)) + row('Sudah dibayar', rp(tot - sisa)) + (sisa ? row('<span class="rd">Sisa utang</span>', rp(sisa)) : row('Status tagihan', '<span class="gr">Lunas</span>')) : ''}
${[...dps.map((x) => ({ t: x.t, d: x.amt > 0 ? (x.m == 'Retur' ? 'Jadi uang muka · ' : 'Uang muka · ') + mw(x.m) : 'Uang muka kembali · ' + mw(x.m), a: Math.abs(x.amt), u: x.u })), ...rc.filter((r) => r.paid || r.dpUse).map((r) => ({ t: r.t, d: 'Terima barang' + (r.dpUse ? ' · potong uang muka ' + rp(r.dpUse) : '') + (r.paid ? ' · bayar ' + (r.pay == 'Kredit' ? 'DP' : r.pay) : ''), a: (r.paid || 0) + (r.dpUse || 0), u: r.u })), ...aps.flatMap((a) => (a.ph || []).map((x) => ({ t: x.t, d: 'Bayar utang · ' + mw(x.m), a: x.amt, u: x.u })))].sort((a, b) => a.t - b.t).map((x) => row(`<small>${tstr(x.t)} · ${esc(x.d)} · ${esc(x.u || '')}</small>`, '<small>' + rp(x.a) + '</small>')).join('')}
<div class="wrap" style="margin-top:6px">${open ? `<button class="gh a" onclick="poDpForm('${esc(p.id)}')">💵 Bayar di depan / uang muka</button>` : ''}${dpBal && !open ? `<button class="gh" onclick="poDpForm('${esc(p.id)}',1)">↩ Uang muka dikembalikan supplier</button>` : ''}${aps.filter((a) => apOut(a) > 0).map((a) => `<button class="gh a" onclick="apayModal('${esc(a.id)}')">Bayar utang ${rp(apOut(a))}</button>`).join('')}</div>
<small class="mu">Bisa bayar di depan, saat barang diterima, atau kredit (dicicil). Semua otomatis mengurangi kas/bank dan tercatat di Buku Kas, Jurnal, Neraca & Arus Kas.</small></div>`;
}
function poDpForm(id, back) {
  const p = (S.po || []).find((x) => x.id == id); if (!p) return; const dpBal = Math.max(0, p.dpBal || 0), sug = back ? dpBal : Math.max(0, poTot(p) - poRecv(p) - dpBal);
  const m = modal(`<h3>${back ? 'Pengembalian uang muka' : 'Bayar di depan (uang muka)'} · ${esc(p.no)}</h3><small class="mu">${esc(p.sn || '')} · nilai PO ${rp(poTot(p))}${dpBal ? ' · sisa uang muka ' + rp(dpBal) : ''}</small>
<input id="dpa" type="number" value="${sug}" placeholder="Jumlah (Rp)"><select id="dpm"><option value="Tunai">${back ? 'Masuk ke' : 'Dari'} kas tunai</option><option value="Transfer">${back ? 'Masuk ke' : 'Dari'} bank / transfer</option></select><small id="dpb" class="mu"></small>
<small class="mu">${back ? 'Kas/bank bertambah dan saldo uang muka berkurang.' : 'Tercatat sebagai Uang Muka Pembelian (aset). Saat barang diterima, tagihan otomatis dipotong uang muka ini — sisanya bisa dibayar tunai/transfer atau kredit.'}</small><button class="pr" id="ok">${back ? 'Catat pengembalian' : 'Bayar'}</button>`);
  const upd = () => { const ac = payAcc($('#dpm', m).value), b = bal(ac), v = num($('#dpa', m).value), nb = back ? b + v : b - v; $('#dpb', m).innerHTML = `Saldo ${ac == '1101' ? 'kas tunai' : 'bank'} ${rp(b)} → <b class="${nb < 0 ? 'rd' : ''}">${rp(nb)}</b>${nb < 0 ? ' · saldo tidak cukup' : ''}`; };
  m.addEventListener('input', upd); m.addEventListener('change', upd); upd();
  $('#ok', m).onclick = () => { const v = num($('#dpa', m).value), pm = $('#dpm', m).value; if (v <= 0 || (back && v > dpBal)) return toast('Jumlah tidak valid'); emit('po', { po: back ? { id, dpr: v, m: pm } : { id, dp: v, m: pm } }); m.close(); R(); toast(back ? 'Pengembalian uang muka ' + rp(v) + ' dicatat' : 'Uang muka ' + rp(v) + ' dibayar — ' + (pm == 'Tunai' ? 'kas tunai' : 'saldo bank') + ' berkurang otomatis & masuk laporan akuntansi', 4500); poDetail(id); };
}
/* ---------- terima barang (bisa sebagian) ---------- */
let RCB = []; // barang bonus dari supplier (gratis, boleh di luar daftar PO) untuk sesi terima barang berjalan
function rcvForm(id) {
  const p = (S.po || []).find((x) => x.id == id); if (!p) return; const s = supOf(p.sup), open = p.L.filter((l) => l.rq < l.q), PS = poSum(p), rcS = (k) => (p.rc || []).reduce((a, r) => a + (r[k] || 0), 0), left = { disc: Math.max(0, PS.disc - rcS('disc')), ship: Math.max(0, PS.ship + PS.tax - rcS('ship')) }, leftV = open.reduce((a, l) => a + (l.q - l.rq) * l.c, 0), pre = { disc: left.disc, ship: left.ship, tax: 0 }; // sisa diskon & ongkir + PPN dari PO: dibagi sesuai nilai barang yang datang (lihat bagi()), supaya HPP penerimaan sebagian tetap benar
  RCB = [];
  const m = modal(`<h3>Terima barang · ${esc(p.no)}</h3><small class="mu">Isi jumlah yang benar-benar datang. Harga bisa disesuaikan dengan faktur supplier.</small>
${open.map((l, i) => `<div class="cd" style="padding:10px"><b>${esc(l.n)}</b> <small class="mu">sisa ${l.q - l.rq} dari ${l.q} · HPP sekarang ${rp((prod(l.p) || {}).co || 0)}</small><div class="fm2"><label><small class="mu">Datang</small><input type="number" min="0" max="${l.q - l.rq}" id="rq${i}" value="${l.q - l.rq}"></label><label><small class="mu">Harga /unit</small><input type="number" id="rc${i}" value="${l.c}"></label></div></div>`).join('')}
<div id="ravgwrap" style="display:none"></div>
<div class="cd" style="padding:10px"><b>🎁 Diskon dari supplier (opsional)</b><div class="fm2" style="margin-top:6px"><input id="rdpct" type="number" min="0" max="100" placeholder="Diskon % dari subtotal"><input id="rdrp" type="number" min="0" placeholder="Diskon Rp tambahan" value="${pre.disc || ''}"></div><small class="mu">Dibagi ke semua barang proporsional, menurunkan HPP.</small></div>
<div class="cd" style="padding:10px"><b>🎁 Bonus barang dari supplier (opsional)</b><div id="rbonlist"></div><button class="gh" id="rbadd" style="margin-top:6px">+ Barang bonus</button></div>
<div class="fm2"><input id="rinv" placeholder="No. faktur supplier"><input id="rship" type="number" placeholder="Ongkir / biaya lain" value="${pre.ship + pre.tax || ''}"></div>${pre.disc || pre.ship || pre.tax ? `<small class="mu">Diisi dari PO: ${[pre.disc ? 'diskon ' + rp(pre.disc) : '', pre.ship ? 'ongkir + PPN ' + rp(pre.ship) : ''].filter(Boolean).join(', ')} untuk semua sisa barang. Bila datang sebagian, angka di atas dibagi otomatis sesuai nilai barang yang datang.</small>` : ''}
<small class="mu">Ongkir/biaya lain otomatis masuk ke HPP produk — dibagi ke semua barang yang diterima, porsi lebih besar ke barang yang margin-nya (selisih harga jual − harga beli) lebih besar, supaya barang bermargin tipis tidak ikut terbebani berat.</small>
<select id="rpay"><option value="Tunai">Bayar tunai (kas)</option><option value="Transfer">Bayar transfer (bank)</option><option value="Kredit">Kredit — masuk utang usaha</option></select>
<div id="rkr" style="display:none" class="fm2"><input id="rdp" type="number" placeholder="DP dibayar (opsional)"><select id="rdm"><option>Tunai</option><option>Transfer</option></select><input id="rtp" type="number" placeholder="Tempo (hari)" value="${p.tempo || (s && s.tempo) || 30}" style="grid-column:1/3"></div>
<div class="row"><span>Total diterima</span><b id="rtot">-</b></div><small id="rbal" class="mu"></small><button class="pr" id="ok">Terima & masukkan ke stok</button>`, 'w');
  const prodOpts = () => actProds().map((x) => `<option value="${x.id}">${esc(x.n)}</option>`).join('');
  const drawBon = () => { $('#rbonlist', m).innerHTML = RCB.map((b, i) => `<div class="fm2" style="grid-template-columns:1fr 70px 30px;margin:4px 0"><select data-bi="${i}" data-bf="p">${prodOpts()}</select><input type="number" min="1" value="${b.q}" data-bi="${i}" data-bf="q"><button class="gh d" data-bdel="${i}">✕</button></div>`).join(''); $$('#rbonlist select', m).forEach((el, i) => (el.value = RCB[i].p)); };
  $('#rbadd', m).onclick = () => { const f = actProds()[0]; if (!f) return toast('Belum ada produk'); RCB.push({ p: f.id, q: 1 }); drawBon(); };
  m.addEventListener('change', (e) => { const bi = e.target.dataset.bi, f = e.target.dataset.bf; if (bi == null) return; if (f == 'p') RCB[+bi].p = e.target.value; else if (f == 'q') RCB[+bi].q = Math.max(1, num(e.target.value)); });
  m.addEventListener('click', (e) => { if (e.target.dataset.bdel != null) { RCB.splice(+e.target.dataset.bdel, 1); drawBon(); } });
  const calcT = () => {
    let t = 0; open.forEach((l, i) => { t += Math.min(num($('#rq' + i, m).value), l.q - l.rq) * num($('#rc' + i, m).value); });
    const dPct = num($('#rdpct', m).value), dRp = num($('#rdrp', m).value); t = Math.max(0, t - Math.round(t * dPct / 100) - dRp);
    t += num($('#rship', m).value); $('#rtot', m).textContent = rp(t);
    const wrap = $('#ravgwrap', m); let hi = null;
    open.forEach((l, i) => { const pr = prod(l.p), c = num($('#rc' + i, m).value); if (pr && c > pr.co && pr.co > 0 && !hi) hi = { n: pr.n, c, co: pr.co }; });
    if (hi) { wrap.style.display = 'block'; wrap.innerHTML = `<small class="or">⚠ Ada harga beli naik dari HPP sekarang (mis. ${esc(hi.n)}: ${rp(hi.c)} vs ${rp(hi.co)}).</small><select id="ravg"><option value="w">Rata-rata tertimbang dengan stok lama (bawaan)</option><option value="new">Pakai harga terbaru saja sebagai HPP baru</option></select>`; }
    else wrap.style.display = 'none';
    return t;
  };
  const auto = { rdrp: 1, rship: 1 }, bagi = () => { const now = open.reduce((a, l, i) => a + Math.min(num($('#rq' + i, m).value), l.q - l.rq) * l.c, 0), f = leftV ? Math.min(1, now / leftV) : 0; if (auto.rdrp && left.disc) $('#rdrp', m).value = Math.round(left.disc * f) || ''; if (auto.rship && left.ship) $('#rship', m).value = Math.round(left.ship * f) || ''; };
  m.addEventListener('input', (e) => { if (e.target.id in auto) auto[e.target.id] = 0; else if (/^rq\d/.test(e.target.id)) bagi(); }); // angka yang diketik sendiri tidak ditimpa
  m.addEventListener('input', calcT); calcT();
  $('#rpay', m).onchange = (e) => { $('#rkr', m).style.display = e.target.value == 'Kredit' ? 'grid' : 'none'; rbal(); };
  const rbal = () => { const k = $('#rpay', m).value == 'Kredit', ac = payAcc(k ? $('#rdm', m).value : $('#rpay', m).value), dpB = Math.max(0, p.dpBal || 0), tt = calcT(), use = Math.min(dpB, tt), pay = k ? Math.min(num($('#rdp', m).value), tt - use) : tt - use, b = bal(ac), el = $('#rbal', m); if (el) el.innerHTML = (use ? `Uang muka <b>${rp(use)}</b> dipotong otomatis. ` : '') + (pay > 0 ? `Dibayar sekarang <b>${rp(pay)}</b> dari ${ac == '1101' ? 'kas tunai' : 'bank'} (saldo ${rp(b)} → <b class="${b - pay < 0 ? 'rd' : ''}">${rp(b - pay)}</b>). Kas/bank berkurang otomatis & tercatat di laporan akuntansi.${k ? ' Sisanya masuk utang usaha.' : ''}` : k ? (tt - use > 0 ? 'Sisa tagihan masuk utang usaha; kas berkurang saat utang dibayar.' : '') : use ? 'Tagihan lunas dari uang muka — kas tidak berkurang lagi.' : ''); };
  m.addEventListener('input', rbal); m.addEventListener('change', rbal); rbal();
  $('#ok', m).onclick = () => {
    const L = open.map((l, i) => ({ p: l.p, q: Math.min(num($('#rq' + i, m).value), l.q - l.rq), c: num($('#rc' + i, m).value) })).filter((x) => x.q > 0);
    if (!L.length) return toast('Isi jumlah yang datang'); const k = $('#rpay', m).value == 'Kredit', pv = $('#rpay', m).value;
    const prevCo = {}; L.forEach((x) => (prevCo[x.p] = (prod(x.p) || {}).co || 0)); // HPP sebelum diterima → dipakai mendeteksi diskon supplier (beli lebih murah dari biasanya)
    const avgSel = $('#ravg', m);
    emit('rcv', { po: id, L, ship: num($('#rship', m).value), inv: $('#rinv', m).value.trim(), pay: $('#rpay', m).value, m: k ? $('#rdm', m).value : $('#rpay', m).value, dp: k ? num($('#rdp', m).value) : 0, tempo: k ? num($('#rtp', m).value) || 30 : 0, avg: avgSel ? avgSel.value : 'w', discPct: num($('#rdpct', m).value), discRp: num($('#rdrp', m).value), bonus: RCB.filter((b) => b.p && b.q > 0) });
    m.close(); toast(k ? 'Barang diterima — stok naik, utang usaha tercatat' : 'Barang diterima — stok naik, ' + (pv == 'Tunai' ? 'kas tunai' : 'saldo bank') + ' berkurang otomatis & masuk laporan akuntansi', 4500); R();
    const promo = L.map((x) => { const p = prod(x.p); if (!p) return null; const save = prevCo[x.p] - x.c; return save > 0 ? { id: x.p, n: p.n, save, pr: p.pr, co: p.co } : null; }).filter(Boolean);
    if (promo.length) promoPass(promo);
  };
}
/* ---------- teruskan diskon supplier (beli lebih murah dari biasanya) ke harga jual — sebagian atau penuh ---------- */
function promoPass(items) {
  const mm = modal(`<h3>🎁 Diskon dari supplier terdeteksi</h3><small class="mu">Harga beli kali ini lebih murah dari HPP rata-rata sebelumnya (mis. promo "beli 1 gratis 1" dari pabrik/distributor). Teruskan sebagian atau semua hematnya ke harga jual Anda?</small>
${items.map((it, i) => `<div class="cd" style="padding:10px"><b>${esc(it.n)}</b><br><small class="mu">Hemat ${rp(it.save)} / unit dari HPP biasanya · harga jual sekarang ${rp(it.pr)}</small>
<div class="wrap" style="margin-top:6px">${[0, 25, 50, 75, 100].map((p) => `<button class="gh ${p == 0 ? 'on' : ''}" data-pp="${i}" data-pct="${p}">${p}%</button>`).join('')}<input type="number" min="0" max="100" placeholder="Custom %" style="width:84px" data-ppc="${i}"></div>
<small class="mu" id="ppr${i}">Harga jual tetap ${rp(it.pr)} (hemat jadi tambahan margin Anda)</small></div>`).join('')}
<button class="pr" id="ppok">Terapkan</button><button class="gh" onclick="this.closest('.md').close()">Lewati, jadikan margin saja</button>`, 'w');
  const sel = items.map(() => 0);
  const upd = (i) => { const it = items[i], pct = sel[i], np = Math.max(it.co, Math.round(it.pr - it.save * pct / 100)); $('#ppr' + i, mm).innerHTML = pct ? `Harga jual baru <b class="gr">${rp(np)}</b> — turun ${rp(it.pr - np)}` : `Harga jual tetap ${rp(it.pr)} (hemat jadi tambahan margin Anda)`; };
  $$('[data-pp]', mm).forEach((b) => (b.onclick = () => { const i = +b.dataset.pp; sel[i] = +b.dataset.pct; $$('[data-ppc="' + i + '"]', mm).forEach((x) => (x.value = '')); $$('[data-pp="' + i + '"]', mm).forEach((x) => x.classList.toggle('on', x == b)); upd(i); }));
  $$('[data-ppc]', mm).forEach((inp) => (inp.oninput = () => { const i = +inp.dataset.ppc; sel[i] = Math.max(0, Math.min(100, +inp.value || 0)); $$('[data-pp="' + i + '"]', mm).forEach((x) => x.classList.remove('on')); upd(i); }));
  $('#ppok', mm).onclick = () => { let n = 0; items.forEach((it, i) => { if (!sel[i]) return; const np = Math.max(it.co + 1, Math.round(it.pr - it.save * sel[i] / 100)); if (np < it.pr) { emit('pu', { p: { id: it.id, pr: np } }); n++; } }); mm.close(); toast(n ? 'Harga jual ' + n + ' produk diperbarui' : 'Tidak ada perubahan harga'); R(); };
}
function expPO() {
  if (!window.XLSX) return toast('Pustaka Excel belum termuat');
  const rows = [['No PO', 'Tanggal', 'Supplier', 'Status', 'Barang', 'Pesan', 'Terima', 'Harga', 'Subtotal']];
  (S.po || []).forEach((p) => p.L.forEach((l) => rows.push([p.no, dstr(p.t), p.sn, POST[p.st][0], l.n, l.q, l.rq, l.c, l.q * l.c])));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Pembelian');
  const sr = [['Supplier', 'Telepon', 'Alamat', 'Tempo (hari)', 'Catatan']]; supList().forEach((s) => sr.push([s.n, s.ph, s.ad, s.tempo || 30, s.note]));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sr), 'Supplier');
  saveFile('pembelian-' + FNAME(S.name) + '.xlsx', new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/octet-stream' }));
}
