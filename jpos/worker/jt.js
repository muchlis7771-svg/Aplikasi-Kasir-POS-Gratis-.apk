// JTemplate — pembuat nota & kwitansi gratis di website HomeTech.
// Semua nota dibuat & diunduh di browser pengunjung: isi nota/kwitansi TIDAK pernah dikirim atau disimpan di server.
// Server hanya mencatat pemakaian (jenis template, format unduhan, nama usaha, perangkat, waktu) untuk dipantau Head Admin.
export const JTSCHEMA = [
  'CREATE TABLE IF NOT EXISTS jt_log(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,ev TEXT,cat TEXT,tpl TEXT,fmt TEXT,biz TEXT,dev TEXT,dv TEXT,os TEXT,inch TEXT,ip TEXT)',
  'CREATE INDEX IF NOT EXISTS jt_log_t ON jt_log(t)',
  'CREATE INDEX IF NOT EXISTS jt_log_dev ON jt_log(dev)'
];
const EV = ['buka', 'pilih', 'logo', 'unduh'];
const FMT = ['pdf', 'png', 'xlsx', 'docx', 'print', ''];
const c = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);
const maskIp = (ip) => { ip = String(ip || ''); if (ip.includes(':')) return ip.split(':').slice(0, 3).join(':') + ':…'; const p = ip.split('.'); return p.length == 4 ? p[0] + '.' + p[1] + '.' + p[2] + '.x' : ip; };

export async function jtPublic({ env, p, M, b, ip, J, limited }) {
  if (p != '/api/hs/jt' || M != 'POST') return null;
  if (!EV.includes(b.ev)) return J({ ok: 1 });
  if (await limited(env, 'jt:' + ip, 300, 36e5)) return J({ ok: 1 });
  const dev = c(b.dev, 24).replace(/[^a-z0-9]/gi, '');
  await env.DB.prepare('INSERT INTO jt_log(t,ev,cat,tpl,fmt,biz,dev,dv,os,inch,ip) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .bind(Date.now(), b.ev, c(b.cat, 24), c(b.tpl, 24), FMT.includes(b.fmt) ? b.fmt : '', c(b.biz, 50), dev, c(b.dv, 12), c(b.os, 30), c(b.inch, 8), c(ip, 45)).run();
  return J({ ok: 1 });
}

export async function jtStats(env) {
  const d1 = Date.now() - 864e5, d7 = Date.now() - 7 * 864e5;
  try {
    const tot = await env.DB.prepare("SELECT COUNT(DISTINCT dev) dev, SUM(ev='unduh') dl, SUM(ev='buka') op FROM jt_log").first();
    const day = await env.DB.prepare("SELECT COUNT(DISTINCT dev) dev, SUM(ev='unduh') dl FROM jt_log WHERE t>?").bind(d1).first();
    const wk = await env.DB.prepare("SELECT COUNT(DISTINCT dev) dev, SUM(ev='unduh') dl FROM jt_log WHERE t>?").bind(d7).first();
    return { dev: tot.dev || 0, dl: tot.dl || 0, open: tot.op || 0, dev1: day.dev || 0, dl1: day.dl || 0, dev7: wk.dev || 0, dl7: wk.dl || 0 };
  } catch (e) { return null; }
}

export async function jtAdmin({ env, p, M, J, u }) {
  if (p != '/api/admin/jt' || M != 'GET') return null;
  const st = (await jtStats(env)) || {};
  const q = (s, ...a) => env.DB.prepare(s).bind(...a).all().then((r) => r.results).catch(() => []);
  const d30 = Date.now() - 30 * 864e5;
  const fmt = await q("SELECT fmt, COUNT(*) n FROM jt_log WHERE ev='unduh' AND t>? GROUP BY fmt ORDER BY n DESC", d30);
  const cat = await q("SELECT cat, COUNT(*) n FROM jt_log WHERE ev='unduh' AND t>? GROUP BY cat ORDER BY n DESC LIMIT 12", d30);
  const dv = await q('SELECT dv, COUNT(DISTINCT dev) n FROM jt_log WHERE t>? GROUP BY dv ORDER BY n DESC', d30);
  const days = await q("SELECT CAST((t+28800000)/86400000 AS INT) d, COUNT(DISTINCT dev) u, SUM(ev='unduh') dl FROM jt_log WHERE t>? GROUP BY d ORDER BY d", Date.now() - 14 * 864e5);
  // satu baris per perangkat: kapan pertama & terakhir dipakai, berapa unduhan, nama usaha terakhir
  const devs = await q("SELECT dev, MIN(t) first, MAX(t) last, SUM(ev='unduh') dl, COUNT(*) n, MAX(dv) dv, MAX(os) os, MAX(inch) inch, (SELECT biz FROM jt_log j2 WHERE j2.dev=j.dev AND biz<>'' ORDER BY t DESC LIMIT 1) biz, (SELECT ip FROM jt_log j3 WHERE j3.dev=j.dev ORDER BY t DESC LIMIT 1) ip FROM jt_log j WHERE dev<>'' GROUP BY dev ORDER BY last DESC LIMIT 150");
  const qq = c(u && u.searchParams.get('q'), 40);
  const log = await q("SELECT t, ev, cat, tpl, fmt, biz, dev, dv, os, inch FROM jt_log WHERE ev IN ('unduh','pilih','buka') " + (qq ? 'AND (biz LIKE ? OR dev LIKE ?) ' : '') + 'ORDER BY t DESC LIMIT 200', ...(qq ? ['%' + qq + '%', qq + '%'] : []));
  return J(Object.assign(st, { fmt, cat, dv, days, devs: devs.map((x) => Object.assign(x, { ip: maskIp(x.ip) })), log }));
}
