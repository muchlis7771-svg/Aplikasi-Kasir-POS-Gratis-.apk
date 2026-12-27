// ============ HEAD ADMIN: SATU SUMBER DATA ============
// Semua angka (badge, berlangganan aktif, omzet, tagihan), transaksi gabungan, pipeline leads, inbox, log cron & audit
// dihitung di sini supaya Ringkasan, Transaksi, dan J-POS Toko tidak pernah menampilkan angka berbeda.
// Endpoint admin lama tetap hidup; modul ini hanya menambah dan memanggil fungsi yang sudah ada.
import { PRODS, agentCfg, hubApps } from './agent.js';
import { invPay } from './hq.js';
import { jpAdmin } from './jpdf.js';
import { slAdmin, slCfg, APPNAME } from './sales.js';
import { siteKb } from './cs.js';
import { ibCfg } from './inbound.js';
import { lifeCfg, normPhone } from './life.js';
import { audit, actorOf } from './audit.js';
import { gwCfg } from './gateway.js';
import { wday } from './usage.js';
import { all, one, storeStat, money, PAIDSQL, DAY } from './stat.js';

export const HASCHEMA = [
  'CREATE TABLE IF NOT EXISTS audit_logs(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,actor TEXT,action TEXT,target TEXT,detail TEXT,ip TEXT)',
  'CREATE INDEX IF NOT EXISTS audit_logs_t ON audit_logs(t)',
  'CREATE TABLE IF NOT EXISTS cron_logs(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,job TEXT,ok INTEGER,ms INTEGER,how TEXT,det TEXT)',
  'CREATE INDEX IF NOT EXISTS cron_logs_j ON cron_logs(job,t)',
  'CREATE TABLE IF NOT EXISTS ai_usage(day TEXT NOT NULL,prov TEXT NOT NULL,kind TEXT NOT NULL,n INTEGER DEFAULT 0,err INTEGER DEFAULT 0,PRIMARY KEY(day,prov,kind))',
  'CREATE TABLE IF NOT EXISTS pay_events(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,prov TEXT,ref TEXT,invoice TEXT,amount INTEGER,status TEXT,ok INTEGER,det TEXT)',
  'CREATE TABLE IF NOT EXISTS ha_seen(k TEXT PRIMARY KEY,seq INTEGER,t INTEGER)', // percakapan yang ditandai selesai sampai pesan ke-N
];
const PAYCOL = ['payment_method TEXT', 'unique_code INTEGER', 'proof_url TEXT', 'invoice_number TEXT', 'verified_by TEXT', 'verified_at INTEGER', 'admin_note TEXT', 'is_test INTEGER'];
export const HAALTER = [
  ...['inv', 'jp_code', 'unified_orders'].flatMap((t) => PAYCOL.map((c) => `${t} ADD COLUMN ${c}`)), // kolom yang sudah ada otomatis dilewati
  ...['agent_leads', 'ib_leads', 'leads', 'projreq', 'dlleads'].flatMap((t) => [`${t} ADD COLUMN is_test INTEGER`, `${t} ADD COLUMN archived INTEGER DEFAULT 0`]),
  'cs_esc ADD COLUMN topic TEXT', 'cs_esc ADD COLUMN hits INTEGER DEFAULT 1', 'cs_esc ADD COLUMN archived INTEGER DEFAULT 0',
  'hs_cust ADD COLUMN opt_out INTEGER DEFAULT 0', 'chat ADD COLUMN auto INTEGER', 'referrals ADD COLUMN bonus TEXT', 'referrals ADD COLUMN bonus_t INTEGER',
];
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const ORIGIN0 = 'https://aplikasi-kasir-pos-gratis--apk.muchlis7771.workers.dev';
export const mask = (v) => { v = String(v || ''); return !v ? '' : v.length < 12 ? '••••' : v.slice(0, 3) + '••••' + v.slice(-3); };
// awal rentang waktu: 1 = sejak 00.00 WITA hari ini, 7/30 = N hari terakhir, 0 = semua
export function rangeFrom(r, now = Date.now()) { r = +r || 0; if (r == 1) { const d = new Date(now + 288e5); d.setUTCHours(0, 0, 0, 0); return d.getTime() - 288e5; } return r > 0 ? now - r * DAY : 0; }

// ---------- data uji ----------
const TNAME = /^\s*(tes|test|testing|penguji|dummy|asdf+|qwerty)\b/i, TTXT = /\bPENGUJI\b|\[tes(t)?\]/;
export const isTest = (name, txt) => (TNAME.test(name || '') || TTXT.test((name || '') + ' ' + (txt || '')) ? 1 : 0);
const TCOL = { agent_leads: ['author', 'txt'], ib_leads: ['uname', 'txt'], leads: ['name', 'note'], projreq: ['name', 'note'], dlleads: ['name', "''"], unified_orders: ['user_name', "''"] };
// baris baru (is_test masih NULL) dinilai sekali; setelah admin menekan "Tandai/Batalkan uji" nilainya tidak ditimpa lagi
export async function markTests(env) {
  for (const [tb, [n, x]] of Object.entries(TCOL)) {
    const L = await all(env, `SELECT id,${n} n,${x} x FROM ${tb} WHERE is_test IS NULL ORDER BY id DESC LIMIT 400`); if (!L.length) continue;
    const bad = L.filter((r) => isTest(r.n, r.x)).map((r) => r.id), ok = L.filter((r) => !isTest(r.n, r.x)).map((r) => r.id), st = [];
    for (const [v, ids] of [[1, bad], [0, ok]]) for (let i = 0; i < ids.length; i += 80) { const c = ids.slice(i, i + 80); st.push(env.DB.prepare(`UPDATE ${tb} SET is_test=${v} WHERE id IN (${c.map(() => '?').join(',')})`).bind(...c)); }
    if (st.length) await env.DB.batch(st);
  }
}

