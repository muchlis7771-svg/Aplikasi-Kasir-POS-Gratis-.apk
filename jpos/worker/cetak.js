// Antrean cetak (Print Queue / Relay): HP mana pun mengirim struk ke sini, lalu dicetak oleh "stasiun" di toko:
//   - bridge  : program kecil di PC kasir (public/bridge/jpos-bridge.mjs), masuk memakai kunci perangkat
//   - station : tab J-POS yang tersambung ke printer USB / Bluetooth / serial, masuk memakai sesi pengguna biasa
// Status hanya tiga: queued → printed | failed. "Sedang dikerjakan" = queued + lease terisi.
// Aturan anti cetak dobel: kiriman ulang dengan id sama diabaikan; job yang sudah diambil tetapi tidak ada kabar TIDAK dicetak ulang otomatis,
// melainkan failed dengan alasan "cek kertas", karena mungkin sudah tercetak.
import { sendOut } from './lapor.js';
import { pushTo } from './push.js';
export const PRSCHEMA = [
  `CREATE TABLE IF NOT EXISTS print_jobs(store_id TEXT NOT NULL,id TEXT NOT NULL,title TEXT NOT NULL,sale TEXT NOT NULL DEFAULT '',kind TEXT NOT NULL DEFAULT 'receipt' CHECK(kind IN ('receipt','raw')),paper INTEGER NOT NULL DEFAULT 58,copies INTEGER NOT NULL DEFAULT 1,body TEXT NOT NULL,dev TEXT,status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','printed','failed')),maker TEXT NOT NULL,created INTEGER NOT NULL,lease INTEGER,claim TEXT,printer TEXT,tries INTEGER NOT NULL DEFAULT 0,done INTEGER,err TEXT,alerted INTEGER,PRIMARY KEY(store_id,id))`,
  'CREATE INDEX IF NOT EXISTS prj_q ON print_jobs(store_id,status,created)', 'CREATE INDEX IF NOT EXISTS prj_t ON print_jobs(status,created)',
  "CREATE TABLE IF NOT EXISTS print_devices(store_id TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('bridge','station')),key_hash TEXT UNIQUE,info TEXT NOT NULL DEFAULT '',seen INTEGER NOT NULL DEFAULT 0,maker TEXT,created INTEGER NOT NULL,PRIMARY KEY(store_id,id))",
  'CREATE TABLE IF NOT EXISTS receipt_links(tok TEXT PRIMARY KEY,store_id TEXT NOT NULL,title TEXT NOT NULL,paper INTEGER NOT NULL,body TEXT NOT NULL,created INTEGER NOT NULL,exp INTEGER NOT NULL)', 'CREATE INDEX IF NOT EXISTS rcl_exp ON receipt_links(exp)',
];
const LEASE = 9e4, STALE = 12 * 36e5, LIVE = 7e4, KEEP = 14 * 864e5, LINK = 30 * 864e5, LOST = 'Tidak ada kabar dari stasiun cetak. Cek kertasnya dulu sebelum mencetak ulang', OLD = 'Kedaluwarsa, tidak ada stasiun cetak yang aktif selama 12 jam';
const cut = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n), rnd = (n) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join('');
const paperOf = (v) => (+v == 80 ? 80 : 58), IDR = /^[A-Za-z0-9_-]{6,60}$/;
// baris struk {t,b,c,big} dibersihkan di sini, jadi isi yang disimpan tidak pernah membawa perintah printer atau HTML titipan
export function cleanLines(L) { if (!Array.isArray(L) || !L.length || L.length > 400) return null; return L.map((l) => ({ t: cut(l && l.t, 64), ...(l && l.b ? { b: 1 } : {}), ...(l && l.c ? { c: 1 } : {}), ...(l && l.big ? { big: 1 } : {}) })); }
const asc = (s) => String(s).normalize('NFKD').replace(/[−–—]/g, '-').replace(/[^\x20-\x7E]/g, '');
export function escposOf(L, copies) { // sama dengan escpos() di public/js/print.js
  const b = []; for (let n = 0; n < copies; n++) { b.push(0x1b, 0x40, 0x1b, 0x74, 0); for (const l of L) { b.push(0x1b, 0x61, l.c ? 1 : 0, 0x1b, 0x45, l.b ? 1 : 0, 0x1d, 0x21, l.big ? 0x11 : 0); const t = l.c && !l.big ? asc(l.t).trim() : asc(l.t); for (const ch of t) b.push(ch.charCodeAt(0)); b.push(0x0a); } b.push(0x1b, 0x61, 0, 0x1d, 0x21, 0, 0x1b, 0x64, 4, 0x1d, 0x56, 0x42, 0); }
  let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.slice(i, i + 8192)); return btoa(s);
}
const sweep = (env, sid, now) => env.DB.prepare("UPDATE print_jobs SET status='failed',done=?1,err=CASE WHEN lease IS NOT NULL THEN ?2 ELSE ?3 END WHERE store_id=?4 AND status='queued' AND ((lease IS NOT NULL AND lease<?1) OR (lease IS NULL AND created<?5))").bind(now, LOST, OLD, sid, now - STALE).run();
const FREE = "store_id=?1 AND status='queued' AND lease IS NULL AND (dev IS NULL OR dev=?2)";
// wait>0: menunggu sampai ada job, TANPA mengambilnya (koneksi yang putus di tengah menunggu tidak pernah menghilangkan struk). wait=0: ambil satu job.
async function claim(env, sid, dev, label, wait, J) {
  const end = Date.now() + Math.max(0, Math.min(20, +wait || 0)) * 1000; await sweep(env, sid, Date.now());
  if (wait > 0) for (;;) { if (await env.DB.prepare('SELECT 1 x FROM print_jobs WHERE ' + FREE + ' LIMIT 1').bind(sid, dev).first()) return J({ ready: 1 }); if (Date.now() + 2000 > end) return J({ ready: 0 }); await new Promise((r) => setTimeout(r, 2000)); }
  const j = await env.DB.prepare('UPDATE print_jobs SET lease=?3,claim=?4,printer=?5,tries=tries+1 WHERE rowid=(SELECT rowid FROM print_jobs WHERE ' + FREE + ' ORDER BY created LIMIT 1) AND lease IS NULL RETURNING id,title,sale,kind,paper,copies,body,claim,tries,created').bind(sid, dev, Date.now() + LEASE, rnd(9), cut(label, 60)).first();
  if (!j) return J({ job: null }); const raw = j.kind == 'raw', L = raw ? null : JSON.parse(j.body), { body, ...o } = j; return J({ job: { ...o, raw: raw ? body : escposOf(L, j.copies), lines: L } });
}
async function finish(env, sid, b, J, C, ctx) {
  const id = cut(b.id, 60), c = cut(b.claim, 20), now = Date.now(), j = await env.DB.prepare('SELECT * FROM print_jobs WHERE store_id=? AND id=? AND claim=?').bind(sid, id, c).first(); if (!j) return J({ e: 'Job cetak tidak ditemukan' }, 404); if (j.status == 'printed') return J({ ok: 1, status: 'printed' });
  if (b.ok) { await env.DB.prepare("UPDATE print_jobs SET status='printed',done=?,lease=NULL,err=NULL WHERE store_id=? AND id=?").bind(now, sid, id).run(); return J({ ok: 1, status: 'printed' }); }
  const again = b.clean === true && j.tries < 6 && j.status == 'queued'; // clean = printer tidak terjangkau dan belum ada satu byte pun terkirim, jadi aman dicoba lagi
  await env.DB.prepare('UPDATE print_jobs SET status=?,done=?,lease=NULL,err=? WHERE store_id=? AND id=?').bind(again ? 'queued' : 'failed', again ? null : now, cut(b.err, 160) || 'Printer gagal', sid, id).run();
  if (!again && ctx) ctx.waitUntil(tell(env, C, sid, [{ ...j, err: cut(b.err, 160) }], 0).catch((e) => console.error('cetak', e && e.message))); return J({ ok: 1, status: again ? 'queued' : 'failed' });
}
// pemberitahuan ke orang toko: notifikasi browser (pembuat struk + pemilik) dan saluran laporan yang sudah diatur pemilik (WA / email / Telegram)
async function tell(env, C, sid, L, stuck) {
  const now = Date.now(); await env.DB.batch(L.map((j) => env.DB.prepare('UPDATE print_jobs SET alerted=? WHERE store_id=? AND id=?').bind(now, sid, j.id)));
  const own = (await env.DB.prepare("SELECT name FROM staff WHERE store_id=? AND role='owner' LIMIT 3").bind(sid).all()).results.map((x) => x.name), t = stuck ? L.length + ' struk belum tercetak' : 'Struk gagal dicetak', d = stuck ? 'Tidak ada stasiun cetak yang aktif. Buka J-POS di PC kasir atau nyalakan printer.' : L[0].title + ': ' + L[0].err;
  await pushTo(env, sid, [...new Set([...own, ...L.map((j) => j.maker)])], t, d, 'cetak');
  const s = await env.DB.prepare('SELECT name,rpt FROM stores WHERE id=?').bind(sid).first(); let rc = {}; try { rc = JSON.parse(s.rpt || '{}'); } catch { }
  if (stuck && ((rc.wa || []).length || (rc.em || []).length || (rc.tg || []).length)) await sendOut(env, C, rc, `*🖨️ ${t.toUpperCase()} — ${String(s.name || '').toUpperCase()}*\n${L.slice(0, 10).map((j) => '- ' + j.title + ' (' + j.maker + ')').join('\n')}\n\n${d}`, t + ' · ' + s.name, sid);
}
// tiap 5 menit: job macet, job lama, tautan kedaluwarsa
export async function printCron(env, C, now = Date.now()) {
  await env.DB.batch([env.DB.prepare("UPDATE print_jobs SET status='failed',done=?1,err=CASE WHEN lease IS NOT NULL THEN ?2 ELSE ?3 END WHERE status='queued' AND ((lease IS NOT NULL AND lease<?1) OR (lease IS NULL AND created<?4))").bind(now, LOST, OLD, now - STALE), env.DB.prepare('DELETE FROM print_jobs WHERE status<>\'queued\' AND created<?').bind(now - KEEP), env.DB.prepare('DELETE FROM receipt_links WHERE exp<?').bind(now), env.DB.prepare("DELETE FROM print_devices WHERE kind='station' AND seen<?").bind(now - KEEP)]);
  const R = (await env.DB.prepare("SELECT store_id,id,title,maker FROM print_jobs WHERE status='queued' AND lease IS NULL AND alerted IS NULL AND created<? ORDER BY store_id,created LIMIT 200").bind(now - 3e5).all()).results, G = {}; for (const j of R) (G[j.store_id] = G[j.store_id] || []).push(j);
  for (const sid in G) try { await tell(env, C, sid, G[sid], 1); } catch (e) { console.error('cetak', sid, e && e.message); } return { macet: R.length };
}
/* ---------- bridge: masuk dengan kunci perangkat, bukan sesi pengguna. Hanya bisa mengambil dan melaporkan job milik tokonya ---------- */
export async function printAgent({ env, p, M, b, J, bearer, ip, limited, C, ctx }) {
  if (M != 'POST' || (p != '/api/print/agent/claim' && p != '/api/print/agent/done')) return null;
  const d = /^pd_[A-Za-z0-9_-]{30,50}$/.test(bearer) ? await env.DB.prepare("SELECT d.store_id sid,d.id,d.name,s.exp FROM print_devices d JOIN stores s ON s.id=d.store_id AND s.status='active' WHERE d.key_hash=?").bind(await hash(bearer)).first() : null;
  if (!d) { if (await limited(env, 'prk:' + ip, 20, 6e5)) return J({ e: 'Terlalu banyak percobaan' }, 429); return J({ e: 'Kunci perangkat cetak tidak dikenal. Buat kunci baru dari J-POS.' }, 401); }
  if (p.endsWith('/done')) return finish(env, d.sid, b, J, C, ctx);
  await env.DB.prepare('UPDATE print_devices SET seen=?,info=? WHERE store_id=? AND id=?').bind(Date.now(), cut(b.info, 80), d.sid, d.id).run(); return claim(env, d.sid, d.id, d.name, b.wait, J);
}
/* ---------- pengguna toko ---------- */
export async function printRoutes(env, p, M, b, { sid, name, role, feats, exp, RO, J, limited, C, ctx, origin }) {
  if (!p.startsWith('/api/print')) return null; const now = Date.now(), boss = role == 'owner' || role == 'admin'; let m;
  if (!boss && !['pos', 'his', 'kirim', 'toh'].some((f) => feats.includes(f))) return J({ e: 'Peran ini tidak bisa mencetak' }, 403);
  if (p == '/api/print' && M == 'GET') { // ringkasan untuk layar Printer & antrean
    await sweep(env, sid, now); const [j, d] = await Promise.all([env.DB.prepare('SELECT id,title,sale,status,maker,created,done,err,printer,tries,lease FROM print_jobs WHERE store_id=? ORDER BY created DESC LIMIT 30').bind(sid).all(), env.DB.prepare('SELECT id,name,kind,info,seen FROM print_devices WHERE store_id=? ORDER BY seen DESC LIMIT 20').bind(sid).all()]);
    return J({ now, jobs: j.results, devices: d.results.map((x) => ({ ...x, on: now - x.seen < LIVE ? 1 : 0 })) });
  }
  if ((m = p.match(/^\/api\/print\/jobs\/([A-Za-z0-9_-]{6,60})$/)) && M == 'GET') { await sweep(env, sid, now); const j = await env.DB.prepare('SELECT id,status,err,printer,done,lease FROM print_jobs WHERE store_id=? AND id=?').bind(sid, m[1]).first(); return j ? J(j) : J({ e: 'Job cetak tidak ditemukan' }, 404); }
  if (p == '/api/print/devices' && M == 'POST') { // kunci hanya diperlihatkan sekali; server cuma menyimpan sidiknya
    if (!boss) return J({ e: 'Hanya pemilik / admin yang bisa menambah perangkat cetak' }, 403); if (exp) return RO(); const n = cut(b.name, 40).trim(); if (n.length < 2) return J({ e: 'Isi nama perangkat, contoh PC Kasir' }, 400);
    if ((await env.DB.prepare("SELECT COUNT(*) c FROM print_devices WHERE store_id=? AND kind='bridge'").bind(sid).first()).c >= 10) return J({ e: 'Maksimal 10 perangkat. Hapus yang tidak dipakai.' }, 400);
    const key = 'pd_' + rnd(27), id = 'br-' + rnd(6); await env.DB.prepare("INSERT INTO print_devices(store_id,id,name,kind,key_hash,maker,created) VALUES(?,?,?,'bridge',?,?,?)").bind(sid, id, n, await hash(key), name, now).run(); return J({ ok: 1, id, key });
  }
  if ((m = p.match(/^\/api\/print\/devices\/([A-Za-z0-9_-]{4,40})$/)) && M == 'DELETE') { if (!boss) return J({ e: 'Hanya pemilik / admin' }, 403); await env.DB.batch([env.DB.prepare('DELETE FROM print_devices WHERE store_id=? AND id=?').bind(sid, m[1]), env.DB.prepare("UPDATE print_jobs SET dev=NULL WHERE store_id=? AND dev=? AND status='queued'").bind(sid, m[1])]); return J({ ok: 1 }); }
  if (M != 'POST') return J({ e: 'Tidak ditemukan' }, 404);
  if (p == '/api/print/claim') { const id = cut(b.dev, 40); if (!/^st-[A-Za-z0-9_-]{4,30}$/.test(id)) return J({ e: 'Stasiun tidak valid' }, 400); await env.DB.prepare("INSERT INTO print_devices(store_id,id,name,kind,info,seen,maker,created) VALUES(?1,?2,?3,'station',?4,?5,?6,?5) ON CONFLICT(store_id,id) DO UPDATE SET name=excluded.name,info=excluded.info,seen=excluded.seen").bind(sid, id, cut(b.name, 40) || 'Browser ' + name, cut(b.info, 80), now, name).run(); return claim(env, sid, id, cut(b.name, 40), b.wait, J); }
  if (p == '/api/print/done') return finish(env, sid, b, J, C, ctx);
  if (p == '/api/print/off') { await env.DB.prepare("UPDATE print_devices SET seen=0 WHERE store_id=? AND id=? AND kind='station'").bind(sid, cut(b.dev, 40)).run(); return J({ ok: 1 }); }
  if (exp) return RO();
  const paper = paperOf(b.paper), title = cut(b.title, 60).trim() || 'Struk';
  if (p == '/api/print/jobs') {
    const id = String(b.id || ''); if (!IDR.test(id)) return J({ e: 'Nomor job tidak valid' }, 400); if (await limited(env, 'prj:' + sid + ':' + name.toLowerCase(), 300, 36e5)) return J({ e: 'Terlalu banyak cetakan, coba lagi nanti' }, 429);
    const raw = typeof b.raw == 'string' ? b.raw : '', L = raw ? null : cleanLines(b.lines); if (raw ? !/^[A-Za-z0-9+/]{4,80000}={0,2}$/.test(raw) : !L) return J({ e: 'Isi struk kosong atau terlalu panjang' }, 400); const dev = b.dev ? cut(b.dev, 40) : null;
    if (dev && !(await env.DB.prepare('SELECT 1 x FROM print_devices WHERE store_id=? AND id=?').bind(sid, dev).first())) return J({ e: 'Perangkat cetak itu sudah dihapus' }, 400);
    await env.DB.prepare('INSERT OR IGNORE INTO print_jobs(store_id,id,title,sale,kind,paper,copies,body,dev,maker,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(sid, id, title, cut(b.sale, 40), raw ? 'raw' : 'receipt', paper, Math.max(1, Math.min(5, Math.round(+b.copies) || 1)), raw || JSON.stringify(L), dev, name, now).run();
    const [j, on] = await Promise.all([env.DB.prepare('SELECT status FROM print_jobs WHERE store_id=? AND id=?').bind(sid, id).first(), env.DB.prepare('SELECT COUNT(*) c FROM print_devices WHERE store_id=?1 AND seen>?2 AND (?3 IS NULL OR id=?3)').bind(sid, now - LIVE, dev).first()]); return J({ ok: 1, id, status: j.status, on: on.c });
  }
  if ((m = p.match(/^\/api\/print\/jobs\/([A-Za-z0-9_-]{6,60})\/(retry|cancel)$/))) {
    const q = m[2] == 'retry' ? env.DB.prepare("UPDATE print_jobs SET status='queued',created=?1,lease=NULL,claim=NULL,tries=0,done=NULL,err=NULL,alerted=NULL WHERE store_id=?2 AND id=?3 AND status<>'queued'") : env.DB.prepare("UPDATE print_jobs SET status='failed',done=?1,err='Dibatalkan',alerted=?1 WHERE store_id=?2 AND id=?3 AND status='queued' AND lease IS NULL");
    const r = await q.bind(now, sid, m[1]).run(); return r.meta.changes ? J({ ok: 1 }) : J({ e: 'Job ini sudah berubah status, muat ulang dulu' }, 409);
  }
  if (p == '/api/print/link') { // tautan struk untuk pelanggan: acak 128 bit, mati sendiri setelah 30 hari
    if (await limited(env, 'prl:' + sid + ':' + name.toLowerCase(), 120, 36e5)) return J({ e: 'Terlalu banyak tautan, coba lagi nanti' }, 429); const L = cleanLines(b.lines); if (!L) return J({ e: 'Isi struk kosong atau terlalu panjang' }, 400);
    const tok = rnd(16); await env.DB.prepare('INSERT INTO receipt_links(tok,store_id,title,paper,body,created,exp) VALUES(?,?,?,?,?,?,?)').bind(tok, sid, title, paper, JSON.stringify(L), now, now + LINK).run(); return J({ ok: 1, url: origin + '/struk/' + tok, exp: now + LINK });
  }
  return J({ e: 'Tidak ditemukan' }, 404);
}
/* ---------- halaman struk siap cetak 58 / 80 mm ---------- */
const he = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export async function receiptPage(env, tok) {
  const H = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none';style-src 'unsafe-inline';script-src 'sha256-" + (await PSHA()) + "'" }, r = await env.DB.prepare('SELECT * FROM receipt_links WHERE tok=? AND exp>?').bind(tok, Date.now()).first();
  if (!r) return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Struk tidak ada</title><p style="font:16px system-ui;padding:24px">Tautan struk ini tidak ada atau sudah lewat 30 hari. Minta struk baru ke toko.</p>', { status: 404, headers: H });
  const w = r.paper == 80 ? 48 : 32, L = JSON.parse(r.body);
  return new Response(`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${he(r.title)}</title><style>@page{size:${r.paper}mm auto;margin:0}*{box-sizing:border-box}body{margin:0;background:#eceff3;color:#000;font-family:system-ui,sans-serif}.s{width:${r.paper}mm;max-width:100%;margin:16px auto;background:#fff;padding:3mm 2mm 6mm}.s p{margin:0;font:${r.paper == 80 ? 9.8 : 10.4}px/1.35 "Courier New",ui-monospace,monospace;white-space:pre;min-height:1.35em;overflow:hidden}.s .b{font-weight:700}.s .c{text-align:center;white-space:pre-wrap}.s .g{font-size:1.45em;font-weight:700}.a{text-align:center;padding:0 16px 32px}.a button{min-height:48px;padding:0 24px;border:0;border-radius:12px;background:#1f4fd8;color:#fff;font:600 16px system-ui}.a small{display:block;margin-top:10px;color:#4b5565}@media print{body{background:#fff}.s{margin:0;width:auto}.a{display:none}}</style></head><body><div class="s" data-w="${w}">${L.map((l) => `<p class="${[l.b && 'b', l.c && 'c', l.big && 'g'].filter(Boolean).join(' ')}">${he(l.c ? String(l.t).trim() : l.t)}</p>`).join('')}</div><div class="a"><button id="p">Cetak / simpan PDF</button><small>Berlaku sampai ${new Date(r.exp).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' })}</small></div><script>${PJS}</script></body></html>`, { headers: H });
}
const PJS = "document.getElementById('p').onclick=function(){print()}";
const PSHA = async () => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(PJS)))));
