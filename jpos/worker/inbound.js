// Inbound Leads resmi (TikTok · Facebook · Instagram · Zapier/Make · tempel manual) untuk Head Admin HomeTech.
// Alur A (DM): calon pembeli mengirim DM kata kunci ("INFO", "DEMO", "HARGA"…) → webhook → dinilai (aturan + AI) →
//   disimpan sebagai lead → balasan dengan link website / Lynk (otomatis bila diizinkan, atau lewat tombol Kirim di Head Admin).
// Alur B (komentar): komentar video/postingan masuk → disaring calon pembeli (Hot/Warm) → balasan publik singkat
//   "cek DM / ketik INFO" dan, bila API mendukung, 1 pesan pribadi pembuka (private reply) — tidak pernah mengirim DM sepihak.
// Pesan hanya dikirim ke orang yang lebih dulu menghubungi (DM) atau berkomentar, dan hanya lewat API resmi.
import { PRODS, ruleScore, aiRun } from './agent.js';
import { gemKey, gemChat } from './gem.js';

export const IBSCHEMA = [
  "CREATE TABLE IF NOT EXISTS ib_leads(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,src TEXT,kind TEXT,uid TEXT,uname TEXT,mid TEXT,ref TEXT,url TEXT,txt TEXT,kw TEXT,prod TEXT,score INTEGER,tier TEXT,summary TEXT,draft TEXT,pub TEXT,ai INTEGER DEFAULT 0,st TEXT DEFAULT 'baru',how TEXT,sent_t INTEGER,err TEXT,clicks INTEGER DEFAULT 0,upd INTEGER,UNIQUE(src,mid))",
  'CREATE INDEX IF NOT EXISTS ib_leads_t ON ib_leads(t)',
  'CREATE INDEX IF NOT EXISTS ib_leads_u ON ib_leads(src,uid,t)',
  'CREATE TABLE IF NOT EXISTS ib_log(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,src TEXT,ev TEXT,det TEXT)',
  'CREATE INDEX IF NOT EXISTS ib_log_t ON ib_log(t)',
  'CREATE TABLE IF NOT EXISTS ib_click(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,dest TEXT,prod TEXT,lead INTEGER,src TEXT,ip TEXT)',
  'CREATE INDEX IF NOT EXISTS ib_click_t ON ib_click(t)',
  // bank konten siap-posting (dibuat AI otomatis tiap jam) — Head Admin tinggal Salin & posting sendiri
  'CREATE TABLE IF NOT EXISTS ib_content(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,prod TEXT,angle TEXT,hook TEXT,caption TEXT,tags TEXT,cta TEXT,ai INTEGER DEFAULT 0,used INTEGER DEFAULT 0,used_t INTEGER)',
  'CREATE INDEX IF NOT EXISTS ib_content_t ON ib_content(used,t)',
];
export const IBALTER = ['ib_leads ADD COLUMN fu INTEGER DEFAULT 0'];
const DAY = 864e5, clip = (s, n) => String(s == null ? '' : s).slice(0, n), E = new TextEncoder();
const GRAPH = 'https://graph.facebook.com/v21.0';

// produk web (dijual di Lynk) + aplikasi HomeTech (dari katalog AI Leads)
const WEB = {
  jpdf: { n: 'JPDF', d: 'edit PDF di HP & laptop: tanda tangan, gabung, edit teks, PDF ke Word/Excel', path: '/promo/jpdf.html', k: ['pdf', 'tanda tangan', 'ttd', 'tandatangan', 'gabung pdf', 'edit pdf', 'scan dokumen'] },
  jtemplate: { n: 'JTemplate', d: 'buat nota & kwitansi usaha dalam 1 menit dengan logo otomatis', path: '/promo/jtemplate.html', k: ['nota', 'kwitansi', 'kuitansi', 'struk', 'faktur', 'invoice', 'bon '] },
  jkonv: { n: 'JKonv', d: 'ubah PDF ke Excel, Word & JPG dengan tabel tetap rapi', path: '/promo/jkonv.html', k: ['pdf ke excel', 'pdf to excel', 'convert', 'konversi', 'ubah pdf', 'ke word', 'ke excel', 'ke jpg'] },
  video: { n: 'Foto Jadi Video', d: 'ubah 1 foto produk jadi video iklan & konten TikTok/Reels', path: '/promo/video.html', k: ['video', 'iklan', 'konten', 'reels', 'edit video', 'foto jadi video'] },
};
const ALL = { ...WEB, ...Object.fromEntries(Object.entries(PRODS).map(([k, v]) => [k, { n: v.n, d: v.d, path: '/promo/#' + k, k: v.k }])) };
// kata pemicu default untuk DM (Opsi A) dan pola pertanyaan calon pembeli di komentar (Opsi B)
const KW0 = 'INFO,DEMO,HARGA,BELI,ORDER,MAU,KASIR,PDF,NOTA,VIDEO,LINK';
const ASK = [['berapa', 25], ['brp', 25], ['harga', 30], ['hrg', 25], ['link', 25], ['linknya', 30], ['mau', 15], ['minat', 30], ['order', 30], ['beli', 30], ['bisa buat', 25], ['bisa untuk', 25], ['bisa dipakai', 20], ['cara pakai', 20], ['caranya', 15], ['gimana', 10], ['gmn', 10], ['info', 20], ['demo', 25], ['coba', 15], ['butuh', 20], ['dimana', 15], ['di mana', 15], ['download', 20], ['?', 8]];

