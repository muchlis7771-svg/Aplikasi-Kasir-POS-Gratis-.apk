// Angka dasar HomeTech: status toko & uang masuk. Modul daun (tanpa impor) supaya bisa dipakai semua modul worker.
export const DAY = 864e5;
export const all = (env, sql, ...a) => env.DB.prepare(sql).bind(...a).all().then((r) => r.results);
export const one = (env, sql, ...a) => env.DB.prepare(sql).bind(...a).first().then((r) => r || {});
// ---------- status toko (satu definisi untuk semua layar) ----------
// Berbayar + Trial + Expired + Nonaktif = semua toko. "Akan habis" adalah bagian dari Berbayar/Trial.
export async function storeStat(env, now = Date.now()) {
  const LIVE = "status='active' AND (exp IS NULL OR exp>=?1)";
  const r = await one(env, `SELECT COUNT(*) total,SUM(CASE WHEN ${LIVE} AND plan!='trial' THEN 1 ELSE 0 END) paid,SUM(CASE WHEN ${LIVE} AND plan='trial' THEN 1 ELSE 0 END) trial,
    SUM(CASE WHEN status='active' AND exp>=?1 AND exp<=?2 THEN 1 ELSE 0 END) soon,SUM(CASE WHEN status='active' AND exp<?1 THEN 1 ELSE 0 END) expired,SUM(CASE WHEN status!='active' THEN 1 ELSE 0 END) off,
    SUM(CASE WHEN created>?3 THEN 1 ELSE 0 END) baru7 FROM stores`, now, now + 7 * DAY, now - 7 * DAY);
  for (const k in r) r[k] = r[k] || 0; return r;
}
// ---------- uang (satu definisi): hanya pembayaran yang SUDAH diverifikasi, tanpa data uji ----------
export const PAIDSQL = `SELECT 'jpos' app,amount,paid_t t FROM inv WHERE status='lunas' AND COALESCE(is_test,0)=0
  UNION ALL SELECT 'jpdf',amount,COALESCE(paid_at,used_at) FROM jp_code WHERE status IN('PAID','USED') AND COALESCE(paid_via,'')!='percaya' AND COALESCE(is_test,0)=0
  UNION ALL SELECT COALESCE(NULLIF(app_code,''),'lain'),amount,COALESCE(approved_at,created_at) FROM unified_orders WHERE status='approved' AND COALESCE(is_test,0)=0`;
export async function money(env, from, now = Date.now(), st) {
  st = st || await storeStat(env, now);
  const [rev, rev30, plan, uo] = await Promise.all([
    all(env, `SELECT app,SUM(amount) s,COUNT(*) n FROM (${PAIDSQL}) WHERE t>=? GROUP BY app`, from), all(env, `SELECT app,SUM(amount) s,COUNT(*) n FROM (${PAIDSQL}) WHERE t>=? GROUP BY app`, now - 30 * DAY),
    one(env, "SELECT COUNT(*) n FROM jp_plan WHERE status='ACTIVE' AND expires_at>?", now),
    all(env, "SELECT app_code app,COUNT(*) n FROM unified_orders WHERE status='approved' AND app_code!='jpos' AND duration_days>0 AND COALESCE(is_test,0)=0 AND approved_at+duration_days*86400000>=? GROUP BY app_code", now),
  ]);
  const per = {}, g = (a) => (per[a] = per[a] || { paid: 0, omzet: 0, omzet30: 0, n: 0, pending: 0 });
  for (const r of rev) { g(r.app).omzet = r.s || 0; g(r.app).n = r.n; } for (const r of rev30) g(r.app).omzet30 = r.s || 0;
  g('jpos').paid = st.paid; if (plan.n) g('jpdf').paid = plan.n; for (const r of uo) g(r.app || 'lain').paid = r.n;
  const V = Object.values(per), sum = (k) => V.reduce((a, x) => a + x[k], 0);
  return { per, subs: sum('paid'), omzet: sum('omzet'), omzet30: sum('omzet30'), n: sum('n') };
}

