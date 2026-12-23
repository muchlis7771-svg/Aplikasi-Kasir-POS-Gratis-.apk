// Membuat jpos/public/promo/apk-info.json: ukuran, SHA-256 dan tanggal rilis tiap APK resmi, dihitung dari file yang
// benar-benar diunduh pengunjung. Dijalankan otomatis sebelum deploy website (deploy-website.yml) dan boleh manual:
//   node jpos/scripts/apk-info.mjs
// APK yang gagal diunduh memakai data lama (kalau ada) — halaman menyembunyikan sidik bila ukuran file sudah berbeda.
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
const OUT = new URL('../public/promo/apk-info.json', import.meta.url), REPO = 'muchlis7771-svg/aplikasi-kasir-pos-gratis-.apk';
const raw = (b, p) => `https://raw.githubusercontent.com/${REPO}/${b}/${p}`, W = (h, p) => `https://${h}.muchlis7771.workers.dev${p}`;
const L = {
  jpos: { n: 'J-POS', url: raw('jpos', 'apk-dist/J-POS-latest.apk'), gh: ['jpos', 'apk-dist/J-POS-latest.apk'] },
  jdata: { n: 'J-DATA Report', url: raw('main', 'jpos/apk-dist/JDATA-Report-latest.apk'), gh: ['main', 'jpos/apk-dist/JDATA-Report-latest.apk'], code: true },
  jcoffe: { n: 'JCOFFE POS', url: W('warkop-rafli', '/jcoffe-pos.apk'), src: ['jcoffe-pos', 'apk/JCOFFE-POS.apk'] },
  jagaP: { n: 'JParc Orang Tua', url: W('jagaanak', '/download/jagaanak-orangtua.apk'), ver: W('jagaanak', '/api/public/apps') },
  jagaC: { n: 'JParc Anak', url: W('jagaanak', '/download/jagaanak-anak.apk'), ver: W('jagaanak', '/api/public/apps') },
  jpresA: { n: 'Jpres PC Admin', url: W('parent-child-screenshot', '/download/PC-Admin.apk'), ver: W('parent-child-screenshot', '/download/latest.json') },
  jpresC: { n: 'Jpres PC Anak', url: W('parent-child-screenshot', '/download/PC-Anak.apk'), ver: W('parent-child-screenshot', '/download/latest.json') },
  jkamO: { n: 'JKam Owner', url: W('jkam-api', '/download/jkam-owner.apk'), ver: W('jkam-api', '/api/public/apps') },
  jkamU: { n: 'JKam Perekam', url: W('jkam-api', '/download/jkam-user.apk'), ver: W('jkam-api', '/api/public/apps') },
  jvc: { n: 'JVC', url: W('jvc', '/download/jvc.apk'), ver: W('jvc', '/api/public/apps') },
  jtrading: { n: 'JTRADING', url: W('trading-analisa', '/download/jtrading.apk'), ver: W('trading-analisa', '/api/public/apps') },
};
// versi dibaca dari AndroidManifest.xml (biner) di dalam APK, jadi selalu sesuai dengan file yang dibagikan
function manifest(b) {
  let e = b.length - 22; while (e > 0 && b.readUInt32LE(e) != 0x06054b50) e--;
  let p = b.readUInt32LE(e + 16), x;
  for (let n = b.readUInt16LE(e + 10); n > 0 && !x; n--) {
    const nl = b.readUInt16LE(p + 28);
    if (b.toString('utf8', p + 46, p + 46 + nl) == 'AndroidManifest.xml') { const o = b.readUInt32LE(p + 42), s = o + 30 + b.readUInt16LE(o + 26) + b.readUInt16LE(o + 28), z = b.subarray(s, s + b.readUInt32LE(p + 20)); x = b.readUInt16LE(p + 10) ? inflateRawSync(z) : z; }
    p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  const n = x.readUInt32LE(16), utf8 = x.readUInt32LE(24) & 256, base = 8 + x.readUInt32LE(28), S = [];
  for (let i = 0; i < n; i++) {
    let q = base + x.readUInt32LE(36 + i * 4);
    if (utf8) { q += x[q] & 128 ? 2 : 1; let l = x[q++]; if (l & 128) l = (l & 127) << 8 | x[q++]; S.push(x.toString('utf8', q, q + l)); }
    else { const l = x.readUInt16LE(q); S.push(x.toString('utf16le', q + 2, q + 2 + l * 2)); }
  }
  const o = {};
  for (let c = 8 + x.readUInt32LE(12); c < x.length; c += x.readUInt32LE(c + 4)) {
    if (x.readUInt16LE(c) != 0x0102) continue; // tag pertama = <manifest>
    for (let i = 0, a = c + 16 + x.readUInt16LE(c + 24); i < x.readUInt16LE(c + 28); i++, a += 20) o[S[x.readUInt32LE(a + 4)]] = x[a + 15] == 3 ? S[x.readUInt32LE(a + 16)] : x.readUInt32LE(a + 16);
    break;
  }
  return o;
}
let old = {}; try { old = JSON.parse(readFileSync(OUT, 'utf8')).apps || {}; } catch (e) { }
const T = (ms) => ({ signal: AbortSignal.timeout(ms) }), tk = process.env.GITHUB_TOKEN;
const apps = {};
for (const [k, a] of Object.entries(L)) {
  try {
    const v0 = a.ver ? await (await fetch(a.ver, T(20000))).json().catch(() => ({})) : {};
    const r = await fetch(a.url, T(180000)); if (!r.ok) throw new Error('HTTP ' + r.status);
    const b = Buffer.from(await r.arrayBuffer()); if (b.length < 1e4 || b.subarray(0, 4).toString('latin1') != 'PK\u0003\u0004') throw new Error('bukan file APK');
    let d = v0.built_at || '', g = a.gh, v = v0.version || '';
    if (!v) try { const m = manifest(b); v = String((a.code ? m.versionCode : m.versionName) || ''); } catch (e) { console.log('      versi tidak terbaca', k, e.message); }
    // tanggal rilis dari repo hanya dipakai bila file yang dibagikan sama persis dengan yang ada di repo
    if (a.src) { const s = await fetch(raw(...a.src), T(60000)); if (s.ok && b.equals(Buffer.from(await s.arrayBuffer()))) g = a.src; }
    if (g) { const c = await fetch(`https://api.github.com/repos/${REPO}/commits?sha=${g[0]}&path=${encodeURIComponent(g[1])}&per_page=1`, { ...T(20000), headers: tk ? { Authorization: 'Bearer ' + tk } : {} }); if (c.ok) d = ((await c.json())[0] || { commit: { committer: {} } }).commit.committer.date || ''; }
    apps[k] = { n: a.n, url: a.url, size: b.length, sha: createHash('sha256').update(b).digest('hex'), ...(d ? { d } : old[k] && old[k].d && old[k].size == b.length ? { d: old[k].d } : {}), ...(v ? { v } : {}), ...(a.gh ? { alt: `https://github.com/${REPO}/blob/${a.gh[0]}/${a.gh[1]}` } : {}) };
    console.log('ok   ', k, b.length, apps[k].v || '', d);
  } catch (e) { console.log('GAGAL', k, e.message); if (old[k]) apps[k] = old[k]; }
}
writeFileSync(OUT, JSON.stringify({ t: Date.now(), apps }, null, 1) + '\n');
