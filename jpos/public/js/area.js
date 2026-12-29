'use strict';
/* ============ AREA OUTLET: kelompok provinsi › kabupaten › kecamatan & pembagian penanggung jawab sekaligus ============
   Kejadian 'wil' (tabel ev yang sudah ada): L:[{id, k, p, b, c, d, s}] = area outlet · L:[{id, sl}] = penanggung jawab massal (Sales / Kanvas).
   Penanggung jawab Sales TO memakai kejadian 'rks' yang sudah ada, supaya hanya ada satu catatan pemilik outlet. */
const arLL = (c) => (c.lat == null ? '' : c.lat + ',' + c.lng), arHold = (c) => toOwner(c) || c.sl || '', arAct = () => S.c.filter((c) => !c.x && !c.tbl);
Ap.wil = (e) => {
  const boss = MGR(e.r);
  for (const x of Array.isArray(e.L) ? e.L : []) {
    const c = cust(x.id); if (!c) continue;
    if ('sl' in x && boss && e.t >= (c.slT || 0)) { c.sl = String(x.sl || ''); c.slT = e.t; }
    if ('k' in x && /^(\d\d(\.\d\d){0,2})?$/.test(x.k) && (boss || c.wsrc != 'manual')) { c.wil = x.k; c.prov = String(x.p || '').slice(0, 60); c.kab = String(x.b || '').slice(0, 60); c.kec = String(x.c || '').slice(0, 60); c.desa = String(x.d || '').slice(0, 60); c.wsrc = x.s == 'gps' || x.s == 'manual' ? x.s : 'alamat'; c.wll = arLL(c); }
  }
  toBump();
};
const arTx = (c) => (c.wil ? [c.kec && 'Kec. ' + c.kec, c.kab, c.kec ? '' : c.prov].filter(Boolean).join(', ') : '');
const arItem = (id, r, s) => ({ id, k: r.wil, p: r.prov, b: r.kab, c: r.kec, d: r.desa || '', s: s || r.src });
const arEmit = (L) => { for (let i = 0; i < L.length; i += 200) emit('wil', { L: L.slice(i, i + 200) }); };
const arNeed = (c) => c.lat != null && c.wsrc != 'manual' && c.wll !== arLL(c);
// titik GPS + tulisan alamat. Garis batas disederhanakan, jadi bila alamat yakin menyebut kecamatan sebelah (≤ ±1 km dari titik), alamat yang dipakai
async function arFind(c) {
  const g = await wilAt(c.lat, c.lng); if (!g || !c.ad) return g; const P = WIL.P[g.wil.slice(0, 2)], t = P && wilText(c.ad, [P]); if (!t || !t.ok || !t.kec || t.wil == g.wil) return g;
  const k = t.wil.slice(3) + '.', y = c.lat * 1e4, x = c.lng * 1e4; return P.V.some((v) => v.k.startsWith(k) && y > v.a - 100 && y < v.c + 100 && x > v.b - 100 && x < v.e + 100 && (wilIn(v.G, y, x) || wilNear(v.G, y, x) < 100)) ? { ...t, src: 'gps' } : g;
}
let arBusy = 0, arFail = 0;
async function arGps(max = 400) { // dipakai otomatis di HP pemilik / admin, dan tombol "Kenali otomatis"
  if (arBusy || !S || !U || isExp()) return 0; const S0 = S, N = arAct().filter(arNeed).slice(0, max); if (!N.length) return 0; arBusy = 1; const L = [];
  try { for (const c of N) { const r = await arFind(c); if (S !== S0) return 0; if (r) L.push(arItem(c.id, r)); else L.push({ id: c.id, k: c.wil || '', p: c.prov, b: c.kab, c: c.kec, d: c.desa, s: 'gps' }); if (L.length % 40 == 0) await new Promise((k) => setTimeout(k, 0)); } arEmit(L); return L.length; } finally { arBusy = 0; }
}
async function arOne(id) { const c = cust(id); if (!c || !arNeed(c)) return; const S0 = S; try { const r = await arFind(c); if (r && S === S0) { arEmit([arItem(id, r)]); } } catch (e) { } } // outlet baru / titiknya diubah; bila offline, HP admin yang melengkapi nanti
setInterval(() => { if (!U || !S || !toBoss() || (S.set.biz || 'retail') != 'retail' || !canNet() || document.hidden || Date.now() - arFail < 6e5 || !arAct().some(arNeed)) return; arGps().then((n) => n && V == 'area' && !$('.md') && R()).catch(() => { arFail = Date.now(); }); }, 15000);
/* ---------- halaman ---------- */
const AR = { sel: new Set(), open: new Set(), q: '', u: '', only: false, f: { rks_freq: '', rks_weeks: [], rks_day: 0 }, sc: null, load: 0 };
const arPK = () => 'jpos:arprov:' + SID;
function arProvs() { const n = {}; arAct().forEach((c) => c.wil && (n[c.wil.slice(0, 2)] = 1)); return [...new Set([...Object.keys(n), ...LS.get(arPK(), [])])]; }
const arUsers = () => { const m = new Map(); (S.srv ? S.staff || [] : S.users.map((u) => ({ name: u.n, role: u.r }))).forEach((u) => SLSR.includes(u.role) && m.set(u.name, u.role)); return [...m].sort((a, b) => a[0].localeCompare(b[0])); };
function arTree() {
  const T = {}, q = lc(AR.q); for (const c of arAct()) {
    if (AR.only && arHold(c)) continue; if (q && !lc([c.n, c.kd, c.ad, c.kec, c.kab, c.prov, c.desa, arHold(c)].join(' ')).includes(q)) continue;
    const [p, b, k] = c.wil ? c.wil.split('.') : ['x'], P = (T[p] = T[p] || { n: c.wil ? c.prov : 'Belum ada area', L: [], K: {} }); P.L.push(c); if (!c.wil) continue;
    const B = (P.K[b || '-'] = P.K[b || '-'] || { n: c.kab || 'Kabupaten belum diketahui', L: [], K: {} }); B.L.push(c); const C = (B.K[k || '-'] = B.K[k || '-'] || { n: c.kec ? 'Kec. ' + c.kec : 'Kecamatan belum diketahui', L: [] }); C.L.push(c);
  } return T;
}
const arWho = (L) => { const n = {}; L.forEach((c) => { const h = arHold(c) || ''; n[h] = (n[h] || 0) + 1; }); return Object.entries(n).sort((a, b) => (a[0] == '') - (b[0] == '') || b[1] - a[1]).slice(0, 3).map(([h, v]) => (h ? esc(h) + ' ' + v : '<span class="or">belum ada ' + v + '</span>')).join(', '); };
let ARN = {};
function arNode(key, N, lv, body) { ARN[key] = N.L; const s = N.L.filter((c) => AR.sel.has(c.id)).length, op = AR.open.has(key) || (AR.q && lv < 2); return `<div class="arn l${lv}"><div class="arh"><input type="checkbox" aria-label="Pilih ${esc(N.n)}" ${s && s == N.L.length ? 'checked' : ''} data-half="${s && s < N.L.length ? 1 : ''}" onchange="arSel('${key}',this.checked)"><button onclick="arTog('${key}')" aria-expanded="${op}"><span><b>${esc(N.n)}</b><small>${arWho(N.L)}</small></span><em>${s ? s + ' / ' : ''}${N.L.length}</em><u>${op ? '−' : '+'}</u></button></div>${op ? `<div class="arb">${body()}</div>` : ''}</div>`; }
const arLeaf = (L) => L.slice().sort((a, b) => a.n.localeCompare(b.n)).slice(0, 200).map((c) => `<label class="rkr"><input type="checkbox" ${AR.sel.has(c.id) ? 'checked' : ''} onchange="arSel1('${c.id}',this.checked)"><span><b>${esc(c.n)}</b><small class="mu">${esc(c.ad || 'tanpa alamat')}${c.lat == null ? ' · tanpa GPS' : ''}</small></span><small class="${arHold(c) ? '' : 'or'}">${esc(arHold(c) || 'belum ada')}</small></label>`).join('') + (L.length > 200 ? `<small class="mu">${L.length - 200} outlet lagi tidak ditampilkan, tetap ikut bila kelompoknya dicentang.</small>` : '');
function arSel(k, on) { (ARN[k] || []).forEach((c) => (on ? AR.sel.add(c.id) : AR.sel.delete(c.id))); R(); }
function arSel1(id, on) { on ? AR.sel.add(id) : AR.sel.delete(id); R(); }
function arTog(k) { AR.open.has(k) ? AR.open.delete(k) : AR.open.add(k); R(); }
VW.area = () => {
  ARN = {}; const A = arAct(), has = A.filter((c) => c.wil).length, nh = A.filter((c) => !arHold(c)).length, T = arTree(), US = arUsers(), role = (US.find((u) => u[0] == AR.u) || [])[1], n = AR.sel.size, und = LS.get('jpos:arundo:' + SID, null), wait = A.filter((c) => !c.wil && c.ad).length;
  const keys = Object.keys(T).sort((a, b) => (a == 'x') - (b == 'x') || T[b].L.length - T[a].L.length), by = (o) => Object.entries(o).sort((a, b) => b[1].L.length - a[1].L.length);
  return `<div class="kpx">${kpi([['Sudah punya area', has + ' / ' + A.length], ['Tanpa penanggung jawab', nh, 'ketuk untuk menyaring', "AR.only=!AR.only;AR.sel.clear();R()", AR.only]])}</div>
${has < A.length ? `<div class="cd"><b>${A.length - has} outlet belum punya area</b><br><small class="mu">Yang punya titik GPS diisi otomatis. Yang lain dikenali dari tulisan alamatnya, lalu Anda periksa sebelum disimpan.</small><button class="gh a" style="width:100%;margin-top:10px" ${AR.load ? 'disabled' : ''} onclick="arScan()">${AR.load ? 'Membaca alamat…' : 'Kenali dari alamat' + (wait ? ' (' + wait + ')' : '')}</button></div>` : ''}
<div class="cd arf"><h3>${n ? 'Tugaskan ' + n + ' outlet' : 'Centang area di bawah, lalu tugaskan sekaligus'}</h3><label><small class="mu">Penanggung jawab</small><select id="aru" onchange="AR.u=this.value;R()"><option value="">Pilih orang</option>${US.map(([u, r]) => `<option value="${esc(u)}" ${AR.u == u ? 'selected' : ''}>${esc(u)} · ${esc({ sales: 'Sales', sales_to: 'Sales TO', kanvas: 'Kanvas' }[r])}</option>`).join('')}<option value="-" ${AR.u == '-' ? 'selected' : ''}>Lepas penanggung jawab</option></select></label>${role == 'sales_to' ? `<label><small class="mu">Jadwal kunjungan</small><select onchange="AR.man=+this.value;if(!AR.man)AR.f={};R()"><option value="0" ${AR.man ? '' : 'selected'}>Otomatis, dihitung dari analisa outlet</option><option value="1" ${AR.man ? 'selected' : ''}>Atur sendiri, sama untuk semua yang dicentang</option></select></label>${AR.man ? rkForm(null, AR.f, 'AR') + (n > fqCfg(S.frc).perDay && AR.f.rks_day ? `<small class="or">${n} outlet akan jatuh di hari ${RKSD[AR.f.rks_day]} yang sama. Target sehari ${fqCfg(S.frc).perDay} kunjungan. Pilih Otomatis supaya terbagi rata.</small>` : '') : `<small class="mu">F1–F4, minggu, dan hari dibagi rata sesuai kapasitas. Bisa diubah per outlet nanti.</small>`}` : ''}<button class="pr" ${n && AR.u ? '' : 'disabled'} onclick="arSave()">${AR.u == '-' ? 'Lepas dari ' + n + ' outlet' : 'Tugaskan ' + n + ' outlet' + (AR.u ? ' ke ' + esc(AR.u) : '')}</button>${n ? `<div class="fm2"><button class="gh" onclick="AR.sel.clear();R()">Hapus pilihan</button><button class="gh" onclick="arMove()">Ubah area</button></div>` : ''}${und && und.L.length && Date.now() - und.t < 864e5 ? `<button class="gh" style="width:100%" onclick="arUndo()">Batalkan pembagian terakhir (${und.L.length} outlet)</button>` : ''}${US.length ? '' : '<small class="or">Belum ada pengguna Sales, Sales TO, atau Kanvas. Tambahkan di menu Pengguna.</small>'}</div>
<div class="cd"><input id="arq" placeholder="Cari area, outlet, atau nama sales" value="${esc(AR.q)}" oninput="AR.q=this.value;clearTimeout(window.arT);window.arT=setTimeout(()=>{R();const i=$('#arq');if(i){i.focus();i.setSelectionRange(99,99)}},300)">${AR.only ? '<div class="otags"><button onclick="AR.only=false;R()">Tanpa penanggung jawab <span aria-hidden="true">✕</span></button></div>' : ''}
${keys.map((p) => (p == 'x' ? arNode('x', T.x, 0, () => arLeaf(T.x.L)) : arNode(p, T[p], 0, () => by(T[p].K).map(([b, B]) => arNode(p + '.' + b, B, 1, () => by(B.K).map(([k, C]) => arNode(p + '.' + b + '.' + k, C, 2, () => arLeaf(C.L))).join(''))).join('')))).join('') || '<p class="mu">Tidak ada outlet yang cocok.</p>'}</div><small class="mu">Batas wilayah: Kepmendagri 2025 (wilayah_boundaries, lisensi MIT). Titik di dekat perbatasan bisa meleset ke kecamatan sebelah, perbaiki lewat Ubah area.</small>${n ? `<div class="arbar"><b>${n} outlet dipilih</b><button class="gh a" onclick="$('.arf').scrollIntoView({behavior:'smooth',block:'start'})">Tugaskan</button></div>` : ''}`;
};
VW.area.after = () => {
  $$('[data-half="1"]').forEach((x) => (x.indeterminate = true)); const b = $('.arf [data-rk]'); if (b) b.addEventListener('change', () => { const v = rkRead(b); AR.f = { rks_freq: v.f, rks_weeks: v.w, rks_day: +v.d || 0 }; if (v.d) R(); });
  if (!AR.init) { AR.init = 1; const k = Object.keys(arTree()).filter((x) => x != 'x'); if (k.length == 1) { AR.open.add(k[0]); R(); } if (S.srv && canNet()) api('/api/staff').then((r) => { S.staff = r.staff; save(); TOX = null; if (V == 'area' && !$('.md')) R(); }).catch(() => { }); if (canNet()) arGps().then((x) => x && V == 'area' && !$('.md') && R()).catch(() => { }); }
};
function arSave() {
  const u = AR.u, off = u == '-', role = off ? '' : (arUsers().find((x) => x[0] == u) || [])[1]; if (!off && !role) return toast('Pilih penanggung jawab dulu'); const C = [...AR.sel].map(cust).filter((c) => c && !c.x); if (!C.length) return;
  const mv = C.filter((c) => { const h = role == 'sales_to' ? toOwner(c) : off ? '' : c.sl; return h && lc(h) != lc(u); }), f = AR.man ? AR.f : {}, rks = role == 'sales_to' && f.rks_freq && f.rks_day; if (role == 'sales_to' && !!f.rks_freq != !!f.rks_day) return toast('Lengkapi frekuensi dan hari RKS, atau kosongkan keduanya', 4000);
  const from = [...new Set(mv.map((c) => (role == 'sales_to' ? toOwner(c) : c.sl)))]; if ((off || mv.length) && !confirm(off ? 'Lepas penanggung jawab dari ' + C.length + ' outlet?' : mv.length + ' outlet akan pindah dari ' + from.slice(0, 4).join(', ') + ' ke ' + u + '. Lanjutkan?')) return;
  LS.set('jpos:arundo:' + SID, { t: Date.now(), L: C.map((c) => ({ id: c.id, sl: c.sl || '', to: c.sales_to_id ?? null, f: c.rks_freq || '', w: c.rks_weeks || [], d: c.rks_day || '', lk: c.frq_lock || 0 })) });
  const chunk = (k, L) => { for (let i = 0; i < L.length; i += 200) emit(k, { L: L.slice(i, i + 200) }); };
  if (role == 'sales_to' || off) chunk('rks', C.map((c) => ({ id: c.id, to: off ? '' : u, ...(rks ? { f: f.rks_freq, w: f.rks_weeks, d: f.rks_day, lk: 1 } : {}) })));
  if (role != 'sales_to') chunk('wil', C.map((c) => ({ id: c.id, sl: off ? '' : u })));
  AR.sel.clear(); TOX = null; if (typeof JW != 'undefined') JW.wk = null; R(); toast(off ? 'Penanggung jawab dilepas dari ' + C.length + ' outlet' : C.length + ' outlet menjadi tanggung jawab ' + u, 4000);
  if (role == 'sales_to' && !rks && toBoss() && fqCfg(S.frc).jks != 'manual') fqSend(fqCfg(S.frc).jks == 'static' ? 'missing' : 'all').then((n) => { R(); toast('Jadwal ' + n + ' outlet dibuat otomatis. Lihat di Antrean TO › Mesin F.', 5000); }).catch((e) => toast('Outlet sudah ditugaskan. Jadwal belum dibuat: ' + e.message, 6000));
}
function arUndo() {
  const k = 'jpos:arundo:' + SID, x = LS.get(k, null); if (!x || !confirm('Kembalikan ' + x.L.length + ' outlet ke penanggung jawab sebelumnya?')) return;
  for (let i = 0; i < x.L.length; i += 200) { const L = x.L.slice(i, i + 200); emit('rks', { L: L.map((o) => ({ id: o.id, to: o.to == null ? null : o.to, f: o.f, w: o.w, d: o.d, lk: o.lk || 0 })) }); emit('wil', { L: L.map((o) => ({ id: o.id, sl: o.sl })) }); }
  LS.del(k); TOX = null; R(); toast('Pembagian terakhir dibatalkan');
}
/* ---------- kenali dari alamat ---------- */
async function arScan() {
  if (AR.load) return; AR.load = 1; R(); try { await arGps(3000); const I = await wilIx(), pv = arProvs(); if (!pv.length) { AR.load = 0; R(); return arAddProv(I); } const P = []; for (const k of pv) P.push(await wilProv(k)); const Y = [], M = [], N = []; let i = 0; for (const c of arAct()) { if (c.wil) continue; const r = c.ad ? wilText(c.ad, P) : null; (r ? (r.ok ? Y : M) : N).push([c, r]); if (++i % 200 == 0) await new Promise((k) => setTimeout(k, 0)); } AR.sc = { Y, M, N, P }; arScanUi(I); } catch (e) { toast(e.message || 'Gagal membaca wilayah', 5000); } finally { AR.load = 0; if (V == 'area') R(); }
}
function arAddProv(I) { const cur = arProvs(), m = modal(`<h3>Provinsi wilayah jualan</h3><small class="mu">Nama desa sering sama di banyak provinsi, jadi alamat hanya dicocokkan di provinsi yang Anda pilih.</small><div class="arpv">${Object.entries(I).sort((a, b) => a[1][0].localeCompare(b[1][0])).map(([k, x]) => `<label><input type="checkbox" value="${k}" ${cur.includes(k) ? 'checked' : ''}> ${esc(x[0])}</label>`).join('')}</div><button class="pr" id="ok">Simpan & kenali alamat</button>`); $('#ok', m).onclick = () => { const L = $$('.arpv input:checked', m).map((x) => x.value); if (!L.length) return toast('Pilih minimal satu provinsi'); LS.set(arPK(), L); m.close(); arScan(); }; }
function arScanUi(I) {
  const { Y, M, N, P } = AR.sc, g = {}; Y.forEach(([c, r]) => { const k = r.kab || r.prov; g[k] = (g[k] || 0) + 1; }); const nm = (P1, k) => { const p = P.find((x) => x.k == k.slice(0, 2)), s = k.slice(3); return p ? (p.c[s] ? 'Kec. ' + p.c[s] + ', ' + p.b[s.slice(0, 2)] : p.b[s] || p.n) : k; };
  const m = modal(`<h3>Hasil pengenalan alamat</h3><small class="mu">Dicocokkan di ${P.map((p) => esc(p.n)).join(', ')}. <button class="lnk" id="pv">Tambah provinsi</button></small>${row('Dikenali yakin', '<b class="gr">' + Y.length + '</b>')}${Object.entries(g).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="row"><small class="mu">${esc(k)}</small><small>${v}</small></div>`).join('')}${row('Perlu dipilih', M.length)}${row('Belum dikenali', N.length)}${Y.length ? `<details class="legd"><summary>Lihat contoh yang yakin</summary>${Y.slice(0, 30).map(([c, r]) => `<div class="alg"><p><b>${esc(c.n)}</b></p><small>${esc(c.ad)} → ${esc([r.kec && 'Kec. ' + r.kec, r.kab].filter(Boolean).join(', '))}</small></div>`).join('')}</details><button class="pr" id="ok">Simpan ${Y.length} yang yakin</button>` : ''}${M.length ? `<h3>Perlu dipilih</h3><small class="mu">Nama ini ada di beberapa kecamatan.</small>${M.slice(0, 60).map(([c, r], i) => `<div class="arq"><b>${esc(c.n)}</b><small class="mu">${esc(c.ad)}</small><select data-i="${i}"><option value="">Lewati</option>${[...new Set([...(r.alt || []), r.wil])].slice(0, 12).map((k) => `<option value="${k}">${esc(nm(P, k))}</option>`).join('')}</select></div>`).join('')}${M.length > 60 ? `<small class="mu">${M.length - 60} lagi muncul setelah yang ini disimpan.</small>` : ''}<button class="gh a" id="ok2" style="width:100%">Simpan pilihan</button>` : ''}${N.length ? `<small class="mu">${N.length} outlet belum dikenali: alamat kosong, terlalu singkat, atau di provinsi lain. Kelompoknya ada di "Belum ada area", bisa dicentang lalu Ubah area.</small>` : ''}<button class="gh" id="x">Tutup</button>`, 'w');
  $('#x', m).onclick = () => m.close(); $('#pv', m).onclick = () => { m.close(); arAddProv(I); }; const mk = (k) => { const p = P.find((x) => x.k == k.slice(0, 2)); return wilOut(p, k.slice(3), 'alamat'); };
  if ($('#ok', m)) $('#ok', m).onclick = () => { arEmit(Y.map(([c, r]) => arItem(c.id, r))); toast('Area ' + Y.length + ' outlet disimpan'); m.close(); R(); if (M.length) arScan(); };
  if ($('#ok2', m)) $('#ok2', m).onclick = () => { const L = $$('[data-i]', m).filter((s) => s.value).map((s) => arItem(M[+s.dataset.i][0].id, mk(s.value), 'manual')); if (!L.length) return toast('Belum ada yang dipilih'); arEmit(L); toast('Area ' + L.length + ' outlet disimpan'); m.close(); R(); };
}
/* ---------- pilih area manual (satu outlet atau banyak) ---------- */
async function arPick(cur) {
  let I; try { I = await wilIx(); } catch (e) { toast(e.message, 4000); return null; }
  return new Promise((res) => {
    const m = modal(`<h3>Pilih area</h3><div class="fm"><label><small class="mu">Provinsi</small><select id="p"></select></label><label><small class="mu">Kabupaten / kota</small><select id="b"></select></label><label><small class="mu">Kecamatan</small><select id="k"></select></label></div><button class="pr" id="ok">Simpan area</button><button class="gh" id="x">Batal</button>`); let done = 0, P = null; const end = (v) => { if (done) return; done = 1; m.close(); res(v); }; m.onclose = () => end(null); $('#x', m).onclick = () => end(null);
    const op = (L, v, z) => `<option value="">${z}</option>` + L.sort((a, b) => a[1].localeCompare(b[1])).map(([k, n]) => `<option value="${k}" ${k == v ? 'selected' : ''}>${esc(n)}</option>`).join(''), c = (cur || arProvs()[0] || '').split('.'), dk = (v) => { const b = $('#b', m).value; $('#k', m).innerHTML = op(P && b ? Object.entries(P.c).filter(([k]) => k.startsWith(b + '.')) : [], v, 'Pilih kecamatan'); }, db = (b, k) => { $('#b', m).innerHTML = op(P ? Object.entries(P.b) : [], b, 'Pilih kabupaten / kota'); dk(k); };
    $('#p', m).innerHTML = op(Object.entries(I).map(([k, x]) => [k, x[0]]), c[0], 'Pilih provinsi'); const dp = async (b, k) => { const v = $('#p', m).value; P = null; db(); if (v) { try { P = await wilProv(v); } catch (e) { return toast(e.message, 4000); } db(b, k); } }; $('#p', m).onchange = () => dp(); $('#b', m).onchange = () => dk(); dp(c[1], c[1] && c[2] ? c[1] + '.' + c[2] : '');
    $('#ok', m).onclick = () => { const k = $('#k', m).value || $('#b', m).value; if (!P || !k) return toast('Pilih minimal kabupaten / kota'); end(wilOut(P, k, 'manual')); };
  });
}
async function arMove() { const L = [...AR.sel], c0 = cust(L[0]), r = await arPick(c0 && c0.wil); if (!r) return; arEmit(L.map((id) => arItem(id, r, 'manual'))); AR.sel.clear(); R(); toast(L.length + ' outlet dipindah ke ' + [r.kec && 'Kec. ' + r.kec, r.kab].filter(Boolean).join(', '), 4000); }
/* ---------- saringan area di daftar outlet ---------- */
let oArea = '';
const arHit = (c) => !oArea || (c.wil + '.').startsWith(oArea + '.');
function arFilH(L) { const T = {}; L.forEach((c) => { if (!c.wil) return; const [p, b, k] = c.wil.split('.'), y = p + '.' + (b || ''), B = (T[y] = T[y] || { n: c.kab || c.prov, v: 0, K: {} }); B.v++; if (k) { const x = (B.K[c.wil] = B.K[c.wil] || [c.kec, 0]); x[1]++; } }); const E = Object.entries(T).sort((a, b) => b[1].v - a[1].v); return E.length ? `<select class="arfl" aria-label="Saring area" onchange="oArea=this.value;R()"><option value="">Semua area</option>${E.map(([k, B]) => `<optgroup label="${esc(B.n)}"><option value="${k.replace(/\.$/, '')}" ${oArea == k ? 'selected' : ''}>Semua ${esc(B.n)} (${B.v})</option>${Object.entries(B.K).sort((a, b) => a[1][0].localeCompare(b[1][0])).map(([c, x]) => `<option value="${c}" ${oArea == c ? 'selected' : ''}>Kec. ${esc(x[0])} (${x[1]})</option>`).join('')}</optgroup>`).join('')}</select>` : ''; }
