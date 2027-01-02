'use strict';
/* ============ ANTREAN OFFLINE → ONLINE (v227) ============
   Aturan: catatan hanya keluar dari antrean setelah server menyebut nomornya. Yang ditolak server pindah ke daftar "Ditolak"
   (S.rejq), tidak pernah dibuang diam-diam. Isi: token per pengguna, jurnal anti-hilang, kirim bertahap, dua tab, rekonsiliasi. */

/* ---------- token per pengguna: data yang dibuat Sari selalu dikirim sebagai Sari, walau HP-nya sekarang dipakai Budi ---------- */
const tkName = (t) => { try { return String(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(t).split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))).name || '').toLowerCase(); } catch (e) { return ''; } };
function sesTk(id, tok) { LS.set('jpos:tk:' + id, tok); const n = tkName(tok); if (n) LS.set('jpos:tku:' + id, { ...LS.get('jpos:tku:' + id, {}), [n]: tok }); }
function tkOf(n) { n = String(n || '').toLowerCase(); const t = (LS.get('jpos:tku:' + SID, {}) || {})[n]; if (t) return t; const l = LS.get('jpos:tk:' + SID, ''); return l && (tkName(l) || n) == n ? l : ''; }
function tkDrop(n) { const m = LS.get('jpos:tku:' + SID, {}) || {}; delete m[n]; LS.set('jpos:tku:' + SID, m); if (tkName(LS.get('jpos:tk:' + SID, '')) == n) LS.del('jpos:tk:' + SID); }

/* ---------- jurnal: catatan ditulis ke penyimpanan SAAT ITU JUGA, sebelum data besar toko selesai disimpan (jeda 0,4 detik) ---------- */
let TABX = ''; // akhiran nomor untuk tab kedua, supaya dua tab tidak memakai nomor nota yang sama
const QJK = () => 'jpos:q:' + SID + ':' + TABX;
function qjAdd(e) { const a = LS.get(QJK(), []); a.push(e); if (!LS.set(QJK(), a)) { SY.full = 1; toast('Penyimpanan HP penuh. Jangan tutup aplikasi sebelum antrean terkirim, lalu kosongkan memori HP.', 8000); } }
function qjTake(L) { let n = 0; for (const e of L || []) { if (!e || !e.no) continue; if (S.srv && !S.eq.some((x) => x.no == e.no) && !(S.rejq || []).some((x) => x.e.no == e.no)) { S.eq.push(e); n++; } if (apply(e)) n++; const m = String(e.no).match(/-([^-]+)-(\d+)$/); if (m && m[1] == S.dv) S.seq = Math.max(S.seq, +m[2] + 1); } return n; }
function qjMerge() { // dipanggil saat toko dimuat: ambil catatan yang belum sempat masuk ke data utama (aplikasi mati mendadak / tab lain)
  let n = 0; const K = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('jpos:q:' + SID + ':')) K.push(k); }
  for (const k of K) n += qjTake(LS.get(k, [])); if (K.length && LS.set('jpos:s:' + SID, S)) K.forEach((k) => LS.del(k)); if (n) console.info('jurnal antrean dipulihkan', n); tabLock();
}
const TABH = {};
function tabLock() { TABX = TABH[SID] || ''; const id = SID; if (TABH[id] != null || !navigator.locks) return; TABH[id] = ''; navigator.locks.request('jpos:' + id, { ifAvailable: true }, (l) => { if (l) return new Promise(() => { }); TABH[id] = 't' + Math.random().toString(36).slice(2, 4); if (SID == id) TABX = TABH[id]; }).catch(() => { }); }
addEventListener('storage', (ev) => { // tab lain menyimpan: ambil antreannya, supaya simpanan tab ini tidak menimpanya
  if (!S || !SID || ev.key != 'jpos:s:' + SID || !ev.newValue) return; try { const o = JSON.parse(ev.newValue), L = (o.eq || []).filter((e) => !S.done[e.no]); if (L.length && qjTake(L)) { save(); updBadge(); } } catch (e) { }
});

