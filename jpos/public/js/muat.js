'use strict';
/* ============ MINTA MUAT BARANG (Sales Kanvas) ============
   Satu form untuk tombol di halaman Kanvas dan tautan di kartu RKS Beranda. Draft disimpan di HP. Setelah dikirim, permintaan masuk antrean offline
   biasa (S.eq): nomor catatannya unik, jadi kiriman ulang saat sinyal kembali tidak pernah dobel.
   Status: draft → menunggu (pending_approval) → disetujui (approved, stok pindah gudang → mobil) → sudah dimuat (loaded) · ditolak / dibatalkan */
const MTST = { draft: ['Draft', ''], antre: ['Menunggu sinyal', 'o'], gagal: ['Gagal dikirim', 'r'], tunggu: ['Menunggu persetujuan', 'o'], approved: ['Disetujui, silakan muat', 'g'], loaded: ['Sudah dimuat', 'g'], kembali: ['Diterima gudang', 'g'], ditolak: ['Ditolak', 'r'], batal: ['Dibatalkan', ''] };
const mtKey = () => 'jpos:muat:' + SID + ':' + vanKey(U.n), mtSetK = () => 'jpos:setor:' + SID + ':' + vanKey(U.n) + ':' + dkey(Date.now());
const mtD = (d) => (/^\d{4}-\d\d-\d\d$/.test(d || '') ? new Date(d + 'T12:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }) : ''), mtT = (d) => kvSod(new Date(d + 'T12:00:00').getTime());
const mtRej = (no) => (S.rejq || []).find((x) => x.e.no == no);
const mtSt = (q) => { const r = mtRej(q.no); return r ? 'gagal' : q.st == 'tunggu' ? ((S.eq || []).some((e) => e.no == q.no) ? 'antre' : 'tunggu') : q.st == 'ok' ? (q.op == 'balik' ? 'kembali' : q.ap && !q.ld ? 'approved' : 'loaded') : q.st; };
const mtDraft = () => LS.get(mtKey(), null), mtDel = () => { if (confirm('Hapus draft permintaan muat ini?')) { LS.del(mtKey()); R(); } };
// perkiraan kebutuhan barang untuk outlet yang dijadwalkan pada tanggal T: rata-rata 3 order terakhir tiap barang yang sudah waktunya dibeli lagi
function mtSaran(T) {
  const X = toIdx(), O = rkPlan(toOuts(U.n), T), at = Math.max(T, X.at), N = {}; let no = 0;
  for (const c of O) {
    const H = X.H[c.id] || []; if (!H.length) { no++; continue; } const cyc = toRks(c).cyc || 14;
    for (const id in X.P) { const h = X.P[id][c.id], p = prod(id); if (!h || !h.length || !p || p.x || p.ing) continue; const t = h.map((x) => x.t), l = Math.max(...t), int = h.length > 1 ? Math.max(1, (l - Math.min(...t)) / 864e5 / (h.length - 1)) : cyc; if ((l + int * 864e5 - at) / 864e5 > 3) continue; N[id] = (N[id] || 0) + Math.max(1, Math.round(h.slice(-3).reduce((a, x) => a + x.q, 0) / Math.min(3, h.length))); }
  }
  const L = [], short = []; for (const id in N) { const need = Math.max(0, N[id] - vanQ(U.n, id)), wh = whFree(id); if (!need) continue; if (wh < need) short.push(prod(id).n + (wh > 0 ? ' (butuh ' + need + ', gudang ' + wh + ')' : ' (gudang kosong)')); if (wh > 0) L.push({ id, q: Math.min(need, wh) }); }
  return { L, short, out: O.length, no };
}
// pemeriksaan di HP, kalimat dan kodenya sama dengan pemeriksaan server (worker/kanvas.js)
function mtCek(L, d) {
  if (U.r != 'kanvas' || !can('kanvas')) return 'Akun ini belum punya izin Kanvas. Minta pemilik mengaktifkannya di menu Hak Akses.';
  if (!actProds().some((p) => whFree(p.id) > 0)) return 'Stok gudang kosong. Minta admin menambah stok dulu.';
  if (!L.length) return 'Isi jumlah minimal satu barang.';
  const k = L.filter((i) => whFree(i.id) < i.q).map((i) => prod(i.id).n + ' (sisa ' + whFree(i.id) + ')'); if (k.length) return 'Stok gudang tidak cukup: ' + k.join(', ') + '.';
  const key = (A) => A.map((i) => i.id + ':' + i.q).sort().join(); if (kvPend(U.n).some((q) => q.op == 'muat' && (q.d || '') == d && key(q.L) == key(L))) return 'Permintaan yang sama persis masih menunggu admin. Ubah jumlahnya, atau tunggu keputusan admin.';
  return '';
}
// o: { d: tanggal (ms), rks: isi otomatis, L: isi awal, rep: nomor permintaan yang diganti, note }
function mtForm(o = {}) {
  const t0 = kvSod(Date.now()), dr = o.L ? null : mtDraft(), P = rkBuild(toDay(U.n)), day = (t) => dkey(Math.max(t, t0)), Q = {};
  let d = o.d ? day(o.d) : dr && mtT(dr.d) >= t0 ? dr.d : o.day && mtT(o.day) >= t0 ? o.day : day(P.sel.L.length ? P.sel.t : t0), rep = o.rep || (dr && dr.rep) || '', sent = false, info = '', q = '';
  for (const i of o.L || (dr && dr.L) || []) if (prod(i.id)) Q[i.id] = i.q;
  const m = modal(`<div class="row" style="margin:0"><h3 style="margin:0">${rep ? 'Ubah permintaan muat' : 'Minta muat barang'}</h3><button class="gh" id="mx" aria-label="Tutup">✕</button></div>
<div class="mtv"><span><small>Kendaraan</small><b>Mobil ${esc(U.n)}</b></span><span><small>Dari gudang</small><b>${esc(S.name)}</b></span><label><small>Untuk tanggal</small><input type="date" id="md" min="${dkey(t0)}" value="${d}"></label></div><div id="mw"></div>
<button class="gh a" id="mr" style="width:100%">${ico('redo')} Isi otomatis dari RKS</button><div id="mi"></div>
<input id="mq" type="search" placeholder="Cari produk / kode" aria-label="Cari produk"><div id="ml" class="mtl"></div><input id="mn" placeholder="Catatan untuk admin (opsional)" maxlength="120" value="${esc(o.note || (dr && dr.note) || '')}">
<div id="me" role="alert"></div><div class="mtf"><small id="ms"></small><div class="fm2"><button class="gh" id="mv">Simpan draft</button><button class="pr" id="ok" style="margin:0">Kirim ke admin</button></div></div>`, 'w mtm');
  const list = () => Object.entries(Q).filter(([, n]) => n > 0).map(([id, n]) => ({ id, q: n })), sel = new Set(list().map((i) => i.id)), err = (t) => { $('#me', m).innerHTML = t ? `<div class="mwarn">${ico('warn')}<span>${esc(t)}</span></div>` : ''; if (t) $('#me', m).scrollIntoView({ block: 'nearest' }); };
  const sum = () => { const L = list(); $('#ms', m).innerHTML = L.length ? `<b>${L.length}</b> barang, <b>${L.reduce((a, i) => a + i.q, 0).toLocaleString('id-ID')}</b> unit, nilai jual <b>${rp(L.reduce((a, i) => a + i.q * prod(i.id).pr, 0))}</b>` : 'Belum ada barang dipilih'; };
  const draw = () => {
    const A = actProds().filter((p) => (whFree(p.id) > 0 || Q[p.id]) && (!q || (p.n + ' ' + (p.kd || '') + ' ' + (p.sku || '')).toLowerCase().includes(q))).sort((a, b) => sel.has(b.id) - sel.has(a.id) || a.n.localeCompare(b.n));
    $('#ml', m).innerHTML = A.map((p) => `<div class="row kvrow"><span><b>${esc(p.n)}</b><br><small class="mu">Gudang ${whFree(p.id).toLocaleString('id-ID')}${p.u ? ' ' + esc(p.u) : ''} · di mobil ${vanQ(U.n, p.id)}</small></span><span class="qt"><button data-m="${p.id}" aria-label="Kurangi ${esc(p.n)}">−</button><input data-q="${p.id}" type="number" inputmode="numeric" min="0" max="${whFree(p.id)}" value="${Q[p.id] || 0}" aria-label="Jumlah ${esc(p.n)}"><button data-p="${p.id}" aria-label="Tambah ${esc(p.n)}">＋</button></span></div>`).join('') || `<p class="mu">${q ? 'Barang tidak ditemukan atau stok gudangnya kosong.' : 'Stok gudang kosong. Minta admin menambah stok dulu.'}</p>`; sum();
  };
  const dw = () => { const t = mtT(d), x = P.days.find((y) => y.t == t); $('#mw', m).innerHTML = (t != t0 ? `<div class="mwarn rkwarn">${ico('warn')}<span>Permintaan ini untuk <b>${esc(mtD(d))}</b>, bukan hari ini.</span></div>` : '') + `<small class="mu">${x && x.L.length ? x.L.length + ' outlet di rute hari itu' : 'Tidak ada rute RKS di tanggal ini'}</small>`; $('#mr', m).disabled = !(x && x.L.length); };
  const fill = () => { const r = mtSaran(mtT(d)); if (r.L.length && list().length && !o.rks && !confirm('Ganti isi sekarang dengan perkiraan dari RKS?')) return; if (r.L.length) { for (const k in Q) delete Q[k]; sel.clear(); r.L.forEach((i) => { Q[i.id] = i.q; sel.add(i.id); }); } o.rks = 0;
    info = r.L.length ? `Diisi dari ${r.out} outlet rute ${mtD(d)}, dikurangi stok di mobil. Silakan ubah jumlahnya.` : r.out ? (r.short.length ? 'Barang yang dibutuhkan rute ini habis di gudang.' : 'Belum ada barang yang waktunya dibeli lagi di rute ini, atau stok mobil sudah cukup.') : 'Tidak ada outlet di rute ini.';
    $('#mi', m).innerHTML = `<small class="mu" style="display:block">${esc(info)}${r.no ? ' ' + r.no + ' outlet belum punya riwayat order.' : ''}</small>${r.short.length ? `<small class="or" style="display:block">Kurang di gudang: ${esc(r.short.slice(0, 6).join(', '))}${r.short.length > 6 ? ' dan ' + (r.short.length - 6) + ' lainnya' : ''}</small>` : ''}`; draw(); };
  const keep = () => { const L = list(), note = $('#mn', m).value.trim(); if (L.length) return LS.set(mtKey(), { t: Date.now(), d, L, note, rep }); if (!o.L) LS.del(mtKey()); };
  const set = (id, n) => { const mx = whFree(id); if (n > mx) toast('Stok gudang ' + prod(id).n + ' hanya ' + mx); Q[id] = Math.max(0, Math.min(mx, Math.round(n) || 0)); const i = $('[data-q="' + id + '"]', m); if (i && +i.value != Q[id]) i.value = Q[id]; err(''); sum(); };
  m.addEventListener('click', (e) => { const b = e.target.closest('[data-m],[data-p]'); if (b) { const id = b.dataset.m || b.dataset.p; set(id, (Q[id] || 0) + (b.dataset.p ? 1 : -1)); } });
  m.addEventListener('input', (e) => { const i = e.target.closest('[data-q]'); if (i && i.value !== '') set(i.dataset.q, num(i.value)); }); m.addEventListener('focusin', (e) => { if (e.target.dataset && e.target.dataset.q) e.target.select(); });
  $('#mq', m).oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); }; $('#md', m).onchange = (e) => { if (!e.target.value || mtT(e.target.value) < t0) { e.target.value = d; return toast('Tanggal tidak boleh sebelum hari ini'); } d = e.target.value; $('#mi', m).innerHTML = ''; dw(); };
  $('#mr', m).onclick = fill; $('#mx', m).onclick = () => m.close(); $('#mv', m).onclick = () => { if (!list().length) return err('Isi jumlah minimal satu barang.'); m.close(); toast('Draft disimpan di HP ini'); };
  m.onclose = () => { if (!sent) keep(); if (['kanvas', 'dash'].includes(V)) R(); }; // tertutup tidak sengaja: isinya tetap tersimpan sebagai draft
  $('#ok', m).onclick = async () => {
    const L = list(), old = rep && (S.kvq || []).find((x) => x.no == rep && x.st == 'tunggu' && !mtRej(x.no)), b = $('#ok', m), item = { op: 'muat', L, d, vh: 'van-' + vanKey(U.n), wh: 'gudang-' + SID }, e = mtCek(L, d); if (e) return err(e); if (b.disabled) return; b.disabled = true; b.textContent = 'Memeriksa…'; err('');
    if (S.srv && canNet() && !S.reauth) try { await api('/api/kanvas/muat/cek', { method: 'POST', body: JSON.stringify({ item }), ms: 8000 }); } catch (x) { if ([401, 402, 403, 409, 422].includes(x.status)) { b.disabled = false; b.textContent = 'Kirim ke admin'; return err(x.status == 401 ? 'Sesi berakhir. Ketuk Masuk ulang di atas, draft ini tetap tersimpan.' : x.message); } } // tanpa sinyal: tetap masuk antrean HP
    if (!m.isConnected) return; const note = $('#mn', m).value.trim(); if (old) emit('kvr', { op: 'batal', ref: old.no, why: 'diganti permintaan baru' }); emit('kvr', { ...item, ...(note ? { note } : {}) });
    sent = true; LS.del(mtKey()); m.close(); toast(S.srv && canNet() ? 'Permintaan muat dikirim. Tunggu persetujuan admin.' : 'Belum ada sinyal. Permintaan tersimpan di HP dan terkirim otomatis.', 5000);
  };
  dw(); draw(); if (o.rks && !list().length) fill(); return m;
}
const mtAgain = (no, rep) => { const q = (S.kvq || []).find((x) => x.no == no); if (q) mtForm({ L: q.L.map((i) => ({ id: i.id, q: Math.min(i.q, Math.max(0, whFree(i.id))) })), rep: rep ? no : '', day: q.d, note: q.note }); };
function mtAct(no, a) {
  const q = (S.kvq || []).find((x) => x.no == no); if (!q) return toast('Permintaan tidak ditemukan');
  if (a == 'batal') { if (q.st != 'tunggu') return toast('Permintaan ini sudah diproses admin'); if (!confirm('Batalkan permintaan ini?')) return; emit('kvr', { op: 'batal', ref: no }); toast('Permintaan dibatalkan'); }
  if (a == 'muat') { if (mtSt(q) != 'approved') return toast('Permintaan ini belum disetujui admin'); emit('kvr', { op: 'batal', ld: 1, ref: no }); toast('Barang tercatat sudah naik ke mobil'); }
  R();
}
const MTH = { n: 3, q: 0 };
// dipanggil setelah sinkron: badge Menunggu sinyal berubah begitu server menerima
const mtWait = () => (S.eq || []).filter((e) => e.k == 'kvr').length + (S.rejq || []).length * 1000;
function mtSync() { if (S && U && U.r == 'kanvas' && V == 'kanvas' && !$('.md') && mtWait() != MTH.q) R(); }
function mtHist(u) {
  MTH.q = mtWait();
  const own = U.r == 'kanvas', dr = own ? mtDraft() : null, A = (S.kvq || []).filter((q) => vanKey(q.u) == vanKey(u)).sort((a, b) => b.t - a.t), b = (s) => `<span class="chip ${MTST[s][1]}">${s == 'antre' && canNet() ? 'Mengirim…' : MTST[s][0]}</span>`, L = (x) => x.map((i) => esc((prod(i.id) || { n: '?' }).n) + ' <b>' + i.q + '</b>').join(', ');
  const row1 = (q) => {
    const s = mtSt(q), r = mtRej(q.no), bt = []; const diff = q.La && q.La.map((i) => i.id + i.q).sort().join() != q.L.map((i) => i.id + i.q).sort().join();
    if (own && q.op == 'muat') { if (s == 'tunggu' || s == 'antre') bt.push(`<button class="gh" onclick="mtAgain('${q.no}',1)">Ubah</button>`); if (s == 'approved') bt.push(`<button class="gh a" onclick="mtAct('${q.no}','muat')">Barang sudah dimuat</button>`); if (['ditolak', 'batal', 'gagal'].includes(s)) bt.push(`<button class="gh" onclick="mtAgain('${q.no}')">Kirim ulang</button>`); }
    if (own && (s == 'tunggu' || s == 'antre')) bt.push(`<button class="gh d" onclick="mtAct('${q.no}','batal')">Batalkan</button>`); if (!own && s == 'tunggu' && ['owner', 'admin'].includes(U.r)) bt.push(`<button class="gh pri" onclick="kvApprove('${q.no}')">Proses</button>`);
    return `<div class="mth"><div class="row" style="margin:0"><b>${q.op == 'balik' ? 'Balik barang' : 'Muat barang'}${q.d ? ', ' + esc(mtD(q.d)) : ''}</b>${b(s)}</div><small class="mu">Diajukan ${dstr(q.t)} ${hm(q.t)}${q.note ? '. Catatan: ' + esc(q.note) : ''}</small><small>${L(q.L)}</small>${diff ? `<small class="or">Disetujui: ${L(q.La)}</small>` : ''}${q.oleh && q.st != 'batal' ? `<small class="${q.st == 'ditolak' ? 'rd' : 'mu'}">${q.st == 'ditolak' ? 'Ditolak' : 'Disetujui'} ${esc(q.oleh)} ${hm(q.tt)}${q.why ? ': ' + esc(q.why) : ''}</small>` : ''}${r ? `<small class="rd">${esc(r.why)}</small>` : ''}${bt.length ? `<div class="wrap">${bt.join('')}</div>` : ''}</div>`;
  };
  if (!dr && !A.length) return own ? '<div class="cd" id="mth"><h3>Riwayat minta muat</h3><small class="mu">Belum ada permintaan. Ketuk Minta muat barang untuk mulai.</small></div>' : '';
  return `<div class="cd" id="mth"><h3>Riwayat minta muat</h3>${dr ? `<div class="mth"><div class="row" style="margin:0"><b>Muat barang, ${esc(mtD(dr.d))}</b>${b('draft')}</div><small class="mu">Disimpan ${dstr(dr.t)} ${hm(dr.t)}, belum dikirim</small><small>${L(dr.L)}</small><div class="wrap"><button class="gh a" onclick="mtForm()">Lanjutkan</button><button class="gh d" onclick="mtDel()">Hapus</button></div></div>` : ''}${A.slice(0, MTH.n).map(row1).join('')}${A.length > MTH.n ? `<button class="gh" style="width:100%" onclick="MTH.n+=10;R()">Tampilkan lebih banyak</button>` : ''}</div>`;
}
// alur sehari: muat → check-in → setor
function mtSteps(mini) {
  const t0 = kvSod(Date.now()), n = vanList(U.n).reduce((a, x) => a + x.q, 0), P = kvPend(U.n).filter((q) => q.op == 'muat').length, ap = (S.kvq || []).filter((q) => q.u == U.n && q.op == 'muat' && mtSt(q) == 'approved' && q.tt >= t0 - 864e5).length, D = toDay(U.n), vis = new Set(toVis(t0, Date.now(), U.n).map((v) => v.cid)).size, set = LS.get(mtSetK(), 0);
  const L = [[n > 0 && !ap, 'Muat barang', ap ? 'Disetujui, silakan muat' : P && !n ? 'Menunggu admin' : n ? n.toLocaleString('id-ID') + ' unit di mobil' : 'Mobil kosong', ap || P ? "go('kanvas');setTimeout(()=>{const e=$('#mth');if(e)e.scrollIntoView()},60)" : n ? "go('kanvas')" : 'mtForm()'], [vis > 0 && vis >= D.plan.length, 'Check-in outlet', vis + (D.plan.length ? ' dari ' + D.plan.length + ' outlet' : ' outlet'), "TOF.v=1;TOF.f='today';go('outlet')"], [!!set, 'Setor akhir hari', set ? 'Selesai ' + hm(set) : 'Belum', "go('kanvas');setTimeout(()=>{const e=$('#kvset');if(e)e.scrollIntoView({block:'center'})},60)"]], cur = L.findIndex((x) => !x[0]);
  return `<div class="${mini ? '' : 'cd '}mts" role="group" aria-label="Langkah hari ini">${L.map((x, i) => `<button class="${x[0] ? 'ok' : i == cur ? 'cur' : ''}" onclick="${x[3]}"><i>${x[0] ? '✓' : i + 1}</i><b>${x[1]}</b><small>${x[2]}</small></button>`).join('')}</div>`;
}
function mtRekap(u, R0) {
  const A = Object.entries(R0.P).map(([id, r]) => ({ p: prod(id), r, s: vanQ(u, id) })).filter((x) => x.p).sort((a, b) => a.p.n.localeCompare(b.p.n)), K = ['muat', 'jual', 'retur', 'balik'], T = (k) => A.reduce((a, x) => a + (k == 's' ? x.s : x.r[k] || 0), 0);
  return `<div class="cd"><h3>📦 Rekap barang</h3><div class="ov"><table class="mtt"><thead><tr><th>Produk<th class="n">Muat<th class="n">Jual<th class="n">Retur<th class="n">Balik<th class="n">Sisa</tr></thead><tbody>${A.map(({ p, r, s }) => `<tr><td>${esc(p.n)}${K.map((k) => `<td class="n">${nf(r[k] || 0)}`).join('')}<td class="n"><b>${nf(s)}</b></tr>`).join('') || '<tr><td colspan="6" class="mu">Belum ada pergerakan barang.</td></tr>'}</tbody>${A.length > 1 ? `<tfoot><tr><td>Jumlah${K.map((k) => `<td class="n">${nf(T(k))}`).join('')}<td class="n">${nf(T('s'))}</tr></tfoot>` : ''}</table></div>${KVD && A.length ? '<small class="mu">Sisa adalah stok di mobil saat ini.</small>' : ''}</div>`;
}
function mtSetoran(R0) {
  const M = R0.M, t = M.Tunai || 0, q = M.QRIS || 0, f = M.Transfer || 0;
  return `<div class="cd mtm2"><h3>💰 Rincian setoran</h3><div class="row big"><span>Setor tunai<br><small class="mu">uang fisik yang diserahkan</small></span><b>${rp(t)}</b></div>${row('QRIS', rp(q))}${row('TF (transfer)', rp(f))}<div class="row tot"><span>Total uang diterima</span><b>${rp(t + q + f)}</b></div><div class="row"><span>Tagihan masuk<br><small class="mu">pembayaran piutang, sudah termasuk di atas</small></span><b>${rp(R0.pay)}</b></div><div class="row"><span>Kredit baru<br><small class="mu">belum dibayar outlet</small></span><b>${rp(R0.kred)}</b></div></div>`;
}
