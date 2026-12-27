// Pencatat pemakaian AI harian (Gemini & Workers AI) untuk Pengaturan › AI & Sistem. Tidak pernah menggagalkan panggilan AI.
export const wday = (t = Date.now()) => new Date(t + 288e5).toISOString().slice(0, 10); // hari kalender WITA, sama dengan statistik website
export async function aiCount(env, prov, kind, ok = 1) {
  try { await env.DB.prepare('INSERT INTO ai_usage(day,prov,kind,n,err) VALUES(?,?,?,?,?) ON CONFLICT(day,prov,kind) DO UPDATE SET n=n+excluded.n,err=err+excluded.err').bind(wday(), prov, kind, ok ? 1 : 0, ok ? 0 : 1).run(); } catch (e) { }
}
