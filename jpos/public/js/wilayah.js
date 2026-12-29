'use strict';
/* ============ WILAYAH OUTLET: provinsi › kabupaten/kota › kecamatan › desa, otomatis ============
   Batas & nama wilayah: cahyadsn/wilayah_boundaries (Kepmendagri 300.2.2-2430/2025, lisensi MIT), dipadatkan per provinsi di /wil/.
   Titik GPS → dicari di dalam batas desa. Tanpa GPS → dicocokkan dari tulisan alamat (hasilnya usulan, disimpan setelah dicek admin). */
const WIL = { ix: null, P: {}, ld: {} };
const wilUrl = (f) => (typeof AP == 'string' && AP ? AP : '') + '/wil/' + f + '.json';
async function wilGet(f) { let r; try { r = await fetch(wilUrl(f)); } catch (e) { throw new Error('Data wilayah butuh internet sekali'); } if (!r.ok) throw new Error('Data wilayah belum bisa dimuat'); return r.json(); }
async function wilIx() { return WIL.ix || (WIL.ix = await wilGet('idx')); }
async function wilProv(k) { return WIL.P[k] || (WIL.ld[k] = WIL.ld[k] || wilGet(k).then((d) => (WIL.P[k] = wilPrep(d)), (e) => { delete WIL.ld[k]; throw e; })); }
const wilFold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '').replace(/([a-z])\1+/g, '$1');
function wilPrep(d) { // buka garis batas (disimpan sebagai selisih) + kamus nama
  const K = new Map(), D = new Map(), B = new Map(), add = (m, n, v) => { const f = wilFold(n); if (f.length > 2) { const a = m.get(f); if (a) { if (!a.includes(v)) a.push(v); } else m.set(f, [v]); } };
  const V = d.d.map(([k, n, R]) => { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; const G = R.map((r) => { const o = new Int32Array(r.length); let y = 0, x = 0; for (let i = 0; i < r.length; i += 2) { y += r[i]; x += r[i + 1]; o[i] = y; o[i + 1] = x; if (y < a) a = y; if (y > c) c = y; if (x < b) b = x; if (x > e) e = x; } return o; }); add(D, n, k.slice(0, 5)); return { k, n, G, a, b, c, e }; });
  for (const k in d.c) add(K, d.c[k], k); for (const k in d.b) { add(B, d.b[k], k); add(B, d.b[k].replace(/^(kabupaten|kota( administrasi)?)\s+/i, ''), k); }
  return { ...d, V, K, D, B };
}
function wilIn(G, y, x) { let t = false; for (const r of G) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i] > y != r[j] > y && x < ((r[j + 1] - r[i + 1]) * (y - r[i])) / (r[j] - r[i]) + r[i + 1]) t = !t; return t; }
function wilNear(G, y, x) { let m = 1e18; for (const r of G) for (let i = 0; i + 3 < r.length; i += 2) { const ay = r[i], ax = r[i + 1], dy = r[i + 2] - ay, dx = r[i + 3] - ax, q = dy * dy + dx * dx, t = q ? Math.max(0, Math.min(1, ((y - ay) * dy + (x - ax) * dx) / q)) : 0, u = y - ay - t * dy, v = x - ax - t * dx; m = Math.min(m, u * u + v * v); } return Math.sqrt(m); }
const wilOut = (P, k, src, ok = 1, ds = '') => { const b = k.slice(0, 2); return { wil: P.k + (k ? '.' + k : ''), prov: P.n, kab: P.b[b] || '', kec: k.length > 2 ? P.c[k] || '' : '', desa: ds, src, ok }; };
// titik GPS → wilayah. near = sedikit di luar garis (tepi pantai / garis yang disederhanakan), paling jauh ±2 km
async function wilAt(lat, lng) {
  const I = await wilIx(), y = lat * 1e4, x = lng * 1e4, C = Object.keys(I).filter((k) => { const [, a, b, c, d] = I[k]; return y >= a - 150 && y <= c + 150 && x >= b - 150 && x <= d + 150; }).sort((p, q) => (I[p][3] - I[p][1]) * (I[p][4] - I[p][2]) - (I[q][3] - I[q][1]) * (I[q][4] - I[q][2]));
  let best = null; for (const k of C) { const P = await wilProv(k); for (const v of P.V) { if (y < v.a - 180 || y > v.c + 180 || x < v.b - 180 || x > v.e + 180) continue; if (y >= v.a && y <= v.c && x >= v.b && x <= v.e && wilIn(v.G, y, x)) return wilOut(P, v.k.slice(0, 5), 'gps', 1, v.n); const d = wilNear(v.G, y, x); if (d < 180 && (!best || d < best.d)) best = { d, P, v }; } }
  return best ? wilOut(best.P, best.v.k.slice(0, 5), 'gps', 1, best.v.n) : null;
}
const WILSK = { bolmong: 'bolaang mongondow', boltim: 'bolaang mongondow timur', bolsel: 'bolaang mongondow selatan', bolmut: 'bolaang mongondow utara', bomut: 'bolaang mongondow utara', minsel: 'minahasa selatan', minut: 'minahasa utara', mitra: 'minahasa tenggara', gorut: 'gorontalo utara', bonebol: 'bone bolango', bonbol: 'bone bolango', kotgor: 'kota gorontalo', jaksel: 'jakarta selatan', jakbar: 'jakarta barat', jaktim: 'jakarta timur', jakut: 'jakarta utara', jakpus: 'jakarta pusat', tangsel: 'tangerang selatan' };
// tulisan alamat → wilayah, hanya di provinsi yang diberikan. ok: 1 = yakin, 0 = perkiraan / ada beberapa kemungkinan
function wilText(txt, PV) {
  let s = ' ' + String(txt || '').toLowerCase().replace(/[()\/|;]/g, ',').replace(/\b(kec|kce|kecamatan)\b\.?/g, ' ¤c ').replace(/\b(kab|kabupaten)\b\.?/g, ' ¤b ').replace(/\b(desa|ds|kelurahan|kel)\b\.?/g, ' ') + ' ';
  const W = []; let str = 0, mk = '';
  for (const seg of s.split(',')) { str = / [-–] /.test(seg) ? 2 : 0; mk = ''; for (let w of seg.split(/[\s\-–.]+/)) { if (!w) continue; if (w == '¤c' || w == '¤b') { mk = w; if (str < 2) str = 0; continue; } if (/^(jl|jln|jalan|lorong|lrg|gang|gg)$/.test(w)) { str = str || 1; continue; } for (const z of (WILSK[w] || w).split(' ')) { W.push({ w: z, str, mk }); mk = ''; } } W.push({ w: '|' }); }
  let best = []; const kabs = new Set();
  for (const P of PV) {
    const H = []; for (let i = 0; i < W.length; i++) for (let n = 1; n <= 4 && i + n <= W.length; n++) { const g = W.slice(i, i + n); if (g[n - 1].w == '|') break; if (g[0].str) break; const f = wilFold(g.map((x) => x.w).join('')); if (f.length < 3) continue; const q = g[0].mk, K = P.K.get(f), D = P.D.get(f), B = P.B.get(f); if (K || D || B) H.push({ i, n, K: q == '¤b' ? null : K, D: q ? null : D, B: q == '¤c' ? null : B, q }); }
    H.sort((a, b) => b.n - a.n || a.i - b.i); const used = new Set(), sc = new Map(), kb = new Map(), why = new Map(), up = (k, v, t) => { sc.set(k, (sc.get(k) || 0) + v); why.set(k, (why.get(k) || '') + t); };
    for (const h of H) { let c = 0; for (let j = h.i; j < h.i + h.n; j++) if (used.has(j)) c = 1; if (c) continue; for (let j = h.i; j < h.i + h.n; j++) used.add(j); if (h.K) h.K.forEach((k) => up(k, h.q == '¤c' ? 9 : 5, 'k')); if (h.D) h.D.forEach((k) => up(k, h.K ? 2 : 4, 'd')); if (h.B) h.B.forEach((b) => kb.set(b, (kb.get(b) || 0) + (h.q == '¤b' ? 4 : h.K ? 1 : 2))); }
    for (const [b, v] of kb) { let any = 0; for (const k of sc.keys()) if (k.startsWith(b)) { sc.set(k, sc.get(k) + v); any = 1; } if (!any && v > 1) kabs.add(P.k + '.' + b); }
    for (const [k, v] of sc) best.push({ P, k, v });
  }
  best.sort((a, b) => b.v - a.v);
  if (best.length) { const T = best.filter((x) => x.v == best[0].v), one = T.length == 1; if (!one && T.every((x) => x.P == T[0].P && x.k.slice(0, 2) == T[0].k.slice(0, 2)) && T.length < 4) return { ...wilOut(T[0].P, T[0].k, 'alamat', 0), alt: T.map((x) => x.P.k + '.' + x.k) }; return { ...wilOut(best[0].P, best[0].k, 'alamat', one && best[0].v >= 4 ? 1 : 0), ...(one ? {} : { alt: T.map((x) => x.P.k + '.' + x.k) }) }; }
  if (!kabs.size) { // salah ketik satu huruf ("wonggarasi") atau nama terpotong ("heledulaa"): hanya usulan, tidak pernah dianggap yakin
    const near = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = a.length - 1, k = b.length - 1; while (i < a.length && a[i] == b[i]) i++; while (j >= i && k >= i && a[j] == b[k]) { j--; k--; } return j - i < 1 && k - i < 1; }, A = new Set();
    for (const seg of s.split(',')) { const f = wilFold(seg.replace(/¤./g, '').replace(/\d+/g, '')); if (f.length < 6 || /^(jl|jalan|jln)/.test(f)) continue; for (const P of PV) for (const M of [P.K, P.D]) for (const [n, L] of M) if (n.startsWith(f) || (n.length > 5 && near(n, f))) L.forEach((k) => A.add(P.k + '.' + k)); }
    if (A.size && A.size < 9) { const a = [...A], P = PV.find((p) => p.k == a[0].slice(0, 2)); return { ...wilOut(P, a[0].slice(3), 'alamat', 0), alt: a }; }
  }
  if (kabs.size == 1) { const [c] = kabs, P = PV.find((p) => p.k == c.slice(0, 2)); return wilOut(P, c.slice(3), 'alamat', 1); }
  return null;
}
if (typeof module != 'undefined' && module.exports) module.exports = { WIL, wilPrep, wilAt, wilText, wilFold };
