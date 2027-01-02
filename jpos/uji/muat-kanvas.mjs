// Uji izin & alur minta muat Kanvas langsung ke server LOKAL (bukan toko asli).   node jpos/uji/muat-kanvas.mjs [alamat]
const A = process.argv[2] || 'http://localhost:8788'; if (!/localhost|127\.0\.0\.1/.test(A)) { console.error('Hanya untuk server lokal'); process.exit(1); }
let bad = 0, n = 0; const ok = (t, c, x) => { n++; if (!c) bad++; console.log((c ? 'OK     ' : 'GAGAL  ') + t, c ? '' : JSON.stringify(x)); };
const rq = async (p, b, tk, M) => { const r = await fetch(A + p, { method: M || (b ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', ...(tk ? { authorization: 'Bearer ' + tk } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const sid = 'um' + Math.random().toString(36).slice(2, 8), reg = await rq('/api/register', { id: sid, store: 'Uji Muat', owner: 'Budi', pin: '4321', phone: '081200000000', tier: 'high' });
const O = reg.j.token || reg.j.tok; if (!O) { console.error('Registrasi toko uji gagal', reg); process.exit(1); }
for (const [name, role] of [['Kanvas', 'kanvas'], ['Kanvas2', 'kanvas'], ['Kasir', 'kasir'], ['Sari', 'sales'], ['Adi', 'admin']]) { const r = await rq('/api/staff', { name, role, pin: '1234' }, O); if (r.s >= 300) console.log('staff', role, r); }
const T = {}; for (const u of ['Kanvas', 'Kanvas2', 'Kasir', 'Sari', 'Adi']) { const r = await rq('/api/login', { id: sid, name: u, pin: '1234' }); T[u] = r.j.token || r.j.tok; if (!T[u]) console.log('login', u, r); }
let c = 0; const no = (k) => k + '-uji-' + ++c, ev = async (tk, ...L) => (await rq('/api/ev', { items: L.map((x) => ({ t: Date.now(), ...x })) }, tk)).j, cek = (tk, item) => rq('/api/kanvas/muat/cek', { item }, tk), L1 = [{ id: 'a', q: 5 }], d = '2027-01-04';
ok('401 tanpa masuk', (await cek('', { op: 'muat', L: L1 })).s == 401);
let r = await cek(T.Kanvas, { op: 'muat', L: L1, d }); ok('kanvas boleh mengajukan', r.s == 200 && r.j.vehicle_id == 'van-kanvas' && r.j.warehouse_id == 'gudang-' + sid, r);
for (const u of ['Kasir', 'Sari']) { r = await cek(T[u], { op: 'muat', L: L1 }); ok('403 ' + u + ' dengan pesan jelas', r.s == 403 && /izin Kanvas/.test(r.j.e), r); r = await ev(T[u], { no: no('kvr'), k: 'kvr', op: 'muat', L: L1 }); ok('403 ' + u + ' lewat sinkron', r.rej && r.rej[0] && r.rej[0].s == 403, r); }
ok('422 tanpa barang', (await cek(T.Kanvas, { op: 'muat', L: [] })).s == 422); ok('422 jumlah 0', (await cek(T.Kanvas, { op: 'muat', L: [{ id: 'a', q: 0 }] })).s == 422);
r = await cek(T.Kanvas, { op: 'muat', L: L1, vh: 'van-kanvas2' }); ok('422 kendaraan orang lain', r.s == 422 && r.j.c == 'KENDARAAN', r);
const q1 = no('kvr'), e1 = { no: q1, t: Date.now(), k: 'kvr', op: 'muat', L: L1, d, vh: 'van-kanvas', wh: 'gudang-' + sid };
r = await ev(T.Kanvas, e1); ok('permintaan masuk', r.done.includes(q1) && !r.rej.length, r); r = await ev(T.Kanvas, e1); ok('kiriman ulang aman (idempoten)', r.done.includes(q1) && !r.rej.length, r);
r = await cek(T.Kanvas, { op: 'muat', L: L1, d }); ok('409 duplikat', r.s == 409 && r.j.c == 'DUPLIKAT', r);
const hist = async (tk, x = '') => (await rq('/api/kanvas/muat' + x, null, tk)); r = await hist(T.Kanvas); ok('riwayat: 1 baris, pending_approval', r.j.items.length == 1 && r.j.items[0].status == 'pending_approval', r);
ok('Kanvas2 tidak melihat milik Kanvas', (await hist(T.Kanvas2)).j.items.length == 0); ok('403 melihat milik orang lain', (await hist(T.Kanvas2, '?user=Kanvas')).s == 403); ok('403 kasir membaca riwayat', (await hist(T.Kasir)).s == 403); ok('admin melihat semua', (await hist(T.Adi)).j.items.length == 1);
r = await ev(T.Kanvas2, { no: no('kvr'), k: 'kvr', op: 'batal', ref: q1 }); ok('403 membatalkan milik orang lain', r.rej[0] && r.rej[0].s == 403, r);
r = await ev(T.Kanvas, { no: no('kvr'), k: 'kvr', op: 'batal', ref: 'kvr-tidak-ada' }); ok('404 permintaan tidak ada', r.rej[0] && r.rej[0].s == 404, r);
r = await ev(T.Kanvas, { no: no('kvr'), k: 'kvr', op: 'tolak', ref: q1 }); ok('403 kanvas tidak bisa menolak', r.rej[0] && r.rej[0].s == 403, r);
r = await ev(T.Kanvas, { no: no('kvl'), k: 'kvl', to: 'Kanvas', L: L1, ref: q1 }); ok('403 kanvas tidak bisa menyetujui sendiri', r.rej[0] && r.rej[0].s == 403, r);
r = await ev(T.Kanvas, { no: no('kvr'), k: 'kvr', op: 'batal', ld: 1, ref: q1 }); ok('409 dimuat sebelum disetujui', r.rej[0] && r.rej[0].s == 409, r);
r = await ev(T.Adi, { no: no('kvl'), k: 'kvl', to: 'Kanvas', L: [{ id: 'a', q: 4 }], ref: q1, ap: 1 }); ok('admin menyetujui', !r.rej.length, r); r = (await hist(T.Kanvas)).j.items[0]; ok('status approved, jumlah admin terbaca', r.status == 'approved' && r.items[0].q == 4 && r.requested[0].q == 5 && r.by == 'Adi', r);
r = await ev(O, { no: no('kvl'), k: 'kvl', to: 'Kanvas', L: L1, ref: q1, ap: 1 }); ok('409 disetujui dua kali', r.rej[0] && r.rej[0].s == 409, r); r = await ev(T.Kanvas, { no: no('kvr'), k: 'kvr', op: 'batal', ref: q1 }); ok('409 batal setelah disetujui', r.rej[0] && r.rej[0].s == 409, r);
r = await ev(T.Kanvas, { no: no('kvr'), k: 'kvr', op: 'batal', ld: 1, ref: q1 }); ok('kanvas menandai sudah dimuat', !r.rej.length && (await hist(T.Kanvas)).j.items[0].status == 'loaded', r);
const q2 = no('kvr'); await ev(T.Kanvas, { no: q2, k: 'kvr', op: 'muat', L: L1, d }); await ev(T.Adi, { no: no('kvr'), k: 'kvr', op: 'tolak', ref: q2, why: 'stok habis' }); r = (await hist(T.Kanvas)).j.items[0]; ok('ditolak dengan alasan', r.status == 'rejected' && r.reason == 'stok habis', r);
const q3 = no('kvr'), q4 = no('kvr'); r = await ev(T.Kanvas, { no: q3, k: 'kvr', op: 'muat', L: L1, d }, { no: no('kvr'), k: 'kvr', op: 'batal', ref: q3 }, { no: q4, k: 'kvr', op: 'muat', L: L1, d }); ok('antrean offline sekaligus: buat, batal, buat lagi', !r.rej.length && r.done.length == 3, r);
r = await ev(T.Kanvas, { no: no('kvr'), k: 'kvr', op: 'balik', L: L1 }); ok('minta balik barang tetap jalan', !r.rej.length, r);
console.log(`\n${n - bad} dari ${n} lolos`); process.exit(bad ? 1 : 0);