// ---------- transaksi gabungan ----------
const APPN = { ...APPNAME, jpdf: 'JPDF', custom: 'Proyek' };
const isProj = (a) => a == 'custom' || a == 'lain';
const JPTTL = 7 * DAY;
export const invNo = (src, r) => r.invoice_number || `HT-${new Date((r.t || r.created_at || 0) + 288e5).toISOString().slice(2, 7).replace('-', '')}-${src.toUpperCase()}${r.id}`;
// st: verif = perlu tindakan admin · wait = menunggu pembeli transfer · paid · void · exp
export async function txAll(env, from = 0) {
  const now = Date.now();
  const [I, P, U] = await Promise.all([
    all(env, 'SELECT i.*,s.name sname,s.phone sphone,s.owner FROM inv i LEFT JOIN stores s ON s.id=i.store_id WHERE i.t>=? ORDER BY i.id DESC LIMIT 1500', from),
    all(env, 'SELECT id,code,kind,amount,duration_days,dev,status,created_at,paid_at,used_at,paid_via,sent_at,sender,email,payment_method,unique_code,proof_url,invoice_number,verified_by,verified_at,admin_note,is_test FROM jp_code WHERE created_at>=? ORDER BY id DESC LIMIT 1500', from),
    all(env, 'SELECT * FROM unified_orders WHERE created_at>=? ORDER BY id DESC LIMIT 1500', from),
  ]);
  const c = (src, r, o) => ({ src, id: r.id, key: src + ':' + r.id, inv: invNo(src, r), amount: r.amount || 0, proof: r.proof_url || '', by: r.verified_by || '', vt: r.verified_at || 0, note: r.admin_note || '', test: r.is_test ? 1 : 0, ...o });
  const L = [
    ...I.map((r) => c('inv', r, { app: 'jpos', name: r.sname || r.store_id, sub: r.owner || '', phone: r.sphone || '', store: r.store_id, tier: r.tier, item: `${r.months || 1} bulan`, code: r.code || 0, st: { tunggu: 'verif', lunas: 'paid', batal: 'void', kedaluwarsa: 'exp' }[r.status] || 'void', t: r.t, pt: r.paid_t || 0, via: r.payment_method || (r.via ? { manual: 'Transfer', moota: 'Moota (otomatis)', webhook: 'Cek mutasi (otomatis)' }[r.via] || r.via : 'Transfer') })),
    ...P.map((r) => { const trust = r.paid_via == 'percaya' && ['PAID', 'USED'].includes(r.status), old = r.status == 'PENDING' && now - r.created_at > JPTTL;
      return c('jp', r, { app: 'jpdf', name: r.sender || r.email || 'Pembeli ' + String(r.dev || '').slice(0, 8), sub: r.email || '', phone: '', dev: r.dev || '', item: r.kind == 'month' ? `Paket ${r.duration_days || 30} hari` : 'Per unduhan', code: r.unique_code || 0, access: r.code, live: trust ? 1 : 0, st: trust ? 'verif' : ['PAID', 'USED'].includes(r.status) ? 'paid' : r.status == 'PENDING' ? (old ? 'exp' : r.sent_at ? 'verif' : 'wait') : 'void', t: r.created_at, pt: r.paid_at || r.used_at || 0, via: r.payment_method || (trust ? 'Transfer (belum dicek)' : 'Transfer') }); }),
    ...U.map((r) => c('uo', r, { app: isProj(r.app_code) ? 'custom' : r.app_code || 'custom', name: r.user_name || '-', sub: '', phone: r.user_wa || '', item: r.package_name || '-', days: r.duration_days || 0, code: r.unique_code || 0, access: r.access_code || '', st: { pending: 'verif', approved: 'paid', rejected: 'void' }[r.status] || 'void', t: r.created_at, pt: r.approved_at || 0, via: r.payment_method || 'Transfer', note: r.admin_note || r.note || '' })),
  ];
  return L.sort((a, b) => (b.st == 'verif') - (a.st == 'verif') || b.t - a.t);
}
async function txCount(env) { // antrean verifikasi per aplikasi — dasar badge, Ringkasan & kartu "Tagihan menunggu"
  const now = Date.now(), r = await all(env, `SELECT app,COUNT(*) n,SUM(a) s,MIN(t) t FROM (
    SELECT 'jpos' app,amount a,t FROM inv WHERE status='tunggu' AND t>=?1 AND COALESCE(is_test,0)=0
    UNION ALL SELECT 'jpdf',amount,created_at FROM jp_code WHERE COALESCE(is_test,0)=0 AND ((paid_via='percaya' AND status IN('PAID','USED')) OR (status='PENDING' AND sent_at IS NOT NULL AND created_at>?2))
    UNION ALL SELECT CASE WHEN app_code IN('custom','lain') OR app_code IS NULL THEN 'custom' ELSE app_code END,amount,created_at FROM unified_orders WHERE status='pending' AND COALESCE(is_test,0)=0) GROUP BY app`, now - 3 * DAY, now - JPTTL);
  return { n: r.reduce((a, x) => a + x.n, 0), s: r.reduce((a, x) => a + (x.s || 0), 0), old: r.length ? Math.min(...r.map((x) => x.t)) : 0, per: Object.fromEntries(r.map((x) => [x.app, { n: x.n, s: x.s || 0 }])) };
}

