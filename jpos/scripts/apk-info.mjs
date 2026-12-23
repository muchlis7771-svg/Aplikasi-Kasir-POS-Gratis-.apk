// Membuat jpos/public/promo/apk-info.json: ukuran, SHA-256 dan tanggal rilis tiap APK resmi, dihitung dari file yang
// benar-benar diunduh pengunjung. Dijalankan otomatis sebelum deploy website (deploy-website.yml) dan boleh manual:
//   node jpos/scripts/apk-info.mjs
// APK yang gagal diunduh memakai data lama (kalau ada) — halaman menyembunyikan sidik bila ukuran file sudah berbeda.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const OUT = new URL('../public/promo/apk-info.json', import.meta.url), REPO = 'muchlis7771-svg/aplikasi-kasir-pos-gratis-.apk';
const raw = (b, p) => `https://raw.githubusercontent.com/${REPO}/${b}/${p}`, W = (h, p) => `https://${h}.muchlis7771.workers.dev${p}`;
const L = {
  jpos: { n: 'J-POS', url: raw('jpos', 'apk-dist/J-POS-latest.apk'), gh: ['jpos', 'apk-dist/J-POS-latest.apk'] },
  jdata: { n: 'J-DATA Report', url: raw('main', 'jpos/apk-dist/JDATA-Report-latest.apk'), gh: ['main', 'jpos/apk-dist/JDATA-Report-latest.apk'] },
  jcoffe: { n: 'JCOFFE POS', url: W('warkop-rafli', '/jcoffe-pos.apk') },
  jagaP: { n: 'JParc Orang Tua', url: W('jagaanak', '/download/jagaanak-orangtua.apk'), ver: W('jagaanak', '/api/public/apps') },
  jagaC: { n: 'JParc Anak', url: W('jagaanak', '/download/jagaanak-anak.apk'), ver: W('jagaanak', '/api/public/apps') },
  jpresA: { n: 'Jpres PC Admin', url: W('parent-child-screenshot', '/download/PC-Admin.apk'), ver: W('parent-child-screenshot', '/download/latest.json') },
  jpresC: { n: 'Jpres PC Anak', url: W('parent-child-screenshot', '/download/PC-Anak.apk'), ver: W('parent-child-screenshot', '/download/latest.json') },
  jkamO: { n: 'JKam Owner', url: W('jkam-api', '/download/jkam-owner.apk'), ver: W('jkam-api', '/api/public/apps') },
  jkamU: { n: 'JKam Perekam', url: W('jkam-api', '/download/jkam-user.apk'), ver: W('jkam-api', '/api/public/apps') },
  jvc: { n: 'JVC', url: W('jvc', '/download/jvc.apk'), ver: W('jvc', '/api/public/apps') },
  jtrading: { n: 'JTRADING', url: W('trading-analisa', '/download/jtrading.apk'), ver: W('trading-analisa', '/api/public/apps') },
};
let old = {}; try { old = JSON.parse(readFileSync(OUT, 'utf8')).apps || {}; } catch (e) { }
const T = (ms) => ({ signal: AbortSignal.timeout(ms) }), tk = process.env.GITHUB_TOKEN;
const apps = {};
for (const [k, a] of Object.entries(L)) {
  try {
    const v0 = a.ver ? await (await fetch(a.ver, T(20000))).json().catch(() => ({})) : {};
    const r = await fetch(a.url, T(180000)); if (!r.ok) throw new Error('HTTP ' + r.status);
    const b = Buffer.from(await r.arrayBuffer()); if (b.length < 1e4 || b.subarray(0, 4).toString('latin1') != 'PK\u0003\u0004') throw new Error('bukan file APK');
    let d = v0.built_at || '';
    if (a.gh) { const c = await fetch(`https://api.github.com/repos/${REPO}/commits?sha=${a.gh[0]}&path=${encodeURIComponent(a.gh[1])}&per_page=1`, { ...T(20000), headers: tk ? { Authorization: 'Bearer ' + tk } : {} }); if (c.ok) d = ((await c.json())[0] || { commit: { committer: {} } }).commit.committer.date || ''; }
    apps[k] = { n: a.n, url: a.url, size: b.length, sha: createHash('sha256').update(b).digest('hex'), ...(d ? { d } : old[k] && old[k].d && old[k].size == b.length ? { d: old[k].d } : {}), ...(v0.version ? { v: v0.version } : {}), ...(a.gh ? { alt: `https://github.com/${REPO}/blob/${a.gh[0]}/${a.gh[1]}` } : {}) };
    console.log('ok   ', k, b.length, apps[k].v || '', d);
  } catch (e) { console.log('GAGAL', k, e.message); if (old[k]) apps[k] = old[k]; }
}
writeFileSync(OUT, JSON.stringify({ t: Date.now(), apps }, null, 1) + '\n');
