'use strict';
/* ============ AUTO-FREQUENCY ENGINE F1–F4 (Sales TO) ============
   Fungsi murni, dipakai SERVER (worker/tofreq.js) dan HP (js/mesin.js) dari berkas yang sama, jadi hasilnya selalu sama untuk data yang sama.
   Urutan: skor per outlet → frekuensi dasar → batas (piutang, irama order, aturan) → sesuaikan kapasitas → sebar ke minggu & hari. */
const FQF = ['F1', 'F2', 'F3', 'F4'], FQN = { F1: 1, F2: 2, F3: 3, F4: 4 }, FQO = { F1: [[1], [2], [3], [4]], F2: [[1, 3], [2, 4]], F3: [[1, 2, 3], [1, 2, 4], [1, 3, 4], [2, 3, 4]], F4: [[1, 2, 3, 4]] };
const FQMODE = { AUTO_SMART: 'Otomatis penuh', HYBRID_CAP: 'Otomatis dengan batas', MANUAL_LOCK: 'Dikunci supervisor' };
const FQR = {
  HIGH_VALUE: 'Nilai order tinggi dan rutin', ROUTINE: 'Order rutin sesuai siklus', MID_VALUE: 'Nilai order sedang', LOW_VALUE: 'Nilai atau irama order rendah', NEW_OUTLET: 'Outlet baru, perlu dikenalkan produk', NO_ORDER_YET: 'Sudah lama terdaftar, belum pernah order',
  WIN_BACK: 'Dulu rutin, sekarang lama tidak order', AR_COLLECT: 'Piutang lewat tempo, perlu ditagih', CAP_DOWN: 'Diturunkan karena kapasitas sales penuh', CAP_UP: 'Dinaikkan karena sales masih longgar', RULE_LIMIT: 'Dibatasi aturan supervisor', MANUAL_LOCK: 'Dikunci supervisor',
};
const FQDEF = { mode: 'AUTO_SMART', perDay: 25, min: 'F1', max: 'F4', odDays: 14, spare: 0.5, jks: 'flex' };
const FQJKS = { flex: 'Fleksibel', static: 'Statik', manual: 'Manual' }; // flex: dihitung ulang saat outlet, sales, kapasitas, atau bulan berubah · static: hanya outlet tanpa jadwal yang diisi · manual: hanya saat admin menekan Terapkan
const fqN = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
function fqCfg(c) { c = c && typeof c == 'object' ? c : {}; const o = { mode: c.mode == 'HYBRID_CAP' ? 'HYBRID_CAP' : 'AUTO_SMART', perDay: Math.round(fqN(c.perDay, 1, 80, FQDEF.perDay)), min: FQN[c.min] ? c.min : 'F1', max: FQN[c.max] ? c.max : 'F4', odDays: Math.round(fqN(c.odDays, 1, 90, FQDEF.odDays)), spare: fqN(c.spare, 0, 0.9, FQDEF.spare), jks: FQJKS[c.jks] ? c.jks : c.auto === 0 ? 'manual' : 'flex' }; if (FQN[o.min] > FQN[o.max]) o.min = o.max; const S = {}; for (const k in c.sales && typeof c.sales == 'object' ? c.sales : {}) { const v = Math.round(fqN(c.sales[k], 1, 80, 0)); if (v) S[String(k).slice(0, 40)] = v; } o.sales = S; return o; }
/* Hari kerja efektif = hari kerja tanggal 1–28 yang bukan libur. RKS memakai 4 minggu (W1–W4), jadi tanggal 29–31 tidak menambah kapasitas. */
function fqDays(period, cal) { const [y, m] = period.split('-').map(Number), wd = fqWd(cal), off = new Set((cal && cal.off) || []); let n = 0; for (let d = 1; d <= 28; d++) { const x = new Date(Date.UTC(y, m - 1, d)); if (wd.includes(x.getUTCDay()) && !off.has(x.toISOString().slice(0, 10))) n++; } return n; }
const fqWd = (cal) => { const w = [...new Set(((cal && cal.wd) || []).map(Number))].filter((d) => d >= 1 && d <= 6).sort(); return w.length ? w : [1, 2, 3, 4, 5, 6]; };
const fqPct = (L, v) => { if (!L.length) return 0; let a = 0, b = 0; for (const x of L) { if (x < v) a++; else if (x == v) b++; } return (a + b / 2) / L.length; };
/* o: { id, sl, area, age(hari), n(order 90 hr), gmv(90 hr), sku, gap(hari sejak order), int(jarak order, hari), cv, vis(kunjungan 60 hr), od(Rp lewat tempo), odd(hari), lk, f, w, d, own }
   Bobot skor 0–100: nilai order 40 · irama order 30 · kemutakhiran 10 · ragam SKU 10 · piutang 10 */
