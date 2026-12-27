// JPDF — editor PDF di browser. File PDF tidak pernah dikirim ke server.
// Server hanya: (1) mencatat statistik pemakaian untuk Head Admin, (2) meneruskan TEKS dokumen ke AI saat pengguna memakai fitur AI.
import { gemChat, gemKey } from './gem.js';
import { aiRun } from './agent.js';

export const JPSCHEMA = [
  'CREATE TABLE IF NOT EXISTS jp_log(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,ev TEXT,tool TEXT,what TEXT,pages INTEGER,ms INTEGER,n INTEGER,err TEXT,dev TEXT,dv TEXT,os TEXT,inch TEXT,ip TEXT)',
  'CREATE INDEX IF NOT EXISTS jp_log_t ON jp_log(t)',
  'CREATE INDEX IF NOT EXISTS jp_log_dev ON jp_log(dev)',
  'CREATE TABLE IF NOT EXISTS jp_pro(code TEXT PRIMARY KEY,name TEXT,contact TEXT,dev TEXT,created INTEGER,until INTEGER,note TEXT,used INTEGER DEFAULT 0,last INTEGER)',
  // pesanan: per unduhan (kind=dl, terikat file_job_id) atau paket bulanan (kind=month)
  "CREATE TABLE IF NOT EXISTS jp_order(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,dev TEXT,file_job_id TEXT,base INTEGER,code INTEGER,amount INTEGER,status TEXT DEFAULT 'PENDING',t INTEGER,paid_t INTEGER,via TEXT,ref TEXT,download_token TEXT,token_expires_at INTEGER,days INTEGER)",
  'CREATE INDEX IF NOT EXISTS jp_order_a ON jp_order(status,amount)', 'CREATE INDEX IF NOT EXISTS jp_order_j ON jp_order(file_job_id)',
  // langganan bulanan per pengguna (perangkat)
  "CREATE TABLE IF NOT EXISTS jp_sub(dev TEXT PRIMARY KEY,status TEXT DEFAULT 'ACTIVE',pro_started_at INTEGER,pro_expires_at INTEGER,order_id INTEGER,t INTEGER)",
  // kode akses otomatis: dibuat sistem saat transaksi dimulai, dengan snapshot jenis, nominal & durasi saat itu
  "CREATE TABLE IF NOT EXISTS jp_code(id INTEGER PRIMARY KEY AUTOINCREMENT,code TEXT UNIQUE NOT NULL,kind TEXT NOT NULL,amount INTEGER NOT NULL,duration_days INTEGER,file_job_id TEXT,dev TEXT,status TEXT DEFAULT 'PENDING',is_used INTEGER DEFAULT 0,used_at INTEGER,used_by TEXT,used_job TEXT,created_at INTEGER,paid_at INTEGER,paid_via TEXT,ref TEXT,sent_at INTEGER,sender TEXT,email TEXT)",
  'CREATE INDEX IF NOT EXISTS jp_code_st ON jp_code(status,amount)', 'CREATE INDEX IF NOT EXISTS jp_code_dev ON jp_code(dev)',
  // langganan bulanan: diikat ke kode paket (bisa dipakai di 2 perangkat) & email opsional untuk pemulihan
  "CREATE TABLE IF NOT EXISTS jp_plan(code TEXT PRIMARY KEY,devs TEXT,email TEXT,status TEXT DEFAULT 'ACTIVE',pro_started_at INTEGER,expires_at INTEGER,t INTEGER)",
  // izin unduh per job (dari kode DOWNLOAD)
  "CREATE TABLE IF NOT EXISTS jp_tok(download_token TEXT PRIMARY KEY,file_job_id TEXT,dev TEXT,code TEXT,expires_at INTEGER,t INTEGER)", 'CREATE INDEX IF NOT EXISTS jp_tok_job ON jp_tok(file_job_id)',
  // akun Google (opsional): paket Pro terikat email akun, maks. 2 perangkat aktif, sesi diverifikasi server
  "CREATE TABLE IF NOT EXISTS jp_acct(email TEXT PRIMARY KEY,gsub TEXT,name TEXT,pic TEXT,devs TEXT,swaps INTEGER DEFAULT 0,swap_t INTEGER,created INTEGER,last INTEGER)",
  "CREATE TABLE IF NOT EXISTS jp_sess(tok TEXT PRIMARY KEY,email TEXT,dev TEXT,exp INTEGER,t INTEGER)", 'CREATE INDEX IF NOT EXISTS jp_sess_em ON jp_sess(email)'
];
const ORDER_TTL = 24 * 36e5, TOKEN_TTL = 24 * 36e5;
// ---------- JPDF Pro: harga, fitur yang dikunci, kode langganan ----------
export const PRO_FEATS = { edtxt: 'Edit teks asli', pii: 'Deteksi data pribadi otomatis + OCR', conv: 'Ekspor Excel/Word/gambar/OCR', ai: 'Asisten AI dokumen', compare: 'Bandingkan dua versi', batch: 'Faktur massal → Excel' };
export function proCfg(C) {
  const feats = String(C.jp_pro_feats || 'edtxt,pii,conv,ai,compare,batch').split(',').filter((x) => PRO_FEATS[x]), month = Math.max(1000, +C.monthly_pro_fee || 25000), plans = C.active_plans || C.billing_mode;
  return { on: C.jp_pro_on == '1', dl: Math.max(500, +C.pro_download_fee || 2000), month, price: month, days: Math.max(1, Math.min(366, +C.monthly_duration_days || 30)), mode: ['both', 'download', 'monthly'].includes(plans) ? plans : 'both', feats, bank: C.bank_account_info || C.pay_bank || '', auto: !!(C.pay_moota || C.pay_key), uniq: C.jp_uniq == '1', trust: C.jp_trust == '1', buy: C.jp_pro_buy || 'Setelah transfer, tekan "Saya sudah transfer". Kode akses muncul otomatis di sini begitu pembayaran dikonfirmasi — atau dikirim admin lewat chat/WhatsApp.', link: C.jp_pro_link || '/promo/', ai: Math.max(5, +C.jp_ai_hr || 80) };
}
// ---------- kode akses otomatis & pembayaran langsung ke rekening (tanpa payment gateway) ----------
const CODE_TTL = 7 * 864e5; // kode yang belum dibayar/dipakai kedaluwarsa setelah 7 hari
const CA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // tanpa 0/O/1/I/L agar tidak salah ketik
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');
async function genAccess(env, kind) { for (let i = 0; i < 10; i++) { const r = crypto.getRandomValues(new Uint8Array(5)); let x = ''; r.forEach((v) => (x += CA[v % CA.length])); const code = 'JPDF-' + (kind == 'month' ? 'BLN' : 'DL') + '-' + x; if (!(await env.DB.prepare('SELECT 1 FROM jp_code WHERE code=?').bind(code).first())) return code; } throw new Error('gagal membuat kode'); }
const normCode = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/^JPDF(DL|BLN)/, 'JPDF-$1-').slice(0, 24);
async function uniqAmount(env, base) {
  for (let i = 0; i < 40; i++) { const k = 1 + Math.floor(Math.random() * 499), amount = base + k; const a = await env.DB.prepare("SELECT 1 FROM jp_code WHERE status='PENDING' AND amount=? AND created_at>?").bind(amount, Date.now() - CODE_TTL).first(), b = await env.DB.prepare("SELECT 1 FROM inv WHERE status='tunggu' AND amount=?").bind(amount).first().catch(() => null); if (!a && !b) return amount; }
  return base;
}
// tandai dibayar (webhook mutasi bila ada, atau konfirmasi Head Admin) → kode boleh diperlihatkan ke pembeli
export async function jpPay(env, id, via, ref) { const r = await env.DB.prepare("UPDATE jp_code SET status='PAID',paid_at=?,paid_via=?,ref=? WHERE id=? AND status='PENDING'").bind(Date.now(), c(via, 30), c(ref, 80), id).run(); return r.meta.changes ? { id } : null; }
// batasan mode percaya: 1 transaksi belum dicek per perangkat, perangkat yang pernah dicabut harus menunggu admin, maks. 3 per IP per jam
async function trustBlock(env, dev, ip, id) {
  if (await env.DB.prepare("SELECT 1 FROM jp_code WHERE dev=? AND status='REVOKED'").bind(dev).first()) return 'Transaksi sebelumnya dari perangkat ini dibatalkan, jadi kali ini kode aktif setelah pembayaran diperiksa admin.';
  if (await env.DB.prepare("SELECT 1 FROM jp_code WHERE dev=? AND paid_via='percaya' AND status IN ('PAID','USED') AND id<>?").bind(dev, id).first()) return 'Masih ada transaksi sebelumnya yang sedang diperiksa, jadi kali ini kode aktif setelah pembayaran diperiksa admin.';
  const n = (await env.DB.prepare('SELECT COUNT(*) n FROM rl WHERE k=? AND t>?').bind('jpt:' + ip, Date.now() - 36e5).first().catch(() => null)) || { n: 0 };
  if (n.n >= 3) return 'Kode aktif setelah pembayaran diperiksa admin.';
  return '';
}
const EMRE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SESS_TTL = 30 * 864e5, ACCT_MAX = 2;
async function sessOf(env, tok, dev) { tok = c(tok, 64); if (!tok || !dev) return null; const s = await env.DB.prepare('SELECT * FROM jp_sess WHERE tok=? AND exp>?').bind(tok, Date.now()).first().catch(() => null); if (!s || s.dev != dev) return null; const a = await env.DB.prepare('SELECT devs FROM jp_acct WHERE email=?').bind(s.email).first().catch(() => null); if (!a || !String(a.devs || '').split(',').includes(dev)) return null; return { email: s.email }; }
async function newSess(env, email, dev) { const tok = rnd(24), now = Date.now(); await env.DB.prepare('INSERT INTO jp_sess(tok,email,dev,exp,t) VALUES(?,?,?,?,?)').bind(tok, email, dev, now + SESS_TTL, now).run(); return tok; }
// login Google: ID token diverifikasi ke Google (aud = Client ID JPDF, email terverifikasi), lalu sesi 30 hari
async function gLogin(env, C, b, dev, ip, J, limited) {
  const cid = C.jp_gcid; if (!cid) return J({ error: 'Masuk dengan Google belum diaktifkan admin.' }, 400); if (!dev) return J({ error: 'perangkat tidak dikenal' }, 400);
  if (await limited(env, 'jpg:' + ip, 20, 36e5)) return J({ error: 'Terlalu banyak percobaan masuk. Coba lagi nanti.' }, 429);
  let t; try { const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(c(b.credential, 4000))); t = await r.json(); if (!r.ok) throw new Error(t.error_description || 'token'); } catch (e) { return J({ error: 'Login Google tidak valid. Coba lagi.' }, 401); }
  if (t.aud != cid || !/^(https:\/\/)?accounts\.google\.com$/.test(t.iss || '') || String(t.email_verified) != 'true' || +t.exp * 1000 < Date.now()) return J({ error: 'Login Google tidak valid.' }, 401);
  const email = String(t.email).toLowerCase(), now = Date.now(); let a = await env.DB.prepare('SELECT * FROM jp_acct WHERE email=?').bind(email).first();
  if (!a) { await env.DB.prepare('INSERT INTO jp_acct(email,gsub,name,pic,devs,created,last) VALUES(?,?,?,?,?,?,?)').bind(email, t.sub, c(t.name, 80), c(t.picture, 300), '', now, now).run(); a = { email, devs: '' }; }
  else await env.DB.prepare('UPDATE jp_acct SET name=?, pic=?, last=? WHERE email=?').bind(c(t.name, 80), c(t.picture, 300), now, email).run();
  const devs = String(a.devs || '').split(',').filter(Boolean);
  if (!devs.includes(dev)) { if (devs.length >= ACCT_MAX) { const tk = rnd(24); await env.DB.prepare('INSERT INTO jp_sess(tok,email,dev,exp,t) VALUES(?,?,?,?,?)').bind(tk, email, 'PENDING:' + dev, now + 10 * 6e4, now).run(); const S = (await env.DB.prepare('SELECT dev, MAX(t) t FROM jp_sess WHERE email=? AND dev NOT LIKE ? GROUP BY dev').bind(email, 'PENDING:%').all()).results; return J({ full: 1, ticket: tk, email, devs: devs.map((d) => ({ id: d, last: (S.find((x) => x.dev == d) || {}).t || 0 })) }); }
    devs.push(dev); await env.DB.prepare('UPDATE jp_acct SET devs=? WHERE email=?').bind(devs.join(','), email).run(); }
  const tok = await newSess(env, email, dev); return J({ ok: 1, token: tok, acct: { email, name: t.name || '', pic: t.picture || '', devs: devs.length, max: ACCT_MAX } });
}
// slot perangkat akun penuh: keluarkan satu perangkat lama (maks. 3× per 30 hari) lalu masuk di sini
async function gSwap(env, b, dev, J) {
  const tk = c(b.ticket, 64), s = await env.DB.prepare('SELECT * FROM jp_sess WHERE tok=? AND exp>?').bind(tk, Date.now()).first(); if (!s || s.dev != 'PENDING:' + dev) return J({ error: 'Sesi masuk kedaluwarsa. Ulangi Masuk dengan Google.' }, 401);
  const a = await env.DB.prepare('SELECT * FROM jp_acct WHERE email=?').bind(s.email).first(), now = Date.now(), win = a.swap_t && now - a.swap_t < 30 * 864e5, n = win ? a.swaps || 0 : 0; if (n >= 3) return J({ error: 'Penggantian perangkat sudah 3× dalam 30 hari. Hubungi CS HomeTech.' }, 429);
  const drop = c(b.drop, 24), devs = String(a.devs || '').split(',').filter((d) => d && d != drop); devs.push(dev);
  await env.DB.prepare('UPDATE jp_acct SET devs=?, swaps=?, swap_t=? WHERE email=?').bind(devs.slice(-ACCT_MAX).join(','), n + 1, win ? a.swap_t : now, s.email).run();
  await env.DB.prepare('DELETE FROM jp_sess WHERE email=? AND (dev=? OR tok=?)').bind(s.email, drop, tk).run();
  const tok = await newSess(env, s.email, dev); return J({ ok: 1, token: tok, acct: { email: s.email, name: a.name || '', pic: a.pic || '', devs: devs.length, max: ACCT_MAX } });
}
// "Rp 25.000", "25,000", "25000", "Rp25.000,00", "25.000,-" → 25000
function parseAmt(v) { let x = String(v == null ? '' : v).trim().replace(/[,.]-$/, '').replace(/^rp\.?\s*/i, ''); x = x.replace(/[,.](00?)$/, ''); const n = Math.round(+x.replace(/[^0-9]/g, '') || 0); return n > 0 && n < 1e9 ? n : 0; }
let RELOK = false; async function relCol(env) { if (RELOK) return; try { await env.DB.prepare('ALTER TABLE jp_plan ADD COLUMN rel INTEGER DEFAULT 0').run(); } catch (e) { } RELOK = true; }
export async function jpPayMatch(env, amt, via, ref) {
  if (await env.DB.prepare('SELECT 1 FROM jp_code WHERE ref=?').bind(ref).first().catch(() => null)) return { dup: 1 };
  const L = (await env.DB.prepare("SELECT id FROM jp_code WHERE status='PENDING' AND amount=? AND created_at>?").bind(amt, Date.now() - CODE_TTL).all().catch(() => ({ results: [] }))).results;
  if (L.length == 1) return (await jpPay(env, L[0].id, via, ref)) ? { jp: L[0].id, ok: 1 } : null;
  if (L.length) return null;
  // mode percaya: kode sudah aktif lebih dulu — tandai sudah terverifikasi oleh mutasi
  const T = (await env.DB.prepare("SELECT id FROM jp_code WHERE paid_via='percaya' AND amount=? AND created_at>?").bind(amt, Date.now() - CODE_TTL).all().catch(() => ({ results: [] }))).results;
  if (T.length != 1) return null; await env.DB.prepare("UPDATE jp_code SET paid_via=?,ref=? WHERE id=?").bind(c(via, 30), c(ref, 80), T[0].id).run(); return { jp: T[0].id, ok: 1 };
}
// validasi & aktifkan kode: is_used=0 → is_used=1 (+used_at, used_by). Kode paket bulanan yang sudah dipakai
// boleh dimasukkan lagi di perangkat kedua milik pembeli yang sama selama paketnya aktif (maks. 2 perangkat).
async function claimCode(env, code, dev, job, email, acct) {
  code = normCode(code); const now = Date.now(); if (!/^JPDF-(DL|BLN)-[A-Z0-9]{5}$/.test(code)) return { error: 'Format kode salah. Contoh: JPDF-DL-8K4M2 atau JPDF-BLN-5P9R3' };
  const k = await env.DB.prepare('SELECT * FROM jp_code WHERE code=?').bind(code).first(); if (!k) return { error: 'Kode tidak ditemukan. Periksa lagi penulisannya.' };
  if (k.status == 'CANCELLED' || k.status == 'REVOKED') return { error: k.status == 'REVOKED' ? 'Kode ini dicabut karena pembayarannya tidak ditemukan. Hubungi CS HomeTech bila sudah transfer.' : 'Kode ini sudah dibatalkan.' };
  if (k.kind == 'month') {
    if (k.is_used) { const pl = await env.DB.prepare('SELECT * FROM jp_plan WHERE code=?').bind(code).first(); if (!pl || pl.expires_at < now || pl.status != 'ACTIVE') return { error: 'Paket dari kode ini sudah berakhir. Silakan perpanjang.', expired: 1 };
      if (pl.devs == '@acct') return acct && String(pl.email).toLowerCase() == acct ? { ok: 1, kind: 'month', until: pl.expires_at, started: pl.pro_started_at, code, again: 1, acct: 1 } : { error: `Paket ini terhubung ke akun Google${pl.email ? ' ' + String(pl.email).replace(/^(.).*(@.*)$/, '$1•••$2') : ''}. Masuk dengan akun tersebut untuk memakainya.`, needAcct: 1 }; const devs = (pl.devs || '').split(',').filter(Boolean); if (!devs.includes(dev)) { if (devs.length >= 2) return { error: 'Kode paket ini sudah dipakai di 2 perangkat.', full: 1, email: !!pl.email }; await env.DB.prepare('UPDATE jp_plan SET devs=? WHERE code=?').bind(devs.concat(dev).join(','), code).run(); } return { ok: 1, kind: 'month', until: pl.expires_at, started: pl.pro_started_at, code, again: 1, devs: devs.includes(dev) ? devs.length : devs.length + 1, max: 2 }; }
    if (k.created_at < now - CODE_TTL && k.status != 'PAID') return { error: 'Kode sudah kedaluwarsa. Buat tagihan baru.' };
    // perpanjangan: bila perangkat ini masih punya paket aktif, masa aktif baru dihitung dari tanggal berakhirnya (durasi = snapshot saat tagihan dibuat)
    const cur = (acct ? await env.DB.prepare("SELECT code, devs, expires_at FROM jp_plan WHERE status='ACTIVE' AND expires_at>? AND LOWER(email)=? ORDER BY expires_at DESC").bind(now, acct).first().catch(() => null) : null) || await env.DB.prepare("SELECT code, devs, expires_at FROM jp_plan WHERE status='ACTIVE' AND expires_at>? AND (',' || devs || ',') LIKE ? ORDER BY expires_at DESC").bind(now, '%,' + dev + ',%').first().catch(() => null);
    const exp = Math.max(now, cur ? cur.expires_at : 0) + (k.duration_days || 30) * 864e5, em = email || k.email || null;
    const u = await env.DB.prepare("UPDATE jp_code SET is_used=1,used_at=?,used_by=?,status='USED',email=COALESCE(?,email) WHERE id=? AND is_used=0").bind(now, dev, em, k.id).run(); if (!u.meta.changes) return { error: 'Kode sudah dipakai.' };
    // perangkat dari paket lama ikut pindah ke kode baru; paket lama ditandai sudah diperpanjang
    const devs2 = acct ? '@acct' : cur ? [...new Set([dev, ...String(cur.devs || '').split(',').filter((d) => d && d != '@acct')])].slice(0, 2).join(',') : dev;
    await env.DB.prepare("INSERT INTO jp_plan(code,devs,email,status,pro_started_at,expires_at,t) VALUES(?,?,?,'ACTIVE',?,?,?)").bind(code, devs2, em, now, exp, now).run();
    if (cur) await env.DB.prepare("UPDATE jp_plan SET status='RENEWED' WHERE code=?").bind(cur.code).run();
    return { ok: 1, kind: 'month', until: exp, started: now, code, devs: acct ? 1 : devs2.split(',').length, max: 2, ext: !!cur, acct: acct ? 1 : 0 };
  }
  if (k.is_used) return { error: 'Kode unduhan ini sudah dipakai.' };
  if (k.created_at < now - CODE_TTL && k.status != 'PAID') return { error: 'Kode sudah kedaluwarsa. Buat tagihan baru.' };
  const u = await env.DB.prepare("UPDATE jp_code SET is_used=1,used_at=?,used_by=?,used_job=?,status='USED' WHERE id=? AND is_used=0").bind(now, dev, job || '', k.id).run(); if (!u.meta.changes) return { error: 'Kode sudah dipakai.' };
  const tok = rnd(16); await env.DB.prepare('INSERT INTO jp_tok(download_token,file_job_id,dev,code,expires_at,t) VALUES(?,?,?,?,?,?)').bind(tok, job || '', dev, code, now + 24 * 36e5, now).run();
  return { ok: 1, kind: 'dl', token: tok, until: now + 24 * 36e5, code };
}
// urutan cek saat Download: 1) paket bulanan aktif  2) job ini punya download_token berlaku  3) perlu bayar
async function accessOf(env, dev, job, code, email) {
  const now = Date.now();
  if (email) { const pl = await env.DB.prepare("SELECT * FROM jp_plan WHERE status='ACTIVE' AND expires_at>? AND LOWER(email)=? ORDER BY expires_at DESC").bind(now, email).first().catch(() => null); if (pl) return { ok: 1, via: 'month', until: pl.expires_at, code: pl.code, acct: 1 }; }
  if (dev) { const pl = await env.DB.prepare("SELECT * FROM jp_plan WHERE status='ACTIVE' AND expires_at>? AND (',' || devs || ',') LIKE ? ORDER BY expires_at DESC").bind(now, '%,' + dev + ',%').first(); if (pl) return { ok: 1, via: 'month', until: pl.expires_at, code: pl.code };
    const s = await env.DB.prepare('SELECT * FROM jp_sub WHERE dev=?').bind(dev).first().catch(() => null); if (s && s.status == 'ACTIVE' && s.pro_expires_at > now) return { ok: 1, via: 'month', until: s.pro_expires_at }; }
  if (code) { const r = await proCheck(env, code, dev); if (r && r.ok) return { ok: 1, via: 'code', until: r.until }; }
  if (job) { const t = await env.DB.prepare('SELECT * FROM jp_tok WHERE file_job_id=? AND dev=? AND expires_at>? ORDER BY expires_at DESC').bind(job, dev, now).first(); if (t) return { ok: 1, via: 'dl', token: t.download_token, until: t.expires_at }; }
  return { ok: 0 };
}
async function proCheck(env, code, dev) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24); if (!code) return null;
  const r = await env.DB.prepare('SELECT * FROM jp_pro WHERE code=?').bind(code).first(); if (!r || r.until < Date.now()) return r ? { expired: 1, until: r.until } : null;
  if (r.dev && dev && r.dev != dev) { const devs = r.dev.split(','); if (!devs.includes(dev)) { if (devs.length >= 2) return { full: 1 }; await env.DB.prepare('UPDATE jp_pro SET dev=? WHERE code=?').bind(devs.concat(dev).join(','), code).run(); } }
  else if (!r.dev && dev) await env.DB.prepare('UPDATE jp_pro SET dev=? WHERE code=?').bind(dev, code).run();
  await env.DB.prepare('UPDATE jp_pro SET used=used+1,last=? WHERE code=?').bind(Date.now(), code).run();
  return { ok: 1, until: r.until, name: r.name };
}
const EV = ['kunjung', 'buka', 'pilih', 'edit', 'ukur', 'pii', 'simpan', 'gagal', 'ai', 'banding', 'batch'];
const c = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);
const int = (v, mx) => Math.max(0, Math.min(mx, Math.round(+v || 0)));
const maskIp = (ip) => { ip = String(ip || ''); if (ip.includes(':')) return ip.split(':').slice(0, 3).join(':') + ':…'; const p = ip.split('.'); return p.length == 4 ? p[0] + '.' + p[1] + '.' + p[2] + '.x' : ip; };
const MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast'];

