'use strict';
/* ============ RKS (Rencana Kunjungan Salesman) F1–F4: fungsi murni, tanpa DOM & tanpa data toko ============
   W1 = tgl 1–7 · W2 = 8–14 · W3 = 15–21 · W4 = 22–akhir bulan. Hari rute: 1 Senin … 6 Sabtu.
   Field outlet: rks_freq 'F1'..'F4', rks_weeks [1..4], rks_day 1..6, rks_since (ms, jadwal sebelum ini diabaikan).
   last_visit_at & overdue_flag selalu dihitung dari kunjungan, tidak disimpan, supaya tidak bisa bertentangan dengan catatannya. */
const RKSF = { F1: { n: 1, w: [1], o: [[1], [2], [3], [4]] }, F2: { n: 2, w: [1, 3], o: [[1, 3], [2, 4]] }, F3: { n: 3, w: [1, 2, 3], o: [[1, 2, 3], [1, 2, 4], [1, 3, 4], [2, 3, 4]] }, F4: { n: 4, w: [1, 2, 3, 4], o: [[1, 2, 3, 4]] } };
const RKSD = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NORW = { tutup: 'Toko tutup', stok: 'Stok masih cukup', owner: 'Pemilik toko tidak ada', harga: 'Harga / kompetitor' }; // alasan No Order yang sah
const rksDay0 = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const rksWeek = (t) => Math.min(4, Math.ceil(new Date(t).getDate() / 7));
const rksSpan = (y, m, w) => [new Date(y, m, (w - 1) * 7 + 1).getTime(), (w < 4 ? new Date(y, m, w * 7 + 1) : new Date(y, m + 1, 1)).getTime() - 1];
const rksOk = (c) => !!(c && RKSF[c.rks_freq] && c.rks_day >= 1 && c.rks_day <= 6);
function rksWeeksOf(c) { const f = RKSF[c && c.rks_freq]; if (!f) return []; const w = [...new Set((Array.isArray(c.rks_weeks) ? c.rks_weeks : []).map(Number).filter((x) => x >= 1 && x <= 4))].sort(); return w.length == f.n ? w : f.w; }
// jadwal kunjungan bulan lalu s/d bulan depan: tanggal = hari rute pertama di minggu itu
// off(t) = true bila hari itu libur: kunjungan digeser ke hari kerja berikutnya di minggu yang sama, atau sebelumnya bila sudah di ujung minggu
function rksShift(d, f, t, off) { if (!off || !off(d)) return d; for (const s of [1, -1]) for (let i = 1; i < 7; i++) { const x = new Date(d); x.setDate(x.getDate() + s * i); const v = x.getTime(); if (v < f || v > t) break; if (x.getDay() && !off(v)) return v; } return d; }
function rksSlots(c, now, off) {
  if (!rksOk(c)) return []; const D = new Date(now), out = [], W = rksWeeksOf(c), since = c.rks_since ? rksDay0(c.rks_since) : 0;
  for (const dm of [-1, 0, 1]) for (const w of W) {
    const b = new Date(D.getFullYear(), D.getMonth() + dm, 1), [f, t] = rksSpan(b.getFullYear(), b.getMonth(), w), d = new Date(f);
    while (d.getDay() != c.rks_day) d.setDate(d.getDate() + 1);
    if (d.getTime() < since) { const e = new Date(d); e.setDate(e.getDate() + 7); if (e.getTime() >= since && e.getTime() <= t) d.setTime(e.getTime()); } // jadwal dibuat setelah hari rute pertama W4 lewat: pakai hari rute kedua (tgl 29–31), jangan menunggu bulan depan
    const v = rksShift(d.getTime(), f, t, off); if (d.getTime() >= since) out.push({ w, f, t, d: v });
  }
  return out;
}
/* V = kunjungan ke outlet ini [{t, k:'visit'|'to'|'nor'}].
   st: unset | upcoming | scheduled_today | completed | no_order_valid | overdue
   today = hari ini memang jadwalnya, apa pun hasilnya (dipakai sebagai target kunjungan hari ini) */
