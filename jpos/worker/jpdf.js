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
  "CREATE TABLE IF NOT EXISTS jp_sub(dev TEXT PRIMARY KEY,status TEXT DEFAULT 'ACTIVE',pro_started_at INTEGER,pro_expires_at INTEGER,order_id INTEGER,t INTEGER)"
];
const ORDER_TTL = 24 * 36e5, TOKEN_TTL = 24 * 36e5;
// ---------- JPDF Pro: harga, fitur yang dikunci, kode langganan ----------
export const PRO_FEATS = { edtxt: 'Edit teks asli', pii: 'Deteksi data pribadi otomatis + OCR', conv: 'Ekspor Excel/Word/gambar/OCR', ai: 'Asisten AI dokumen', compare: 'Bandingkan dua versi', batch: 'Faktur massal → Excel' };
export function proCfg(C) {
  const feats = String(C.jp_pro_feats || 'edtxt,pii,conv,ai,compare,batch').split(',').filter((x) => PRO_FEATS[x]), month = Math.max(1000, +C.monthly_pro_fee || 25000);
  return { on: C.jp_pro_on == '1', dl: Math.max(500, +C.pro_download_fee || 2000), month, price: month, days: Math.max(1, Math.min(366, +C.monthly_duration_days || 30)), mode: ['both', 'download', 'monthly'].includes(C.billing_mode) ? C.billing_mode : 'both', feats, bank: C.pay_bank || '', auto: !!(C.pay_moota || C.pay_key), buy: C.jp_pro_buy || 'Transfer sesuai nominal persis (termasuk 3 angka terakhir) agar pembayaran terdeteksi otomatis. Butuh bantuan? Chat CS HomeTech.', link: C.jp_pro_link || '/promo/', ai: Math.max(5, +C.jp_ai_hr || 80) };
}
// ---------- tagihan & pembayaran ----------
async function uniqAmount(env, base) {
  for (let i = 0; i < 40; i++) { const code = 1 + Math.floor(Math.random() * 499), amount = base + code; const a = await env.DB.prepare("SELECT 1 FROM jp_order WHERE status='PENDING' AND amount=? AND t>?").bind(amount, Date.now() - ORDER_TTL).first(), b = await env.DB.prepare("SELECT 1 FROM inv WHERE status='tunggu' AND amount=?").bind(amount).first().catch(() => null); if (!a && !b) return { code, amount }; }
  return { code: 0, amount: base };
}
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');
// tandai lunas (dipanggil webhook mutasi bank atau tombol Head Admin)
export async function jpPay(env, id, via, ref) {
  const o = await env.DB.prepare("SELECT * FROM jp_order WHERE id=? AND status='PENDING'").bind(id).first(); if (!o) return null; const now = Date.now();
  if (o.kind == 'month') { const cur = await env.DB.prepare('SELECT * FROM jp_sub WHERE dev=?').bind(o.dev).first(), start = cur && cur.pro_expires_at > now ? cur.pro_started_at : now, exp = Math.max(now, cur && cur.pro_expires_at || 0) + (o.days || 30) * 864e5;
    await env.DB.batch([env.DB.prepare("UPDATE jp_order SET status='PAID',paid_t=?,via=?,ref=? WHERE id=?").bind(now, c(via, 30), c(ref, 80), id), env.DB.prepare("INSERT INTO jp_sub(dev,status,pro_started_at,pro_expires_at,order_id,t) VALUES(?,'ACTIVE',?,?,?,?) ON CONFLICT(dev) DO UPDATE SET status='ACTIVE',pro_started_at=excluded.pro_started_at,pro_expires_at=excluded.pro_expires_at,order_id=excluded.order_id,t=excluded.t").bind(o.dev, start, exp, id, now)]);
    return { ...o, exp }; }
  const tok = rnd(16); await env.DB.prepare("UPDATE jp_order SET status='PAID',paid_t=?,via=?,ref=?,download_token=?,token_expires_at=? WHERE id=?").bind(now, c(via, 30), c(ref, 80), tok, now + TOKEN_TTL, id).run(); return { ...o, tok };
}
// cocokkan mutasi masuk dengan pesanan JPDF (dipakai webhook pembayaran yang sudah ada)
export async function jpPayMatch(env, amt, via, ref) {
  if (await env.DB.prepare('SELECT 1 FROM jp_order WHERE ref=?').bind(ref).first().catch(() => null)) return { dup: 1 };
  const L = (await env.DB.prepare("SELECT id FROM jp_order WHERE status='PENDING' AND amount=? AND t>?").bind(amt, Date.now() - ORDER_TTL).all().catch(() => ({ results: [] }))).results;
  if (L.length != 1) return null; const r = await jpPay(env, L[0].id, via, ref); return r ? { jp: L[0].id, ok: 1 } : null;
}
// urutan cek saat unduh: 1) paket bulanan aktif  2) pesanan job ini sudah PAID & token berlaku  3) perlu bayar
async function accessOf(env, dev, job, code) {
  const now = Date.now();
  if (dev) { const s = await env.DB.prepare('SELECT * FROM jp_sub WHERE dev=?').bind(dev).first(); if (s && s.status == 'ACTIVE' && s.pro_expires_at > now) return { ok: 1, via: 'month', until: s.pro_expires_at }; }
  if (code) { const r = await proCheck(env, code, dev); if (r && r.ok) return { ok: 1, via: 'code', until: r.until }; }
  if (job) { const o = await env.DB.prepare("SELECT * FROM jp_order WHERE file_job_id=? AND kind='dl' AND status='PAID' AND token_expires_at>? ORDER BY id DESC").bind(job, now).first(); if (o && o.dev == dev) return { ok: 1, via: 'dl', token: o.download_token, until: o.token_expires_at }; }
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
  if (p == '/api/hs/jpdf/cfg') { const P = proCfg(C || {}); delete P.bank; return J({ pro: P, feats: PRO_FEATS }); }
  // cek hak unduh
  if (p == '/api/hs/jpdf/dl' && M == 'POST') { const P = proCfg(C || {}); if (!P.on) return J({ ok: 1, free: 1 }); const a = await accessOf(env, DEVID, JOB, b.code); return J(a.ok ? a : { ok: 0, need: 1, mode: P.mode, dl: P.dl, month: P.month, days: P.days }); }
  // buat tagihan
  if (p == '/api/hs/jpdf/order' && M == 'POST') {
    const P = proCfg(C || {}); if (!P.on) return J({ error: 'Saat ini semua fitur gratis' }, 400); if (!DEVID) return J({ error: 'perangkat tidak dikenal' }, 400);
    const kind = b.kind == 'month' ? 'month' : 'dl'; if ((kind == 'month' && P.mode == 'download') || (kind == 'dl' && P.mode == 'monthly')) return J({ error: 'Pilihan pembayaran ini sedang tidak tersedia' }, 400); if (kind == 'dl' && !JOB) return J({ error: 'job kosong' }, 400);
    if (await limited(env, 'jpo:' + ip, 15, 36e5)) return J({ error: 'Terlalu banyak tagihan dibuat. Coba lagi nanti.' }, 429);
    const old = await env.DB.prepare("SELECT * FROM jp_order WHERE dev=? AND kind=? AND status='PENDING' AND t>? AND (kind='month' OR file_job_id=?) ORDER BY id DESC").bind(DEVID, kind, Date.now() - ORDER_TTL, JOB).first();
    if (old) return J({ order: { id: old.id, kind, amount: old.amount, t: old.t, ttl: ORDER_TTL }, bank: P.bank, auto: P.auto, buy: P.buy });
    const base = kind == 'month' ? P.month : P.dl, u = await uniqAmount(env, base), r = await env.DB.prepare('INSERT INTO jp_order(kind,dev,file_job_id,base,code,amount,status,t,days) VALUES(?,?,?,?,?,?,?,?,?)').bind(kind, DEVID, JOB, base, u.code, u.amount, 'PENDING', Date.now(), P.days).run();
    return J({ order: { id: r.meta.last_row_id, kind, amount: u.amount, t: Date.now(), ttl: ORDER_TTL }, bank: P.bank, auto: P.auto, buy: P.buy });
  }
  // status tagihan (dicek berkala oleh JPDF)
  if (p == '/api/hs/jpdf/order/st' && M == 'POST') { const o = await env.DB.prepare('SELECT * FROM jp_order WHERE id=? AND dev=?').bind(+b.id || 0, DEVID).first(); if (!o) return J({ error: 'tidak ada' }, 404); if (o.status == 'PENDING' && Date.now() - o.t > ORDER_TTL) { await env.DB.prepare("UPDATE jp_order SET status='EXPIRED' WHERE id=?").bind(o.id).run(); o.status = 'EXPIRED'; } const sub = o.kind == 'month' && o.status == 'PAID' ? await env.DB.prepare('SELECT pro_expires_at FROM jp_sub WHERE dev=?').bind(DEVID).first() : null; return J({ status: o.status, kind: o.kind, token: o.status == 'PAID' ? o.download_token : undefined, until: sub ? sub.pro_expires_at : o.token_expires_at }); }
  // status langganan perangkat ini
  if (p == '/api/hs/jpdf/me' && M == 'POST') { const s = DEVID ? await env.DB.prepare('SELECT * FROM jp_sub WHERE dev=?').bind(DEVID).first() : null; return J({ sub: s ? { status: s.pro_expires_at > Date.now() ? 'ACTIVE' : 'EXPIRED', started: s.pro_started_at, until: s.pro_expires_at } : null }); }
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
  const featAI = b.task == 'extract' ? 'batch' : 'ai'; if (PC.on && PC.feats.includes(featAI) && !(await accessOf(env, DEVID, JOB, b.pro)).ok) return J({ error: (featAI == 'batch' ? 'Faktur massal → Excel' : 'Asisten AI') + ' termasuk fitur JPDF Pro. Bayar dokumen ini atau aktifkan paket bulanan untuk memakainya.', pro: 1 }, 402);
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
    return { dev: tot.dev || 0, sv: tot.sv || 0, ai: tot.ai || 0, dev1: day.dev || 0, sv1: day.sv || 0, ai1: day.ai || 0, dev7: wk.dev || 0, sv7: wk.sv || 0 };
  } catch (e) { return null; }
}

const genCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(8)); let x = ''; r.forEach((v, i) => { x += A[v % A.length]; if (i == 3) x += '-'; }); return 'JP-' + x; };
export async function jpAdmin({ env, p, M, J, u, b, C, cfgSet }) {
  if (!p.startsWith('/api/admin/jpdf')) return null;
  // ---- pengaturan Pro ----
  if (p == '/api/admin/jpdf/cfg' && M == 'POST') {
    const f = (b.feats || []).filter((x) => PRO_FEATS[x]).join(',');
    await cfgSet(env, 'jp_pro_on', b.on ? '1' : '0'); await cfgSet(env, 'jp_pro_feats', f);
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
    const id = +b.id || 0; if (b.act == 'paid') { const r = await jpPay(env, id, 'manual', 'admin:' + Date.now()); return J(r ? { ok: 1 } : { error: 'Tagihan tidak ditemukan / sudah diproses' }); }
    if (b.act == 'cancel') { await env.DB.prepare("UPDATE jp_order SET status='CANCELLED' WHERE id=? AND status='PENDING'").bind(id).run(); return J({ ok: 1 }); }
    if (b.act == 'endsub') { await env.DB.prepare("UPDATE jp_sub SET status='CANCELLED',pro_expires_at=? WHERE dev=?").bind(Date.now(), c(b.dev, 24)).run(); return J({ ok: 1 }); }
    if (b.act == 'addsub') { const dev = c(b.dev, 24).replace(/[^a-z0-9]/gi, ''), days = Math.max(1, Math.min(366, +b.days || 30)), now = Date.now(), cur = await env.DB.prepare('SELECT * FROM jp_sub WHERE dev=?').bind(dev).first(), exp = Math.max(now, cur && cur.pro_expires_at || 0) + days * 864e5; await env.DB.prepare("INSERT INTO jp_sub(dev,status,pro_started_at,pro_expires_at,order_id,t) VALUES(?,'ACTIVE',?,?,0,?) ON CONFLICT(dev) DO UPDATE SET status='ACTIVE',pro_expires_at=excluded.pro_expires_at,t=excluded.t").bind(dev, now, exp, now).run(); return J({ ok: 1 }); }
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
    const sub = await env.DB.prepare('SELECT * FROM jp_sub WHERE dev=?').bind(dev).first().catch(() => null), orders = await q('SELECT id, kind, amount, status, t, paid_t, via FROM jp_order WHERE dev=? ORDER BY id DESC LIMIT 30', dev);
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
  await env.DB.prepare("UPDATE jp_order SET status='EXPIRED' WHERE status='PENDING' AND t<?").bind(Date.now() - ORDER_TTL).run().catch(() => { });
  const orders = await q('SELECT id, kind, dev, file_job_id, amount, status, t, paid_t, via FROM jp_order ORDER BY id DESC LIMIT 150');
  const subs = await q('SELECT dev, status, pro_started_at, pro_expires_at, order_id FROM jp_sub ORDER BY pro_expires_at DESC LIMIT 200');
  const m30 = Date.now() - 30 * 864e5, inc = (await env.DB.prepare("SELECT SUM(amount) s, COUNT(*) n, SUM(kind='dl') ndl, SUM(kind='month') nm FROM jp_order WHERE status='PAID' AND paid_t>?").bind(m30).first().catch(() => null)) || {};
  return J(Object.assign(st, { tools, used, dv, errs, days, devs: devs.map((x) => Object.assign(x, { ip: maskIp(x.ip) })), log, act30: act30.n, proUse, pro: proCfg(C || {}), feats: PRO_FEATS, codes: codes.map((x) => Object.assign(x, { devs: x.dev ? x.dev.split(',').length : 0, dev: undefined })), orders, subs, inc30: { sum: inc.s || 0, n: inc.n || 0, dl: inc.ndl || 0, month: inc.nm || 0 }, bankSet: !!(C || {}).pay_bank, autoPay: !!((C || {}).pay_moota || (C || {}).pay_key) }));
}
