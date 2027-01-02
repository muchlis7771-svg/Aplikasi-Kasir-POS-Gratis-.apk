'use strict';
const VW = {};
/* ============ KASIR / ORDER ============ */
let cart = [], cCd = '', cCdRp = 0, cPay = 'Tunai', cCu = '', cDp = 0, cDpm = 'Tunai', cNote = '', cKr = null, pQ = '', pCat = '', cAs = '', pSup = '', pPromo = false, pFocus = false;
// produk item fokus (target bulan ini) untuk sales/kanvas yang sedang login — mempermudah order sesuai target
function focusSet() {
  const set = new Set(); if (typeof ymNow != 'function') return set; const m = ymNow();
  for (const t of S.tgt || []) if (t.ty == 'item' && t.m == m && t.ref && (!t.u || t.u == U.n)) set.add(t.ref);
  return set;
}
const resetCart = () => { cart = []; cCd = ''; cCdRp = 0; cPay = 'Tunai'; cCu = ''; cDp = 0; cDpm = 'Tunai'; cNote = ''; cKr = null; cAs = ''; };
const cartItems = () => cart.map((i) => ({ id: i.id, q: i.q, ld: i.ld, pp: i.pp, free: i.free }));
// cek ringan stok terkini sebelum bayar: tanya server apakah SKU yg mau dijual sudah berkurang sejak HP ini
// terakhir sinkron (S.ec) — krn kasir/perangkat lain mungkin sudah menjual duluan sebelum HP ini sempat tahu.
// BUKAN kunci atom: replay stok penuh (termasuk resep/BOM, bad stock, kanvas) tetap HANYA dihitung di HP spt
// biasa (lihat catatan serupa di lapor.js utk piutang/utang) — ini cuma peringatan dini, kasir tetap bisa lanjut.
async function stkLiveWarn(items) {
  try {
    if (!S || !S.srv || !canNet() || !TK()) return true;
    const ids = [...new Set((items || []).map((i) => i.id).filter((id) => { const p = prod(id); return p && !(Array.isArray(p.rcp) && p.rcp.length); }))];
    if (!ids.length) return true;
    const r = await api('/api/stk/check', { method: 'POST', body: JSON.stringify({ since: S.ec, items: ids }) });
    const warn = [];
    for (const i of items) {
      const p = prod(i.id); if (!p) continue; const d = (r.delta || {})[i.id] || 0; if (!d) continue;
      const eff = p.st + d; if (eff < i.q) warn.push(p.n + ': diminta ' + i.q + ', kemungkinan tersisa ' + Math.max(0, eff) + ' (ada kejadian stok lain sejak HP ini terakhir sinkron)');
    }
    if (!warn.length) return true;
    return confirm('⚠️ Stok mungkin sudah berubah (kasir/perangkat lain):\n\n' + warn.join('\n') + '\n\nTetap lanjutkan transaksi?');
  } catch (e) { return true; } // gagal cek (server timeout dll) → jangan blokir transaksi
}
// order sales otomatis diantar tim dropping (bisa dimatikan per order, atau oleh pemilik di Pengaturan)
const krAuto = () => !!(U && S && U.r == 'sales' && pkgHas('kirim') && S.srv && S.set.autoKirim !== false);
const krOn = () => U && U.r != 'kanvas' && (cKr == null ? krAuto() : cKr) && !!cCu && pkgHas('kirim') && !!S.srv;
const actProds = () => S.p.filter((p) => !p.x && !p.ing); // bahan baku (coffee shop) dikecualikan dari katalog jual — lihat ingProds()
const ingProds = () => S.p.filter((p) => !p.x && p.ing); // daftar bahan baku saja
// stok efektif menu: kalau menu punya resep (bahan baku + takaran), stok TIDAK dilacak manual lagi — otomatis dihitung
// dari stok bahan baku yang paling membatasi (dibagi takaran per porsi). Menu tanpa resep tetap pakai stok manual (p.st) seperti biasa.
const posAv = (p) => (!p ? 0 : isFS() ? toAv(p) : pStock(p)); // batas jual: Kanvas = stok mobil, Sales = stok gudang (tanpa barang di mobil kanvas), lainnya = stok toko
function pStock(p) {
  if (!p) return 0;
  if (!(Array.isArray(p.rcp) && p.rcp.length)) return p.st;
  let m = Infinity;
  for (const r of p.rcp) { const bk = prod(r.id), v = bk ? Math.floor(bk.st / r.q) : 0; if (v < m) m = v; }
  return isFinite(m) ? Math.max(0, m) : 0;
}
// cocokkan kode hasil scan: persis, lalu tanpa spasi / nol di depan (UPC-A 12 digit = EAN-13 berawalan 0), lalu kode item
const skuNorm = (v) => { const s = String(v ?? '').trim().toLowerCase().replace(/\s+/g, ''); return /^\d+$/.test(s) ? s.replace(/^0+/, '') : s; };
const bySku = (v) => { const k = String(v).trim().toLowerCase(), n = skuNorm(v); if (!k) return null; return S.p.find((p) => !p.x && p.sku && String(p.sku).trim().toLowerCase() == k) || S.p.find((p) => !p.x && p.sku && skuNorm(p.sku) == n) || S.p.find((p) => !p.x && p.kd && p.kd.toLowerCase() == k); };
// kode belum terdaftar: tawarkan tambah produk baru (bagi yang berhak), lalu lanjutkan aksinya
function skuUnknown(v, then) { if (can('prodEdit') && confirm('Kode ' + v + ' belum terdaftar.\nTambahkan sebagai produk baru?')) prodForm(null, v, then); else toast('Kode belum terdaftar: ' + v, 3500); }
const tierTxt = (p) => (p.tiers || []).slice().sort((a, b) => a.min - b.min).map((t) => '≥' + t.min + ': ' + t.d + '%').join(' · ');
// kategori semu "Terlaris": 24 produk dengan jumlah terjual terbanyak 30 hari terakhir (dihitung ulang tiap 5 menit)
const PTOP = '\u0001top'; let topC = null;
function topSet() {
  if (topC && topC.sid == SID && topC.n == S.sales.length && Date.now() - topC.t < 3e5) return topC.m;
  const f = Date.now() - 30 * 864e5, q = {}; for (const s of S.sales) if (s.t >= f) for (const l of s.L || []) if (!l.free) q[l.id] = (q[l.id] || 0) + (l.q || 0);
  const m = new Map(Object.entries(q).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 24).map((x, i) => [x[0], i])); topC = { sid: SID, n: S.sales.length, t: Date.now(), m }; return m;
}
const tierH = (p) => { const L = (p.tiers || []).slice().sort((a, b) => a.min - b.min); return L.length ? `<span class="pct" title="Harga grosir ${esc(tierTxt(p))}">${L.slice(0, 2).map((t) => `<i>${t.min}+ <u>−${esc(String(t.d))}%</u></i>`).join('')}${L.length > 2 ? `<i>+${L.length - 2}</i>` : ''}</span>` : ''; };
function gridH() {
  const t = pQ.toLowerCase(), promoSet = typeof promoSkuSet == 'function' ? promoSkuSet() : new Set(), focus = focusSet(), top = pCat == PTOP ? topSet() : null;
  let L = actProds().filter((p) => (top ? top.has(p.id) : !pCat || p.c == pCat) && (!pSup || (p.sup || '') == pSup) && (!pPromo || promoSet.has(p.id)) && (!pFocus || focus.has(p.id)) && (!t || p.n.toLowerCase().includes(t) || String(p.sku || '').toLowerCase().includes(t) || String(p.kd || '').toLowerCase().includes(t)));
  if (top) L = L.sort((a, b) => top.get(a.id) - top.get(b.id));
  return L.map((p) => {
    const kv = U.r == 'kanvas', st = posAv(p), fc = focus.has(p.id), pr = promoSet.has(p.id);
    return `<button class="pc" ${st < 1 ? 'disabled' : ''} onclick="padd('${p.id}')"><span class="pch"><em style="--c:${COL[p.c.length % COL.length]}">${fotoP(p)}</em><span class="pcs ${st < 1 ? 'out0' : st <= (p.min ?? 10) ? 'low1' : ''}">${st < 1 ? 'Habis' : (kv ? 'Mobil ' : 'Stok ') + st.toLocaleString('id-ID')}</span></span><b>${esc(p.n)}</b>${p.kd || fc || pr ? `<small class="mu">${fc ? '⭐ ' : ''}${pr ? '🎁 ' : ''}${p.kd ? esc(p.kd) : fc ? 'Fokus' : 'Promo'}</small>` : ''}<span class="pcp">${rp(p.pr)}</span>${tierH(p)}</button>`;
  }).join('') || '<p class="mu">Produk tidak ditemukan dengan filter ini</p>';
}
// bar kategori: satu baris, digeser ke samping
const catsH = () => { const cs = [...new Set(actProds().map((p) => p.c).filter(Boolean))].sort(); if (!cs.length) return ''; const b = (v, n) => `<button class="${pCat == v ? 'a' : ''}" aria-pressed="${pCat == v}" onclick="pcat(this.dataset.c)" data-c="${esc(v)}">${n}</button>`; return `<div class="catbar" role="group" aria-label="Kategori produk">${b('', 'Semua')}${topSet().size ? b(PTOP, 'Terlaris') : ''}${cs.map((c) => b(c, esc(c))).join('')}</div>`; };
// filter cepat untuk mempermudah sales/kanvas order: per supplier, produk sedang promo, dan item fokus (target bulan ini)
function pfiltH() {
  const sups = [...new Set(actProds().map((p) => p.sup).filter(Boolean))].sort(), fN = focusSet().size, promoN = (typeof promoSkuSet == 'function' ? promoSkuSet() : new Set()).size;
  if (!sups.length && !fN && !promoN && !tierBtn()) return '';
  return `<div class="row" style="margin:6px 0;gap:8px;flex-wrap:wrap">${sups.length ? `<select onchange="pSup=this.value;pgRedraw()" style="flex:1;min-width:140px"><option value="">🏭 Semua supplier</option>${sups.map((s) => `<option value="${esc(s)}" ${pSup == s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>` : ''}${promoN ? `<button class="gh ${pPromo ? 'a' : ''}" onclick="pPromo=!pPromo;pgRedraw()">🎁 Promo (${promoN})</button>` : ''}${tierBtn()}${fN ? `<button class="gh ${pFocus ? 'a' : ''}" onclick="pFocus=!pFocus;pgRedraw()">⭐ Item fokus (${fN})</button>` : ''}</div>`;
}
function pgRedraw() { const g = $('#pg'); if (g) g.innerHTML = gridH(); const f = $('#pfilt'); if (f) f.innerHTML = pfiltH(); }
function creditInfo() {
  const c = cCu ? cust(cCu) : null; if (!c) return '';
  if (c.term != 'kredit') return `<small class="mu">Outlet ${esc(c.n)}: tunai saja</small>` + credWarnH();
  const out = outOf(c.id), od = overdue(c.id);
  return `<small>Limit ${rp(c.lim)} · terpakai ${rp(out)} · <b class="${c.lim - out < 0 ? 'rd' : 'gr'}">sisa ${rp(c.lim - out)}</b>${od ? ` · <b class="rd">jatuh tempo ${rp(od)}</b>` : ''}</small>` + (crXo(c.id) ? `<small class="mu">TO kredit belum diproses ${rp(crXo(c.id))} ikut dihitung ke limit</small>` : '') + credWarnH();
}
function cartH() {
  const items = cart.filter((i) => prod(i.id)), r = items.length ? calc(items.map((i) => ({ id: i.id, q: i.q, ld: i.ld, free: i.free })), cCd, cCdRp) : { lines: [], sub: 0, ldt: 0, cdA: 0, cdFlat: 0, disc: 0, tax: 0, tot: 0 };
  const needCI = ciNeeded() && cCu && !(openCI(U.n) && openCI(U.n).cid == cCu); // outlet dipilih tapi belum check-in di sana — transaksi dikunci (khusus tim lapangan)
  const credOk = cCu && cust(cCu) && cust(cCu).term == 'kredit'; // kredit hanya untuk outlet yang diizinkan pemilik — cegah salah pilih di outlet tunai saja
  const outs = S.c.filter((c) => !c.x).sort((a, b) => (SLSR.includes(U.r) ? (b.sl == U.n) - (a.sl == U.n) : 0) || a.n.localeCompare(b.n));
  let h = `<div class="cthd"><h3>Keranjang</h3><button class="gh x" onclick="cartOpen(false)">Tutup ✕</button></div>`;
  h += r.lines.length ? r.lines.map((l, idx) => {
    const ci = items[idx], cidx = cart.indexOf(ci), autoPromo = l.free && ci.promoId;
    return `<div class="ci">${l.free ? `<small class="gr">🎁 Bonus (gratis)${autoPromo ? ' · otomatis dari promo' : ''}</small>` : ''}<div class="t"><b>${esc(l.n)}</b><b>${rp(l.p * l.q - l.dd)}</b></div><small>${rp(l.p)} × ${l.q}${l.dd ? ` · diskon ${rp(l.dd)}${l.tier ? ' (grosir ' + esc(l.tier) + '%)' : ''}` : ''}</small>${autoPromo ? '' : `<div class="qt" style="margin-top:6px"><button onclick="pstep(${cidx},-1)">−</button><input type="number" min="1" value="${l.q}" onchange="pset(${cidx},this.value)"><button onclick="pstep(${cidx},1)">+</button>${l.free ? '' : `<input placeholder="Disk % (5+2)" value="${esc(ci.ld || '')}" onchange="pld(${cidx},this.value)" style="flex:1">`}<button onclick="pdel(${cidx})">✕</button></div>`}${cartMgn(l, r)}</div>`;
  }).join('') : '<p class="mu">Belum ada item. Ketuk produk atau scan barcode.</p>';
  if (r.bdlApplied && r.bdlApplied.length) h += `<div class="cd" style="padding:8px;margin-top:6px"><small class="gr">🎁 Promo otomatis aktif: ${r.bdlApplied.map((a) => esc(a.n) + (a.mult > 1 ? ' ×' + a.mult : '') + ' (−' + rp(a.d) + ')').join(', ')}</small></div>`;
  h += `<div class="wrap" style="margin-top:8px"><button class="gh opick" style="flex:1" onclick="outPick()">${cCu && cust(cCu) ? '📍 <b>' + esc(cust(cCu).n) + '</b>' + (cust(cCu).kd ? ' <small class="kd">' + esc(cust(cCu).kd) + '</small>' : '') : '🔎 ' + (SLSR.includes(U.r) ? 'Pilih / cari outlet…' : 'Pelanggan umum — cari outlet…')}</button><button class="gh" onclick="outletForm(null,function(id){pcu(id);R()})">+ Outlet</button></div>${creditInfo()}`;
  if (U.r == 'owner' && typeof tgtUsers == 'function') { const SK = tgtUsers().filter((u) => SLSR.includes(u.r)); if (SK.length) h += `<details class="casw" ${cAs ? 'open' : ''}><summary>${ico('info')}<span>Omzet dicatat atas nama <b>${cAs ? esc(cAs) : 'Anda'}</b></span><u>Ubah</u></summary><small class="mu">Pilih karyawan bila order ini milik mereka, misalnya saat membetulkan nota.</small><select onchange="cAs=this.value;cartUp()">${['<option value="">— atas nama sendiri (pemilik) —</option>', ...SK.map((u) => `<option value="${esc(u.n)}" ${cAs == u.n ? 'selected' : ''}>${esc(u.n)} (${esc(ROLE[u.r] || u.r)})</option>`)].join('')}</select></details>`; }
  if ((needCI || !credOk) && cPay == 'Piutang') cPay = 'Tunai';
  h += `<div class="seg">${['Tunai', 'QRIS', 'Transfer', 'Piutang'].map((m) => `<button class="${cPay == m ? 'a' : ''}" ${m == 'Piutang' && (needCI || !credOk) ? `disabled title="${needCI ? 'Check-in di outlet ini dulu untuk order kredit' : !cCu ? 'Pilih outlet pelanggan dulu' : 'Outlet ini tunai saja — kredit dinonaktifkan pemilik'}"` : ''} onclick="ppay('${m}')">${m == 'Piutang' ? 'Kredit' : m}</button>`).join('')}</div>`;
  if (U.r != 'sales_to' && (cPay == 'QRIS' || cPay == 'Transfer') && typeof payBtn == 'function') { const b = payBtn(cPay, r.tot); if (b) h += `<div class="wrap" style="margin:6px 0">${b}</div>`; }
  if (pkgHas('kirim') && S.srv && cCu && U.r != 'kanvas' && U.r != 'sales_to') h += `<label class="row" style="margin:6px 0"><span>🚚 Diantar tim dropping${krOn() && cPay != 'Piutang' ? '<br><small class="or">Dibayar ' + cPay + ' saat barang tiba (ditagih dropping)</small>' : ''}</span><input type="checkbox" style="width:auto" ${krOn() ? 'checked' : ''} onchange="cKr=this.checked;cartUp()"></label>`;
  if (ciNeeded() && cCu) { const cur = openCI(U.n); h += cur && cur.cid == cCu ? `<small class="gr">📍 Check-in aktif di outlet ini</small>` : `<div class="cinfo">${ico('info')}<span>Check-in dulu di outlet ini untuk menyimpan order</span><button class="gh a" onclick="checkIn('${cCu}').then(cartUp)">Check-in</button></div>`; }
  if (cPay == 'Piutang' && U.r != 'sales_to') h += `<div class="fm2"><input type="number" placeholder="DP dibayar (opsional)" value="${cDp || ''}" onchange="cDp=num(this.value);cartUp()"><select onchange="cDpm=this.value"><option ${cDpm == 'Tunai' ? 'selected' : ''}>Tunai</option><option ${cDpm == 'Transfer' ? 'selected' : ''}>Transfer</option><option ${cDpm == 'QRIS' ? 'selected' : ''}>QRIS</option></select></div>`;
  h += `<input placeholder="Catatan" value="${esc(cNote)}" onchange="cNote=this.value;toDraftSave()" style="margin-top:6px">`;
  h += `<div class="tt" style="margin-top:8px">${row('Subtotal', rp(r.sub))}${row('Diskon item', rp(-r.ldt))}${r.cdPct ? row('Diskon total %', rp(-r.cdPct)) : ''}${r.cdFlat ? row('Diskon total Rp', rp(-r.cdFlat)) : ''}${row('PPN ' + (S.set.ppn || 0) + '%', rp(r.tax))}<h2>${rp(r.tot)}</h2></div>`;
  if (U.r == 'sales_to') h += (r.lines.length ? toDiscH(r) : cCu && toHist(cCu).length ? `<button class="gh" style="width:100%;margin-top:6px" onclick="reOrder('${cCu}')">${ico('redo')} Ulangi order terakhir outlet ini</button>` : '') + '<small class="mu">TO masuk antrean cetak admin. Stok dan piutang baru berubah setelah admin memprosesnya.</small>';
  else if (isFS()) h += (r.lines.length ? toDiscH(r) : cCu && toHist(cCu).length ? `<button class="gh" style="width:100%;margin-top:6px" onclick="reOrder('${cCu}')">${ico('redo')} Ulangi order terakhir outlet ini</button>` : '') + `<small class="mu">${U.r == 'kanvas' ? 'Stok di mobil Anda' : 'Stok gudang'} berkurang begitu order disimpan.</small>`;
  if (U.r != 'sales_to' && cPay == 'Piutang' && r.tot) h += `<small>Piutang baru: <b>${rp(r.tot - Math.min(cDp, r.tot))}</b></small>`;
  h += `<div class="seg"><button onclick="ptahan()">Tahan</button><button onclick="planjut()">Lanjut (${S.hold.length})</button></div><button class="pr" ${items.length && !needCI ? '' : 'disabled'} onclick="pbayar()">${needCI ? 'Check-in dulu untuk order' : U.r == 'sales_to' ? '📝 Simpan TO' : FLDR.includes(U.r) || krOn() || cPay == 'Piutang' ? '📝 Simpan order' : 'Bayar'}</button>`;
  return h;
}
const cbarH = () => { const n = cart.reduce((a, i) => a + i.q, 0), t = cart.filter((i) => prod(i.id)).length ? calc(cartItems(), cCd, cCdRp).tot : 0; return `<span>🛒 ${n} item${S.hold.length ? ' · ' + S.hold.length + ' ditahan' : ''}</span><span>${rp(t)} ›</span>`; };
// bonus barang dari promo otomatis (promoId menandai asal paket) — ditambah/dikurangi sendiri sesuai isi keranjang, tanpa tombol manual
function applyAutoPromos() {
  const qty = {}; cart.forEach((i) => { if (!i.free) qty[i.id] = (qty[i.id] || 0) + i.q; }); let changed = false;
  for (const b of S.bundle || []) {
    const hasBonus = b.on !== false && b.st == 'ok' && b.bonus && b.bonus.length;
    let mult = 0;
    if (hasBonus) { mult = Infinity; for (const it of b.items) { mult = Math.min(mult, Math.floor((qty[it.id] || 0) / it.q)); } if (!isFinite(mult)) mult = 0; }
    for (const bo of (b.bonus || [])) {
      const want = mult * bo.q, existing = cart.find((c) => c.free && c.promoId == b.id && c.id == bo.id);
      if (want <= 0) { if (existing) { cart = cart.filter((c) => c !== existing); changed = true; } }
      else if (existing) { if (existing.q != want) { existing.q = want; changed = true; } }
      else { cart.push({ id: bo.id, q: want, ld: '', free: 1, promoId: b.id }); changed = true; }
    }
  }
  return changed;
}
function cartUp() { applyAutoPromos(); toDraftSave(); const el = $('#ct'); if (!el) return; el.innerHTML = cartH(); const b = $('#cb'); if (b) { b.innerHTML = cbarH(); b.classList.toggle('mt', !cart.length); } }
const cartOpen = (o) => { const el = $('#ct'); if (el) el.classList.toggle('open', o); };
VW.pos = () => {
  if (SLSR.includes(U.r) && !S.c.length && !cCu) { /* sales boleh tambah outlet langsung dari keranjang */ }
  return (typeof shBar == 'function' ? shBar() : '') + `<div class="pos"><section><div class="srch"><input id="pq" placeholder="Cari nama / SKU — Enter menambah" value="${esc(pQ)}" oninput="pQ=this.value;$('#pg').innerHTML=gridH()" onkeydown="pkey(event)"><button class="gh" onclick="scanAdd()" title="Scan barcode / kamera">${ico('scan')}</button></div><div id="pcats">${catsH()}</div><div id="pfilt">${pfiltH()}</div><div class="grid" id="pg">${gridH()}</div></section><aside class="cd" id="ct">${cartH()}</aside></div><div class="cartbar${cart.length ? '' : ' mt'}" id="cb" onclick="cartOpen(true)">${cbarH()}</div>`;
};
VW.pos.after = () => { if (isRK() && TODL != toDK()) { toDraftLoad(); if (cart.length) cartUp(); } if (applyAutoPromos()) cartUp(); };
function pkey(e) {
  if (e.key != 'Enter') return; const v = e.target.value.trim(); if (!v) return;
  const p = bySku(v) || (actProds().filter((x) => x.n.toLowerCase().includes(v.toLowerCase())).length == 1 ? actProds().find((x) => x.n.toLowerCase().includes(v.toLowerCase())) : null);
  if (p) { padd(p.id); pQ = ''; e.target.value = ''; $('#pg').innerHTML = gridH(); } else toast('Produk tidak ditemukan: ' + v);
}
const pcat = (c) => { pCat = c; const o = $('.catbar'), x = o ? o.scrollLeft : 0; $('#pcats').innerHTML = catsH(); $('#pg').innerHTML = gridH(); const n = $('.catbar'), a = n && $('.a', n); if (n) { n.scrollLeft = x; if (a) n.scrollTo({ left: a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2, behavior: 'smooth' }); } };
// bonus barang gratis hanya boleh otomatis dari sistem promo (admin ajukan → owner setujui, atau owner buat langsung) — tidak ada lagi tombol bonus manual di kasir, untuk mencegah fraud
function padd(id, n = 1) {
  const p = prod(id); if (!p) return null;
  const c = cart.find((x) => x.id == id && !x.free), q = (c ? c.q : 0) + n;
  const mx = posAv(p); if (q > mx) { toast((U.r == 'kanvas' ? 'Stok ' + p.n + ' di mobil hanya ' : 'Stok ' + p.n + (U.r == 'sales' ? ' di gudang hanya ' : ' hanya ')) + mx); cartUp(); return null; }
  if (c) c.q = q; else cart.push({ id, q: n, ld: '' }); cartUp(); return q; // qty baru item ini di keranjang — dipakai scanAdd() untuk tampilkan konfirmasi qty, bukan cuma "+nama"
}
function pset(idx, v) { const c = cart[idx]; if (!c) return; const p = prod(c.id); let q = Math.max(1, num(v)); const mx = posAv(p); if (q > mx) { q = mx; toast('Stok ' + p.n + ' hanya ' + mx); } c.q = q; cartUp(); }
function pstep(idx, d) { const c = cart[idx]; if (!c) return; if (c.q + d < 1) return pdel(idx); const p = prod(c.id), mx = posAv(p); if (c.q + d > mx) { toast('Stok ' + p.n + ' hanya ' + mx); return; } c.q += d; cartUp(); }
const pdel = (idx) => { cart.splice(idx, 1); cartUp(); };
const pld = (idx, v) => { const c = cart[idx]; if (c) c.ld = v.replace(/[^\d.,+]/g, ''); cartUp(); };
// pilih outlet: kalau outlet itu punya fasilitas kredit, metode bayar otomatis diarahkan ke "Kredit" (hemat satu tap); kalau tunai-saja, otomatis balik ke Tunai — tombol Kredit sendiri tetap dinonaktifkan untuk outlet tunai-saja (lihat cartH)
const pcu = (id) => { cCu = id; const c = id && cust(id); cPay = c && c.term == 'kredit' ? 'Piutang' : 'Tunai'; cartUp(); };
// pemilih outlet dengan pencarian + terdekat
function outPick() {
  let q = '', all = oScope == 'all';
  const m = modal(`<h3>Pilih outlet</h3><input id="opq" placeholder="Cari nama / kode / alamat outlet" autocomplete="off"><div class="seg" id="ops"></div><div id="opl" class="opl"></div>`, 'w');
  const draw = () => {
    $('#ops', m).innerHTML = `<button class="${!all ? 'a' : ''}" data-s="near">📍 Terdekat ≤ ${oRad / 1000} km</button><button class="${all ? 'a' : ''}" data-s="all">🗂️ Semua (${S.c.filter((c) => !c.x).length})</button>`;
    $$('#ops [data-s]', m).forEach((b) => (b.onclick = () => { all = b.dataset.s == 'all'; draw(); }));
    const t = q.toLowerCase();
    let L = S.c.filter((c) => !c.x && (!t || (c.n + ' ' + (c.kd || '') + ' ' + (c.ad || '')).toLowerCase().includes(t)));
    if (!all && !t && MYPOS) L = L.filter((c) => c.lat != null && haversine(MYPOS.lat, MYPOS.lng, c.lat, c.lng) <= oRad);
    L = L.map((c) => ({ c, d: dTo(c) })).sort((a, b) => (a.d ?? 1e12) - (b.d ?? 1e12) || a.c.n.localeCompare(b.c.n)).slice(0, 80);
    $('#opl', m).innerHTML = (U.r != 'sales' && U.r != 'sales_to' && !t ? `<button data-id=""><b>Pelanggan umum</b><small class="mu">tanpa outlet</small></button>` : '') + (L.map(({ c, d }) => `<button data-id="${esc(c.id)}" class="${cCu == c.id ? 'a' : ''}"><span><b>${esc(c.n)}</b> ${c.kd ? '<small class="kd">' + esc(c.kd) + '</small>' : ''}<br><small class="mu">${esc(c.ad || '')}${c.term == 'kredit' ? ' · ★ kredit' : ''}</small></span><small>${d != null ? distStr(d) : ''}</small></button>`).join('') || `<p class="mu">${!all && !MYPOS ? '📡 Mengambil lokasi… atau ketuk "Semua".' : t ? 'Outlet tidak ditemukan.' : 'Tidak ada outlet dalam radius ' + oRad / 1000 + ' km. Ketuk "Semua" atau cari nama.'}</p>`);
    $$('#opl [data-id]', m).forEach((b) => (b.onclick = () => { m.close(); pcu(b.dataset.id); }));
  };
  $('#opq', m).oninput = (e) => { q = e.target.value; draw(); };
  draw(); setTimeout(() => $('#opq', m) && $('#opq', m).focus(), 100);
  if (!MYPOS || Date.now() - (MYPOS.t || 0) > 12e4) getPos().then((p) => { if (p) { p.t = Date.now(); MYPOS = p; } if (document.body.contains(m)) draw(); });
}
const ppay = (m) => { cPay = m; cartUp(); };
// satu kali scan = satu kali tambah (qty 1 atau sesuai yang sudah ada). Scan ulang produk yang SAMA tidak menambah qty lagi
// (dulu begitu, bikin kasir ragu "sudah berapa kali ke-scan?") — cukup diberi tahu qty-nya sekarang, ubah lewat +/− atau kolom
// angka di keranjang. Dipakai baik oleh kamera (scanCode) maupun scanner eksternal USB/Bluetooth (lihat hidDispatch di native.js).
function scanHandle(v) {
  const p = bySku(v);
  if (p) {
    const existing = cart.find((x) => x.id == p.id && !x.free);
    if (existing) { return p.n + ' sudah di keranjang · Qty ' + existing.q + ' — ubah manual'; }
    const q = padd(p.id); return q == null ? false : p.n + ' ditambahkan · Qty ' + q;
  }
  skuUnknown(v, (id) => padd(id)); return false;
}
function scanAdd() { scanCode(scanHandle, { multi: true }); }
function ptahan() { if (!cart.length) return toast('Keranjang kosong'); S.hold.push({ cart, cCd, cCdRp, cPay, cCu, cDp, cDpm, cNote, cKr, cAs, t: Date.now() }); resetCart(); save(); cartUp(); toast('Transaksi ditahan'); }
function planjut() { if (!S.hold.length) return toast('Tidak ada transaksi ditahan'); if (cart.length && !confirm('Keranjang saat ini akan diganti. Lanjutkan?')) return; const h = S.hold.pop(); ({ cart, cCd, cPay, cCu, cDp, cDpm, cNote } = h); cCdRp = h.cCdRp || 0; cKr = h.cKr == null ? null : !!h.cKr; cAs = h.cAs || ''; save(); cartUp(); }
async function pbayar() {
  try {
    if (U.r == 'sales_to') return await toBayar(); // taking order murni: tidak membuat nota (js/salesto.js)
    // bayar langsung QRIS / Transfer → tampilkan QRIS / rekening toko ke pelanggan dulu
    const now = !(U.r == 'sales' || krOn() || cPay == 'Piutang');
    if (now && (cPay == 'QRIS' || cPay == 'Transfer') && typeof payShow == 'function') { const t = calc(cartItems(), cCd, cCdRp).tot; if (!(await payShow(cPay, t, (cCu && cust(cCu) ? cust(cCu).n + ' · ' : '') + 'Pembayaran ' + cPay))) return; }
    if (!(await stkLiveWarn(cartItems()))) return;
    const gate = await credGate(calc(cartItems(), cCd, cCdRp).tot); if (!gate) return; // limit kredit & faktur lewat tempo (js/kontrol.js)
    const s = mkSale({ items: cartItems(), cd: cCd, cdRp: cCdRp, pay: cPay, cu: cCu, dpay: cDp, dpm: cDpm, note: cNote, kirim: krOn(), asu: cAs, ...gate });
    const asTxt = s.asu ? ' · omzet untuk ' + s.asu : ''; const ord = U.r == 'sales' || s.kirim || s.pay == 'Piutang'; resetCart(); toDraftSave(); R(); if (ord) orderDone(s); else receipt(s); if (PRN.auto) printReceipt(s, null, 'faktur'); if (asTxt) toast('Transaksi tersimpan' + asTxt, 4000);
  } catch (e) { if (e.message != 'Dibatalkan') toast(e.message, 5000); }
}

/* ============ order tersimpan → langsung cetak (acuan gudang & tim dropping, walau belum dibayar) ============ */
function orderDone(s) {
  s = S.sales.find((x) => x.no == s.no) || s; const out = sOut(s);
  const m = modal(`<div style="text-align:center"><div style="font-size:46px">✅</div><h3 style="margin:4px 0">Order tersimpan</h3><b>${esc(s.no)}</b><br><small class="mu">${esc(s.cn || 'Pelanggan umum')} · ${s.L.reduce((a, i) => a + i.q, 0)} item · ${rp(s.tot)}</small><br><span class="chip ${out > 0 ? 'o' : 'g'}" style="margin-top:6px">${s.cod && out > 0 ? '💵 Bayar saat barang tiba' : s.pay == 'Piutang' ? '🧾 Kredit · tempo ' + dstr(s.due) : '✓ Lunas'}</span>${s.kirim ? ' <span class="chip">🚚 Diantar tim dropping</span>' : ''}</div>
<button class="pr" id="of" style="font-size:16px;padding:14px">🖨️ Cetak faktur</button><button class="pr" id="os" style="font-size:16px;padding:14px;background:linear-gradient(135deg,#0ea5a4,#10b981)">📦 Cetak surat jalan (gudang & dropping)</button>
<div class="fm2"><button class="gh" id="opm" style="flex:none">⋯ Printer lain</button><button class="gh" id="od">Lihat detail</button><button class="gh" id="ox">Selesai</button></div><small class="mu">Faktur dan surat jalan bisa dicetak ulang kapan saja dari menu Riwayat atau Pengantaran.</small>`);
  $('#of', m).onclick = () => quickPrint(s, 'faktur'); $('#os', m).onclick = () => quickPrint(s, 'sj'); $('#opm', m).onclick = () => { m.close(); printMenu(s, 'faktur'); };
  $('#od', m).onclick = () => { m.close(); receipt(s); }; $('#ox', m).onclick = () => m.close();
}
/* ============ struk ============ */
function receiptText(s) {
  const L = [S.name || 'J-POS', S.set.addr || '', S.set.tel ? 'Telp ' + S.set.tel : '', '-'.repeat(28), s.no + ' · ' + tstr(s.t), 'Kasir: ' + s.u + (s.cn ? ' · ' + s.cn : ''), '-'.repeat(28)].filter(Boolean);
  s.L.forEach((i) => L.push(i.n + '\n  ' + i.q + ' × ' + rp(i.p) + (i.dd ? ' (-' + rp(i.dd) + ')' : '') + ' = ' + rp(i.p * i.q - i.dd)));
  L.push('-'.repeat(28), 'Subtotal ' + rp(s.sub));
  if (s.disc) L.push('Diskon ' + rp(-s.disc));
  if (s.tax) L.push('PPN ' + rp(s.tax));
  L.push('TOTAL ' + rp(s.tot), 'Bayar: ' + (s.cod ? 'Tunai saat barang tiba (' + (s.cm || 'Tunai') + ')' : s.pay == 'Piutang' ? 'Kredit' : s.pay));
  if (s.pay == 'Piutang') L.push('Dibayar ' + rp(s.pa || 0), ...(s.pays || []).map((p, i) => '  Cicilan ' + (i + 1) + ' ' + dstr(p.t) + ' ' + rp(p.amt)), 'Sisa ' + rp(sOut(s)), 'Jatuh tempo ' + dstr(s.due));
  L.push('', 'Terima kasih 🙏'); return L.join('\n');
}
function receipt(s) {
  s = S.sales.find((x) => x.no == s.no) || s;
  const canEdit = U.r == 'owner' && !(s.rtot > 0) && !(s.pays && s.pays.length);
  const m = modal(`<div class="rc"><h3>◆ ${esc(S.name || 'J-POS')}</h3><small>${esc(S.set.addr || '')}${S.set.tel ? ' · ' + esc(S.set.tel) : ''}<br>${esc(s.no)} · ${tstr(s.t)}<br>Kasir: ${esc(s.u)}${s.cn ? ' · ' + esc(s.cn) : ''}${s.edited ? ' · <small class="mu">diedit</small>' : ''}</small><hr>${s.L.map((i) => `<p><span>${esc(i.n)} ×${i.q}${i.rq ? ` <small class="rd">(retur ${i.rq})</small>` : ''}${i.dd ? `<br><small>diskon ${rp(i.dd)}</small>` : ''}</span><b>${rp(i.p * i.q - i.dd)}</b></p>`).join('')}<hr><p>Subtotal<b>${rp(s.sub)}</b></p>${s.disc ? `<p>Diskon<b>${rp(-s.disc)}</b></p>` : ''}${s.tax ? `<p>PPN<b>${rp(s.tax)}</b></p>` : ''}<h2>${rp(s.tot)}</h2><small>${s.cod ? 'Bayar saat diantar (' + esc(s.cm || 'Tunai') + ') · sisa ' + rp(sOut(s)) : s.pay == 'Piutang' ? 'Kredit · dibayar ' + rp(s.pa || 0) + ' · sisa ' + rp(sOut(s)) + ' · tempo ' + dstr(s.due) : esc(s.pay)}${s.rtot ? ' · retur ' + rp(s.rtot) : ''}${s.note ? '<br>Catatan: ' + esc(s.note) : ''}</small></div>${cicH(s)}<button class="pr" id="rp">🖨️ Cetak faktur</button><button class="gh a" id="rsj">📦 Surat jalan</button><button class="gh" id="rpm" title="Pilih printer lain" style="flex:none;padding:8px 10px">⋯</button>${!s.kirim && !(s.dl && s.dl.st != 'baru') && s.cu && pkgHas('kirim') && S.srv && !(s.rtot >= s.tot) && (MGR(U.r) || s.u == U.n) ? '<button class="gh a" id="rkr">🚚 Kirim lewat tim dropping</button>' : ''}<div class="fm2"><button class="gh" id="rs">Bagikan</button><button class="gh" id="rx">Tutup</button></div>${sOut(s) > 0 ? `<button class="gh a" id="rpay">Terima pembayaran</button>` : ''}${can('retur') && s.L.some((i) => i.q > (i.rq || 0)) ? `<button class="gh d" id="rret">Retur barang</button>` : ''}${canEdit ? `<button class="gh" id="redit">✏️ Edit nota</button>` : ''}${canEdit ? `<button class="gh d" id="rdel">🗑️ Hapus nota</button>` : ''}`);
  $('#rp', m).onclick = () => quickPrint(s, 'faktur'); { const kb = $('#rkr', m); if (kb) kb.onclick = () => { emit('dlv', { sale: s.no, st: 'baru' }); m.close(); toast('Order masuk papan tim dropping 🚚'); R(); }; } $('#rsj', m).onclick = () => quickPrint(s, 'sj'); $('#rpm', m).onclick = () => { m.close(); printMenu(s, 'faktur'); };
  $('#rx', m).onclick = () => m.close(); $('#rs', m).onclick = () => shareText('Struk ' + s.no, receiptText(s));
  const pb = $('#rpay', m); if (pb) pb.onclick = () => { m.close(); payModal(s.no); };
  const rb = $('#rret', m); if (rb) rb.onclick = () => { m.close(); returModal(s.no); };
  const eb = $('#redit', m); if (eb) eb.onclick = () => { m.close(); editModal(s.no); };
  const db = $('#rdel', m); if (db) db.onclick = () => {
    if (!confirm('Hapus nota ' + s.no + ' (' + rp(s.tot) + ')?\n\nStok akan dikembalikan dan jurnal akuntansi otomatis disesuaikan. Tindakan ini tidak bisa dibatalkan.')) return;
    try { deleteSale(s.no); } catch (err) { return toast(err.message); }
    m.close(); toast('Nota dihapus — stok & laporan diperbarui'); R();
  };
}
// edit nota penjualan (khusus pemilik) — betulkan qty/harga/baris/metode bayar/catatan tanpa harus retur+buat ulang
function editModal(no) {
  const s = S.sales.find((x) => x.no == no); if (!s) return;
  if (U.r != 'owner') return toast('Hanya pemilik yang bisa mengedit nota');
  if (s.rtot > 0) return toast('Nota ini sudah ada retur — tidak bisa diedit lagi');
  if (s.pays && s.pays.length) return toast('Nota ini sudah ada pembayaran cicilan terpisah — tidak bisa diedit lagi');
  const credOk = s.cu && cust(s.cu) && cust(s.cu).term == 'kredit';
  const eRow = (i, n) => { const p = prod(i.id), kd = p && (p.kd || p.sku); return `<div class="row" data-n="${n}" style="flex-wrap:wrap;gap:4px"><span style="min-width:0;flex-basis:100%">${kd ? '<small class="kd">' + esc(kd) + '</small> ' : ''}${esc(i.n)}${i.free ? ' <small class="mu">(bonus)</small>' : ''}</span><input type="number" min="0" id="eq${n}" style="width:56px" value="${i.q}" title="Qty"><input type="number" min="0" id="ep${n}" style="width:80px" value="${i.p}" title="Harga satuan"${i.free ? ' disabled' : ''}><input type="number" min="0" id="ed${n}" style="width:80px" value="${i.free ? 0 : i.dd}" title="Diskon (Rp)"${i.free ? ' disabled' : ''}><b id="et${n}" style="min-width:70px;text-align:right">${rp(i.p * i.q - i.dd)}</b></div>`; };
  const m = modal(`<h3>Edit nota ${esc(s.no)}</h3><small class="mu">${esc(s.cn || 'Tanpa outlet')} · ubah SKU-nya lewat qty/harga/diskon per baris, hapus baris (qty 0), metode bayar, atau catatan — stok & jurnal disesuaikan otomatis</small>
<div class="row" style="font-size:.78rem;opacity:.7"><span style="flex-basis:100%">Barang</span><span style="width:56px">Qty</span><span style="width:80px">Harga</span><span style="width:80px">Diskon</span><span style="min-width:70px;text-align:right">Total</span></div>
<div class="ov" style="max-height:40vh">${s.L.map((i, n) => eRow(i, n)).join('')}</div>
<p>Total nota<b id="egt">${rp(s.tot)}</b></p>
<select id="epm"><option value="Tunai"${s.pay == 'Tunai' ? ' selected' : ''}>Tunai</option><option value="QRIS"${s.pay == 'QRIS' ? ' selected' : ''}>QRIS</option><option value="Transfer"${s.pay == 'Transfer' ? ' selected' : ''}>Transfer</option><option value="Piutang"${s.pay == 'Piutang' ? ' selected' : ''}${credOk ? '' : ' disabled'}>Kredit</option></select>
<input type="number" id="edp" placeholder="Dibayar / DP diterima" value="${s.pay == 'Piutang' ? s.pa || 0 : s.tot}">
<textarea id="enote" placeholder="Catatan">${esc(s.note || '')}</textarea>
<button class="pr" id="ok">Simpan perubahan</button>`);
  const eCalc = () => {
    let tot = 0;
    s.L.forEach((i, n) => {
      const q = num($('#eq' + n, m).value), p = num($('#ep' + n, m).value), d = i.free ? 0 : Math.min(num($('#ed' + n, m).value), p * q);
      const lt = Math.max(0, p * q - d); $('#et' + n, m).textContent = rp(lt); tot += lt;
    });
    const tax = Math.round(tot * (S.set.ppn || 0) / 100); $('#egt', m).textContent = rp(tot + tax);
  };
  s.L.forEach((i, n) => { [`#eq${n}`, `#ep${n}`, `#ed${n}`].forEach((sel) => { const el = $(sel, m); if (el) el.oninput = eCalc; }); });
  $('#ok', m).onclick = () => {
    const items = s.L.map((i, n) => {
      const q = num($('#eq' + n, m).value), p = num($('#ep' + n, m).value), gross = p * q, d = i.free ? 0 : Math.min(num($('#ed' + n, m).value), gross);
      const ld = !i.free && d > 0 && gross > 0 ? (Math.min(99.99, d / gross * 100)).toFixed(2) : '';
      return q > 0 ? { id: i.id, q, pp: i.free ? 0 : p, ld, free: i.free } : null;
    }).filter(Boolean);
    const pay = $('#epm', m).value, dp = num($('#edp', m).value);
    try { editSale(no, { items, pay, cu: s.cu, dpay: dp, dpm: s.dpm, note: $('#enote', m).value }); } catch (err) { return toast(err.message); }
    m.close(); toast('Nota diperbarui'); R();
  };
}
function payModal(no) {
  const s = S.sales.find((x) => x.no == no); if (!s) return; const out = sOut(s);
  const m = modal(`<h3>Terima pembayaran</h3><small>${esc(s.no)} · ${esc(s.cn || '')} · sisa ${rp(out)}</small>${cicH(s)}<input id="pa" aria-label="Jumlah dibayar" type="number" value="${out}"><select id="pm"><option>Tunai</option><option>Transfer</option><option>QRIS</option></select><button class="pr" id="ok">Simpan</button>`);
  $('#ok', m).onclick = async () => { const a = num($('#pa', m).value); if (a <= 0 || a > out) return toast('Jumlah tidak valid (maks ' + rp(out) + ')'); const pm = $('#pm', m).value; if ((pm == 'QRIS' || pm == 'Transfer') && !(await payShow(pm, a, (s.cn || '') + ' · ' + s.no))) return; emit('pay', { sale: no, amt: a, m: $('#pm', m).value }); m.close(); toast('Pembayaran dicatat'); R(); };
}
function returModal(no) {
  const s = S.sales.find((x) => x.no == no); if (!s) return;
  const m = modal(`<h3>Retur ${esc(s.no)}</h3><small>Isi jumlah yang dikembalikan</small>${s.L.map((i, n) => `<div class="row"><span>${esc(i.n)} <small>(maks ${i.q - (i.rq || 0)})</small></span><input type="number" min="0" max="${i.q - (i.rq || 0)}" id="rq${n}" style="width:80px" value="0"></div>`).join('')}<label><small class="mu">Kondisi / alasan barang</small><select id="rw">${Object.entries(RWHY).map(([k, v]) => `<option value="${k}">${v[0]} ${v[1]} → ${v[3] ? 'stok layak jual' : 'bad stock'}</option>`).join('')}</select></label><select id="rm"><option>Tunai</option><option>Transfer</option></select><small>Metode pengembalian uang (jika sudah dibayar)</small><button class="pr" id="ok">Proses retur</button>`);
  $('#ok', m).onclick = () => { const L = s.L.map((i, n) => ({ id: i.id, q: Math.min(num($('#rq' + n, m).value), i.q - (i.rq || 0)) })).filter((x) => x.q > 0); if (!L.length) return toast('Isi jumlah retur'); const w = $('#rw', m).value; emit('retur', { sale: no, L, m: $('#rm', m).value, why: w, bad: rGood(w) ? undefined : 1, cu: s.cu }); m.close(); toast('Retur dicatat'); R(); };
}
let hQ = '', hD = '';
VW.his = () => {
  const t = hQ.toLowerCase(), L = S.sales.filter((s) => (can('hisAll') || s.u == U.n) && (!hD || dkey(s.t) == hD) && (!t || (s.no + ' ' + (s.cn || '') + ' ' + s.u).toLowerCase().includes(t))).slice(-150).reverse();
  return `<div class="cd"><h3>Riwayat transaksi</h3><div class="fm2"><input placeholder="Cari no / outlet / kasir" value="${esc(hQ)}" onchange="hQ=this.value;R()"><input type="date" value="${hD}" onchange="hD=this.value;R()"></div><div class="ov"><table><tr><th>No<th>Tanggal<th>Outlet<th class="n">Total<th></tr>${L.map((s) => `<tr data-go="${esc(s.no)}"><td>${esc(s.no)}<br><small>${esc(s.u)} · ${esc(s.pay == 'Piutang' ? 'Kredit' : s.pay)}</small><td>${dstr(s.t)}<br><small>${hm(s.t)}</small><td>${esc(s.cn || '-')}<td class="n">${rp(s.tot)}${s.rtot ? `<br><small class="rd">retur ${rp(s.rtot)}</small>` : ''}${sOut(s) > 0 ? `<br><small class="or">sisa ${rp(sOut(s))}</small>` : ''}<td><button class="gh" title="Cetak faktur" onclick="event.stopPropagation();quickPrint(S.sales.find((x)=>x.no=='${esc(s.no)}'),'faktur')">🖨️</button><button class="gh" title="Surat jalan" onclick="event.stopPropagation();quickPrint(S.sales.find((x)=>x.no=='${esc(s.no)}'),'sj')">📦</button> ${MGR(U.r) && !(s.rtot >= s.tot) ? `<button class="gh" onclick="event.stopPropagation();returModal('${esc(s.no)}')">Retur</button>` : ''}</tr>`).join('') || '<tr><td colspan="5" class="mu">Belum ada transaksi</tr>'}</table></div></div>`;
};
document.addEventListener('click', (e) => { const r = e.target.closest('tr[data-go]'); if (r && V == 'his') { const s = S.sales.find((x) => x.no == r.dataset.go); if (s) receipt(s); } });