function rksState(c, V, now, off) {
  now = now || Date.now(); V = V || []; const last_visit_at = V.reduce((a, v) => Math.max(a, v.t), 0), base = { last_visit_at, overdue_flag: false, today: false, slot: null, next: null };
  if (!rksOk(c)) return { ...base, st: 'unset' };
  const T = rksDay0(now), S0 = rksSlots(c, now, off), cur = S0.find((s) => now >= s.f && now <= s.t), prev = S0.filter((s) => s.t < T).pop() || null, next = S0.find((s) => s.d > T) || null;
  const got = (s) => V.filter((v) => v.t >= s.f && v.t <= now), res = (s) => { const g = got(s); return !g.length ? '' : g.some((v) => v.k == 'to') || !g.some((v) => v.k == 'nor') ? 'completed' : 'no_order_valid'; };
  // W4 bisa memuat hari rute dua kali (mis. 22 & 29): yang kedua jadi jadwal lagi hanya bila minggu itu belum dikunjungi
  const hari = !!cur && cur.d <= T && (cur.d == T || (new Date(T).getDay() == c.rks_day && !(off && off(T)))) && !V.some((v) => v.t >= cur.f && v.t < T); let st;
  if (cur) st = res(cur) || (hari ? 'scheduled_today' : cur.d < T ? 'overdue' : prev && !res(prev) ? 'overdue' : 'upcoming');
  else st = prev ? res(prev) || 'overdue' : 'upcoming';
  const slot = cur && (cur.d <= T || st != 'overdue') ? cur : prev || cur;
  return { ...base, st, overdue_flag: st == 'overdue', today: hari, slot, next, late: st == 'overdue' && slot ? Math.round((T - slot.d) / 864e5) : 0 };
}
/* Kunjungan valid = check-in, No Order dengan alasan sah, atau TO. Satu outlet dihitung sekali per hari.
   EC = outlet yang menghasilkan TO (tidak batal) hari itu. Hit Rate = EC ÷ kunjungan valid. */
function rksMetric(V) { const vis = new Set(), ec = new Set(); for (const v of V) { const k = rksDay0(v.t) + '|' + v.cid; vis.add(k); if (v.k == 'to') ec.add(k); } return { visits: vis.size, ec: ec.size, hit: hitRate(ec.size, vis.size) }; }
const hitRate = (ec, vis) => (vis ? Math.round((ec / vis) * 100) : 0);
/* Potensi order = rata-rata maksimal 6 order terakhir × (hari sejak order terakhir ÷ siklus), dibatasi 0,25–1,25.
   Siklus = 28 hari ÷ frekuensi RKS (F1 28 · F2 14 · F3 ±9 · F4 7); tanpa RKS memakai jarak order rata-rata outlet itu. */
const rksCycle = (c, H) => { const f = RKSF[c && c.rks_freq]; if (f) return 28 / f.n; if (H && H.length > 1) return Math.min(60, Math.max(3, (H[H.length - 1].t - H[0].t) / 864e5 / (H.length - 1))); return 14; };
function rksPotential(c, H, now) { // H = order outlet [{t, tot}] urut lama → baru
  now = now || Date.now(); const cyc = rksCycle(c, H); if (!H || !H.length) return { pot: 0, avg: 0, gap: null, cyc: Math.round(cyc), f: 0 };
  const L = H.slice(-6), avg = L.reduce((a, x) => a + x.tot, 0) / L.length, gap = Math.max(0, (rksDay0(now) - rksDay0(H[H.length - 1].t)) / 864e5), f = Math.min(1.25, Math.max(0.25, gap / cyc));
  return { pot: Math.round((avg * f) / 1000) * 1000, avg: Math.round(avg), gap: Math.round(gap), cyc: Math.round(cyc), f };
}
if (typeof module != 'undefined' && module.exports) module.exports = { RKSF, NORW, rksWeek, rksSpan, rksWeeksOf, rksSlots, rksState, rksMetric, hitRate, rksCycle, rksPotential };