function fqScore(o, T, C, plr) {
  const act = Math.max(14, Math.min(90, o.age || 90)), mon = (o.gmv / act) * 28, nat = o.int > 0 ? 28 / o.int : o.n ? Math.min(1, (o.n / act) * 28) : 0, cv = Math.min(1, o.cv || 0);
  const p = { nilai: 40 * (o.n ? fqPct(T.mon, mon) : 0), irama: 30 * Math.min(1, nat / 4) * (1 - 0.4 * cv), mutakhir: 10 * (!o.n ? 0 : !o.int ? 0.5 : o.gap <= o.int * 1.5 ? 1 : o.gap <= o.int * 3 ? 0.6 : 0.2), sku: 10 * (T.sku ? Math.min(1, o.sku / T.sku) : 0), piutang: o.od > 0 ? 10 * Math.min(1, o.odd / 30) : 0 };
  const s = Math.round(Object.values(p).reduce((a, v) => a + v, 0)), sh = Math.max(-8, Math.min(12, (plr - 1) * 10)); // portofolio lebih besar dari tim → ambang naik
  let f = s >= 68 + sh ? 4 : s >= 48 + sh ? 3 : s >= 26 + sh ? 2 : 1, r = f == 4 ? 'HIGH_VALUE' : f == 3 ? 'ROUTINE' : f == 2 ? 'MID_VALUE' : 'LOW_VALUE', lo = 1;
  if (!o.n) { if (o.last) { f = 2; r = 'WIN_BACK'; } else if ((o.age || 0) <= 45 && !(o.vis >= 4)) { f = 2; r = 'NEW_OUTLET'; } else { f = 1; r = 'NO_ORDER_YET'; } }
  else { const cap = Math.min(4, Math.ceil(nat) + 1); if (f > cap) f = cap; if (o.int > 0 && o.n >= 3 && o.gap > o.int * 2 && f < 3) { f = Math.min(3, f + 1); r = 'WIN_BACK'; } }
  if (o.od > 0 && o.odd >= C.odDays) { lo = 3; if (f < 3) f = 3; r = 'AR_COLLECT'; } else if (o.od > 0) { lo = 2; if (f < 2) { f = 2; r = 'AR_COLLECT'; } }
  if (C.mode == 'HYBRID_CAP') { const a = FQN[C.min], b = FQN[C.max]; if (f < a || f > b) { f = Math.min(b, Math.max(a, f)); r = 'RULE_LIMIT'; } lo = Math.min(b, Math.max(a, lo)); }
  const conf = Math.min(95, Math.round(!o.n ? 30 + Math.min(15, (o.vis || 0) * 4) : 35 + Math.min(35, o.n * 5) + 15 * (o.n >= 3 ? 1 - cv : 0) + ((o.age || 0) >= 60 ? 10 : 0)));
  return { s, p, f, lo, r, conf, nat: Math.round(nat * 10) / 10 };
}
const fqLoad = (L) => L.reduce((a, x) => a + x.f, 0);
/* Kapasitas penuh: turunkan bertahap F4→F3, lalu F3→F2, lalu F2→F1, mulai dari skor terendah. Yang dikunci tidak disentuh; yang ditagih dijaga selama masih mungkin. */
function fqBalance(L, K, C) {
  const lim = C.mode == 'HYBRID_CAP' ? FQN[C.min] : 1, by = (a, b) => a.s - b.s || (a.id < b.id ? -1 : 1); let D = fqLoad(L);
  for (const guard of [1, 0]) for (const t of [4, 3, 2]) { if (D <= K) return D; for (const x of L.filter((y) => !y.lk && y.f == t && t > (guard ? Math.max(y.lo, lim) : lim)).sort(by)) { if (D <= K) return D; x.f--; x.r = 'CAP_DOWN'; D--; } }
  return D;
}
/* wilayah harian: outlet diurutkan menurut arah dari pusat (sweep), lalu dipotong menjadi hari-hari berurutan dengan beban sama. Outlet sehari jadi searah jalan. */
function fqSweep(L, wd) {
  const P = L.filter((x) => x.lat != null); if (P.length < wd.length * 2 || P.length < L.length * 0.6) return; const m = (k) => { const v = P.map((x) => x[k]).sort((a, b) => a - b); return v[v.length >> 1]; }, y0 = m('lat'), x0 = m('lng'), co = Math.cos((y0 * Math.PI) / 180);
  P.forEach((x) => (x.an = Math.atan2(x.lat - y0, (x.lng - x0) * co))); P.sort((a, b) => a.an - b.an || (a.id < b.id ? -1 : 1)); let gi = 0, gp = -1; P.forEach((x, i) => { const g = (i ? x.an - P[i - 1].an : x.an + 2 * Math.PI - P[P.length - 1].an); if (g > gp) { gp = g; gi = i; } }); // mulai memotong dari celah arah terbesar
  const Q = P.slice(gi).concat(P.slice(0, gi)), tot = fqLoad(Q); let s = 0; Q.forEach((x) => { x.pd = wd[Math.min(wd.length - 1, Math.floor(((s + x.f / 2) / tot) * wd.length))]; s += x.f; });
}
function fqSpread(L, wd, per) { // sebar ke minggu × hari: rata, outlet sekecamatan sehari, jadwal lama dipertahankan
  const G = {}, A = {}; for (const w of [1, 2, 3, 4]) for (const d of wd) G[w + '-' + d] = 0; const tot = fqLoad(L), avg = tot / (4 * wd.length), cap = tot <= per * 4 * wd.length ? Math.min(per, Math.ceil(avg) + (avg > 8 ? 1 : 0)) : Math.ceil(avg), put = (x, w, d) => { x.w = w; x.d = d; w.forEach((y) => G[y + '-' + d]++); const a = x.area || '-'; (A[a] = A[a] || {})[d] = (A[a][d] || 0) + 1; }, same = (a, b) => a.length == b.length && a.every((v, i) => v == b[i]);
  fqSweep(L, wd); const S = L.slice().sort((a, b) => !!b.lk - !!a.lk || (a.id < b.id ? -1 : 1)), rest = [];
  for (const x of S) { const w = (Array.isArray(x.w0) ? x.w0 : []).map(Number), o = FQO['F' + x.f].find((y) => same(y, w)), keep = o && wd.includes(+x.d0); if (x.lk && o && x.d0 >= 1 && x.d0 <= 6) { put(x, o, +x.d0); if (!wd.includes(+x.d0)) o.forEach((y) => (G[y + '-' + x.d0] = G[y + '-' + x.d0] || 1)); } else if (keep && x.f0 == 'F' + x.f && x.stay && o.every((y) => G[y + '-' + x.d0] < cap)) put(x, o, +x.d0); else rest.push(x); }
  const sz = {}; rest.forEach((x) => (sz[x.area || '-'] = (sz[x.area || '-'] || 0) + 1)); rest.sort((a, b) => sz[b.area || '-'] - sz[a.area || '-'] || ((a.area || '-') < (b.area || '-') ? -1 : (a.area || '-') > (b.area || '-') ? 1 : 0) || b.f - a.f || (a.id < b.id ? -1 : 1));
  for (const x of rest) { let best = null; const near = A[x.area || '-'] || {}; for (const w of FQO['F' + x.f]) for (const d of wd) { let mx = 0, sm = 0; for (const y of w) { const v = G[y + '-' + d] + 1; if (v > mx) mx = v; sm += v; } const c = (mx > cap ? 1e4 * (mx - cap) : 0) + sm / w.length - (x.pd ? (x.pd == d ? 2 + avg * 0.5 : 0) : x.area && near[d] ? Math.min(3, 1 + avg * 0.25) : 0); if (!best || c < best.c - 1e-9) best = { c, w, d }; } put(x, best.w, best.d); }
  // rapikan: hari yang masih lewat batas dipindahkan ke hari yang longgar, mulai dari F1
  for (let i = 0; i < 400; i++) {
    const over = Object.keys(G).filter((k) => G[k] > cap && wd.includes(+k.slice(2))).sort((a, b) => G[b] - G[a] || (a < b ? -1 : 1)); if (!over.length) break; let mv = 0;
    for (const k of over) { const w0 = +k[0], d0 = +k.slice(2); for (const x of L.filter((y) => !y.lk && y.d == d0 && y.w.includes(w0)).sort((a, b) => a.f - b.f || (a.id < b.id ? -1 : 1))) { x.w.forEach((y) => G[y + '-' + d0]--); let hit = null; for (const w of FQO['F' + x.f]) for (const d of x.pd ? [x.pd, ...wd] : wd) if (!hit && w.every((y) => G[y + '-' + d] < cap)) hit = [w, d]; if (hit) { [x.w, x.d] = hit; x.w.forEach((y) => G[y + '-' + x.d]++); mv = 1; break; } x.w.forEach((y) => G[y + '-' + d0]++); } if (mv) break; }
    if (!mv) break;
  }
  const V = Object.values(G); return { G, max: Math.max(...V), min: Math.min(...V), avg: Math.round(avg * 10) / 10 };
}
/* I: { period:'YYYY-MM', cal:{wd,off}, cfg, outlets:[...] } → { sales:[ringkasan], L:[hasil per outlet], hygiene } */
function fqRun(I) {
  const C = fqCfg(I.cfg), wd = fqWd(I.cal), days = fqDays(I.period, I.cal), all = I.outlets.filter((o) => o && o.id), own = all.filter((o) => o.sl), by = {}, srt = (L) => L.map((o) => o.id).sort(); own.forEach((o) => (by[o.sl] = by[o.sl] || []).push(o));
  const ord = own.filter((o) => o.n), T = { mon: ord.map((o) => (o.gmv / Math.max(14, Math.min(90, o.age || 90))) * 28).sort((a, b) => a - b), sku: 0 }, sk = ord.map((o) => o.sku).sort((a, b) => a - b); T.sku = sk.length ? Math.max(3, sk[Math.floor(sk.length * 0.75)]) : 0;
  const cnt = Object.values(by).map((x) => x.length).sort((a, b) => a - b), med = cnt.length ? (cnt[(cnt.length - 1) >> 1] + cnt[cnt.length >> 1]) / 2 : 0, out = [], sales = [];
  for (const u of Object.keys(by).sort()) {
    const per = C.sales[u] || C.perDay, K = days * per, B = cnt.length > 1 ? med : K / 2.5, plr = B ? by[u].length / B : 1;
    const L = by[u].slice().sort((a, b) => (a.id < b.id ? -1 : 1)).map((o) => { const z = fqScore(o, T, C, plr), lk = !!o.lk && !!FQN[o.f]; return { id: o.id, sl: u, area: o.area || '', lat: Number.isFinite(o.lat) && Number.isFinite(o.lng) ? o.lat : null, lng: o.lng, s: z.s, p: z.p, b: lk ? FQN[o.f] : z.f, f: lk ? FQN[o.f] : z.f, lo: z.lo, r: lk ? 'MANUAL_LOCK' : z.r, conf: lk ? 100 : z.conf, lk, f0: o.f || '', w0: o.w, d0: o.d, stay: !o.own || o.own == u, k0: o.k0 || '', act: !!o.n }; });
    const d0 = fqLoad(L); if (d0 < K * C.spare) { const mx = C.mode == 'HYBRID_CAP' ? FQN[C.max] : 4; let D = d0; for (const x of L.filter((y) => !y.lk && y.act && y.f < mx && y.s >= 26).sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1))) { if (D + 1 > K * C.spare) break; x.f++; D++; if (x.r != 'AR_COLLECT') x.r = 'CAP_UP'; } }
    const d1 = fqBalance(L, K, C), g = days ? fqSpread(L, wd, per) : fqSpread(L, wd, 0), F = { F1: 0, F2: 0, F3: 0, F4: 0 }; L.forEach((x) => F['F' + x.f]++);
    sales.push({ sales: u, outlets: L.length, days, per_day: per, capacity: K, demand_before: d0, demand: d1, load_ratio: Math.round(plr * 100) / 100, util: K ? Math.round((d1 / K) * 100) : 0, over: Math.max(0, d1 - K), freq: F, avg_day: g.avg, max_day: g.max, min_day: g.min, grid: g.G });
    for (const x of L) out.push({ outlet_id: x.id, sales: u, recommended_freq: 'F' + x.f, base_freq: 'F' + x.b, score: x.s, confidence_score: x.conf, reason_code: x.r, parts: Object.fromEntries(Object.entries(x.p).map(([k, v]) => [k, Math.round(v)])), weeks: x.w, day: x.d, locked: x.lk ? 1 : 0, changed: x.f0 != 'F' + x.f || +x.d0 != x.d || JSON.stringify((x.w0 || []).map(Number)) != JSON.stringify(x.w) ? 1 : 0, prev: x.f0, missing: !x.f0 || !(x.d0 >= 1) || !x.stay ? 1 : 0, note: x.k0 != x.r ? 1 : 0 });
  }
  return { period: I.period, cfg: C, days, sig: I.period + '|' + days + '|' + wd.join('') + '|' + sales.map((s) => s.sales + ':' + s.outlets + ':' + s.per_day).join(','), sales, L: out, hygiene: { unassigned: srt(all.filter((o) => !o.sl)), no_rks: srt(own.filter((o) => !FQN[o.f] || !(o.d >= 1))) } };
}
if (typeof module != 'undefined' && module.exports) module.exports = { fqRun, fqCfg, fqDays, fqScore, FQR, FQN, FQO, FQF, FQDEF, FQJKS };
