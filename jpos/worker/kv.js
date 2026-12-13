// JKonv — konversi PDF ↔ Excel ↔ Word ↔ JPG di browser pengunjung.
// File & hasil konversi TIDAK pernah dikirim ke server; yang dicatat hanya statistik pemakaian untuk Head Admin.
export const KVSCHEMA = [
  'CREATE TABLE IF NOT EXISTS kv_log(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,ev TEXT,tool TEXT,ok INTEGER,ms INTEGER,pages INTEGER,kb INTEGER,score INTEGER,err TEXT,dev TEXT,dv TEXT,os TEXT,inch TEXT,ip TEXT)',
  'CREATE INDEX IF NOT EXISTS kv_log_t ON kv_log(t)',
  'CREATE INDEX IF NOT EXISTS kv_log_dev ON kv_log(dev)'
];
const EV = ['buka', 'pilih', 'konversi', 'unduh'];
const TOOLS = ['pdf2xlsx', 'pdf2docx', 'pdf2jpg', 'img2pdf', 'img2docx', 'docx2pdf', 'docx2jpg', 'xlsx2pdf', 'xlsx2jpg'];
const c = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);
const int = (v, mx) => Math.max(0, Math.min(mx, Math.round(+v || 0)));
const maskIp = (ip) => { ip = String(ip || ''); if (ip.includes(':')) return ip.split(':').slice(0, 3).join(':') + ':…'; const p = ip.split('.'); return p.length == 4 ? p[0] + '.' + p[1] + '.' + p[2] + '.x' : ip; };

export async function kvPublic({ env, p, M, b, ip, J, limited }) {
  if (p != '/api/hs/kv' || M != 'POST') return null;
  if (!EV.includes(b.ev)) return J({ ok: 1 });
  if (await limited(env, 'kv:' + ip, 400, 36e5)) return J({ ok: 1 });
  await env.DB.prepare('INSERT INTO kv_log(t,ev,tool,ok,ms,pages,kb,score,err,dev,dv,os,inch,ip) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(Date.now(), b.ev, TOOLS.includes(b.tool) ? b.tool : '', b.ok == null ? null : (b.ok ? 1 : 0), int(b.ms, 36e5), int(b.pages, 1e5), int(b.kb, 1e7), b.score == null ? null : int(b.score, 100), c(b.err, 80), c(b.dev, 24).replace(/[^a-z0-9]/gi, ''), c(b.dv, 12), c(b.os, 30), c(b.inch, 8), c(ip, 45)).run();
  return J({ ok: 1 });
}

export async function kvStats(env) {
  const d1 = Date.now() - 864e5, d7 = Date.now() - 7 * 864e5;
  try {
    const q = (w, ...a) => env.DB.prepare("SELECT COUNT(DISTINCT dev) dev, SUM(ev='konversi' AND ok=1) cv, SUM(ev='konversi' AND ok=0) fail FROM kv_log" + w).bind(...a).first();
    const tot = await q(''), day = await q(' WHERE t>?', d1), wk = await q(' WHERE t>?', d7);
    return { dev: tot.dev || 0, cv: tot.cv || 0, fail: tot.fail || 0, dev1: day.dev || 0, cv1: day.cv || 0, dev7: wk.dev || 0, cv7: wk.cv || 0 };
  } catch (e) { return null; }
}

export async function kvAdmin({ env, p, M, J, u }) {
  if (p != '/api/admin/kv' || M != 'GET') return null;
  const st = (await kvStats(env)) || {};
  const q = (s, ...a) => env.DB.prepare(s).bind(...a).all().then((r) => r.results).catch(() => []);
  const d30 = Date.now() - 30 * 864e5;
  const tools = await q("SELECT tool, SUM(ok=1) ok, SUM(ok=0) fail, ROUND(AVG(CASE WHEN ok=1 THEN ms END)) ms, ROUND(AVG(score)) score, SUM(pages) pages FROM kv_log WHERE ev='konversi' AND t>? GROUP BY tool ORDER BY ok DESC", d30);
  const dv = await q('SELECT dv, COUNT(DISTINCT dev) n FROM kv_log WHERE t>? GROUP BY dv ORDER BY n DESC', d30);
  const errs = await q("SELECT err, COUNT(*) n FROM kv_log WHERE ev='konversi' AND ok=0 AND t>? GROUP BY err ORDER BY n DESC LIMIT 8", d30);
  const days = await q("SELECT CAST((t+28800000)/86400000 AS INT) d, COUNT(DISTINCT dev) u, SUM(ev='konversi' AND ok=1) cv FROM kv_log WHERE t>? GROUP BY d ORDER BY d", Date.now() - 14 * 864e5);
  const devs = await q("SELECT dev, MIN(t) first, MAX(t) last, SUM(ev='konversi' AND ok=1) cv, SUM(ev='unduh') dl, MAX(dv) dv, MAX(os) os, MAX(inch) inch, (SELECT tool FROM kv_log k2 WHERE k2.dev=k.dev AND tool<>'' ORDER BY t DESC LIMIT 1) tool, (SELECT ip FROM kv_log k3 WHERE k3.dev=k.dev ORDER BY t DESC LIMIT 1) ip FROM kv_log k WHERE dev<>'' GROUP BY dev ORDER BY last DESC LIMIT 150");
  const qq = c(u && u.searchParams.get('q'), 30).replace(/[^a-z0-9]/gi, '');
  const log = await q("SELECT t, ev, tool, ok, ms, pages, kb, score, err, dev, dv, os FROM kv_log WHERE ev IN ('konversi','unduh','buka') " + (qq ? 'AND (dev LIKE ? OR tool LIKE ?) ' : '') + 'ORDER BY t DESC LIMIT 200', ...(qq ? [qq + '%', '%' + qq + '%'] : []));
  return J(Object.assign(st, { tools, dv, errs, days, devs: devs.map((x) => Object.assign(x, { ip: maskIp(x.ip) })), log }));
}
