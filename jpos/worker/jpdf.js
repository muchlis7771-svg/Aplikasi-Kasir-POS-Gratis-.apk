// JPDF — editor PDF di browser. File PDF tidak pernah dikirim ke server.
// Server hanya: (1) mencatat statistik pemakaian untuk Head Admin, (2) meneruskan TEKS dokumen ke AI saat pengguna memakai fitur AI.
import { gemChat, gemKey } from './gem.js';
import { aiRun } from './agent.js';

export const JPSCHEMA = [
  'CREATE TABLE IF NOT EXISTS jp_log(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,ev TEXT,tool TEXT,what TEXT,pages INTEGER,ms INTEGER,n INTEGER,err TEXT,dev TEXT,dv TEXT,os TEXT,inch TEXT,ip TEXT)',
  'CREATE INDEX IF NOT EXISTS jp_log_t ON jp_log(t)',
  'CREATE INDEX IF NOT EXISTS jp_log_dev ON jp_log(dev)'
];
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
  if (p == '/api/hs/jpdf' && M == 'POST') {
    if (!EV.includes(b.ev)) return J({ ok: 1 });
    if (await limited(env, 'jpl:' + ip, 500, 36e5)) return J({ ok: 1 });
    await env.DB.prepare('INSERT INTO jp_log(t,ev,tool,what,pages,ms,n,err,dev,dv,os,inch,ip) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(Date.now(), b.ev, c(b.tool, 12), c(b.what || (b.enc ? 'kunci' : b.red ? 'sensor' : b.split ? 'pisah' : ''), 16), int(b.pages, 1e5), int(b.ms, 36e5), int(b.n != null ? b.n : b.files != null ? b.files : b.red, 1e6), c(b.err, 80), c(b.dev, 24).replace(/[^a-z0-9]/gi, ''), c(b.dv, 12), c(b.os, 30), c(b.inch, 8), c(ip, 45)).run();
    return J({ ok: 1 });
  }
  if (p != '/api/hs/jpdf/ai' || M != 'POST') return null;
  if (await limited(env, 'jpai:' + ip, 80, 36e5)) return J({ error: 'Batas pemakaian AI tercapai (80/jam). Coba lagi nanti.' }, 429);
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

export async function jpAdmin({ env, p, M, J, u }) {
  if (p != '/api/admin/jpdf' || M != 'GET') return null;
  const st = (await jpStats(env)) || {};
  const q = (s, ...a) => env.DB.prepare(s).bind(...a).all().then((r) => r.results).catch(() => []);
  const d30 = Date.now() - 30 * 864e5;
  const tools = await q("SELECT CASE WHEN ev='ai' THEN 'ai:' || COALESCE(what,'') ELSE ev END k, COUNT(*) n, COUNT(DISTINCT dev) u FROM jp_log WHERE t>? AND ev NOT IN ('kunjung','pilih') GROUP BY k ORDER BY n DESC", d30);
  const used = await q("SELECT tool, COUNT(DISTINCT dev) u FROM jp_log WHERE t>? AND ev='pilih' GROUP BY tool ORDER BY u DESC", d30);
  const dv = await q('SELECT dv, COUNT(DISTINCT dev) n FROM jp_log WHERE t>? AND dv<>\'\' GROUP BY dv ORDER BY n DESC', d30);
  const errs = await q("SELECT err, COUNT(*) n FROM jp_log WHERE err<>'' AND t>? GROUP BY err ORDER BY n DESC LIMIT 8", d30);
  const days = await q("SELECT CAST((t+28800000)/86400000 AS INT) d, COUNT(DISTINCT dev) u, SUM(ev='simpan') sv FROM jp_log WHERE t>? GROUP BY d ORDER BY d", Date.now() - 14 * 864e5);
  const devs = await q("SELECT dev, MIN(t) first, MAX(t) last, SUM(ev='simpan') sv, SUM(ev='ai') ai, MAX(pages) pages, MAX(dv) dv, MAX(os) os, MAX(inch) inch, (SELECT tool FROM jp_log j2 WHERE j2.dev=j.dev AND tool<>'' ORDER BY t DESC LIMIT 1) tool, (SELECT ip FROM jp_log j3 WHERE j3.dev=j.dev ORDER BY t DESC LIMIT 1) ip FROM jp_log j WHERE dev<>'' GROUP BY dev ORDER BY last DESC LIMIT 150");
  const qq = c(u && u.searchParams.get('q'), 30).replace(/[^a-z0-9]/gi, '');
  const log = await q("SELECT t, ev, tool, what, pages, ms, n, err, dev, dv, os FROM jp_log WHERE ev NOT IN ('pilih') " + (qq ? 'AND dev LIKE ? ' : '') + 'ORDER BY t DESC LIMIT 200', ...(qq ? [qq + '%'] : []));
  return J(Object.assign(st, { tools, used, dv, errs, days, devs: devs.map((x) => Object.assign(x, { ip: maskIp(x.ip) })), log }));
}
