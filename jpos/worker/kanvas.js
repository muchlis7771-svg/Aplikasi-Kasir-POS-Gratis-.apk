// Minta muat barang Sales Kanvas: izin, kepemilikan, duplikat, dan urutan status.
// draft (di HP) → pending_approval (kvr muat) → approved (kvl ber-ref) → loaded (kvr batal + ld) · rejected (kvr tolak) · cancelled (kvr batal)
// Semua tetap catatan kejadian di tabel ev (tidak ada tabel / kolom baru). Nomor catatan (no) unik per toko = kunci idempoten.
const DAY = 864e5, ID = /^[\w-]{1,40}$/, NO = /^[\w-]{3,64}$/, lc = (s) => String(s || '').toLowerCase();
const er = (s, c, e) => ({ s, c, e });
export const vanId = (u) => 'van-' + lc(u), whId = (sid) => 'gudang-' + sid;
const key = (L) => (Array.isArray(L) ? L : []).map((i) => i.id + ':' + i.q).sort().join(',');
const find = async (env, sid, no, prev) => { const p = prev.find((x) => x && x.no == no && x.k == 'kvr'); if (p) return p; const r = await env.DB.prepare("SELECT data FROM ev WHERE store_id=? AND no=? AND k='kvr'").bind(sid, no).first(); return r ? JSON.parse(r.data) : null; };
const after = async (env, sid, q, prev, self) => (await env.DB.prepare("SELECT data FROM ev WHERE store_id=? AND k IN ('kvr','kvl','kvb') AND json_extract(data,'$.ref')=? ORDER BY seq").bind(sid, q.no).all()).results.map((r) => JSON.parse(r.data)).concat(prev.filter((x) => x && x.ref == q.no)).filter((x) => x.no != self);
export function stOf(q, A) {
  let s = 'pending_approval', by = '', why = '', t = q.t, L = q.L;
  for (const x of A) { if (x.k == 'kvl' || x.k == 'kvb') { s = x.k == 'kvl' && x.ap ? 'approved' : 'loaded'; by = x.u; t = x.t; L = x.L; } else if (x.op == 'batal' && x.ld) { if (s == 'approved') { s = 'loaded'; t = x.t; } } else if (s == 'pending_approval') { s = x.op == 'tolak' ? 'rejected' : 'cancelled'; by = x.u; why = x.why || ''; t = x.t; } }
  return { status: s, by, why, t, L };
}
// null = boleh. Selain itu { s: status HTTP, c: kode, e: pesan untuk pengguna }. prev = catatan lain di kiriman yang sama yang sudah diterima.
export async function kvCheck(env, sid, name, role, feats, x, prev = []) {
  const boss = role == 'owner' || role == 'admin';
  if (!feats.includes('kanvas')) return er(403, 'PERAN', 'Peran ' + role + ' belum diberi izin Kanvas. Minta pemilik mengaktifkannya di menu Hak Akses');
  if (x.no && await env.DB.prepare('SELECT 1 FROM ev WHERE store_id=? AND no=?').bind(sid, x.no).first()) return null; // kiriman ulang yang sama: aman, tidak dobel
  if (x.k == 'kvl' || x.k == 'kvb') {
    if (!boss) return er(403, 'PERAN', 'muat & balik barang kanvas harus disetujui admin / pemilik');
    if (!x.ref) return null; const q = await find(env, sid, String(x.ref), prev); if (!q) return null; // permintaannya belum sampai dari HP sales: persetujuan tetap diterima
    return (await after(env, sid, q, prev, x.no)).some((y) => y.k == 'kvl' || y.k == 'kvb') ? er(409, 'SUDAH_DIPROSES', 'permintaan ini sudah disetujui admin lain') : null;
  }
  const op = x.op || 'muat';
  if (['tolak', 'batal'].includes(op)) {
    if (!NO.test(String(x.ref || ''))) return er(422, 'REF', 'nomor permintaan tidak disebutkan');
    if (op == 'tolak' && !boss) return er(403, 'PERAN', 'hanya admin / pemilik yang boleh menolak permintaan');
    const q = await find(env, sid, String(x.ref), prev); if (!q) return er(404, 'TIDAK_ADA', 'permintaan ' + x.ref + ' tidak ditemukan');
    if (!boss && lc(q.u) != lc(name)) return er(403, 'BUKAN_MILIK', 'permintaan ini milik ' + q.u + ', bukan milik Anda');
    const s = stOf(q, await after(env, sid, q, prev, x.no)).status, N = { approved: 'sudah disetujui admin', loaded: 'sudah dimuat', rejected: 'sudah ditolak', cancelled: 'sudah dibatalkan', pending_approval: 'belum disetujui admin' };
    if (x.ld ? s != 'approved' : s != 'pending_approval') return er(409, 'STATUS', 'permintaan ini ' + N[s]);
    return null;
  }
  if (op != 'muat' && op != 'balik') return er(422, 'OP', 'jenis permintaan tidak dikenal');
  if (role != 'kanvas') return er(403, 'PERAN', 'permintaan muat hanya dari akun Sales Kanvas. Admin memakai tombol Muat barang');
  if ((x.vh && x.vh != vanId(name)) || (x.wh && x.wh != whId(sid))) return er(422, 'KENDARAAN', 'kendaraan ini tidak terikat ke gudang toko ini. Keluar lalu masuk lagi dengan akun Kanvas Anda');
  if (!Array.isArray(x.L) || !x.L.length || x.L.length > 300) return er(422, 'KOSONG', 'isi minimal satu barang');
  if (x.L.some((i) => !i || !ID.test(i.id) || !Number.isInteger(i.q) || i.q < 1 || i.q > 1e6)) return er(422, 'JUMLAH', 'jumlah barang harus angka bulat lebih dari 0');
  const R = (await env.DB.prepare("SELECT data FROM ev WHERE store_id=? AND t>? AND k='kvr' AND json_extract(data,'$.u')=? COLLATE NOCASE").bind(sid, Date.now() - 3 * DAY, name).all()).results.map((r) => JSON.parse(r.data)).concat(prev.filter((y) => y && y.k == 'kvr'));
  for (const q of R) if (q.L && q.no != x.no && (q.op || 'muat') == op && (q.d || '') == (x.d || '') && key(q.L) == key(x.L) && stOf(q, await after(env, sid, q, prev, x.no)).status == 'pending_approval') return er(409, 'DUPLIKAT', 'permintaan yang sama persis masih menunggu admin');
  return null;
}
export async function kvRoutes(env, p, M, u, b, X) { // X: { sid, name, role, feats, exp, RO, J }
  if (!p.startsWith('/api/kanvas/muat')) return null; const { sid, name, role, feats, J } = X, boss = role == 'owner' || role == 'admin';
  if (p == '/api/kanvas/muat/cek' && M == 'POST') { if (X.exp) return X.RO(); const r = await kvCheck(env, sid, name, role, feats, { k: 'kvr', ...(b.item || {}) }); return r ? J({ e: r.e, c: r.c }, r.s) : J({ ok: 1, user_id: name, vehicle_id: vanId(name), warehouse_id: whId(sid) }); }
  if (p == '/api/kanvas/muat' && M == 'GET') { // riwayat: Kanvas hanya miliknya sendiri, admin / pemilik semua
    if (!feats.includes('kanvas') || (role != 'kanvas' && !boss)) return J({ e: 'Peran ' + role + ' tidak boleh melihat permintaan muat', c: 'PERAN' }, 403);
    const w = u.searchParams.get('user') || ''; if (!boss && w && lc(w) != lc(name)) return J({ e: 'Hanya bisa melihat permintaan milik sendiri', c: 'BUKAN_MILIK' }, 403);
    const E = (await env.DB.prepare("SELECT data FROM ev WHERE store_id=? AND t>? AND k IN ('kvr','kvl','kvb') ORDER BY seq").bind(sid, Date.now() - 60 * DAY).all()).results.map((r) => JSON.parse(r.data)), who = boss ? w : name;
    return J({ items: E.filter((q) => q.k == 'kvr' && q.L && (!who || lc(q.u) == lc(who))).map((q) => { const s = stOf(q, E.filter((x) => x.ref == q.no)); return { no: q.no, op: q.op || 'muat', user_id: q.u, vehicle_id: q.vh || vanId(q.u), warehouse_id: q.wh || whId(sid), date: q.d || null, requested: q.L, items: s.L, note: q.note || '', status: s.status, by: s.by, reason: s.why, t: q.t, updated: s.t }; }).reverse().slice(0, 100) });
  }
  return J({ e: 'Alamat tidak ditemukan' }, 404);
}
// siapa yang diberi tahu lewat notifikasi HP
export async function kvPush(env, sid, x, role, name, pushTo) {
  const n = (x.L || []).reduce((a, i) => a + (i.q || 0), 0);
  if (x.k == 'kvr' && x.L && x.op != 'balik') { const A = (await env.DB.prepare("SELECT name FROM staff WHERE store_id=? AND role IN ('owner','admin')").bind(sid).all()).results.map((r) => r.name); return A.length && pushTo(env, sid, A, 'Minta muat barang', name + ' minta ' + x.L.length + ' barang, ' + n + ' unit', 'kvr-' + x.no); }
  if (!x.ref || (x.k != 'kvl' && x.op != 'tolak')) return; const q = await find(env, sid, String(x.ref), []); if (!q) return;
  return pushTo(env, sid, [q.u], x.k == 'kvl' ? 'Permintaan muat disetujui' : 'Permintaan muat ditolak', x.k == 'kvl' ? n + ' unit siap dimuat ke mobil' : String(x.why || 'Lihat menu Kanvas').slice(0, 120), 'kvr-' + x.ref);
}