/* ---------- kirim ---------- */
const QMAX = 100, QB = 350000; let qn = QMAX; // paling banyak 100 catatan / ±350 KB sekali kirim; mengecil sendiri saat sinyal lemah
function rejAdd(e, why) { if (!e || e.k == 'loc') return; S.rejq = (S.rejq || []).filter((x) => x.e.no != e.no); S.rejq.push({ e, why: String(why || 'ditolak').slice(0, 160), t: Date.now() }); }
async function pushQueue() {
  const S0 = S, me = U.n.toLowerCase(), own = (e) => String(e.u || U.n).toLowerCase(), skip = new Set(), wait = new Set(); let bad = 0, solo = 0, nr = 0;
  while (S === S0 && !isExp()) {
    const f = S0.eq.find((e) => !skip.has(e.no)); if (!f) break; const u = own(f), tok = tkOf(u);
    if (!tok) { S0.eq.forEach((e) => { if (own(e) == u) skip.add(e.no); }); wait.add(f.u); continue; }
    const items = []; let sz = 0; for (const e of S0.eq) { if (skip.has(e.no)) continue; if (own(e) != u) { if (items.length) break; continue; } const b = JSON.stringify(e).length; if (items.length && (items.length >= qn || sz + b > QB)) break; items.push(e); sz += b; }
    let r; try { r = await api('/api/ev', { method: 'POST', body: JSON.stringify({ items }), ms: 45000 }, tok); if (!Array.isArray(r.done)) { const er = new Error('Jawaban server tidak lengkap'); er.net = true; throw er; } } catch (e) {
      if (S !== S0) return; if (e.status == 401 && u != me) { tkDrop(u); continue; }
      const heavy = (e.net && navigator.onLine !== false) || e.status >= 500 || e.status == 413;
      if (heavy && items.length > 1 && bad++ < 4) { qn = Math.max(1, Math.floor(items.length / 4)); continue; }
      if (e.status >= 500 && items.length == 1 && solo++ < 2) { skip.add(f.no); continue; } // satu catatan bermasalah tidak menahan yang lain; dicoba lagi pada sinkron berikutnya
      throw e;
    }
    if (S !== S0) return; const dn = new Set(r.done), rj = new Map((r.rej || []).filter((x) => x && x.no).map((x) => [x.no, x.e]));
    for (const e of items) if (rj.has(e.no)) { rejAdd(e, rj.get(e.no)); nr++; }
    const n0 = S0.eq.length; S0.eq = S0.eq.filter((e) => !dn.has(e.no)); stApply(r.st); if (S0.eq.length == n0) break; bad = 0; qn = Math.min(QMAX, qn * 2);
  }
  if (S === S0) { S0.qw = [...wait]; if (nr) toast(nr + ' catatan ditolak server dan disimpan di daftar Ditolak. Ketuk status sinkron di atas untuk melihat.', 7000); }
}