function parseJson(t) { const s = String(t || ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b <= a) return null; try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { try { return JSON.parse(s.slice(a, b + 1).replace(/,\s*([}\]])/g, '$1')); } catch (e2) { return null; } } }

async function brain(env, C, sys, user, max, wantJson) {
  const msgs = [{ role: 'system', content: sys }, { role: 'user', content: user }];
  if (gemKey(env, C) && C.gem_cs !== '0') { try { return await gemChat(env, C, msgs, max, .2); } catch (e) { } }
  return await aiRun(env, MODELS, { messages: msgs, max_tokens: max, temperature: .2 });
}

export async function jpdfPublic({ env, p, M, b, ip, J, limited, C }) {
  const DEVID = c(b && b.dev || '', 24).replace(/[^a-z0-9]/gi, ''), JOB = c(b && b.job || '', 32).replace(/[^a-z0-9]/gi, '');
  if (p == '/api/hs/jpdf/cfg') { const P = proCfg(C || {}); delete P.bank; return J({ pro: P, feats: PRO_FEATS, gcid: (C || {}).jp_gcid || '' }); }
  // sesi akun Google (bila ada) — selalu dicek ke server, tidak dipercaya dari perangkat
  const SESS = b && b.sess ? await sessOf(env, b.sess, DEVID) : null;
  if (p == '/api/hs/jpdf/glogin' && M == 'POST') return gLogin(env, C || {}, b, DEVID, ip, J, limited);
  if (p == '/api/hs/jpdf/gswap' && M == 'POST') return gSwap(env, b, DEVID, J);
  if (p == '/api/hs/jpdf/glogout' && M == 'POST') { if (SESS) { await env.DB.prepare('DELETE FROM jp_sess WHERE tok=?').bind(c(b.sess, 64)).run(); const a = await env.DB.prepare('SELECT devs FROM jp_acct WHERE email=?').bind(SESS.email).first(); if (a) await env.DB.prepare('UPDATE jp_acct SET devs=? WHERE email=?').bind(String(a.devs || '').split(',').filter((d) => d && d != DEVID).join(','), SESS.email).run(); } return J({ ok: 1 }); }
  // pindahkan lisensi tanpa login (kode paket di perangkat ini) ke akun Google
  if (p == '/api/hs/jpdf/link' && M == 'POST') { if (!SESS) return J({ error: 'Masuk dengan Google dulu' }, 401); const now = Date.now(), pl = b.code ? await env.DB.prepare('SELECT * FROM jp_plan WHERE code=?').bind(normCode(b.code)).first() : await env.DB.prepare("SELECT * FROM jp_plan WHERE status='ACTIVE' AND expires_at>? AND (',' || devs || ',') LIKE ? ORDER BY expires_at DESC").bind(now, '%,' + DEVID + ',%').first();
    if (!pl || pl.status != 'ACTIVE' || pl.expires_at < now) return J({ error: 'Tidak ada paket aktif di perangkat ini untuk dihubungkan.' }, 404);
    const mine = String(pl.devs || '').split(',').includes(DEVID); if (!mine && pl.email && String(pl.email).toLowerCase() != SESS.email) return J({ error: 'Paket ini milik email lain.' }, 403);
    await env.DB.prepare("UPDATE jp_plan SET email=?, devs='@acct' WHERE code=?").bind(SESS.email, pl.code).run(); return J({ ok: 1, code: pl.code, until: pl.expires_at }); }
  // cek hak unduh
  if (p == '/api/hs/jpdf/dl' && M == 'POST') { const P = proCfg(C || {}); if (!P.on) return J({ ok: 1, free: 1 }); const a = await accessOf(env, DEVID, JOB, b.code, SESS && SESS.email); return J(a.ok ? a : { ok: 0, need: 1, mode: P.mode, dl: P.dl, month: P.month, days: P.days }); }
  // mulai transaksi: sistem otomatis membuat kode akses (rahasia sampai dibayar) + snapshot jenis/nominal/durasi
  if (p == '/api/hs/jpdf/order' && M == 'POST') {
    const P = proCfg(C || {}); if (!P.on) return J({ error: 'Saat ini semua fitur gratis' }, 400); if (!DEVID) return J({ error: 'perangkat tidak dikenal' }, 400);
    const kind = b.kind == 'month' ? 'month' : 'dl'; if ((kind == 'month' && P.mode == 'download') || (kind == 'dl' && P.mode == 'monthly')) return J({ error: 'Pilihan pembayaran ini sedang tidak tersedia' }, 400);
    const pub = (o) => J({ order: { id: o.id, kind, amount: o.amount, days: o.duration_days, t: o.created_at, ttl: CODE_TTL, sent: !!o.sent_at, status: o.status }, bank: P.bank, buy: P.buy, auto: P.auto });
    const old = await env.DB.prepare("SELECT * FROM jp_code WHERE dev=? AND kind=? AND is_used=0 AND status IN ('PENDING','PAID') AND created_at>? AND (kind='month' OR file_job_id=?) ORDER BY id DESC").bind(DEVID, kind, Date.now() - CODE_TTL, JOB).first();
    if (old && old.amount >= (kind == 'month' ? P.month : P.dl)) return pub(old);
    if (await limited(env, 'jpo:' + ip, 15, 36e5)) return J({ error: 'Terlalu banyak tagihan dibuat. Coba lagi nanti.' }, 429);
    const base = kind == 'month' ? P.month : P.dl, amount = P.uniq || P.auto ? await uniqAmount(env, base) : base, code = await genAccess(env, kind), now = Date.now();
    const r = await env.DB.prepare('INSERT INTO jp_code(code,kind,amount,duration_days,file_job_id,dev,status,is_used,created_at,email) VALUES(?,?,?,?,?,?,?,0,?,?)').bind(code, kind, amount, kind == 'month' ? P.days : null, JOB, DEVID, 'PENDING', now, SESS ? SESS.email : null).run();
    return pub({ id: r.meta.last_row_id, amount, duration_days: kind == 'month' ? P.days : null, created_at: now, status: 'PENDING' });
  }
  // pembeli menekan "Saya sudah transfer" (memberi tahu admin; tidak membuka akses)
  if (p == '/api/hs/jpdf/order/sent' && M == 'POST') {
    if (await limited(env, 'jps:' + ip, 12, 36e5)) return J({ error: 'Terlalu sering menekan tombol ini. Coba lagi nanti.' }, 429);
    const P = proCfg(C || {}), id = +b.id || 0, sender = c(b.sender, 60).trim(), em = SESS ? SESS.email : c(b.email, 80).toLowerCase().trim();
    const o = await env.DB.prepare('SELECT * FROM jp_code WHERE id=? AND dev=? AND is_used=0').bind(id, DEVID).first(); if (!o) return J({ error: 'Tagihan tidak ditemukan' }, 404);
    if (P.trust && sender.replace(/[^a-z]/gi, '').length < 3) return J({ error: 'Isi nama pengirim sesuai rekening/e-wallet yang dipakai transfer.', need: 'sender' }, 400);
    if (o.kind == 'month' && !EMRE.test(em)) return J({ error: 'Isi email yang benar — dipakai untuk memulihkan kode paket bila lupa atau ganti perangkat.', need: 'email' }, 400);
    await env.DB.prepare('UPDATE jp_code SET sent_at=?,sender=?,email=COALESCE(?,email) WHERE id=?').bind(Date.now(), sender, EMRE.test(em) ? em : null, id).run();
    if (!P.trust || o.status != 'PENDING') return J({ ok: 1 });
    // mode percaya: kode langsung aktif, admin cukup memeriksa rekening belakangan & bisa mencabut
    const why = await trustBlock(env, DEVID, ip, id); if (why) return J({ ok: 1, wait: why });
    await jpPay(env, id, 'percaya', 'percaya:' + sender); await env.DB.prepare('INSERT INTO rl(k,t) VALUES(?,?)').bind('jpt:' + ip, Date.now()).run().catch(() => { });
    return J({ ok: 1, trust: 1 });
  }
  // status (dicek berkala): begitu dibayar, kode diberikan ke perangkat pembeli saja → JPDF langsung mengaktifkannya
  if (p == '/api/hs/jpdf/order/st' && M == 'POST') { const o = await env.DB.prepare('SELECT * FROM jp_code WHERE id=? AND dev=?').bind(+b.id || 0, DEVID).first(); if (!o) return J({ error: 'tidak ada' }, 404); const exp = o.status == 'PENDING' && Date.now() - o.created_at > CODE_TTL; return J({ status: exp ? 'EXPIRED' : o.status, kind: o.kind, code: o.status == 'PAID' && !o.is_used ? o.code : undefined, used: !!o.is_used }); }
  // masukkan / klaim kode akses
  if (p == '/api/hs/jpdf/claim' && M == 'POST') { if (await limited(env, 'jpc:' + ip, 25, 36e5)) return J({ error: 'Terlalu banyak percobaan. Coba lagi 1 jam lagi.' }, 429); if (!DEVID) return J({ error: 'perangkat tidak dikenal' }, 400); const em = SESS ? SESS.email : c(b.email, 80).toLowerCase(); const r = await claimCode(env, b.code, DEVID, JOB, /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) ? em : '', SESS ? SESS.email : ''); return J(r, r.ok ? 200 : 400); }
  // status langganan perangkat ini
  // lupa kode paket: email saat membeli + nominal transfer persis (pengaman kedua, tanpa login & tanpa layanan email)
  if ((p == '/api/hs/jpdf/recover' || p == '/api/hs/jpdf/subscription/recover') && M == 'POST') {
    const fk = ['jprf:' + ip, DEVID ? 'jprf:' + DEVID : ''].filter(Boolean), win = 15 * 6e4;
    for (const k of fk) { const n = (await env.DB.prepare('SELECT COUNT(*) n FROM rl WHERE k=? AND t>?').bind(k, Date.now() - win).first().catch(() => null)) || { n: 0 }; if (n.n >= 5) return J({ error: 'Terlalu banyak percobaan yang tidak cocok. Tunggu 15 menit, atau hubungi CS HomeTech.', wait: 15 }, 429); }
    if (await limited(env, 'jpr:' + ip, 30, 36e5)) return J({ error: 'Terlalu banyak percobaan. Coba lagi nanti.' }, 429);
    const em = c(b.email, 80).toLowerCase().trim(), amt = parseAmt(b.amount);
    if (!EMRE.test(em) || !amt) return J({ error: 'Isi email saat membeli dan nominal transfer persis.' }, 400);
    const fail = async (msg, st) => { for (const k of fk) await env.DB.prepare('INSERT INTO rl(k,t) VALUES(?,?)').bind(k, Date.now()).run().catch(() => { }); return J({ error: msg }, st); };
    const rows = (await env.DB.prepare("SELECT c.code, c.amount, c.created_at, pl.expires_at, pl.devs, pl.status, pl.pro_started_at FROM jp_code c JOIN jp_plan pl ON pl.code=c.code WHERE c.kind='month' AND LOWER(COALESCE(pl.email,c.email))=? AND c.amount=? ORDER BY pl.expires_at DESC LIMIT 10").bind(em, amt).all().catch(() => ({ results: [] }))).results;
    if (!rows.length) return fail('Tidak ditemukan paket dengan email & nominal itu. Periksa lagi (nominal persis termasuk 3 angka unik), atau hubungi CS HomeTech.', 404);
    const now = Date.now(), out = [];
    for (const r of rows) { let k = r; if (r.status == 'RENEWED') { const n = await env.DB.prepare("SELECT code, expires_at, devs, status, pro_started_at FROM jp_plan WHERE LOWER(email)=? AND status='ACTIVE' AND expires_at>? ORDER BY expires_at DESC").bind(em, now).first().catch(() => null); if (n) k = Object.assign({}, r, n); }
      if (k.status == 'ACTIVE' && k.expires_at > now && !out.some((x) => x.code == k.code)) { const d = String(k.devs || '').split(',').filter(Boolean).length; out.push({ code: k.code, until: k.expires_at, expires_at: k.expires_at, started: k.pro_started_at, devs: d, devices_used: d, max: 2 }); } }
    if (!out.length) return J({ error: 'Paket dari email & nominal ini sudah berakhir. Silakan perpanjang dengan membeli paket baru.', expired: 1 }, 410);
    return J(Object.assign({ ok: 1, list: out }, out[0]));
  }
  // slot perangkat penuh: lepaskan perangkat lama sendiri (kode + email pembeli), maks. 1× per masa paket
  if (p == '/api/hs/jpdf/release' && M == 'POST') {
    if (await limited(env, 'jprl:' + ip, 10, 36e5)) return J({ error: 'Terlalu banyak percobaan. Coba lagi 1 jam lagi.' }, 429);
    if (!DEVID) return J({ error: 'perangkat tidak dikenal' }, 400);
    const fk = ['jprf:' + ip, 'jprf:' + DEVID]; for (const k of fk) { const n = (await env.DB.prepare('SELECT COUNT(*) n FROM rl WHERE k=? AND t>?').bind(k, Date.now() - 9e5).first().catch(() => null)) || { n: 0 }; if (n.n >= 5) return J({ error: 'Terlalu banyak percobaan yang tidak cocok. Tunggu 15 menit, atau hubungi CS HomeTech.' }, 429); }
    const code = normCode(b.code), em = c(b.email, 80).toLowerCase().trim(); await relCol(env);
    const pl = await env.DB.prepare('SELECT * FROM jp_plan WHERE code=?').bind(code).first();
    if (!pl || pl.status != 'ACTIVE' || pl.expires_at < Date.now()) return J({ error: 'Paket tidak aktif.' }, 400);
    if (pl.devs == '@acct') return J({ error: 'Paket ini terhubung ke akun Google — kelola perangkat dengan masuk ke akun tersebut.' }, 400);
    if (!pl.email) return J({ error: 'Paket ini tidak punya email tercatat. Hubungi CS HomeTech untuk melepas perangkat lama.' }, 400);
    if (String(pl.email).toLowerCase() != em) { for (const k of fk) await env.DB.prepare('INSERT INTO rl(k,t) VALUES(?,?)').bind(k, Date.now()).run().catch(() => { }); return J({ error: 'Email tidak cocok dengan email saat membeli paket.' }, 403); }
    if ((pl.rel || 0) >= 1) return J({ error: 'Pelepasan perangkat mandiri sudah dipakai di masa paket ini. Hubungi CS HomeTech bila perlu bantuan.' }, 429);
    await env.DB.prepare('UPDATE jp_plan SET devs=?, rel=COALESCE(rel,0)+1 WHERE code=?').bind(DEVID, code).run();
    return J({ ok: 1, kind: 'month', code, until: pl.expires_at, started: pl.pro_started_at, devs: 1, max: 2 });
  }
  if (p == '/api/hs/jpdf/me' && M == 'POST' && SESS) { const a = await accessOf(env, DEVID, '', '', SESS.email), ac = await env.DB.prepare('SELECT name, pic, devs FROM jp_acct WHERE email=?').bind(SESS.email).first(); let sub = null; if (a.ok && a.code) { const pl = await env.DB.prepare('SELECT * FROM jp_plan WHERE code=?').bind(a.code).first(); sub = { status: 'ACTIVE', until: pl.expires_at, started: pl.pro_started_at, code: pl.code, devs: String((ac && ac.devs) || '').split(',').filter(Boolean).length, max: 2, email: true, acct: 1 }; } return J({ sub, acct: { email: SESS.email, name: ac && ac.name, pic: ac && ac.pic, devs: String((ac && ac.devs) || '').split(',').filter(Boolean).length, max: 2 } }); }
  if (p == '/api/hs/jpdf/me' && M == 'POST') { if (b && b.sess) { /* sesi kedaluwarsa/dikeluarkan */ } if (DEVID) { const now = Date.now(), pl = await env.DB.prepare("SELECT * FROM jp_plan WHERE status='ACTIVE' AND expires_at>? AND (',' || devs || ',') LIKE ? ORDER BY expires_at DESC").bind(now, '%,' + DEVID + ',%').first().catch(() => null); if (pl) { await relCol(env); const r = await env.DB.prepare('SELECT rel FROM jp_plan WHERE code=?').bind(pl.code).first().catch(() => null); return J({ sub: { status: 'ACTIVE', until: pl.expires_at, started: pl.pro_started_at, code: pl.code, devs: String(pl.devs || '').split(',').filter(Boolean).length, max: 2, email: !!pl.email, rel: (r && r.rel) || 0 } }); } } const a = DEVID ? await accessOf(env, DEVID, '', '') : { ok: 0 }; return J({ sub: a.ok && a.via == 'month' ? { status: 'ACTIVE', until: a.until, code: a.code } : null }); }
  if (p == '/api/hs/jpdf/pro' && M == 'POST') {
    if (await limited(env, 'jpp:' + ip, 20, 36e5)) return J({ error: 'Terlalu banyak percobaan. Coba lagi 1 jam lagi.' }, 429);
    const r = await proCheck(env, b.code, c(b.dev, 24).replace(/[^a-z0-9]/gi, ''));
    if (!r) return J({ error: 'Kode tidak ditemukan. Periksa lagi penulisannya.' }, 404);
    if (r.expired) return J({ error: 'Kode sudah habis masa berlakunya (' + new Date(r.until + 288e5).toISOString().slice(0, 10) + '). Perpanjang langganan untuk lanjut.' }, 410);
    if (r.full) return J({ error: 'Kode ini sudah dipakai di 2 perangkat lain. Minta admin mengatur ulang perangkat.' }, 409);
    return J({ ok: 1, until: r.until, name: r.name || '' });
  }
  if (p == '/api/hs/jpdf' && M == 'POST') {
    if (!EV.includes(b.ev)) return J({ ok: 1 });
    if (await limited(env, 'jpl:' + ip, 500, 36e5)) return J({ ok: 1 });
    await env.DB.prepare('INSERT INTO jp_log(t,ev,tool,what,pages,ms,n,err,dev,dv,os,inch,ip) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(Date.now(), b.ev, c(b.tool, 12), c(b.what || (b.enc ? 'kunci' : b.red ? 'sensor' : b.split ? 'pisah' : ''), 16), int(b.pages, 1e5), int(b.ms, 36e5), int(b.n != null ? b.n : b.files != null ? b.files : b.red, 1e6), c(b.err, 80), c(b.dev, 24).replace(/[^a-z0-9]/gi, ''), c(b.dv, 12), c(b.os, 30), c(b.inch, 8), c(ip, 45)).run();
    return J({ ok: 1 });
  }
  if (p != '/api/hs/jpdf/ai' || M != 'POST') return null;
  const PC = proCfg(C || {});
  const featAI = b.task == 'extract' ? 'batch' : 'ai'; if (PC.on && PC.feats.includes(featAI) && !(await accessOf(env, DEVID, JOB, b.pro, SESS && SESS.email)).ok) return J({ error: (featAI == 'batch' ? 'Faktur massal → Excel' : 'Asisten AI') + ' termasuk fitur JPDF Pro. Bayar dokumen ini atau aktifkan paket bulanan untuk memakainya.', pro: 1 }, 402);
  if (await limited(env, 'jpai:' + ip, PC.ai, 36e5)) return J({ error: `Batas pemakaian AI tercapai (${PC.ai}×/jam). Coba lagi nanti.`, quota: { left: 0, max: PC.ai } }, 429);
  const used = ((await env.DB.prepare('SELECT COUNT(*) c FROM rl WHERE k=? AND t>?').bind('jpai:' + ip, Date.now() - 36e5).first().catch(() => null)) || { c: 0 }).c, quota = { left: Math.max(0, PC.ai - used), max: PC.ai };
  const J0 = J; J = (o, st) => J0(Object.assign({ quota }, o), st);
  const task = b.task, ctx = c(b.ctx, 62000).replace(/[<>]/g, ' ');
  if (!ctx) return J({ error: 'Dokumen kosong' }, 400);
  const log = (what, err) => env.DB.prepare('INSERT INTO jp_log(t,ev,tool,what,n,err,dev,ip) VALUES(?,?,?,?,?,?,?,?)').bind(Date.now(), 'ai', 'ai', what, ctx.length, c(err, 80), c(b.dev, 24).replace(/[^a-z0-9]/gi, ''), c(ip, 45)).run().catch(() => { });
  try {
    if (task == 'tr') {
      const lang = c(b.lang, 20) || 'Inggris';
      const t = await brain(env, C, `Kamu penerjemah profesional. Terjemahkan teks dokumen ke bahasa ${lang}. Pertahankan angka, nama, nomor pasal, tanggal & istilah hukum dengan tepat. Jaga urutan & paragraf. Keluarkan HANYA hasil terjemahan tanpa komentar.`, ctx.slice(0, 7000), 2200);
      await log('tr'); return J({ answer: String(t || '').trim() });
    }
    if (task == 'extract') {
      const cols = (Array.isArray(b.cols) ? b.cols : []).map((x) => c(x, 40)).filter(Boolean).slice(0, 20); if (!cols.length) return J({ error: 'Kolom kosong' }, 400);
      const t = await brain(env, C, 'Kamu mengekstrak data dari faktur/nota/kuitansi Indonesia (teks hasil PDF/OCR, bisa berantakan). Jawab HANYA JSON valid.', `Ambil nilai untuk kolom: ${cols.map((x) => '"' + x + '"').join(', ')}.\nFormat jawaban persis: {"fields":{"<nama kolom>":{"value":"<nilai persis seperti di dokumen atau kosong>","conf":<0..1>}}}\nAturan: jangan mengarang; bila tidak ada isi "" dengan conf 0. Angka uang tulis tanpa "Rp" memakai format dokumen. conf = keyakinan nilai benar.\n\nDOKUMEN:\n${ctx.slice(0, 12000)}`, 900, 1);
      const j = parseJson(t) || {}; await log('extract'); return J({ fields: j.fields || {} });
    }
    const q = c(b.q, 600);
    const instr = task == 'sum' ? 'Buat ringkasan eksekutif dokumen ini (3-5 kalimat) dan 5-8 poin penting.' : task == 'audit' ? 'Audit dokumen ini seperti konsultan hukum/keuangan: sebutkan klausul atau bagian yang berisiko/merugikan, kewajiban & tenggat penting, denda/sanksi, dan hal yang perlu dinegosiasikan. Jangan memberi nasihat hukum final.' : `Jawab pertanyaan pengguna HANYA berdasarkan dokumen: "${q}". Jika jawabannya tidak ada di dokumen, katakan tidak ditemukan.`;
    const t = await brain(env, C, 'Kamu asisten dokumen JPDF. Dokumen diberi penanda halaman [[HAL n]]. Selalu sertakan sitasi: nomor halaman dan kutipan PERSIS (salin kata per kata, 6-25 kata) dari halaman tersebut. Jawab dalam bahasa Indonesia. Keluarkan HANYA JSON valid.',
      `${instr}\nFormat jawaban: {"answer":"<jawaban>","points":["<poin>"],"cites":[{"page":<nomor halaman>,"quote":"<kutipan persis>"}]}\n\nDOKUMEN:\n${ctx}`, 1500, 1);
    const j = parseJson(t); await log(task);
    if (!j) return J({ answer: String(t || '').replace(/```json|```/g, '').trim(), cites: [] });
    return J({ answer: c(j.answer, 6000), points: (j.points || []).slice(0, 12).map((x) => c(x, 400)), cites: (j.cites || []).slice(0, 8).map((x) => ({ page: int(x.page, 1e5), quote: c(x.quote, 400) })) });
  } catch (e) { await log(task, e.message); return J({ error: 'AI sedang sibuk — coba lagi sebentar' }, 503); }
}