// ---------- pipeline leads ----------
const SRCG = (s) => { s = String(s || ''); return s.startsWith('site:unduh') ? 'app' : s.startsWith('site:') ? 'web' : s.startsWith('tg:') ? 'tg' : s.startsWith('tempel:') ? 'sosmed' : 'cari'; };
const SRCT = (s) => { s = String(s || ''); const m = { 'site:pesan': 'Form pemesanan', 'site:projek': 'Form projek', 'site:unduh': 'Unduhan APK', 'site:chat': 'Chat website' }[s]; return m || (s.startsWith('tg:') ? 'Telegram ' + s.slice(3) : s.startsWith('web:') ? 'Pencarian ' + s.slice(4) : s.startsWith('reddit:') ? 'Reddit r/' + s.slice(7) : s.startsWith('tempel:') ? 'Tempel ' + s.slice(7) : s); };
const AGS = { baru: 'baru', dikontak: 'proses', balas: 'proses', deal: 'deal', abaikan: 'abaikan' }, IBS = { baru: 'baru', dibalas: 'proses', deal: 'deal', abaikan: 'abaikan' }, LDS = { baru: 'baru', dihubungi: 'proses', diproses: 'proses', deal: 'deal', selesai: 'deal', batal: 'abaikan' };
export async function leadAll(env, C, from = 0) {
  const cur = (k) => +C['agent_c_' + k] || 0;
  const [A, I, L, P, D] = await Promise.all([
    all(env, 'SELECT id,h,t,src,url,author,phone,txt,prod,score,summary,draft,ai,st,note,is_test,archived FROM agent_leads WHERE t>=? ORDER BY id DESC LIMIT 1500', from),
    all(env, 'SELECT id,t,src,kind,uid,uname,url,txt,prod,score,tier,summary,draft,pub,ai,st,clicks,fu,err,is_test,archived FROM ib_leads WHERE t>=? ORDER BY id DESC LIMIT 1500', from),
    // baris website yang belum diambil AI Leads (diambil tiap beberapa jam) → tampil langsung, tidak pernah ganda
    all(env, 'SELECT * FROM leads WHERE id>? AND t>=? LIMIT 200', cur('lead'), from), all(env, 'SELECT * FROM projreq WHERE id>? AND t>=? LIMIT 200', cur('proj'), from), all(env, 'SELECT * FROM dlleads WHERE id>? AND t>=? LIMIT 200', cur('dl'), from),
  ]);
  const out = [], chats = new Set();
  for (const r of A) {
    if (String(r.h).startsWith('chat:')) { const cid = r.h.split(':')[1]; if (chats.has(cid)) continue; chats.add(cid); } // satu pengunjung chat = satu lead (yang terbaru)
    out.push({ k: 'ag:' + r.id, g: SRCG(r.src), src: SRCT(r.src), name: r.author || '', phone: r.phone || '', prod: r.prod, score: r.score || 0, st: AGS[r.st] || 'baru', t: r.t, sum: r.summary || '', txt: r.txt || '', draft: r.draft || '', url: r.url || '', ai: r.ai, test: r.is_test ? 1 : 0, arc: r.archived ? 1 : 0, cid: String(r.h).startsWith('chat:') ? r.h.split(':')[1] : '', fu: /follow-up AI/.test(r.note || '') ? 1 : 0, ok: r.phone || /tgid:/.test(r.note || '') || SRCG(r.src) == 'sosmed' ? 1 : 0 });
  }
  for (const r of I) out.push({ k: 'ib:' + r.id, g: 'sosmed', net: r.src, src: ({ tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram', whatsapp: 'WhatsApp' }[r.src] || 'Inbound') + (r.kind == 'dm' ? ' DM' : ' komentar'), name: r.uname || '', phone: r.src == 'whatsapp' ? r.uid || '' : '', prod: r.prod, score: r.score || 0, st: IBS[r.st] || 'baru', t: r.t, sum: r.summary || '', txt: r.txt || '', draft: r.draft || '', url: r.url || '', ai: r.ai, clk: r.clicks || 0, fuN: r.fu || 0, err: r.err || '', test: r.is_test ? 1 : 0, arc: r.archived ? 1 : 0, ok: r.uname || r.uid ? 1 : 0 });
  const w = (tb, r, o) => out.push({ k: tb + ':' + r.id, name: r.name || '', phone: r.phone || '', st: LDS[r.st] || 'baru', t: r.t, draft: '', url: '', test: r.is_test ? 1 : 0, arc: r.archived ? 1 : 0, ok: r.phone ? 1 : 0, ...o });
  for (const r of L) w('ld', r, { g: 'web', src: 'Form pemesanan', prod: 'jpos', score: 95, sum: `Memesan J-POS ${r.months || 1} bulan`, txt: r.note || '' });
  for (const r of P) w('pj', r, { g: 'web', src: 'Form projek', prod: 'custom', score: 90, sum: clip(r.note, 200), txt: r.note || '' });
  for (const r of D) w('dl', r, { g: 'app', src: 'Unduhan APK', prod: PRODS[r.app] ? r.app : 'jpos', score: 70, sum: 'Mengunduh aplikasi dari website', txt: '' });
  return out.sort((a, b) => b.t - a.t);
}
export const HOT = 75;
const leadStat = (L) => { const V = L.filter((x) => !x.test && !x.arc), c = (f) => V.filter(f).length, n = V.length, deal = c((x) => x.st == 'deal'); return { n, baru: c((x) => x.st == 'baru'), hot: c((x) => x.st == 'baru' && x.score >= HOT), proses: c((x) => x.st == 'proses'), deal, abaikan: c((x) => x.st == 'abaikan'), conv: n ? Math.round(deal / n * 1000) / 10 : 0, test: L.filter((x) => x.test).length, arc: L.filter((x) => x.arc).length }; };
// satu lead website punya 2 baris (form asli + salinan AI Leads): perubahan ditulis ke keduanya
const TB = { ag: 'agent_leads', ib: 'ib_leads', ld: 'leads', pj: 'projreq', dl: 'dlleads' }, HK = { lead: ['ld', 'leads'], proj: ['pj', 'projreq'], dl: ['dl', 'dlleads'] };
const TOST = { ag: { baru: 'baru', proses: 'dikontak', deal: 'deal', abaikan: 'abaikan' }, ib: { baru: 'baru', proses: 'dibalas', deal: 'deal', abaikan: 'abaikan' }, ld: { baru: 'baru', proses: 'dihubungi', deal: 'deal', abaikan: 'batal' }, pj: { baru: 'baru', proses: 'diproses', deal: 'selesai', abaikan: 'batal' } };
export async function leadSet(env, key, o) {
  const [s, id0] = String(key).split(':'), id = +id0; if (!TB[s] || !id) return false;
  const targets = [[s, id]];
  if (s == 'ag') { const r = await one(env, 'SELECT h FROM agent_leads WHERE id=?', id), m = String(r.h || '').match(/^(lead|proj|dl):(\d+)$/); if (m) targets.push([HK[m[1]][0], +m[2]]); }
  else { const h = { ld: 'lead', pj: 'proj', dl: 'dl' }[s]; if (h) { const r = await one(env, 'SELECT id FROM agent_leads WHERE h=?', h + ':' + id); if (r.id) targets.push(['ag', r.id]); } }
  const st = [], now = Date.now();
  for (const [k, i] of targets) {
    const set = [], a = [];
    if (o.st && TOST[k] && TOST[k][o.st]) { set.push('st=?'); a.push(TOST[k][o.st]); if (k == 'ib' && o.st == 'proses') { set.push("how=COALESCE(how,'manual')", 'sent_t=COALESCE(sent_t,?)'); a.push(now); } }
    if (o.test != null) { set.push('is_test=?'); a.push(o.test ? 1 : 0); } if (o.arc != null) { set.push('archived=?'); a.push(o.arc ? 1 : 0); }
    if (o.draft != null && (k == 'ag' || k == 'ib')) { set.push('draft=?'); a.push(clip(o.draft, 1900)); }
    if (!set.length) continue; if (k != 'dl') { set.push('upd=?'); a.push(now); }
    st.push(env.DB.prepare(`UPDATE ${TB[k]} SET ${set.join(',')} WHERE id=?`).bind(...a, i));
  }
  if (st.length) await env.DB.batch(st); return true;
}

// ---------- inbox & eskalasi ----------
const AUTOCHAT = "(COALESCE(auto,0)=1 OR (auto IS NULL AND COALESCE(un,'')='Asisten HomeTech' AND (tx LIKE '%Bagikan link ini%' OR tx LIKE '%Balas STOP%')))";
export async function inboxAll(env) {
  const now = Date.now();
  const [W, E, S, F, seen, V] = await Promise.all([
    all(env, `SELECT c.cid,MAX(c.t) t,MAX(CASE WHEN c.who='v' THEN c.id ELSE 0 END) lv,MAX(CASE WHEN c.who='v' THEN c.t ELSE 0 END) lvt,MAX(CASE WHEN c.who!='v' THEN c.id ELSE 0 END) lr,SUM(CASE WHEN c.who='v' AND c.rd=0 THEN 1 ELSE 0 END) un,
      (SELECT n.name FROM wchat n WHERE n.cid=c.cid AND n.who='v' AND n.name!='' ORDER BY n.id DESC LIMIT 1) name,(SELECT l.txt FROM wchat l WHERE l.cid=c.cid ORDER BY l.id DESC LIMIT 1) last,(SELECT l.who FROM wchat l WHERE l.cid=c.cid ORDER BY l.id DESC LIMIT 1) lw FROM wchat c GROUP BY c.cid ORDER BY MAX(c.id) DESC LIMIT 200`),
    all(env, 'SELECT * FROM cs_esc ORDER BY upd DESC LIMIT 300'),
    all(env, `SELECT c.room,s.name sname,s.phone,s.owner,MAX(c.t) t,MAX(CASE WHEN c.sid!='hq' THEN c.seq ELSE 0 END) lv,MAX(CASE WHEN c.sid!='hq' THEN c.t ELSE 0 END) lvt,MAX(CASE WHEN c.sid='hq' AND NOT ${AUTOCHAT} THEN c.seq ELSE 0 END) lr,
      (SELECT x.tx FROM chat x WHERE x.room=c.room AND x.sid!='hq' ORDER BY x.seq DESC LIMIT 1) last FROM chat c LEFT JOIN stores s ON s.id=substr(c.room,4) WHERE c.room LIKE 'tk:%' GROUP BY c.room HAVING lv>0 ORDER BY lv DESC LIMIT 200`),
    all(env, "SELECT c.id,c.name,c.phone,c.email,c.prod,c.kind,c.ref,c.upd,c.t,(SELECT txt FROM hs_msg m WHERE m.cid=c.id AND m.who='u' ORDER BY m.id DESC LIMIT 1) last,(SELECT t FROM hs_msg m WHERE m.cid=c.id AND m.who='u' ORDER BY m.id DESC LIMIT 1) lt,(SELECT ch FROM hs_msg m WHERE m.cid=c.id AND m.who='u' ORDER BY m.id DESC LIMIT 1) ch FROM hs_cust c WHERE c.esc=1 AND c.st NOT IN('selesai','stop','batal') ORDER BY c.upd DESC LIMIT 100"),
    all(env, 'SELECT k,seq FROM ha_seen'), one(env, 'SELECT SUM(CASE WHEN uh=1 AND st!=\'selesai\' THEN 1 ELSE 0 END) n,MIN(CASE WHEN uh=1 AND st!=\'selesai\' THEN upd END) t FROM tiket'),
  ]);
  const sn = Object.fromEntries(seen.map((x) => [x.k, x.seq])), em = Object.fromEntries(E.map((x) => [x.cid, x])), L = [], has = new Set();
  const push = (k, ch, r, o) => { const e = o.e, esc = !!(e && e.st == 'baru' && !e.archived), need = r.lv > Math.max(r.lr || 0, sn[k] || 0); L.push({ k, ch, name: o.name, phone: o.phone || (e && e.phone) || '', last: clip(r.last, 160), t: r.t, need: need ? 1 : 0, wt: need ? r.lvt : 0, un: r.un || 0, esc: esc ? 1 : 0, et: e ? e.t : 0, topic: e ? e.topic || e.reason || '' : '', reason: e ? e.reason || '' : '', sum: e ? e.summary || '' : '', hits: e ? e.hits || 1 : 0, done: e && e.st != 'baru' ? 1 : 0, arc: e && e.archived ? 1 : 0, sub: o.sub || '' }); };
  for (const r of W) { has.add(r.cid); push('w:' + r.cid, 'Website', r, { e: em[r.cid], name: r.name || (em[r.cid] || {}).name || 'Pengunjung ' + r.cid.slice(0, 4) }); }
  for (const e of E) if (!has.has(e.cid) && e.st == 'baru' && !e.archived) push('w:' + e.cid, 'Website', { lv: 0, last: e.summary, t: e.upd }, { e, name: e.name || 'Pengunjung ' + e.cid.slice(0, 4) }); // percakapan terhapus, tiketnya masih terbuka
  for (const r of S) push('s:' + r.room.slice(3), 'Toko', { ...r, t: r.lvt }, { name: r.sname || r.room.slice(3), phone: r.phone, sub: r.owner || '' });
  for (const r of F) L.push({ k: 'f:' + r.id, ch: /tele/i.test(r.ch || '') ? 'Telegram' : /app|aplikasi/i.test(r.ch || '') ? 'Toko' : 'WhatsApp', name: r.name || r.phone || 'Pelanggan', phone: r.phone || '', last: clip(r.last, 160), t: r.lt || r.upd, need: 0, wt: 0, un: 0, esc: 1, et: r.lt || r.upd, topic: 'Diteruskan AI follow-up', reason: 'AI follow-up menyerahkan ke admin', sum: '', hits: 1, done: 0, arc: 0, sub: (PRODS[r.prod] || {}).n || '' });
  L.sort((a, b) => (b.esc | b.need) - (a.esc | a.need) || b.t - a.t);
  const o = L.filter((x) => x.esc), nd = L.filter((x) => x.need && !x.esc);
  return { list: L, n: { esc: o.length, need: nd.length, tiket: V.n || 0, act: o.length + nd.length + (V.n || 0), old: [...o.map((x) => x.et), ...nd.map((x) => x.wt)].filter((t) => t && now - t > DAY).length, oldest: Math.min(...o.map((x) => x.et || now), ...nd.map((x) => x.wt || now), V.t || now) } };
}

// ---------- cek aplikasi online dari server (cache 5 menit) ----------
let HC = null;
export async function health(env, C, force) {
  const now = Date.now();
  if (!force) { if (HC && now - HC.t < 3e5) return HC; try { const c = JSON.parse(C.ha_health || 'null'); if (c && now - c.t < 3e5) return (HC = c); } catch (e) { } }
  const out = {};
  await Promise.all(hubApps(C).map(async (a) => {
    if (a.id == 'jpos') { out.jpos = { ok: 1, ms: 0 }; return; } if (!a.url) { out[a.id] = { ok: null, e: 'alamat belum diisi' }; return; }
    const t0 = Date.now();
    try {
      const r = await fetch(a.url + (a.ver || '/'), { headers: { 'User-Agent': 'HomeTech-HeadAdmin/1.0' }, signal: AbortSignal.timeout(7000), cf: { cacheTtl: 0 } }), tx = clip(await r.text(), 4000), ms = Date.now() - t0;
      if (/error code: 1042/.test(tx)) { out[a.id] = { ok: null, e: 'tidak bisa dicek dari server' }; return; } // batas Cloudflare antar-worker satu akun → aplikasi memeriksa dari perangkat admin
      let v = ''; if (a.ver) { const m = tx.match(/"version(?:Name)?"\s*:\s*"([^"]{1,20})"/); v = m ? m[1] : ''; }
      out[a.id] = r.status < 500 ? { ok: 1, ms, v } : { ok: 0, ms, e: 'HTTP ' + r.status };
    } catch (e) { out[a.id] = { ok: 0, ms: Date.now() - t0, e: /timeout|abort/i.test(e.name + e.message) ? 'timeout' : 'tidak terjangkau' }; }
  }));
  HC = { t: now, apps: out };
  try { await env.DB.prepare("INSERT INTO cfg(k,v) VALUES('ha_health',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify(HC)).run(); } catch (e) { }
  return HC;
}

// ---------- cron: jalankan & catat ----------
export const JOBN = { laporan: 'Laporan harian toko', tempo: 'Pengingat piutang & stok', backup: 'Backup harian', kirim_ulang: 'Kirim ulang notifikasi gagal', jejak: 'Bersihkan riwayat GPS', kunjungan: 'Bersihkan data pengunjung', leads: 'AI Pemburu Leads', followup: 'AI follow-up pelanggan', grup: 'Pencari grup Telegram', inbound: 'Inbound & Studio Konten', bot: 'Deskripsi bot Telegram', kb: 'Sinkron pengetahuan AI CS', data_uji: 'Penanda data uji', health: 'Cek aplikasi online' };
const LATE = new Set(['data_uji', 'health', 'kb']); // dijalankan setelah pekerjaan utama supaya tidak berebut kuota permintaan Cloudflare
export async function runJobs(env, jobs, how = 'cron') {
  // tiap pekerjaan mencatat hasilnya sendiri begitu selesai: satu pekerjaan yang lambat tidak menghilangkan catatan yang lain
  const run = async ([job, fn]) => {
    const t0 = Date.now(); let ok = 1, det = ''; try { const r = await fn(); det = r && typeof r == 'object' ? clip(JSON.stringify(r), 200) : r === 'skip' ? 'belum waktunya' : ''; } catch (e) { ok = 0; det = clip(e && e.message || e, 300); console.error('cron ' + job, e && e.stack || e); }
    const ms = Date.now() - t0; try { await env.DB.prepare('INSERT INTO cron_logs(t,job,ok,ms,how,det) VALUES(?,?,?,?,?,?)').bind(t0, job, ok, ms, how, det).run(); } catch (e) { console.error('cron_logs', e && e.message); } return { job, ok, ms, det };
  };
  const out = await Promise.all(jobs.filter((j) => !LATE.has(j[0])).map(run)); for (const j of jobs) if (LATE.has(j[0])) out.push(await run(j));
  if (how == 'cron') try { await env.DB.batch([env.DB.prepare('DELETE FROM cron_logs WHERE t<?').bind(Date.now() - 7 * DAY), env.DB.prepare('DELETE FROM ai_usage WHERE day<?').bind(wday(Date.now() - 60 * DAY)), env.DB.prepare('DELETE FROM audit_logs WHERE t<?').bind(Date.now() - 365 * DAY)]); } catch (e) { }
  return out;
}
export async function kbJob(env, C, force) { const r = await one(env, "SELECT json_extract(v,'$.t') t FROM cfg WHERE k='cs_site'"); if (!force && r.t && Date.now() - r.t < 6 * 36e5 - 6e5) return 'skip'; const d = await siteKb(env, C.agent_origin || ORIGIN0, true); return { potongan: d.length }; }
const STALE = 12 * 36e5;
async function sysState(env, C) {
  const now = Date.now();
  const [last, kb, up] = await Promise.all([
    all(env, 'SELECT c.job,c.t,c.ok,c.ms,c.how,c.det,(SELECT MAX(t) FROM cron_logs x WHERE x.job=c.job AND x.ok=1) okt FROM cron_logs c WHERE c.id IN (SELECT MAX(id) FROM cron_logs GROUP BY job)'),
    one(env, "SELECT json_extract(v,'$.t') t,json_array_length(json_extract(v,'$.docs')) n FROM cfg WHERE k='cs_site'"),
    one(env, 'SELECT MIN(t) t0,MAX(CASE WHEN how=\'cron\' THEN t END) c FROM cron_logs'),
  ]);
  const jobs = last.map((r) => ({ ...r, n: JOBN[r.job] || r.job, stale: r.job != 'kb' && now - (r.okt || 0) > STALE ? 1 : 0 }));
  return { jobs, fail: jobs.filter((j) => !j.ok), stale: jobs.filter((j) => j.stale), kb: { t: kb.t || 0, n: kb.n || 0, stale: !kb.t || now - kb.t > STALE ? 1 : 0 }, lastCron: up.c || 0, noCron: up.t0 && now - (up.c || up.t0) > STALE ? 1 : 0 };
}
// status koneksi: hanya potongan kunci yang disamarkan — nilai penuh tidak pernah meninggalkan server
async function integ(env, C) {
  const g = env.GEMINI_API_KEY || C.gemini_key || '', [ib, wa] = await Promise.all([one(env, "SELECT MAX(t) t FROM ib_log WHERE ev='webhook'"), one(env, "SELECT MAX(t) t FROM hs_msg WHERE who='u' AND ch='WA'")]), G = gwCfg(C);
  return {
    gemini: { on: !!g, mask: mask(g), n: 'Gemini', d: 'Otak AI CS & suara AI' }, workersai: { on: !!env.AI, mask: '', n: 'Workers AI', d: 'AI bawaan Cloudflare' }, fonnte: { on: !!C.wa_tok, mask: mask(C.wa_tok), n: 'Fonnte (WhatsApp)', d: 'Kirim & terima WhatsApp', in: wa.t || 0 },
    resend: { on: !!C.mail_key, mask: mask(C.mail_key), n: 'Resend (Email)', d: 'Kirim email', from: C.mail_from || '' }, telegram: { on: !!C.tg_tok, mask: mask(C.tg_tok), n: 'Bot Telegram', d: C.tg_bot ? '@' + C.tg_bot : 'Notifikasi & grup' }, turnstile: { on: !!C.ts_secret, mask: mask(C.ts_secret), n: 'Turnstile', d: 'Anti-bot formulir website', site: C.ts_site || '' },
    inbound: { on: !!ib.t, last: ib.t || 0, en: ibCfg(C).on, n: 'Webhook sosmed', d: 'TikTok, Facebook, Instagram' }, mutasi: { on: !!(C.pay_moota || C.pay_key), mask: mask(C.pay_moota), n: 'Cek mutasi bank', d: 'Konfirmasi transfer otomatis' }, gateway: { on: G.on.length > 0, mask: '', n: 'Payment gateway', d: G.on.length ? G.on.join(', ') : 'QRIS / Midtrans / Tripay / Duitku' },
  };
}
// nomor HP / nama pemilik yang sama di lebih dari satu toko
export async function dupStores(env) {
  const L = await all(env, "SELECT id,name,owner,phone FROM stores ORDER BY created DESC LIMIT 2000"), ph = {}, nm = {};
  for (const s of L) { const p = normPhone(s.phone).slice(-9); if (p) (ph[p] = ph[p] || []).push(s.id); const o = String(s.owner || '').trim().toLowerCase().replace(/\s+/g, ' '); if (o.length > 2) (nm[o] = nm[o] || []).push(s.id); }
  const out = {}; for (const [m, why] of [[nm, 'nama pemilik'], [ph, 'nomor HP']]) for (const ids of Object.values(m)) if (ids.length > 1) for (const id of ids) out[id] = { why: out[id] && out[id].why != why ? 'nama & nomor HP' : why, ids: ids.filter((x) => x != id) };
  return out;
}

// ---------- ringkasan terpusat: badge, angka utama, tindakan hari ini, grafik ----------
async function summary(env, C, r) {
  const now = Date.now(), from = rangeFrom(r, now), d30 = now - 30 * DAY; await markTests(env).catch(() => { });
  const [st, tx, inb, leads, sys, itg, dup, fu, rev, sig, vis, hl] = await Promise.all([
    storeStat(env, now), txCount(env), inboxAll(env), leadAll(env, C), sysState(env, C), integ(env, C), dupStores(env),
    one(env, "SELECT SUM(CASE WHEN opt_out=0 AND st='cek' THEN 1 ELSE 0 END) cek,SUM(CASE WHEN st='gagal' THEN 1 ELSE 0 END) gagal FROM hs_cust WHERE upd>?", d30),
    all(env, `SELECT CAST((t+28800000)/86400000 AS INTEGER) d,SUM(amount) s FROM (${PAIDSQL}) WHERE t>=? GROUP BY d`, d30), all(env, 'SELECT CAST((created+28800000)/86400000 AS INTEGER) d,COUNT(*) n FROM stores WHERE created>=? GROUP BY d', d30),
    all(env, "SELECT k,n FROM sitehits WHERE k LIKE 'v:%' AND k>=?", 'v:' + (from ? wday(from) : '')), Promise.resolve().then(() => { try { return JSON.parse(C.ha_health || 'null'); } catch (e) { return null; } }),
  ]);
  const m = await money(env, from, now, st); for (const [a, x] of Object.entries(tx.per)) (m.per[a] = m.per[a] || { paid: 0, omzet: 0, omzet30: 0, n: 0 }).pending = x.n;
  const inR = leads.filter((x) => x.t >= from), ls = leadStat(inR), la = leadStat(leads), wm = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID');
  // === Perlu tindakan hari ini ===
  const A = [], add = (id, lvl, n, t, d, btn, go) => A.push({ id, lvl, n, t, d, btn, go });
  if (tx.n) add('tx', now - tx.old > DAY ? 'danger' : 'warn', tx.n, 'transaksi menunggu verifikasi', Object.entries(tx.per).map(([a, x]) => `${APPN[a] || a} ${x.n}`).join(', ') + (tx.s ? ` · ${wm(tx.s)}` : ''), 'Verifikasi', 'tx');
  if (inb.n.esc) add('esc', inb.n.old ? 'danger' : 'warn', inb.n.esc, 'eskalasi AI CS terbuka', inb.n.old ? `${inb.n.old} percakapan sudah lebih dari 24 jam` : 'Pelanggan minta dibantu manusia', 'Tangani', 'inbox:esc');
  if (inb.n.need) add('need', 'warn', inb.n.need, 'pesan belum dibalas', 'Belum dijawab AI maupun admin', 'Balas', 'inbox:need');
  if (inb.n.tiket) add('tiket', 'warn', inb.n.tiket, 'komplain toko menunggu balasan', 'Dari pemilik atau admin toko', 'Buka', 'tiket');
  if (la.hot) add('hot', 'info', la.hot, 'lead baru prioritas tinggi', `Skor ${HOT} ke atas, belum dihubungi`, 'Hubungi', 'pipe:hot');
  if (fu.gagal || fu.cek) add('fu', 'warn', (fu.gagal || 0) + (fu.cek || 0), 'follow-up bermasalah', [fu.gagal ? fu.gagal + ' tidak punya kontak / gagal terkirim' : '', fu.cek ? fu.cek + ' mengaku selesai, perlu dicek' : ''].filter(Boolean).join(', '), 'Periksa', 'life:perlu');
  if (st.soon) add('soon', 'warn', st.soon, 'toko akan habis dalam 7 hari', 'Ingatkan perpanjangan', 'Lihat toko', 'toko:soon');
  if (st.expired) add('exp', 'info', st.expired, 'toko sudah expired', 'Tawarkan aktif kembali', 'Lihat toko', 'toko:exp');
  if (sys.noCron) add('nocron', 'danger', 1, 'jadwal otomatis berhenti', 'Tidak ada jadwal berjalan lebih dari 12 jam', 'Periksa', 'log');
  else if (sys.fail.length) add('cron', 'danger', sys.fail.length, 'jadwal otomatis gagal', sys.fail.map((j) => j.n).slice(0, 3).join(', '), 'Periksa', 'log');
  if (sys.kb.stale) add('kb', 'danger', 1, 'pengetahuan AI CS belum disegarkan', sys.kb.t ? 'Terakhir lebih dari 12 jam lalu' : 'Belum pernah disinkronkan', 'Jalankan Sekarang', 'run:kb');
  const off = hl && hl.apps ? Object.entries(hl.apps).filter(([, x]) => x.ok === 0) : []; if (off.length) add('off', 'danger', off.length, 'aplikasi tidak bisa dibuka', off.map(([a]) => (hubApps(C).find((x) => x.id == a) || {}).n || a).join(', '), 'Periksa', 'apps');
  const miss = ['fonnte', 'resend', 'inbound'].filter((k) => !itg[k].on); if (miss.length) add('int', 'info', miss.length, 'integrasi belum lengkap', miss.map((k) => itg[k].n + (k == 'inbound' ? ' (belum pernah menerima data)' : '')).join(', '), 'Lengkapi', 'chan');
  if (!C.pay_bank && !C.sl_bank) add('bank', 'warn', 1, 'rekening pembayaran belum diisi', 'Pelanggan tidak tahu harus transfer ke mana', 'Isi', 'harga');
  const dn = Object.keys(dup).length; if (dn) add('dup', 'info', dn, 'toko dengan pemilik atau nomor sama', 'Cek duplikat sebelum mengirim pengingat', 'Cek', 'toko:dup');
  const O = { danger: 0, warn: 1, info: 2 }; A.sort((a, b) => O[a.lvl] - O[b.lvl]);
  const d0 = Math.floor((now + 288e5) / DAY), rm = Object.fromEntries(rev.map((x) => [x.d, x.s])), sm = Object.fromEntries(sig.map((x) => [x.d, x.n])), days = Array.from({ length: 30 }, (_, i) => { const d = d0 - 29 + i; return { d, s: rm[d] || 0, n: sm[d] || 0 }; });
  const visit = vis.reduce((a, x) => a + x.n, 0);
  return {
    now, r: +r || 0, user: actorOf(env, C), store: st, money: m, tx, names: APPN,
    leads: ls, badge: { inbox: inb.n.act, leads: la.hot, tx: tx.n, set: sys.fail.length + sys.kb.stale + sys.noCron }, inbox: inb.n,
    act: A, days, visit, funnel: [['Pengunjung website', visit], ['Lead masuk', ls.n], ['Dihubungi', ls.proses + ls.deal], ['Deal', ls.deal], ['Transaksi lunas', m.n]],
    top: leads.filter((x) => !x.test && !x.arc && x.st == 'baru').sort((a, b) => b.score - a.score || b.t - a.t).slice(0, 5), sys: { fail: sys.fail.length, kb: sys.kb, lastCron: sys.lastCron, noCron: sys.noCron }, integ: itg, prods: prodN(),
  };
}
const prodN = () => ({ ...Object.fromEntries(Object.entries(PRODS).map(([k, v]) => [k, v.n])), jpdf: 'JPDF', jtemplate: 'JTemplate', jkonv: 'JKonv', video: 'Foto ke Video', umum: 'Umum' });

// ---------- rute ----------
export async function haAdmin(x) {
  const { env, p, M, b, J, C, cfgSet, u, pkgAll, ip } = x, q = (k) => clip(u.searchParams.get(k) || '', 80), now = Date.now();
  if (p == '/api/admin/summary' && M == 'GET') return J(await summary(env, C, q('r')));
  if (p == '/api/admin/health' && M == 'GET') { const h = await health(env, C, q('force') == '1'); return J({ ...h, list: hubApps(C) }); }

  // ----- transaksi & tagihan -----
  if (p == '/api/admin/tx' && M == 'GET') {
    await env.DB.prepare("UPDATE inv SET status='kedaluwarsa' WHERE status='tunggu' AND t<?").bind(now - 3 * DAY).run(); await markTests(env).catch(() => { });
    const from = rangeFrom(q('r')), L = await txAll(env, from), m = await money(env, from), tx = await txCount(env);
    // antrean verifikasi selalu ikut tampil walau dibuat sebelum rentang waktu yang dipilih
    const have = new Set(L.map((v) => v.key)), old = from ? (await txAll(env, now - 30 * DAY)).filter((v) => v.st == 'verif' && !have.has(v.key)) : [];
    return J({ list: [...old, ...L], money: m, tx, names: APPN });
  }
  if (p == '/api/admin/tx' && M == 'POST') { // catat transaksi manual (mis. DP projek custom)
    const app = APPN[b.app] ? b.app : 'custom', name = clip(b.name, 60).trim(), amt = Math.max(0, Math.round(+b.amount || 0)); if (name.length < 2 || !amt) return J({ e: 'Isi nama dan nominal' }, 400);
    const paid = !!b.paid, r = await env.DB.prepare('INSERT INTO unified_orders(app_code,user_name,user_wa,package_name,amount,duration_days,status,created_at,approved_at,ip,payment_method,verified_by,verified_at,is_test) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,0) RETURNING id').bind(app, name, normPhone(b.wa) || clip(b.wa, 20), clip(b.item, 60) || 'Projek custom', amt, Math.max(0, Math.round(+b.days || 0)), paid ? 'approved' : 'pending', now, paid ? now : null, 'admin', clip(b.method, 30) || 'Transfer', paid ? actorOf(env, C) : null, paid ? now : null).first();
    await audit(env, C, 'Catat transaksi manual', `${APPN[app]} · ${name}`, 'Rp' + amt.toLocaleString('id-ID') + (paid ? ' · lunas' : ' · menunggu'), ip); return J({ ok: 1, id: r.id });
  }
  let m = p.match(/^\/api\/admin\/tx\/(inv|jp|uo)\/(\d+)$/);
  if (m && M == 'POST') {
    const src = m[1], id = +m[2], tb = { inv: 'inv', jp: 'jp_code', uo: 'unified_orders' }[src], row = await one(env, `SELECT * FROM ${tb} WHERE id=?`, id); if (!row.id) return J({ e: 'Transaksi tidak ditemukan' }, 404);
    const no = invNo(src, row), who = actorOf(env, C); let out = { ok: 1 };
    const mark = () => env.DB.prepare(`UPDATE ${tb} SET verified_by=?,verified_at=?,payment_method=COALESCE(?,payment_method),proof_url=COALESCE(?,proof_url),admin_note=COALESCE(?,admin_note),invoice_number=COALESCE(invoice_number,?)${src == 'inv' ? ',unique_code=COALESCE(unique_code,code)' : ''} WHERE id=?`).bind(who, now, b.method ? clip(b.method, 30) : null, b.proof ? clip(b.proof, 300) : null, b.note ? clip(b.note, 200) : null, no, id).run();
    if (b.proof && !/^https:\/\/[^\s"'<>]+$/.test(b.proof)) return J({ e: 'Link bukti harus diawali https://' }, 400);
    const act = b.act, jp = (a) => jpAdmin({ ...x, p: '/api/admin/jpdf/order', M: 'POST', b: { act: a, id } }).then((r) => r.json()), uo = (a) => slAdmin({ ...x, p: '/api/admin/sales/' + id, M: 'POST', b: { act: a, note: b.note } }).then((r) => r.json());
    if (act == 'approve') {
      if (src == 'inv') { const r = await invPay(env, id, 'manual', 'manual:' + id + ':' + now); if (!r) return J({ e: 'Tagihan sudah diproses atau tokonya tidak ditemukan' }, 400); out.exp = r.exp; }
      else if (src == 'jp') { const r = await jp('paid'); if (r.error) return J({ e: r.error }, 400); out.code = row.code; } else { if (row.status == 'approved') return J({ e: 'Transaksi sudah disetujui' }, 400); const r = await uo('approve'); if (r.e) return J(r, 400); out.code = r.code; }
      await mark(); await audit(env, C, 'Setujui pembayaran', no, `Rp${(row.amount || 0).toLocaleString('id-ID')}${b.method ? ' · ' + clip(b.method, 30) : ''}${b.note ? ' · ' + clip(b.note, 100) : ''}`, ip);
    } else if (act == 'reject') {
      if (src == 'inv') { const r = await env.DB.prepare("UPDATE inv SET status='batal' WHERE id=? AND status='tunggu'").bind(id).run(); if (!r.meta.changes) return J({ e: 'Tagihan sudah diproses' }, 400); }
      else if (src == 'jp') { const r = await jp(['PAID', 'USED'].includes(row.status) ? 'revoke' : 'cancel'); if (r.error) return J({ e: r.error }, 400); } else { const r = await uo('reject'); if (r.e) return J(r, 400); }
      await mark(); await audit(env, C, src == 'jp' && ['PAID', 'USED'].includes(row.status) ? 'Cabut akses' : 'Tolak pembayaran', no, `Rp${(row.amount || 0).toLocaleString('id-ID')}${b.note ? ' · ' + clip(b.note, 100) : ''}`, ip);
    } else if (act == 'pending' && src == 'uo') { await uo('pending'); await env.DB.prepare('UPDATE unified_orders SET verified_by=NULL,verified_at=NULL WHERE id=?').bind(id).run(); await audit(env, C, 'Kembalikan ke antrean', no, '', ip); }
    else if (act == 'test') { await env.DB.prepare(`UPDATE ${tb} SET is_test=? WHERE id=?`).bind(b.on ? 1 : 0, id).run(); await audit(env, C, b.on ? 'Tandai transaksi uji' : 'Batalkan tanda uji', no, '', ip); }
    else if (act == 'edit') await env.DB.prepare(`UPDATE ${tb} SET payment_method=COALESCE(?,payment_method),proof_url=?,admin_note=? WHERE id=?`).bind(b.method ? clip(b.method, 30) : null, clip(b.proof, 300) || null, clip(b.note, 200) || null, id).run();
    else return J({ e: 'Aksi tidak dikenal' }, 400);
    return J(out);
  }

  // ----- pipeline leads -----
  if (p == '/api/admin/pipeline' && M == 'GET') {
    await markTests(env).catch(() => { }); const L = await leadAll(env, C, rangeFrom(q('r'))), A = agentCfg(C), run = await one(env, 'SELECT * FROM agent_runs ORDER BY id DESC LIMIT 1');
    return J({ list: L, n: leadStat(L), prods: prodN(), hot: HOT, agent: { on: A.on, every: A.every, next: A.on ? A.last + A.every * 36e5 : 0, run }, canSend: !!C.ib_meta_tok });
  }
  if (p == '/api/admin/pipeline' && M == 'POST') {
    const ks = (Array.isArray(b.keys) ? b.keys : [b.k]).filter(Boolean).slice(0, 200), o = { st: ['baru', 'proses', 'deal', 'abaikan'].includes(b.st) ? b.st : null, test: b.test, arc: b.arc, draft: b.draft }; let n = 0;
    if (o.st == 'deal') for (const k of ks) { // Deal hanya untuk lead yang punya kontak; pesanan & projek selalu punya nomor
      const [ty, id] = String(k).split(':'); if (ty != 'ag' && ty != 'ib') continue; const r = await one(env, ty == 'ag' ? "SELECT id,(COALESCE(phone,'')!='' OR note LIKE '%tgid:%' OR src LIKE 'tempel:%') ok FROM agent_leads WHERE id=?" : "SELECT id,(COALESCE(uname,'')!='' OR COALESCE(uid,'')!='') ok FROM ib_leads WHERE id=?", +id || 0);
      if (!r.id) return J({ e: 'Lead tidak ditemukan' }, 404); if (!r.ok) return J({ e: 'Lead tanpa kontak atau pesanan tidak bisa ditandai Deal. Lengkapi kontaknya dulu.' }, 400);
    }
    for (const k of ks) if (await leadSet(env, k, o)) n++; return J({ ok: 1, n });
  }

  // ----- pesanan: produk web (katalog/website), projek custom, pesanan online toko -----
  if (p == '/api/admin/pesanan' && M == 'GET') {
    const from = rangeFrom(q('r')); await markTests(env).catch(() => { });
    const [L, P, O] = await Promise.all([all(env, 'SELECT * FROM leads WHERE t>=? ORDER BY id DESC LIMIT 500', from), all(env, 'SELECT * FROM projreq WHERE t>=? ORDER BY id DESC LIMIT 500', from), all(env, 'SELECT o.id,o.store_id,s.name sname,b.name bn,b.phone bp,o.tot,o.status,o.method,o.t FROM orders o LEFT JOIN stores s ON s.id=o.store_id LEFT JOIN buyers b ON b.id=o.buyer_id WHERE o.t>=? ORDER BY o.id DESC LIMIT 500', from)]);
    const pk = pkgAll(); return J({ list: [
      ...L.map((r) => ({ k: 'ld:' + r.id, cat: 'web', name: r.name, sub: [r.store, r.city].filter(Boolean).join(', '), phone: r.phone, item: `J-POS ${(pk[r.tier] || {}).n || r.tier} · ${r.months || 1} bulan`, amount: ((pk[r.tier] || {}).pr || 0) * (r.months || 1), note: r.note || '', st: LDS[r.st] || 'baru', t: r.t, test: r.is_test ? 1 : 0, arc: r.archived ? 1 : 0 })),
      ...P.map((r) => ({ k: 'pj:' + r.id, cat: 'proj', name: r.name, sub: r.budget ? 'Budget ' + r.budget : '', phone: r.phone, item: { android: 'Aplikasi Android', web: 'Website', desktop: 'Aplikasi desktop', bot: 'Bot Telegram' }[r.kind] || 'Projek lainnya', amount: 0, note: r.note || '', st: LDS[r.st] || 'baru', t: r.t, test: r.is_test ? 1 : 0, arc: r.archived ? 1 : 0 })),
      ...O.map((r) => ({ k: 'od:' + r.id, cat: 'toko', name: r.bn || 'Pembeli', sub: 'ke ' + (r.sname || r.store_id), phone: r.bp || '', item: 'Pesanan online #' + r.id, amount: r.tot || 0, note: r.method || '', st: r.status == 'selesai' ? 'deal' : ['batal', 'ditolak'].includes(r.status) ? 'abaikan' : r.status == 'baru' ? 'baru' : 'proses', ost: r.status, t: r.t, test: 0, arc: 0 })),
    ].sort((a, b2) => b2.t - a.t) });
  }

  // ----- inbox -----
  if (p == '/api/admin/inbox' && M == 'GET') return J(await inboxAll(env));
  if (p == '/api/admin/inbox' && M == 'POST') {
    const ks = (Array.isArray(b.keys) ? b.keys : []).slice(0, 300); let n = 0;
    for (const k of ks) {
      const m2 = String(k).match(/^([wsf]):([\w-]{1,64})$/); if (!m2) continue; const [, ty, id] = m2; n++;
      if (b.act == 'reopen') { if (ty == 'w') await env.DB.prepare("UPDATE cs_esc SET st='baru',archived=0,t=?,upd=? WHERE cid=?").bind(now, now, id).run(); await env.DB.prepare('DELETE FROM ha_seen WHERE k=?').bind(k).run(); continue; }
      if (ty == 'w') { await env.DB.prepare(`UPDATE cs_esc SET st='selesai',archived=${b.act == 'archive' ? 1 : 'archived'},upd=? WHERE cid=?`).bind(now, id).run(); await env.DB.prepare('INSERT INTO ha_seen(k,seq,t) SELECT ?,COALESCE(MAX(id),0),? FROM wchat WHERE cid=? ON CONFLICT(k) DO UPDATE SET seq=excluded.seq,t=excluded.t').bind(k, now, id).run(); await env.DB.prepare("UPDATE wchat SET rd=1 WHERE cid=? AND who='v'").bind(id).run(); }
      else if (ty == 's') await env.DB.prepare('INSERT INTO ha_seen(k,seq,t) SELECT ?,COALESCE(MAX(seq),0),? FROM chat WHERE room=? ON CONFLICT(k) DO UPDATE SET seq=excluded.seq,t=excluded.t').bind(k, now, 'tk:' + id).run();
      else await env.DB.prepare('UPDATE hs_cust SET esc=0,fu_next=?,upd=? WHERE id=?').bind(now + DAY, now, +id || 0).run();
    }
    return J({ ok: 1, n });
  }
  if (p == '/api/admin/outbox' && M == 'GET') { // semua pesan keluar otomatis + siaran — tidak pernah masuk hitungan "belum dibaca"
    const [H, A] = await Promise.all([all(env, "SELECT m.id,m.t,m.who,m.txt,m.ok,m.ch,c.id cid,c.name,c.phone,c.prod,c.kind FROM hs_msg m JOIN hs_cust c ON c.id=m.cid WHERE m.who IN('ai','admin') ORDER BY m.id DESC LIMIT 300"), all(env, `SELECT c.seq,c.t,c.tx,c.room,s.name FROM chat c LEFT JOIN stores s ON s.id=substr(c.room,4) WHERE c.sid='hq' AND (c.room='net' OR (c.room LIKE 'tk:%' AND ${AUTOCHAT.replace(/\b(auto|un|tx)\b/g, 'c.$1')})) ORDER BY c.seq DESC LIMIT 200`)]);
    return J({ list: [...H.map((r) => ({ t: r.t, ty: r.who == 'admin' ? 'admin' : r.kind == 'perpanjang' ? 'tagihan' : 'panduan', to: r.name || r.phone || 'Pelanggan', cid: r.cid, prod: (PRODS[r.prod] || {}).n || '', txt: r.txt, ok: r.ok, ch: r.ch || '' })), ...A.filter((r) => r.room == 'net' || /Bagikan link ini/.test(r.tx)).map((r) => ({ t: r.t, ty: r.room == 'net' ? 'siaran' : 'referral', to: r.room == 'net' ? 'Semua toko' : r.name || r.room.slice(3), prod: 'J-POS', txt: r.tx, ok: 1, ch: 'Chat aplikasi' }))].sort((a, b2) => b2.t - a.t).slice(0, 400) });
  }

  // ----- toko duplikat & referral -----
  if (p == '/api/admin/dup' && M == 'GET') return J({ dup: await dupStores(env) });
  if (p == '/api/admin/referral' && M == 'GET') {
    const L = await all(env, `SELECT r.id,r.store_id,r.new_store_id,r.new_name,r.t,r.bonus,r.bonus_t,s.name sname,s.owner,s.phone,n.status nst,n.plan nplan,n.exp nexp,(SELECT COUNT(*) FROM inv i WHERE i.store_id=r.new_store_id AND i.status='lunas') trx,COALESCE((SELECT SUM(amount) FROM inv i WHERE i.store_id=r.new_store_id AND i.status='lunas'),0) rev FROM referrals r LEFT JOIN stores s ON s.id=r.store_id LEFT JOIN stores n ON n.id=r.new_store_id ORDER BY r.t DESC LIMIT 1000`);
    const camp = await one(env, 'SELECT COUNT(*) n,SUM(n) s,MAX(t) t FROM ref_camp'); return J({ list: L, camp });
  }
  if (p == '/api/admin/referral' && M == 'POST') { const v = ['berhak', 'diberikan', 'tidak'].includes(b.bonus) ? b.bonus : null; await env.DB.prepare('UPDATE referrals SET bonus=?,bonus_t=? WHERE id=?').bind(v, now, +b.id || 0).run(); await audit(env, C, 'Status bonus referral', '#' + (+b.id || 0), v || 'belum ditentukan', ip); return J({ ok: 1 }); }

  // ----- harga paket: satu tempat untuk semua aplikasi -----
  if (p == '/api/admin/price') {
    const pk = pkgAll(), S = slCfg(C, pkgAll);
    if (M == 'PUT') {
      const diff = [], cat = JSON.parse(JSON.stringify(S.cat)), rp = (n) => 'Rp' + (+n || 0).toLocaleString('id-ID'), num = (v) => { const n = Math.round(+v); return Number.isFinite(n) && n >= 0 && n < 1e9 ? n : null; };
      if (b.jpos) { const o = {}; let ch = 0; for (const t of Object.keys(pk)) { const n = num(b.jpos[t]); if (n == null || !n) return J({ e: 'Harga J-POS harus angka lebih dari 0' }, 400); o[t] = { ...pk[t], pr: n, v: 41 }; if (n != +pk[t].pr) { ch = 1; diff.push(`J-POS ${pk[t].n}: ${rp(pk[t].pr)} → ${rp(n)}`); } } if (ch) await cfgSet(env, 'pkg_feat', JSON.stringify(Object.fromEntries(Object.entries(o).map(([t, v]) => [t, { n: v.n, max: v.max, pr: v.pr, f: v.f, v: 41 }])))); }
      if (b.cat) { let ch = 0; for (const [a, rows] of Object.entries(b.cat)) { if (a == 'jpos' || !cat[a]) continue; for (const [i, v] of Object.entries(rows || {})) { const r = cat[a].pkgs[+i]; if (!r) continue; const n = num(v.pr), d = num(v.d); if (n == null || d == null) return J({ e: 'Harga dan durasi harus angka' }, 400); if (n != +r[2]) { diff.push(`${cat[a].n} ${r[1]}: ${rp(r[2])} → ${rp(n)}`); ch = 1; } if (d != +r[3]) { diff.push(`${cat[a].n} ${r[1]}: ${r[3]} → ${d} hari`); ch = 1; } r[2] = n; r[3] = d; } } if (ch) await cfgSet(env, 'sl_cat', JSON.stringify(cat)); }
      if (b.jpdf) for (const [k, ck, def, min, n] of [['dl', 'pro_download_fee', 2000, 500, 'per unduhan'], ['month', 'monthly_pro_fee', 25000, 1000, 'bulanan'], ['days', 'monthly_duration_days', 30, 1, 'durasi']]) { const v = num(b.jpdf[k]), o = +(C[ck] || def); if (v == null || v < min) return J({ e: `JPDF ${n}: minimal ${min}` }, 400); if (v != o) { await cfgSet(env, ck, v); diff.push(`JPDF ${n}: ${k == 'days' ? o + ' → ' + v + ' hari' : rp(o) + ' → ' + rp(v)}`); } }
      if (diff.length) await audit(env, C, 'Ubah harga paket', diff.length + ' perubahan', diff.join(' · '), ip); return J({ ok: 1, diff });
    }
    const hist = await all(env, "SELECT t,actor,detail FROM audit_logs WHERE action='Ubah harga paket' ORDER BY id DESC LIMIT 8");
    return J({ jpos: Object.fromEntries(Object.entries(pk).map(([k, v]) => [k, { n: v.n, pr: v.pr || 0, max: v.max }])), cat: Object.fromEntries(Object.entries(S.cat).filter(([k]) => k != 'jpos')), jpdf: { dl: +(C.pro_download_fee || 2000), month: +(C.monthly_pro_fee || 25000), days: +(C.monthly_duration_days || 30) }, bill: { wa: S.wa, bank: S.bank, qris: S.qris, jposBank: C.pay_bank || '', jpdfBank: C.bank_account_info || '' }, gw: gwCfg(C), hist });
  }

  // kunci payment gateway: disimpan di server, tidak pernah dikirim balik (hanya status aktif)
  if (p == '/api/admin/gateway' && M == 'PUT') {
    const ch = []; for (const k of ['midtrans', 'tripay', 'duitku']) if (b[k] != null && String(b[k]).trim()) { const v = String(b[k]).trim(); if (v != '-' && !/^[\w.\-]{8,200}$/.test(v)) return J({ e: 'Format kunci ' + k + ' tidak dikenali' }, 400); await cfgSet(env, 'gw_' + k, v == '-' ? '' : v); ch.push(k + (v == '-' ? ' diputus' : ' diganti')); }
    if (b.auto != null) { await cfgSet(env, 'gw_auto', b.auto ? '1' : '0'); ch.push('setujui otomatis ' + (b.auto ? 'aktif' : 'mati')); }
    if (ch.length) await audit(env, C, ch.some((c) => /diputus/.test(c)) ? 'Putus koneksi API' : 'Ubah koneksi API', 'Payment gateway', ch.join(', '), ip); return J({ ok: 1 });
  }
  // ----- sistem & log -----
  if (p == '/api/admin/system' && M == 'GET') {
    const d7 = wday(now - 6 * DAY), [sys, itg, ai, errs, ct] = await Promise.all([sysState(env, C), integ(env, C), all(env, 'SELECT day,prov,kind,n,err FROM ai_usage WHERE day>=? ORDER BY day DESC', d7), all(env, 'SELECT t,job,ms,det FROM cron_logs WHERE ok=0 ORDER BY id DESC LIMIT 20'), one(env, 'SELECT SUM(used=0) siap FROM ib_content')]), G = ibCfg(C), L = lifeCfg(C);
    return J({ sys, integ: itg, ai, today: wday(), ttsMax: +C.gem_tts_max || 10, studio: { siap: ct.siap || 0, max: G.bank, on: G.autoContent, pause: (ct.siap || 0) >= G.bank ? 1 : 0 }, errs: errs.map((r) => ({ ...r, n: JOBN[r.job] || r.job })), life: { max: L.max, gap: L.gap }, aiErr: { cs: C.cs_err || '', gem: C.gem_err || '' } });
  }
  if (p == '/api/admin/audit' && M == 'GET') { const s = q('q'), pg = Math.max(0, +q('page') || 0), w = s ? 'WHERE action LIKE ?1 OR target LIKE ?1 OR detail LIKE ?1' : '', a = s ? ['%' + s + '%'] : []; const n = await one(env, `SELECT COUNT(*) n FROM audit_logs ${w}`, ...a); return J({ n: n.n, list: await all(env, `SELECT t,actor,action,target,detail FROM audit_logs ${w} ORDER BY id DESC LIMIT 25 OFFSET ${pg * 25}`, ...a) }); }
  if (p == '/api/admin/cron/run' && M == 'POST') {
    const jobs = x.jobs(true).filter(([k]) => k == b.job); if (!jobs.length) return J({ e: 'Jadwal tidak dikenal' }, 400);
    const r = (await runJobs(env, jobs, 'manual'))[0]; await audit(env, C, 'Jalankan jadwal manual', JOBN[b.job] || b.job, r.ok ? 'berhasil' : r.det, ip); return r.ok ? J({ ok: 1, ms: r.ms, det: r.det }) : J({ e: r.det || 'Gagal' }, 500);
  }
  return null;
}