/* ---------- layar antrean ---------- */
const EVN = { to: 'Taking Order', top: 'Status cetak TO', tox: 'Pembatalan TO', nor: 'No Order', rks: 'Jadwal RKS outlet', wil: 'Area & pembagian outlet', sale: 'Transaksi penjualan', saleEdit: 'Perubahan nota', saleDelete: 'Penghapusan nota', cred: 'Pengajuan kredit', pay: 'Pembayaran piutang', retur: 'Retur dari outlet', rtb: 'Retur ke supplier', stk: 'Restok', opn: 'Opname stok', pu: 'Data produk', cu: 'Data outlet', in: 'Absen masuk', out: 'Absen pulang', visit: 'Check-in outlet', vout: 'Check-out outlet', kas: 'Buku kas', exp: 'Biaya', apay: 'Bayar utang supplier', po: 'PO pembelian', rcv: 'Penerimaan barang', dlv: 'Pengantaran', shf: 'Buka / tutup kasir', set: 'Pengaturan', loc: 'Lokasi', sec: 'Catatan keamanan' };
const evSum = (e) => { const n = e.k == 'sale' ? (e.cn || 'umum') + ' · ' + rp(e.tot) : e.k == 'pay' || e.k == 'kas' || e.k == 'exp' ? (e.sale ? e.sale + ' · ' : '') + rp(e.amt) : e.sale || (e.p && e.p.n) || (e.c && e.c.n) || ''; return n ? String(n) : ''; };
function syTap() {
  const q = S.eq || [], X = S.rejq || []; if (!S.srv || (!q.length && !X.length && !(S.konf || []).length && !syJam())) return sync().then(R);
  const n = {}; q.forEach((e) => { const k = EVN[e.k] || 'Data lainnya'; n[k] = (n[k] || 0) + 1; }); const w = (S.qw || []).filter((x) => q.some((e) => String(e.u).toLowerCase() == String(x).toLowerCase()));
  const m = modal(`${q.length ? `<h3>${q.length} data belum terkirim</h3><small class="mu">Tersimpan di HP ini sejak ${tstr(Math.min(...q.map((e) => e.t)))} dan dikirim otomatis begitu ada sinyal. Jangan hapus aplikasi sebelum terkirim.</small>${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => row(k, v)).join('')}${w.length ? `<div class="mwarn b">${ico('warn')}<span>Data milik ${w.map(esc).join(', ')} menunggu ${w.length > 1 ? 'mereka' : 'dia'} masuk lagi di HP ini dengan internet.</span></div>` : ''}${syNextTx() ? `<div class="mwarn">${ico('warn')}<span>${esc(syNextTx())}</span></div>` : ''}${isExp() ? `<div class="mwarn b">${ico('warn')}<span>Masa aktif habis. Data dikirim setelah toko diperpanjang.</span></div>` : ''}<button class="pr" id="syk">Kirim sekarang</button>` : ''}
${X.length ? `<h3>${X.length} catatan ditolak server</h3><small class="mu">Catatan ini hanya ada di HP ini. Perbaiki penyebabnya, lalu kirim ulang.</small>${X.slice(0, 40).map((x) => `<div class="alg"><small>${tstr(x.e.t)} · ${esc(x.e.u || '')} · ${esc(EVN[x.e.k] || x.e.k)}</small><p>${esc(evSum(x.e))}</p><small class="rd">${esc(x.why)}</small></div>`).join('')}<div class="wrap"><button class="gh a" id="rjk">Kirim ulang semua</button><button class="gh" id="rjf">Simpan ke file</button>${U.r == 'owner' ? '<button class="gh d" id="rjd">Buang daftar</button>' : ''}</div>` : ''}${syJam() ? `<div class="mwarn b">${ico('warn')}<span>${esc(syJam())}</span></div>` : ''}${konfH()}${!q.length ? '<button class="gh a" id="syk">Sinkron sekarang</button>' : ''}${(S.konf || []).length ? '<button class="gh" id="syc">Hapus daftar edit ganda</button>' : ''}<button class="gh" id="syx">Tutup</button>`);
  const g = (i, f) => { const b = $('#' + i, m); if (b) b.onclick = f; };
  g('syx', () => m.close()); g('syc', () => { S.konf = []; save(); m.close(); }); g('syk', () => busy($('#syk', m), async () => { await sync(); m.close(); const s = S.eq.length; toast(s ? s + ' data masih menunggu' : '✓ Semua data sudah terkirim'); R(); }));
  g('rjk', () => busy($('#rjk', m), async () => { if (!canNet()) throw new Error('Butuh internet untuk mengirim ulang'); rejRetry(); await sync(); m.close(); toast(S.rejq.length ? S.rejq.length + ' catatan masih ditolak' : '✓ Semua terkirim'); R(); }));
  g('rjf', () => saveFile(FNAME(S.name) + '-ditolak-' + dkey(Date.now()) + '.json', new Blob([JSON.stringify(X.map((x) => ({ ...x, e: { ...x.e, ovr: undefined } })), null, 1)], { type: 'application/json' })));
  g('rjd', () => { if (!confirm('Buang ' + X.length + ' catatan dari daftar?\nServer dan HP lain tidak akan pernah menerimanya. Simpan ke file dulu bila ragu.')) return; S.rejq = []; save(); m.close(); updBadge(); });
}
function rejRetry() { // nomor yang bentrok diganti nomor baru lebih dulu
  for (const x of S.rejq || []) { let e = x.e; if (/bentrok/.test(x.why)) { const o = e.no; e = { ...e, no: String(o).slice(0, 34) + 'b' + Math.random().toString(36).slice(2, 4) }; S.done[e.no] = 1; delete S.done[o]; const s = S.sales.find((y) => y.no == o); if (s) s.no = e.no; S.j.forEach((j) => { if (j.sr == o) j.sr = e.no; }); S.eq.forEach((y) => { if (y.sale == o) y.sale = e.no; }); S.ec = 0; } if (!S.eq.some((y) => y.no == e.no)) S.eq.push(e); }
  S.rejq = []; save();
}