export async function jpStats(env) {
  const d1 = Date.now() - 864e5, d7 = Date.now() - 7 * 864e5;
  try {
    const q = (w, ...a) => env.DB.prepare("SELECT COUNT(DISTINCT dev) dev, SUM(ev='simpan') sv, SUM(ev='ai') ai FROM jp_log" + w).bind(...a).first();
    const tot = await q(''), day = await q(' WHERE t>?', d1), wk = await q(' WHERE t>?', d7);
    const w = await env.DB.prepare("SELECT COUNT(*) n FROM jp_code WHERE status='PENDING' AND sent_at IS NOT NULL AND created_at>?").bind(Date.now() - 7 * 864e5).first().catch(() => null);
    const tv = await env.DB.prepare("SELECT COUNT(*) n FROM jp_code WHERE paid_via='percaya' AND status IN ('PAID','USED')").first().catch(() => null);
    return { wait: ((w && w.n) || 0) + ((tv && tv.n) || 0), check: (tv && tv.n) || 0, dev: tot.dev || 0, sv: tot.sv || 0, ai: tot.ai || 0, dev1: day.dev || 0, sv1: day.sv || 0, ai1: day.ai || 0, dev7: wk.dev || 0, sv7: wk.sv || 0 };
  } catch (e) { return null; }
}

const genCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(8)); let x = ''; r.forEach((v, i) => { x += A[v % A.length]; if (i == 3) x += '-'; }); return 'JP-' + x; };
export async function jpAdmin({ env, p, M, J, u, b, C, cfgSet }) {
  if (!p.startsWith('/api/admin/jpdf')) return null;
  // ---- pengaturan Pro ----
  if (p == '/api/admin/jpdf/cfg' && M == 'POST') {
    const f = (b.feats || []).filter((x) => PRO_FEATS[x]).join(',');
    await cfgSet(env, 'jp_pro_on', b.on ? '1' : '0'); await cfgSet(env, 'jp_pro_feats', f);
    if (b.bank != null) await cfgSet(env, 'bank_account_info', c(b.bank, 400)); await cfgSet(env, 'jp_uniq', b.uniq ? '1' : '0'); await cfgSet(env, 'jp_trust', b.trust ? '1' : '0'); if (b.gcid != null) await cfgSet(env, 'jp_gcid', c(b.gcid, 160).trim()); await cfgSet(env, 'active_plans', ['both', 'download', 'monthly'].includes(b.mode) ? b.mode : 'both');
    await cfgSet(env, 'pro_download_fee', Math.max(500, Math.round(+b.dl || 2000))); await cfgSet(env, 'monthly_pro_fee', Math.max(1000, Math.round(+b.month || 25000))); await cfgSet(env, 'monthly_duration_days', Math.max(1, Math.min(366, Math.round(+b.days || 30)))); await cfgSet(env, 'billing_mode', ['both', 'download', 'monthly'].includes(b.mode) ? b.mode : 'both');
    await cfgSet(env, 'jp_pro_buy', c(b.buy, 600)); await cfgSet(env, 'jp_pro_link', c(b.link, 200)); await cfgSet(env, 'jp_ai_hr', Math.max(5, Math.min(500, Math.round(+b.ai || 80))));
    if (b.on && !(C || {}).jp_pro_since) await cfgSet(env, 'jp_pro_since', Date.now());
    return J({ ok: 1 });
  }
  if (p == '/api/admin/jpdf/code' && M == 'POST') {
    if (b.act == 'new') { const months = Math.max(1, Math.min(24, Math.round(+b.months || 1))); let code = genCode(); for (let i = 0; i < 3 && (await env.DB.prepare('SELECT 1 FROM jp_pro WHERE code=?').bind(code).first()); i++) code = genCode(); await env.DB.prepare('INSERT INTO jp_pro(code,name,contact,dev,created,until,note) VALUES(?,?,?,?,?,?,?)').bind(code, c(b.name, 60), c(b.contact, 60), '', Date.now(), Date.now() + months * 30 * 864e5, c(b.note, 120)).run(); return J({ ok: 1, code }); }
    const code = c(b.code, 24); if (!code) return J({ error: 'kode kosong' }, 400);
    if (b.act == 'extend') { const months = Math.max(1, Math.min(24, Math.round(+b.months || 1))); const r = await env.DB.prepare('SELECT until FROM jp_pro WHERE code=?').bind(code).first(); if (!r) return J({ error: 'tidak ada' }, 404); await env.DB.prepare('UPDATE jp_pro SET until=? WHERE code=?').bind(Math.max(r.until, Date.now()) + months * 30 * 864e5, code).run(); return J({ ok: 1 }); }
    if (b.act == 'reset') { await env.DB.prepare("UPDATE jp_pro SET dev='' WHERE code=?").bind(code).run(); return J({ ok: 1 }); }
    if (b.act == 'del') { await env.DB.prepare('DELETE FROM jp_pro WHERE code=?').bind(code).run(); return J({ ok: 1 }); }
    return J({ error: 'aksi tidak dikenal' }, 400);
  }
  if (p == '/api/admin/jpdf/order' && M == 'POST') {
    const id = +b.id || 0, now = Date.now();
    if (b.act == 'paid') { const v = await env.DB.prepare("UPDATE jp_code SET paid_via='manual',ref=? WHERE id=? AND paid_via='percaya'").bind('admin:' + now, id).run(); if (v.meta.changes) return J({ ok: 1 }); const r = await jpPay(env, id, 'manual', 'admin:' + now); return J(r ? { ok: 1 } : { error: 'Tagihan tidak ditemukan / sudah diproses' }); }
    if (b.act == 'revoke') { const k = await env.DB.prepare('SELECT code, kind FROM jp_code WHERE id=?').bind(id).first(); if (!k) return J({ error: 'tidak ada' }, 404); await env.DB.prepare("UPDATE jp_code SET status='REVOKED' WHERE id=?").bind(id).run(); await env.DB.prepare('DELETE FROM jp_tok WHERE code=?').bind(k.code).run(); await env.DB.prepare("UPDATE jp_plan SET status='REVOKED',expires_at=? WHERE code=?").bind(now, k.code).run(); return J({ ok: 1 }); }
    if (b.act == 'cancel') { await env.DB.prepare("UPDATE jp_code SET status='CANCELLED' WHERE id=? AND is_used=0").bind(id).run(); return J({ ok: 1 }); }
    if (b.act == 'endplan') { await env.DB.prepare("UPDATE jp_plan SET status='CANCELLED',expires_at=? WHERE code=?").bind(now, c(b.code, 24)).run(); await env.DB.prepare("UPDATE jp_sub SET status='CANCELLED',pro_expires_at=? WHERE dev=?").bind(now, c(b.dev, 24)).run().catch(() => { }); return J({ ok: 1 }); }
    if (b.act == 'acctreset') { const em = c(b.code, 120).toLowerCase(); await env.DB.prepare("UPDATE jp_acct SET devs='', swaps=0 WHERE email=?").bind(em).run(); await env.DB.prepare('DELETE FROM jp_sess WHERE email=?').bind(em).run(); return J({ ok: 1 }); }
    if (b.act == 'resetdev') { await env.DB.prepare("UPDATE jp_plan SET devs='' WHERE code=?").bind(c(b.code, 24)).run(); return J({ ok: 1 }); }
    return J({ error: 'aksi tidak dikenal' }, 400);
  }
  if (M != 'GET') return null;
  const q = (s, ...a) => env.DB.prepare(s).bind(...a).all().then((r) => r.results).catch(() => []);
  // ---- detail satu perangkat ----
  if (p == '/api/admin/jpdf/dev') {
    const dev = c(u.searchParams.get('dev'), 24).replace(/[^a-z0-9]/gi, ''); if (!dev) return J({ error: 'dev kosong' }, 400);
    const sum = await env.DB.prepare("SELECT MIN(t) first, MAX(t) last, COUNT(*) n, SUM(ev='buka') opens, SUM(ev='simpan') sv, SUM(ev='ai') ai, SUM(ev='gagal') fail, MAX(pages) pages, SUM(CASE WHEN ev='buka' THEN pages ELSE 0 END) tpages, MAX(dv) dv, MAX(os) os, MAX(inch) inch, COUNT(DISTINCT CAST((t+28800000)/86400000 AS INT)) days FROM jp_log WHERE dev=?").bind(dev).first();
    const tools = await q("SELECT tool, COUNT(*) n FROM jp_log WHERE dev=? AND ev='pilih' AND tool<>'' GROUP BY tool ORDER BY n DESC", dev);
    const acts = await q("SELECT CASE WHEN ev='ai' THEN 'ai:' || COALESCE(what,'') ELSE ev END k, COUNT(*) n FROM jp_log WHERE dev=? AND ev NOT IN ('pilih','kunjung') GROUP BY k ORDER BY n DESC", dev);
    const ips = await q('SELECT ip, COUNT(*) n, MAX(t) last FROM jp_log WHERE dev=? GROUP BY ip ORDER BY last DESC LIMIT 5', dev);
    const log = await q('SELECT t, ev, tool, what, pages, ms, n, err FROM jp_log WHERE dev=? ORDER BY t DESC LIMIT 300', dev);
    const pro = await q("SELECT code, name, until FROM jp_pro WHERE ',' || dev || ',' LIKE ?", '%,' + dev + ',%');
    const sub = await env.DB.prepare("SELECT code, devs, email, status, pro_started_at, expires_at FROM jp_plan WHERE (',' || devs || ',') LIKE ? ORDER BY expires_at DESC").bind('%,' + dev + ',%').first().catch(() => null), orders = await q('SELECT id, code, kind, amount, status, is_used, created_at, paid_at, used_at FROM jp_code WHERE dev=? OR used_by=? ORDER BY id DESC LIMIT 30', dev, dev);
    return J({ dev, sum, tools, acts, ips: ips.map((x) => Object.assign(x, { ip: maskIp(x.ip) })), log, pro, sub, orders });
  }
  const st = (await jpStats(env)) || {};
  const d30 = Date.now() - 30 * 864e5;
  const tools = await q("SELECT CASE WHEN ev='ai' THEN 'ai:' || COALESCE(what,'') ELSE ev END k, COUNT(*) n, COUNT(DISTINCT dev) u FROM jp_log WHERE t>? AND ev NOT IN ('kunjung','pilih') GROUP BY k ORDER BY n DESC", d30);
  const used = await q("SELECT tool, COUNT(DISTINCT dev) u FROM jp_log WHERE t>? AND ev='pilih' GROUP BY tool ORDER BY u DESC", d30);
  const dv = await q('SELECT dv, COUNT(DISTINCT dev) n FROM jp_log WHERE t>? AND dv<>\'\' GROUP BY dv ORDER BY n DESC', d30);
  const errs = await q("SELECT err, COUNT(*) n FROM jp_log WHERE err<>'' AND t>? GROUP BY err ORDER BY n DESC LIMIT 8", d30);
  const days = await q("SELECT CAST((t+28800000)/86400000 AS INT) d, COUNT(DISTINCT dev) u, SUM(ev='simpan') sv FROM jp_log WHERE t>? GROUP BY d ORDER BY d", Date.now() - 14 * 864e5);
  const devs = await q("SELECT dev, MIN(t) first, MAX(t) last, SUM(ev='buka') opens, SUM(ev='simpan') sv, SUM(ev='ai') ai, SUM(ev='gagal') fail, MAX(pages) pages, MAX(dv) dv, MAX(os) os, MAX(inch) inch, COUNT(DISTINCT CAST((t+28800000)/86400000 AS INT)) days, (SELECT tool FROM jp_log j2 WHERE j2.dev=j.dev AND tool<>'' ORDER BY t DESC LIMIT 1) tool, (SELECT ip FROM jp_log j3 WHERE j3.dev=j.dev ORDER BY t DESC LIMIT 1) ip FROM jp_log j WHERE dev<>'' GROUP BY dev ORDER BY last DESC LIMIT 200");
  const qq = c(u && u.searchParams.get('q'), 30).replace(/[^a-z0-9]/gi, '');
  const log = await q("SELECT t, ev, tool, what, pages, ms, n, err, dev, dv, os FROM jp_log WHERE ev NOT IN ('pilih') " + (qq ? 'AND dev LIKE ? ' : '') + 'ORDER BY t DESC LIMIT 200', ...(qq ? [qq + '%'] : []));
  // kesiapan berbayar: pengguna aktif (≥2 hari berbeda) & pemakai fitur Pro dalam 30 hari
  const act30 = (await env.DB.prepare('SELECT COUNT(*) n FROM (SELECT dev FROM jp_log WHERE t>? AND dev<>\'\' GROUP BY dev HAVING COUNT(DISTINCT CAST((t+28800000)/86400000 AS INT))>=2)').bind(d30).first().catch(() => null)) || { n: 0 };
  const proUse = await q("SELECT tool, COUNT(DISTINCT dev) u FROM jp_log WHERE t>? AND ((ev='pilih' AND tool IN ('ai','compare','batch','conv')) OR ev IN ('ai','pii','banding','batch')) GROUP BY tool", d30);
  const codes = await q('SELECT code, name, contact, dev, created, until, note, used, last FROM jp_pro ORDER BY created DESC LIMIT 300');
  const orders = await q('SELECT id, code, kind, amount, duration_days, dev, file_job_id, status, is_used, used_at, used_by, created_at, paid_at, paid_via, sent_at, sender, email FROM jp_code ORDER BY (paid_via=\'percaya\' AND status IN (\'PAID\',\'USED\')) DESC, (sent_at IS NOT NULL AND status=\'PENDING\') DESC, id DESC LIMIT 200');
  const accts = await q('SELECT email, name, devs, created, last, swaps FROM jp_acct ORDER BY last DESC LIMIT 200');
  await relCol(env); const plans = await q('SELECT code, devs, email, status, pro_started_at, expires_at, rel FROM jp_plan ORDER BY expires_at DESC LIMIT 200');
  const m30 = Date.now() - 30 * 864e5, inc = (await env.DB.prepare("SELECT SUM(amount) s, COUNT(*) n, SUM(kind='dl') ndl, SUM(kind='month') nm FROM jp_code WHERE status IN ('PAID','USED') AND COALESCE(paid_via,'')!='percaya' AND COALESCE(is_test,0)=0 AND COALESCE(paid_at,used_at)>?").bind(m30).first().catch(() => null)) || {};
  return J(Object.assign(st, { tools, used, dv, errs, days, devs: devs.map((x) => Object.assign(x, { ip: maskIp(x.ip) })), log, act30: act30.n, proUse, pro: proCfg(C || {}), feats: PRO_FEATS, codes: codes.map((x) => Object.assign(x, { devs: x.dev ? x.dev.split(',').length : 0, dev: undefined })), orders: orders.map((o) => Object.assign(o, { expired: o.status == 'PENDING' && Date.now() - o.created_at > CODE_TTL })), plans, accts: accts.map((x) => Object.assign(x, { devs: String(x.devs || '').split(',').filter(Boolean).length })), gcid: (C || {}).jp_gcid || '', inc30: { sum: inc.s || 0, n: inc.n || 0, dl: inc.ndl || 0, month: inc.nm || 0 }, bankSet: !!(C || {}).pay_bank, autoPay: !!((C || {}).pay_moota || (C || {}).pay_key) }));
}