export function ibCfg(C) {
  let links = {}; try { links = JSON.parse(C.ib_links || '{}') || {}; } catch (e) { }
  return {
    on: C.ib_on !== '0', autoDm: C.ib_auto_dm == '1', autoCm: C.ib_auto_cm == '1', autoPr: C.ib_auto_pr == '1',
    min: Math.max(30, Math.min(95, +C.ib_min || 60)), kw: String(C.ib_kw || KW0).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 30),
    lynk: C.lynk || 'https://lynk.id/mucus', links,
    pubMsg: C.ib_pub || 'Halo kak 👋 terima kasih komentarnya! Info lengkap & link sudah kami siapkan — kirim DM kata *INFO* ya, atau cek link di bio 🙏',
    autoContent: C.ib_auto_content !== '0', bank: Math.max(6, Math.min(40, +C.ib_bank || 15)),
  };
}
// sudut pandang konten yang dirotasi supaya materi tidak monoton
const ANGLES = [
  ['masalah', 'mulai dari masalah/keluhan yang dirasakan pemilik usaha, lalu tawarkan solusinya'],
  ['sebelum-sesudah', 'bandingkan cara lama yang ribet vs cara baru yang cepat pakai aplikasi ini'],
  ['fitur', 'tonjolkan 3 fitur unggulan yang paling bikin penasaran'],
  ['hemat', 'tekankan hemat waktu & biaya, harga terjangkau'],
  ['sosial', 'kesan ramai dipakai banyak usaha, ajak ikut mencoba'],
  ['cara', 'jelaskan betapa gampang memakainya dalam 3 langkah'],
];
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hmac(secret, msg) { const k = await crypto.subtle.importKey('raw', E.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, E.encode(msg))); }
function same(a, b) { a = String(a || ''); b = String(b || ''); if (a.length != b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const rnd = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
async function ibLog(env, src, ev, det) { try { await env.DB.prepare('INSERT INTO ib_log(t,src,ev,det) VALUES(?,?,?,?)').bind(Date.now(), src, clip(ev, 30), det ? clip(det, 300) : null).run(); if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM ib_log WHERE t<?').bind(Date.now() - 60 * DAY).run(); } catch (e) { } }

// ---------- penilaian ----------
const low = (s) => ' ' + String(s || '').toLowerCase().replace(/\s+/g, ' ') + ' ';
export function ibRule(text, kind, G) {
  const s = low(text), up = String(text || '').toUpperCase(), r = ruleScore(text);
  let sc = r.score, prod = r.prod, kw = '';
  for (const w of G.kw) if (new RegExp('(^|[^A-Z0-9])' + w.replace(/[^A-Z0-9 ]/g, '') + '([^A-Z0-9]|$)').test(up)) { kw = w; break; }
  if (kw) sc += kind == 'dm' ? 45 : 25;
  for (const [w, v] of ASK) if (s.includes(w)) sc += v;
  let bk = 0; for (const [id, p] of Object.entries(WEB)) { const n = p.k.reduce((a, w) => a + (s.includes(w) ? 1 : 0), 0); if (n > bk) { bk = n; const pc = PRODS[prod] ? PRODS[prod].k.reduce((x, w) => x + (s.includes(w) ? 1 : 0), 0) : 0; if (prod == 'none' || n >= pc || !PRODS[prod]) prod = id; } }
  if (bk && sc < 40) sc += 15;
  if (/(warkop|kafe|cafe|kopi|resto|kedai|rumah makan)/.test(s) && (prod == 'jpos' || prod == 'none')) prod = 'jcoffe';
  else if (prod == 'none' && /(warung|toko|kios|grosir|minimarket|kasir)/.test(s)) prod = 'jpos';
  if (/\b(spam|follow back|f4f|promo(si)? (gratis|akun)|jasa (followers|like)|slot|judi|gacor)\b/i.test(text)) sc = 0;
  sc = Math.max(0, Math.min(100, sc));
  return { score: sc, prod: ALL[prod] ? prod : 'none', kw };
}
const tierOf = (sc, G) => (sc >= G.min ? 'hot' : sc >= Math.max(25, G.min - 30) ? 'warm' : 'cold');
function links(origin, G, prod, id) {
  const p = ALL[prod] ? prod : '';
  return { site: origin + '/go/w/' + (p || 'home') + (id ? '?i=' + id : ''), lynk: origin + '/go/l/' + (p || 'home') + (id ? '?i=' + id : '') };
}
function tplDm(prod, name, L) {
  const P = ALL[prod], hi = 'Halo' + (name ? ' ' + clip(name, 30) : '') + ' 👋 terima kasih sudah menghubungi HomeTech!';
  if (!P) return `${hi}\nKami membuat aplikasi kasir, nota/kwitansi, editor PDF, foto→video iklan, dan aplikasi custom untuk usaha.\n• Coba gratis: ${L.site}\n• Paket & panduan lengkap (mulai Rp10.000): ${L.lynk}\nBoleh tahu usahanya bidang apa? Nanti kami bantu pilihkan yang paling pas 🙏`;
  return `${hi}\n${P.n} cocok untuk ${P.d}.\n• Coba gratis: ${L.site}\n• Paket & panduan lengkap di Lynk: ${L.lynk}\nAda yang mau ditanyakan lagi? Kami bantu sampai bisa dipakai 🙏`;
}
async function aiClassify(env, C, text, kind, r) {
  const cat = Object.entries(ALL).map(([id, p]) => `- ${id}: ${p.n} — ${p.d}`).join('\n');
  const sys = `Kamu analis penjualan HomeTech (software house Indonesia). Produk:\n${cat}\nPesan berikut adalah ${kind == 'dm' ? 'DM yang dikirim langsung ke akun HomeTech' : 'komentar di video/postingan HomeTech'}. Nilai apakah pengirimnya calon pembeli. Spam, promosi akun lain, komentar iseng = skor rendah.\nBalas HANYA JSON: {"prod":"<id produk atau none>","score":0-100,"ringkas":"<maks 15 kata>","balas":"<balasan ramah bahasa Indonesia maks 3 kalimat, sebut kata LINK_SITUS dan LINK_LYNK di tempat link>"}`;
  const msgs = [{ role: 'system', content: sys }, { role: 'user', content: clip(text, 1200) }];
  let raw = '';
  if (gemKey(env, C) && C.gem_cs !== '0') { try { raw = await gemChat(env, C, msgs, 300, 0.2); } catch (e) { } }
  if (!raw && env.AI) { try { raw = await aiRun(env, ['@cf/meta/llama-3.3-70b-instruct-fp8-fast'], { messages: msgs, max_tokens: 320, temperature: 0.2 }); } catch (e) { } }
  const m = raw && raw.match(/\{[\s\S]*\}/); if (!m) return null;
  try { const j = JSON.parse(m[0]); return { prod: ALL[j.prod] ? j.prod : r.prod, score: Math.round(Math.max(0, Math.min(100, +j.score || 0)) * 0.6 + r.score * 0.4), summary: clip(j.ringkas, 160), reply: clip(j.balas, 700) }; } catch (e) { return null; }
}

// ---------- simpan lead (dipakai semua sumber) ----------
export async function ibIntake(env, C, origin, it) {
  const G = ibCfg(C); if (!G.on) return { skip: 'off' };
  const text = clip(String(it.text || '').trim(), 2000); if (!text) return { skip: 'empty' };
  const src = clip(it.src || 'manual', 20), kind = it.kind == 'comment' ? 'comment' : 'dm', mid = clip(it.mid || ('m' + Date.now() + rnd(3)), 120);
  const ex = await env.DB.prepare('SELECT id FROM ib_leads WHERE src=? AND mid=?').bind(src, mid).first(); if (ex) return { dup: ex.id };
  const r = ibRule(text, kind, G); let ai = null;
  if (r.score >= 20 && it.ai !== false) ai = await aiClassify(env, C, text, kind, r);
  const prod = ai ? ai.prod : r.prod, score = ai ? Math.max(ai.score, r.kw && kind == 'dm' ? G.min : 0) : r.score, tier = tierOf(score, G), now = Date.now();
  const ins = await env.DB.prepare('INSERT INTO ib_leads(t,src,kind,uid,uname,mid,ref,url,txt,kw,prod,score,tier,summary,ai,upd) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id')
    .bind(now, src, kind, clip(it.uid, 120), clip(it.uname, 80), mid, clip(it.ref, 160), clip(it.url, 300), text, r.kw || null, prod, score, tier, ai ? ai.summary : clip(text, 140), ai ? 1 : 0, now).first();
  const id = ins.id, L = links(origin, G, prod, id);
  const draft = ai && ai.reply ? (ai.reply.replace(/LINK_SITUS/g, L.site).replace(/LINK_LYNK/g, L.lynk) + (ai.reply.includes('LINK_LYNK') ? '' : '\n' + L.lynk)) : tplDm(prod, it.uname, L);
  await env.DB.prepare('UPDATE ib_leads SET draft=?,pub=? WHERE id=?').bind(clip(draft, 900), kind == 'comment' ? G.pubMsg : null, id).run();
  await ibLog(env, src, 'masuk', `${kind} #${id} ${tier} ${score} ${prod}`);
  const out = { id, tier, score, prod };
  // balas otomatis — hanya lewat API resmi, hanya ke orang yang menghubungi lebih dulu, maksimal 1x per orang per 24 jam
  try {
    if (kind == 'dm' && G.autoDm && (tier == 'hot' || r.kw) && canSend(C, src, 'dm')) {
      const prev = await env.DB.prepare("SELECT COUNT(*) n FROM ib_leads WHERE src=? AND uid=? AND how LIKE 'auto%' AND sent_t>?").bind(src, clip(it.uid, 120), now - DAY).first();
      if (!prev.n) out.sent = await sendLead(env, C, id, 'dm', draft, 'auto-dm');
    }
    if (kind == 'comment' && G.autoCm && tier != 'cold' && canSend(C, src, 'pub')) {
      if (!(await busy(env, 'pub', 30))) out.sent = await sendLead(env, C, id, 'pub', G.pubMsg, 'auto-publik');
      if (G.autoPr && tier == 'hot' && canSend(C, src, 'pr')) out.pr = await sendLead(env, C, id, 'pr', draft, 'auto-pribadi');
    }
  } catch (e) { await ibLog(env, src, 'gagal-auto', e.message); }
  return out;
}
async function busy(env, how, perHour) { const n = await env.DB.prepare("SELECT COUNT(*) n FROM ib_log WHERE ev=? AND t>?").bind('kirim-' + how, Date.now() - 36e5).first(); return n.n >= perHour; }
// API resmi yang tersedia: Meta (Facebook Page & Instagram profesional). TikTok: balasan disalin dari Head Admin.
function canSend(C, src, how) { if (src == 'facebook' || src == 'instagram') return !!C.ib_meta_tok; return false; }

async function graph(path, tok, body) {
  const r = await fetch(GRAPH + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(clip((j.error && (j.error.error_user_msg || j.error.message)) || 'HTTP ' + r.status, 200)); return j;
}
// how: dm = balas DM · pub = balas komentar secara publik · pr = 1 pesan pribadi dari komentar (private reply)
export async function sendLead(env, C, id, how, text, tag) {
  const L = await env.DB.prepare('SELECT * FROM ib_leads WHERE id=?').bind(id).first(); if (!L) throw new Error('Lead tidak ditemukan');
  text = clip(String(text || '').trim(), 1900); if (!text) throw new Error('Pesan kosong');
  if (!canSend(C, L.src, how)) throw new Error(L.src == 'tiktok' ? 'TikTok belum menyediakan API kirim untuk akun ini — salin balasan lalu kirim dari aplikasi TikTok' : 'Token Meta belum diisi di Head Admin');
  const tok = C.ib_meta_tok;
  try {
    if (how == 'dm') {
      if (L.kind != 'dm' || !L.uid) throw new Error('Lead ini bukan DM');
      if (Date.now() - L.t > DAY) throw new Error('Lewat 24 jam sejak pesan terakhir — aturan Meta melarang membalas otomatis, balas manual dari Inbox');
      await graph('/me/messages', tok, { recipient: { id: L.uid }, messaging_type: 'RESPONSE', message: { text } });
    } else if (how == 'pub') {
      if (L.kind != 'comment' || !L.mid) throw new Error('Lead ini bukan komentar');
      if (L.src == 'instagram') await graph('/' + encodeURIComponent(L.mid) + '/replies', tok, { message: text });
      else await graph('/' + encodeURIComponent(L.mid) + '/comments', tok, { message: text });
    } else if (how == 'pr') {
      if (L.kind != 'comment' || !L.mid) throw new Error('Lead ini bukan komentar');
      if (Date.now() - L.t > 7 * DAY) throw new Error('Private reply hanya bisa dalam 7 hari setelah komentar');
      const done = await env.DB.prepare("SELECT COUNT(*) n FROM ib_log WHERE ev='kirim-pr' AND det LIKE ?").bind('#' + id + ' %').first(); if (done.n) throw new Error('Private reply untuk komentar ini sudah pernah dikirim (maksimal 1x)');
      await graph('/me/messages', tok, { recipient: { comment_id: L.mid }, message: { text } });
    } else throw new Error('Jenis kirim tidak dikenal');
    await env.DB.prepare("UPDATE ib_leads SET st='dibalas',how=?,sent_t=?,err=NULL,upd=? WHERE id=?").bind(tag || how, Date.now(), Date.now(), id).run();
    await ibLog(env, L.src, 'kirim-' + how, '#' + id + ' ' + (tag || ''));
    return true;
  } catch (e) {
    await env.DB.prepare('UPDATE ib_leads SET err=?,upd=? WHERE id=?').bind(clip(e.message, 200), Date.now(), id).run();
    await ibLog(env, L.src, 'gagal-' + how, '#' + id + ' ' + e.message); throw e;
  }
}

// ---------- parser webhook ----------
function metaItems(b) {
  const out = [], obj = b && b.object; if (!obj || !Array.isArray(b.entry)) return out;
  const src = obj == 'instagram' ? 'instagram' : 'facebook';
  for (const e of b.entry) {
    for (const m of e.messaging || []) {
      const msg = m.message; if (!msg || msg.is_echo || !msg.text || !m.sender || m.sender.id == e.id) continue;
      out.push({ src, kind: 'dm', uid: m.sender.id, mid: msg.mid, text: msg.text });
    }
    for (const c of e.changes || []) {
      const v = c.value || {};
      if (src == 'facebook' && c.field == 'feed' && v.item == 'comment' && v.verb == 'add' && v.message && !(v.from && v.from.id == e.id))
        out.push({ src, kind: 'comment', uid: v.from && v.from.id, uname: v.from && v.from.name, mid: v.comment_id, ref: v.post_id, text: v.message, url: v.post_id ? 'https://facebook.com/' + v.post_id : '' });
      if (src == 'instagram' && c.field == 'comments' && v.text && !(v.from && v.from.id == e.id))
        out.push({ src, kind: 'comment', uid: v.from && v.from.id, uname: v.from && v.from.username, mid: v.id, ref: v.media && v.media.id, text: v.text });
    }
  }
  return out;
}
function pick(o, keys) { for (const k of keys) { const v = k.split('.').reduce((a, x) => (a == null ? a : a[x]), o); if (v != null && v !== '') return v; } return ''; }
function ttItems(b) {
  let c = b && b.content; if (typeof c == 'string') { try { c = JSON.parse(c); } catch (e) { c = { text: c }; } }
  c = c || b || {}; const ev = String(b && b.event || c.event || '').toLowerCase();
  const text = pick(c, ['text', 'message.text', 'message', 'comment_text', 'comment.text', 'content.text']);
  if (!text || typeof text != 'string') return [];
  return [{ src: 'tiktok', kind: /comment/.test(ev) ? 'comment' : 'dm', uid: String(pick(c, ['from_user_id', 'user_openid', 'sender.id', 'user.id']) || pick(b, ['user_openid']) || ''), uname: String(pick(c, ['from_user_name', 'display_name', 'username', 'user.name']) || ''), mid: String(pick(c, ['message_id', 'comment_id', 'id']) || (b.create_time ? 't' + b.create_time : '')), ref: String(pick(c, ['video_id', 'item_id']) || ''), text }];
}

// ---------- mesin konten otomatis (dibuat AI, dipost manual oleh Head Admin) ----------
const CPROD = ['jpos', 'jtemplate', 'jpdf', 'jkonv', 'video', 'jcoffe', 'jdata'];
function tplContent(prod, angle, L) {
  const P = ALL[prod] || { n: 'HomeTech', d: 'aplikasi usaha' };
  return { hook: `Masih repot urus ${P.n}?\nAda cara yang jauh lebih cepat 👇\nCek sampai habis ya`, caption: `${P.n} — ${P.d}. Dipakai langsung di HP, tablet & laptop. Coba gratis dulu, baru putuskan.\n\nLink ada di bio 👇`, tags: '#usahaindonesia #umkm #aplikasiusaha #' + P.n.toLowerCase().replace(/[^a-z0-9]/g, ''), cta: `Coba & info lengkap: ${L.lynk}` };
}
export async function ibGenContent(env, C, origin, n) {
  const G = ibCfg(C); n = Math.max(1, Math.min(6, n || 1)); const out = [];
  const last = (await env.DB.prepare('SELECT prod FROM ib_content ORDER BY id DESC LIMIT 6').all()).results.map((r) => r.prod);
  for (let i = 0; i < n; i++) {
    const prod = CPROD[(last.length + i) % CPROD.length], A = ANGLES[Math.floor(Math.random() * ANGLES.length)], P = ALL[prod] || {};
    const L = { lynk: /^https:\/\//.test(G.links[prod] || '') ? G.links[prod] : G.lynk, site: origin + '/go/w/' + prod };
    let c = null;
    const sys = `Kamu pembuat konten TikTok/Reels untuk HomeTech (software house Indonesia). Produk: ${P.n} — ${P.d}. Buat 1 ide konten promosi dengan sudut pandang: ${A[1]}.\nBahasa Indonesia santai, menjual, tanpa berlebihan. Balas HANYA JSON: {"hook":"3 baris teks yang muncul di layar untuk menahan penonton, pisahkan dengan \\n","caption":"caption 2-4 kalimat, akhiri dengan ajakan cek link di bio","tags":"5-7 hashtag relevan dipisah spasi"}`;
    let raw = '';
    if (gemKey(env, C) && C.gem_cs !== '0') { try { raw = await gemChat(env, C, [{ role: 'system', content: sys }, { role: 'user', content: 'Buat sekarang.' }], 320, 0.9); } catch (e) { } }
    if (!raw && env.AI) { try { raw = await aiRun(env, ['@cf/meta/llama-3.3-70b-instruct-fp8-fast'], { messages: [{ role: 'system', content: sys }, { role: 'user', content: 'Buat sekarang.' }], max_tokens: 360, temperature: 0.9 }); } catch (e) { } }
    const m = raw && raw.match(/\{[\s\S]*\}/);
    if (m) { try { const j = JSON.parse(m[0]); c = { hook: clip(j.hook, 300), caption: clip(j.caption, 600), tags: clip(j.tags, 200), cta: `Coba & info: ${L.lynk}`, ai: 1 }; } catch (e) { } }
    if (!c) c = { ...tplContent(prod, A[0], L), ai: 0 };
    await env.DB.prepare('INSERT INTO ib_content(t,prod,angle,hook,caption,tags,cta,ai) VALUES(?,?,?,?,?,?,?,?)').bind(Date.now(), prod, A[0], c.hook, c.caption, c.tags, c.cta, c.ai).run();
    out.push({ prod, ...c });
  }
  await ibLog(env, 'konten', 'dibuat', n + ' konten');
  return out;
}
// cron tiap jam: jaga bank konten tetap terisi, buang konten lama yang sudah dipakai
export async function ibCron(env, C, cfgSet, now) {
  const G = ibCfg(C); if (!G.on || !G.autoContent) return;
  const origin = C.site_origin || 'https://aplikasi-kasir-pos-gratis--apk.muchlis7771.workers.dev';
  const n = (await env.DB.prepare('SELECT COUNT(*) n FROM ib_content WHERE used=0').first()).n;
  if (n < G.bank) await ibGenContent(env, C, origin, Math.min(2, G.bank - n));
  await env.DB.prepare('DELETE FROM ib_content WHERE used=1 AND used_t<?').bind(now - 14 * DAY).run();
  // auto follow-up: lead yang sudah dibalas tapi belum klik link dalam 2 hari → siapkan draf FU closing (tidak dikirim otomatis)
  try {
    const due = (await env.DB.prepare("SELECT id FROM ib_leads WHERE st='dibalas' AND clicks=0 AND COALESCE(fu,0)<2 AND sent_t<? AND sent_t>? LIMIT 20").bind(now - 2 * DAY, now - 9 * DAY).all()).results;
    for (const r of due) await ibMakeFu(env, C, origin, r.id);
  } catch (e) { }
}
// buat / perbarui draf follow-up closing untuk 1 lead (dikirim manual oleh Head Admin)
export async function ibMakeFu(env, C, origin, id) {
  const G = ibCfg(C), L = await env.DB.prepare('SELECT * FROM ib_leads WHERE id=?').bind(id).first(); if (!L) return null;
  const stage = Math.min(2, (L.fu || 0)) + 1, prod = L.prod, lk = links(origin, G, prod, id), P = ALL[prod] || {};
  const sys = `Kamu CS penjualan HomeTech. Calon pembeli ini sebelumnya menghubungi lewat ${L.src} dan sudah kami balas, tapi belum merespons/klik. Buat 1 pesan follow-up singkat (maks 3 kalimat), ramah, tidak memaksa, mendorong untuk mencoba/membeli ${P.n || 'produk kami'}. ${stage >= 2 ? 'Ini follow-up kedua: tambahkan dorongan lembut seperti menanyakan kendala atau menawarkan bantuan sampai bisa.' : ''} Sebut kata LINK di tempat tautan. Balas HANYA pesannya.`;
  let msg = '';
  if (gemKey(env, C) && C.gem_cs !== '0') { try { msg = clip(await gemChat(env, C, [{ role: 'system', content: sys }, { role: 'user', content: clip(L.txt, 300) }], 160, 0.6), 500); } catch (e) { } }
  if (!msg) msg = `Halo${L.uname ? ' ' + clip(L.uname, 30) : ''} 👋 masih berminat dengan ${P.n || 'aplikasi kami'}? Kalau ada yang mau ditanya kami bantu sampai bisa dipakai ya. Coba di sini: LINK`;
  msg = msg.replace(/LINK/g, lk.lynk);
  await env.DB.prepare("UPDATE ib_leads SET draft=?,fu=?,st=CASE WHEN st='abaikan' THEN st ELSE 'baru' END,upd=? WHERE id=?").bind(msg, stage, Date.now(), id).run();
  return msg;
}

// ---------- rute publik ----------
export async function ibPublic(x) {
  const { env, p, M, req, u, ip, J, limited, C, origin } = x;
  if (p == '/api/hs/ib/meta' && M == 'GET') { // verifikasi webhook Meta
    if (u.searchParams.get('hub.mode') == 'subscribe' && C.ib_meta_verify && same(u.searchParams.get('hub.verify_token'), C.ib_meta_verify)) return new Response(u.searchParams.get('hub.challenge') || '', { status: 200 });
    return new Response('forbidden', { status: 403 });
  }
  if (!p.startsWith('/api/hs/ib/') || M != 'POST') return null;
  if (await limited(env, 'ibh:' + ip, 600, 36e5)) return J({ ok: 1 });
  const raw = await req.text(); let b = {}; try { b = JSON.parse(raw || '{}'); } catch (e) { return J({ e: 'JSON tidak valid' }, 400); }
  let items = [], src = '';
  if (p == '/api/hs/ib/meta') {
    src = 'meta'; const sig = (req.headers.get('X-Hub-Signature-256') || '').replace(/^sha256=/, '');
    if (C.ib_meta_secret && !same(sig, await hmac(C.ib_meta_secret, raw))) { await ibLog(env, 'meta', 'tanda-salah', ip); return new Response('bad signature', { status: 401 }); }
    items = metaItems(b);
  } else if (p == '/api/hs/ib/tiktok') {
    src = 'tiktok'; const h = req.headers.get('TikTok-Signature') || '', t = (h.match(/t=(\d+)/) || [])[1], s = (h.match(/s=([a-f0-9]+)/) || [])[1];
    if (C.ib_tt_secret && !(t && s && same(s, await hmac(C.ib_tt_secret, t + '.' + raw)))) { await ibLog(env, 'tiktok', 'tanda-salah', ip); return new Response('bad signature', { status: 401 }); }
    items = ttItems(b);
  } else if (p.startsWith('/api/hs/ib/hook/')) { // Zapier / Make / n8n meneruskan DM & komentar TikTok/FB/IG
    src = 'hook'; if (!C.ib_hook_key || !same(p.slice('/api/hs/ib/hook/'.length), C.ib_hook_key)) return J({ e: 'Kunci webhook salah' }, 403);
    const arr = Array.isArray(b) ? b : Array.isArray(b.items) ? b.items : [b];
    items = arr.slice(0, 50).map((v) => ({ src: ['tiktok', 'facebook', 'instagram', 'whatsapp', 'lain'].includes(String(v.src || v.platform || '').toLowerCase()) ? String(v.src || v.platform).toLowerCase() : 'lain', kind: /comment|komentar/i.test(v.kind || v.type || '') ? 'comment' : 'dm', uid: v.uid || v.user_id || v.from_id || '', uname: v.name || v.username || v.uname || '', mid: v.id || v.mid || v.message_id || v.comment_id || '', ref: v.ref || v.post_id || v.video_id || '', url: v.url || '', text: v.text || v.message || v.comment || '' }));
  } else return null;
  await ibLog(env, src, 'webhook', items.length + ' item');
  for (const it of items.slice(0, 50)) { try { await ibIntake(env, C, origin, it); } catch (e) { await ibLog(env, src, 'error', e.message); } }
  return J({ ok: 1, n: items.length });
}
// link terlacak dari balasan: /go/l/<produk>?i=<lead> → Lynk · /go/w/<produk> → website
export async function ibGo(env, p, u, ip, C, limited, origin) {
  const m = p.match(/^\/go\/(l|w)\/([a-z0-9]+)$/); if (!m) return null;
  const G = ibCfg(C), prod = m[2], lead = Math.round(+u.searchParams.get('i') || 0) || null;
  const dest = m[1] == 'l' ? (/^https:\/\//.test(G.links[prod] || '') ? G.links[prod] : G.lynk) : origin + (ALL[prod] ? ALL[prod].path : '/promo/');
  try {
    if (!(await limited(env, 'go:' + ip + ':' + prod, 20, 36e5))) {
      await env.DB.prepare('INSERT INTO ib_click(t,dest,prod,lead,src,ip) VALUES(?,?,?,?,?,?)').bind(Date.now(), m[1] == 'l' ? 'lynk' : 'web', prod, lead, clip(u.searchParams.get('s') || '', 20), clip(ip, 60)).run();
      if (lead) await env.DB.prepare('UPDATE ib_leads SET clicks=clicks+1 WHERE id=?').bind(lead).run();
    }
  } catch (e) { }
  return Response.redirect(dest + (m[1] == 'w' && dest.indexOf('?') < 0 ? (dest.includes('#') ? '' : '?src=ib') : ''), 302);
}

// ---------- Head Admin ----------
export async function ibAdmin(x) {
  const { env, p, M, b, J, C, cfgSet, origin, u } = x; if (!p.startsWith('/api/admin/ib')) return null;
  // kunci/token verifikasi dibuat otomatis sekali
  if (!C.ib_hook_key) { await cfgSet(env, 'ib_hook_key', rnd(16)); C.ib_hook_key = (await env.DB.prepare("SELECT v FROM cfg WHERE k='ib_hook_key'").first()).v; }
  if (!C.ib_meta_verify) { await cfgSet(env, 'ib_meta_verify', 'ht-' + rnd(10)); C.ib_meta_verify = (await env.DB.prepare("SELECT v FROM cfg WHERE k='ib_meta_verify'").first()).v; }
  const G = ibCfg(C), now = Date.now(), d0 = new Date(now + 288e5); d0.setUTCHours(0, 0, 0, 0); const today = d0.getTime() - 288e5;
  if (p == '/api/admin/ib' && M == 'GET') {
    const q = clip(u.searchParams.get('q') || '', 60), st = u.searchParams.get('st') || '', tier = u.searchParams.get('tier') || '', src = u.searchParams.get('src') || '';
    const w = [], a = []; if (st) { w.push('st=?'); a.push(st); } if (tier) { w.push('tier=?'); a.push(tier); } if (src) { w.push('src=?'); a.push(src); } if (q) { w.push('(txt LIKE ? OR uname LIKE ?)'); a.push('%' + q + '%', '%' + q + '%'); }
    const leads = (await env.DB.prepare('SELECT id,t,src,kind,uid,uname,ref,url,txt,kw,prod,score,tier,summary,draft,pub,ai,st,how,sent_t,err,clicks,fu FROM ib_leads' + (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY (st=\'baru\') DESC, (tier=\'hot\') DESC, t DESC LIMIT 120').bind(...a).all()).results;
    const one = async (sql, ...v) => (await env.DB.prepare(sql).bind(...v).first()) || {};
    const tot = await one("SELECT COUNT(*) n, SUM(tier='hot') hot, SUM(tier='warm') warm, SUM(st='baru' AND tier!='cold') todo, SUM(st='dibalas') rep, SUM(clicks>0) clk FROM ib_leads");
    const t1 = await one("SELECT COUNT(*) n, SUM(tier='hot') hot, SUM(st='dibalas') rep FROM ib_leads WHERE t>?", today);
    const c1 = await one("SELECT COUNT(*) n, SUM(dest='lynk') lynk FROM ib_click WHERE t>?", today), c7 = await one("SELECT COUNT(*) n, SUM(dest='lynk') lynk FROM ib_click WHERE t>?", now - 7 * DAY);
    const bySrc = (await env.DB.prepare("SELECT src, COUNT(*) n, SUM(tier='hot') hot, SUM(st='dibalas') rep, SUM(clicks) clk FROM ib_leads WHERE t>? GROUP BY src ORDER BY n DESC").bind(now - 30 * DAY).all()).results;
    const byProd = (await env.DB.prepare("SELECT prod, COUNT(*) n, SUM(tier='hot') hot FROM ib_leads WHERE t>? GROUP BY prod ORDER BY n DESC LIMIT 12").bind(now - 30 * DAY).all()).results.map((r) => ({ ...r, name: ALL[r.prod] ? ALL[r.prod].n : 'Umum' }));
    const days = (await env.DB.prepare("SELECT CAST((t+28800000)/86400000 AS INTEGER) d, COUNT(*) n, SUM(tier='hot') hot, SUM(st='dibalas') rep FROM ib_leads WHERE t>? GROUP BY d ORDER BY d").bind(today - 13 * DAY).all()).results;
    const cdays = (await env.DB.prepare("SELECT CAST((t+28800000)/86400000 AS INTEGER) d, COUNT(*) n, SUM(dest='lynk') lynk FROM ib_click WHERE t>? GROUP BY d ORDER BY d").bind(today - 13 * DAY).all()).results;
    const log = (await env.DB.prepare('SELECT t,src,ev,det FROM ib_log ORDER BY id DESC LIMIT 40').all()).results;
    const lastHook = await one("SELECT MAX(t) t FROM ib_log WHERE ev='webhook'");
    const content = (await env.DB.prepare('SELECT id,t,prod,angle,hook,caption,tags,cta,ai,used FROM ib_content WHERE used=0 ORDER BY id DESC LIMIT 30').all()).results.map((r) => ({ ...r, name: ALL[r.prod] ? ALL[r.prod].n : r.prod }));
    const ctot = await one('SELECT COUNT(*) n, SUM(used=0) siap, SUM(used=1) dipakai FROM ib_content');
    const mask = (v) => (v ? clip(v, 4) + '…' + String(v).slice(-4) : '');
    return J({
      cfg: { on: G.on, autoDm: G.autoDm, autoCm: G.autoCm, autoPr: G.autoPr, min: G.min, kw: G.kw.join(','), pub: G.pubMsg, links: G.links, lynk: G.lynk, autoContent: G.autoContent, bank: G.bank, metaTok: mask(C.ib_meta_tok), metaSecret: mask(C.ib_meta_secret), ttSecret: mask(C.ib_tt_secret), verify: C.ib_meta_verify },
      urls: { meta: origin + '/api/hs/ib/meta', tiktok: origin + '/api/hs/ib/tiktok', hook: origin + '/api/hs/ib/hook/' + C.ib_hook_key },
      ai: gemKey(env, C) ? 'Gemini' : env.AI ? 'Workers AI' : 'aturan', prods: Object.fromEntries(Object.entries(ALL).map(([k, v]) => [k, v.n])), web: Object.keys(WEB),
      tot, t1, c1, c7, bySrc, byProd, days, cdays, log, lastHook: lastHook.t || 0, leads, content, ctot,
    });
  }
  if (p == '/api/admin/ib/cfg' && M == 'POST') {
    const bool = (k, v) => (v != null ? cfgSet(env, k, v ? '1' : '0') : 0);
    await bool('ib_on', b.on); await bool('ib_auto_dm', b.autoDm); await bool('ib_auto_cm', b.autoCm); await bool('ib_auto_pr', b.autoPr); await bool('ib_auto_content', b.autoContent);
    if (b.min != null) await cfgSet(env, 'ib_min', Math.max(30, Math.min(95, Math.round(+b.min) || 60)));
    if (b.bank != null) await cfgSet(env, 'ib_bank', Math.max(6, Math.min(40, Math.round(+b.bank) || 15)));
    if (typeof b.kw == 'string') await cfgSet(env, 'ib_kw', b.kw.toUpperCase().replace(/[^A-Z0-9, ]/g, '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 30).join(','));
    if (typeof b.pub == 'string' && b.pub.trim()) await cfgSet(env, 'ib_pub', clip(b.pub.trim(), 400));
    if (b.links && typeof b.links == 'object') { const o = {}; for (const [k, v] of Object.entries(b.links)) { if (!ALL[k]) continue; const s = String(v || '').trim(); if (!s) continue; if (!/^https:\/\/[^\s"'<>]+$/.test(s)) return J({ e: 'Link ' + ALL[k].n + ' harus diawali https://' }, 400); o[k] = clip(s, 200); } await cfgSet(env, 'ib_links', JSON.stringify(o)); }
    const sec = (k, v, rx, msg) => { if (v == null) return null; const s = String(v).trim(); if (s && !rx.test(s)) return msg; return cfgSet(env, k, s).then(() => null); };
    for (const [k, v, rx, msg] of [['ib_meta_tok', b.metaTok, /^[A-Za-z0-9_\-|.]{30,600}$/, 'Format Page Access Token tidak dikenali'], ['ib_meta_secret', b.metaSecret, /^[a-f0-9]{32}$/i, 'App Secret Meta berupa 32 karakter heksadesimal'], ['ib_tt_secret', b.ttSecret, /^[A-Za-z0-9_\-]{10,200}$/, 'Format Client Secret TikTok tidak dikenali']]) { const e = await sec(k, v, rx, msg); if (e) return J({ e }, 400); }
    if (b.regen == 'hook') await cfgSet(env, 'ib_hook_key', rnd(16));
    if (b.regen == 'verify') await cfgSet(env, 'ib_meta_verify', 'ht-' + rnd(10));
    return J({ ok: 1 });
  }
  if (p == '/api/admin/ib/lead' && M == 'POST') {
    const id = Math.round(+b.id || 0); if (!id) return J({ e: 'id?' }, 400);
    if (b.act == 'send') { try { await sendLead(env, C, id, b.how || 'dm', b.text, 'manual-' + (b.how || 'dm')); return J({ ok: 1 }); } catch (e) { return J({ e: e.message }, 400); } }
    if (b.act == 'mark') { await env.DB.prepare("UPDATE ib_leads SET st='dibalas',how=COALESCE(how,'manual'),sent_t=?,upd=? WHERE id=?").bind(now, now, id).run(); return J({ ok: 1 }); }
    if (b.act == 'ignore') { await env.DB.prepare("UPDATE ib_leads SET st='abaikan',upd=? WHERE id=?").bind(now, id).run(); return J({ ok: 1 }); }
    if (b.act == 'reopen') { await env.DB.prepare("UPDATE ib_leads SET st='baru',upd=? WHERE id=?").bind(now, id).run(); return J({ ok: 1 }); }
    if (b.act == 'draft') { await env.DB.prepare('UPDATE ib_leads SET draft=?,upd=? WHERE id=?').bind(clip(b.text, 1900), now, id).run(); return J({ ok: 1 }); }
    if (b.act == 'fu') { const msg = await ibMakeFu(env, C, origin, id); if (!msg) return J({ e: 'Lead tidak ditemukan' }, 400); return J({ ok: 1, msg }); }
    if (b.act == 'del') { await env.DB.prepare('DELETE FROM ib_leads WHERE id=?').bind(id).run(); return J({ ok: 1 }); }
    return J({ e: 'aksi?' }, 400);
  }
  // mesin konten: bank materi siap-posting
  if (p == '/api/admin/ib/content' && M == 'POST') {
    await cfgSet(env, 'site_origin', origin);
    if (b.act == 'gen') { const siap = (await env.DB.prepare('SELECT COUNT(*) n FROM ib_content WHERE used=0').first()).n; if (siap >= G.bank) return J({ e: `Stok penuh (${siap}/${G.bank}). Pakai atau hapus beberapa materi dulu.` }, 400); const out = await ibGenContent(env, C, origin, Math.max(1, Math.min(6, +b.n || 3))); return J({ ok: 1, n: out.length }); }
    if (b.act == 'use') { await env.DB.prepare('UPDATE ib_content SET used=1,used_t=? WHERE id=?').bind(now, Math.round(+b.id || 0)).run(); return J({ ok: 1 }); }
    if (b.act == 'del') { await env.DB.prepare('DELETE FROM ib_content WHERE id=?').bind(Math.round(+b.id || 0)).run(); return J({ ok: 1 }); }
    return J({ e: 'aksi?' }, 400);
  }
  // Opsi B tanpa API: tempel komentar/DM dari TikTok/FB (1 baris = 1 pesan, format "nama: isi" opsional)
  if (p == '/api/admin/ib/import' && M == 'POST') {
    const src = ['tiktok', 'facebook', 'instagram', 'whatsapp', 'lain'].includes(b.src) ? b.src : 'lain', kind = b.kind == 'dm' ? 'dm' : 'comment';
    const lines = String(b.text || '').split(/\r?\n/).map((s) => s.trim()).filter((s) => s.length > 1).slice(0, 80); let n = 0, hot = 0;
    for (const ln of lines) { const m = ln.match(/^([^:]{1,40}):\s*(.+)$/); const r = await ibIntake(env, C, origin, { src, kind, uname: m ? m[1] : '', text: m ? m[2] : ln, mid: 'imp-' + (await hmac('ib', src + ln)).slice(0, 24), ai: lines.length <= 25 }); if (r && r.id) { n++; if (r.tier == 'hot') hot++; } }
    return J({ ok: 1, n, hot, dup: lines.length - n });
  }
  if (p == '/api/admin/ib/test' && M == 'POST') { const text = clip(b.text, 600), kind = b.kind == 'comment' ? 'comment' : 'dm', r = ibRule(text, kind, G), ai = await aiClassify(env, C, text, kind, r); const prod = ai ? ai.prod : r.prod, score = ai ? ai.score : r.score; return J({ rule: r, ai: !!ai, prod, name: ALL[prod] ? ALL[prod].n : 'Umum', score, tier: tierOf(Math.max(score, r.kw && kind == 'dm' ? G.min : 0), G), reply: ai && ai.reply ? ai.reply.replace(/LINK_SITUS/g, links(origin, G, prod).site).replace(/LINK_LYNK/g, links(origin, G, prod).lynk) : tplDm(prod, '', links(origin, G, prod)) }); }
  return null;
}
