// Uji izin harga di bawah modal langsung ke server LOKAL (bukan toko asli).   node jpos/uji/jaga-harga.mjs [alamat]
const A = process.argv[2] || 'http://localhost:8788'; if (!/localhost|127\.0\.0\.1/.test(A)) { console.error('Hanya untuk server lokal'); process.exit(1); }
let bad = 0, n = 0; const ok = (t, c, x) => { n++; if (!c) bad++; console.log((c ? 'OK     ' : 'GAGAL  ') + t, c ? '' : JSON.stringify(x)); };
const rq = async (p, b, tk) => { const r = await fetch(A + p, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tk ? { authorization: 'Bearer ' + tk } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const sid = 'uh' + Math.random().toString(36).slice(2, 8), reg = await rq('/api/register', { id: sid, store: 'Uji Harga', owner: 'Budi', pin: '4321', phone: '081200000000', tier: 'high' }), O = reg.j.token || reg.j.tok;
await rq('/api/staff', { name: 'Adi', role: 'admin', pin: '1234' }, O); const l = await rq('/api/login', { id: sid, name: 'Adi', pin: '1234' }), T = l.j.token || l.j.tok;
const last = async (no) => (await rq('/api/ev?since=0', null, T)).j.items.find((e) => e.no == no), pu = (no, pr, ovr) => rq('/api/ev', { items: [{ no, k: 'pu', t: Date.now(), cu: 'p1', tot: pr, p: { id: 'p1', n: 'A', pr, co: 1000 }, ...(ovr ? { ovr } : {}) }] }, T);
let r = await rq('/api/ovr/auth', { pin: '0000', no: 'pu-x-1', amt: 900 }, T); ok('PIN salah ditolak', r.s == 400, r);
r = await rq('/api/ovr/auth', { pin: '4321', no: 'pu-x-1', amt: 900 }, T); ok('PIN benar memberi token', r.s == 200 && r.j.by == 'Budi' && r.j.tok, r); const tok = r.j.tok;
await pu('pu-x-1', 900, { by: 'Budi', tok, note: 'cuci gudang' }); let e = await last('pu-x-1'); ok('izin sah, token tidak ikut tersimpan', e.ovr.ok == 1 && e.ovr.by == 'Budi' && !e.ovr.tok, e);
await pu('pu-x-2', 900, { by: 'Budi', tok }); e = await last('pu-x-2'); ok('token dipakai ulang untuk perubahan lain: tidak sah', e.ovr.bad == 1 && !e.ovr.ok, e);
await pu('pu-x-3', 900, { by: 'Budi', ok: 1 }); e = await last('pu-x-3'); ok('izin palsu tanpa token: tidak sah', e.ovr.bad == 1 && !e.ovr.ok, e);
await pu('pu-x-1', 500, { by: 'Budi', tok }); e = await last('pu-x-1'); ok('kiriman ulang nomor sama tidak menimpa', e.p.pr == 900, e);
console.log(`\n${n - bad} dari ${n} lolos`); process.exit(bad ? 1 : 0);