/* ============ REKONSILIASI: bandingkan HP ini dengan server ============
   Untuk nota yang diedit / dihapus dan pengajuan kredit yang ditolak server sebelum v227. Pemeriksaan hanya membaca; perbaikan dikirim setelah dipilih & dikonfirmasi. */
async function rekonScan(step) {
  const V0 = new Map(), ed = {}, del = new Set(), cr = {}, touch = new Set(); let since = 0, wipe = 0, i = 0;
  for (let more = true; more;) {
    const r = await api('/api/ev?since=' + since); if (!Array.isArray(r.items)) throw new Error('Jawaban server tidak lengkap');
    for (const e of r.items) { V0.set(e.no, { k: e.k, tot: e.tot, seq: e.seq, cn: e.cn, t: e.t, u: e.u }); if (e.k == 'saleEdit') ed[e.sale] = e; else if (e.k == 'saleDelete') del.add(e.sale); else if (e.k == 'pay' || e.k == 'retur') touch.add(e.sale); else if (e.k == 'cred' && !e.op) cr[e.cid] = 1; else if (e.k == 'rstAll' || (e.k == 'rstSel' && (e.parts || []).includes('penjualan'))) wipe = e.seq; }
    since = r.cur; more = r.more; if (step) step(++i, V0.size);
  }
  const Q = new Set([...S.eq, ...(S.rejq || []).map((x) => x.e)].map((e) => e.no)), qs = (k, no) => S.eq.some((e) => e.k == k && e.sale == no), out = [], boss = U.r == 'owner', add = (o) => out.push(o);
  for (const s of S.sales) {
    const v = V0.get(s.no);
    if (!v) { if (Q.has(s.no)) continue; const mine = String(s.u).toLowerCase() == U.n.toLowerCase(); add({ ty: 'nota', no: s.no, t: s.t, txt: (s.cn || 'umum') + ' · ' + rp(s.tot) + ' · dibuat ' + s.u, ok: mine, why: mine ? '' : 'Harus dikirim oleh ' + s.u, ev: mine && saleRaw(s) }); continue; }
    if (!s.edited || qs('saleEdit', s.no)) continue; const e = ed[s.no]; if (e && (e.tot == null || e.tot == s.tot)) continue; if (!e && v.tot == s.tot) { add({ ty: 'edit', no: s.no, t: s.editT || s.t, txt: (s.cn || 'umum') + ' · total sama ' + rp(s.tot) + ', isi mungkin berbeda', ...editRaw(s, touch, boss) }); continue; }
    add({ ty: 'edit', no: s.no, t: s.editT || s.t, txt: (s.cn || 'umum') + ' · server ' + rp(e && e.tot != null ? e.tot : v.tot) + ' → HP ini ' + rp(s.tot), ...editRaw(s, touch, boss) });
  }
  const L = new Set(S.sales.map((s) => s.no));
  for (const [no, v] of V0) if (v.k == 'sale' && v.seq > wipe && !L.has(no) && !del.has(no) && S.done[no] && !qs('saleDelete', no)) { const bad = touch.has(no); add({ ty: 'hapus', no, t: v.t, txt: (v.cn || 'umum') + ' · ' + rp(v.tot) + ' · dibuat ' + v.u, ok: boss && !bad, why: !boss ? 'Hanya pemilik' : bad ? 'Sudah ada pembayaran / retur di server, periksa manual' : '', ev: { k: 'saleDelete', sale: no } }); }
  for (const c of S.creq || []) if (c.st == 'pending' && c.by == U.n && !cr[c.cid] && !S.eq.some((e) => e.k == 'cred' && e.cid == c.cid)) { const o = cust(c.cid), dn = o && o.term == 'kredit', can0 = SLSR.includes(U.r); add({ ty: 'kredit', no: c.id, t: c.t, txt: (o ? o.n : c.cid) + ' · usulan ' + rp(c.sugg), ok: !!o && !dn && can0, why: dn ? 'Outlet sudah punya kredit' : can0 ? '' : 'Harus dikirim oleh sales / kanvas', ev: { k: 'cred', cid: c.cid, sugg: c.sugg, note: c.note || '' }, cr: c.id }); }
  const oth = {}; for (const no in S.done) { if (V0.has(no) || Q.has(no)) continue; const k = no.split('-')[0]; if (!EVN[k] || ['loc', 'sale', 'saleEdit', 'saleDelete', 'cred'].includes(k)) continue; (oth[k] = oth[k] || []).push(no); } // jenis lain yang hanya ada di HP ini: dilaporkan, tidak dikirim otomatis
  const J = {}; S.j.forEach((j) => { if (j.sr && !J[j.sr]) J[j.sr] = tstr(j.t) + ' · ' + j.d; });
  return { n: V0.size, items: out.sort((a, b) => b.t - a.t), oth: Object.entries(oth).map(([k, a]) => ({ k, n: a.length, ex: a.map((x) => J[x]).filter(Boolean).slice(-5) })) };
}
function saleRaw(s) { const { pa, rtot, pays, dl, edited, editU, editT, seq, ...e } = s; if (e.ovr) { const { tok, prf, ...o } = e.ovr; e.ovr = o; } return { ...e, k: 'sale', L: s.L.map(({ rq, ...l }) => l) }; }
function editRaw(s, touch, boss) { // bentuk ulang isi edit dari nota di HP ini, lalu hitung ulang: hanya boleh dikirim bila totalnya persis sama
  const items = s.L.map((l) => (l.free ? { id: l.id, q: l.q, free: true } : { id: l.id, q: l.q, pp: l.p, ld: [l.tier, l.ld].filter(Boolean).join('+') })); let why = !boss ? 'Hanya pemilik' : (s.rtot || 0) > 0 || (s.pays && s.pays.length) || touch.has(s.no) ? 'Sudah ada pembayaran / retur, periksa manual' : items.some((i) => !prod(i.id)) ? 'Ada produk yang sudah tidak ada' : '', ev = null;
  if (!why) { const cdRp = Math.max(0, (s.cdRp || 0) - bundleAutoDisc(items).disc), r = calc(items, s.cd || '', cdRp); if (r.tot != s.tot) why = 'Hitungan ulang berbeda (' + rp(r.tot) + '), periksa manual'; else ev = { k: 'saleEdit', sale: s.no, tot: s.tot, items, cd: s.cd || '', cdRp, pay: s.pay, cu: s.cu || '', dpay: s.dpay || 0, dpm: s.dpm || 'Tunai', note: s.note || '' }; }
  return { ok: !why, why, ev };
}
function rekonSend(L) { // masuk antrean TANPA diterapkan lagi di HP ini (sudah berlaku di sini)
  for (const x of L) { let e = x.ev; if (x.ty != 'nota') e = { no: e.k + '-' + S.dv + TABX + '-' + S.seq++, t: Date.now(), u: U.n, r: U.r, rk: 1, ...e }; S.done[e.no] = 1; if (x.cr) { const c = S.creq.find((y) => y.id == x.cr); if (c) c.id = 'cr' + e.no; } S.eq.push(e); alogAdd({ no: e.no, t: Date.now(), u: U.n, r: U.r }, x.ty == 'kredit' ? 'kredit' : 'nota', 'Rekonsiliasi: ' + RKT[x.ty] + ' ' + x.no + ' dikirim ke server · ' + x.txt); }
  save(); flushSave();
}
const RKT = { nota: 'Nota belum ada di server', edit: 'Edit nota belum sampai', hapus: 'Hapus nota belum sampai', kredit: 'Pengajuan kredit belum sampai' };
const rekonCard = () => (S.srv ? `<div class="cd"><div class="row" style="margin:0"><h3 style="margin:0">Cocokkan data dengan server</h3><button class="gh a" onclick="rekonOpen()">Periksa</button></div><small class="mu">Mencari nota, edit, hapus, dan pengajuan kredit yang hanya ada di HP ini. Pemeriksaan tidak mengubah apa pun.</small></div>` : '');
async function rekonOpen() {
  if (!canNet() || !TK()) return toast('Butuh internet dan sesi masuk yang masih berlaku'); const m = modal('<h3>Cocokkan data dengan server</h3><div id="rkb"><p class="mu" id="rkp">Mengirim antrean lalu membaca data server…</p></div><div class="wrap" id="rkw"><button class="gh" id="rkx">Tutup</button></div>', 'w'); $('#rkx', m).onclick = () => m.close();
  let R0; try { await sync(); R0 = await rekonScan((i, n) => { const p = $('#rkp', m); if (p) p.textContent = 'Membaca data server… ' + n.toLocaleString('id-ID') + ' catatan'; }); } catch (e) { $('#rkb', m).innerHTML = `<p class="rd">${esc(e.message)}. Coba lagi saat sinyal bagus.</p>`; return; }
  const A = R0.items, go1 = A.filter((x) => x.ok);
  $('#rkb', m).innerHTML = `${row('Catatan server dibaca', R0.n.toLocaleString('id-ID'))}${row('Berbeda', A.length)}${row('Bisa dikirim dari sini', go1.length)}${A.map((x, i) => `<label class="alg" style="display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:start"><input type="checkbox" data-rk="${i}" ${x.ok ? '' : 'disabled'} style="margin-top:4px"><span><small>${tstr(x.t)} · ${RKT[x.ty]}</small><p>${esc(x.no)} · ${esc(x.txt)}</p>${x.why ? `<small class="rd">${esc(x.why)}</small>` : ''}</span></label>`).join('') || '<p class="gr">Nota, edit, hapus, dan pengajuan kredit di HP ini sudah sama dengan server.</p>'}${R0.oth.length ? `<h3>Catatan lain yang hanya ada di HP ini</h3><small class="mu">Tidak dikirim otomatis. Bisa juga berasal dari masa sebelum toko tersambung ke server.</small>${R0.oth.map((o) => `<div class="alg"><b>${esc(EVN[o.k])}: ${o.n}</b>${o.ex.map((x) => `<small>${esc(x)}</small>`).join('')}</div>`).join('')}` : ''}`;
  $('#rkw', m).insertAdjacentHTML('afterbegin', `${go1.length ? '<button class="pr" id="rks">Kirim yang dicentang</button>' : ''}<button class="gh" id="rkf">Simpan laporan</button>`);
  $('#rkf', m).onclick = () => saveFile(FNAME(S.name) + '-rekonsiliasi-' + dkey(Date.now()) + '.json', new Blob([JSON.stringify({ toko: SID, pengguna: U.n, waktu: tstr(Date.now()), dibaca: R0.n, beda: A.map(({ ev, ...x }) => x), lain: R0.oth }, null, 1)], { type: 'application/json' }));
  const b = $('#rks', m); if (b) b.onclick = () => busy(b, async () => { const L = $$('[data-rk]', m).filter((c) => c.checked).map((c) => A[+c.dataset.rk]); if (!L.length) throw new Error('Centang dulu yang mau dikirim'); if (!confirm('Kirim ' + L.length + ' perbaikan ke server?\nSemua HP toko ini akan ikut berubah.')) return; rekonSend(L); await sync(); m.close(); toast((S.rejq || []).length ? 'Sebagian ditolak, lihat daftar Ditolak' : S.eq.length ? 'Masuk antrean, menunggu sinyal' : '✓ Perbaikan terkirim', 5000); R(); });
}
