// Pembantu jpos-lokal.ps1 / jpos-lokal.sh. Semua dari laptop, tanpa GitHub Actions.   node jpos/scripts/lokal.mjs <catat|cek-live|versi-lama|rekon|apk-info>
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'; import { execSync, spawnSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), PUB = new URL('../public/', import.meta.url), OUT = fileURLToPath(new URL('../../../jpos-backup/', import.meta.url)), CAT = OUT + 'sebelum-deploy.json';
const URLB = process.env.JPOS_URL || 'https://aplikasi-kasir-pos-gratis--apk.muchlis7771.workers.dev', W = process.env.JPOS_WRANGLER || 'npx --yes wrangler@4', tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const w = (a) => execSync(W + ' ' + a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 5e7 }), js = (t) => JSON.parse(t.slice(t.search(/[[{]/)));
const get = (p) => fetch(URLB + p + (p.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(20000) }), lokal = () => JSON.parse(readFileSync(new URL('ota.json', PUB), 'utf8'));
const gagal = (t) => { console.error(t); process.exit(1); };
const CMD = {
  async catat() { // simpan titik kembali: versi Worker yang live + penanda waktu database
    let id = '', live = null, bm = ''; try { const d = js(w('deployments status --json')); id = (d.versions || []).slice().sort((a, b) => b.percentage - a.percentage)[0].version_id; } catch (e) { gagal('Versi yang sedang live tidak terbaca, deploy dihentikan supaya tetap bisa mundur.\n' + String(e.stderr || e.message).slice(0, 400)); }
    try { live = (await (await get('/ota.json')).json()).v; } catch (e) { } try { bm = js(w('d1 time-travel info jpos --json')).bookmark || ''; } catch (e) { }
    const L = lokal(); if (live != null && live > L.v) gagal('Yang live (v' + live + ') lebih baru dari laptop (v' + L.v + '). Pakai kode terbaru, atau jalankan: ota "catatan"');
    let old = null; try { old = JSON.parse(readFileSync(CAT, 'utf8')); } catch (e) { }
    if (live === L.v && old && old.live < L.v) return console.log('Deploy ulang v' + L.v + ': titik kembali tetap v' + old.live); // jangan menimpa titik kembali dengan versi yang sama
    mkdirSync(OUT, { recursive: true }); writeFileSync(CAT, JSON.stringify({ versi_worker: id, live, akan: L.v, database: bm, waktu: new Date().toISOString() }, null, 1)); console.log('Titik kembali disimpan: v' + (live ?? '?') + ' (' + id.slice(0, 8) + ')');
  },
  async 'cek-live'() { // bandingkan sidik setiap file kode yang live dengan yang di laptop
    const L = lokal(), F = L.files.filter((f) => f.h && /\.(js|css|html)$/.test(f.p) && !f.p.startsWith('vendor/')); let bad = [], v = null;
    for (let i = 0; i < +(process.env.JPOS_COBA || 6); i++) { if (i) await tidur(10000); bad = []; try { v = (await (await get('/ota.json')).json()).v; if (v !== L.v) { bad.push('ota.json masih v' + v); continue; } for (const f of F) { const r = await get('/' + f.p), h = createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex').slice(0, 20); if (h !== f.h) bad.push(f.p); } } catch (e) { bad.push('jaringan: ' + e.message); } if (!bad.length) break; }
    let ping = false; try { ping = (await (await get('/api/ping')).json()).ok === 1; } catch (e) { }
    if (bad.length || !ping) gagal('BELUM COCOK: ' + (ping ? '' : 'server tidak menjawab; ') + bad.slice(0, 8).join(', ') + '\nTunggu 1 menit lalu jalankan: cek-live'); console.log('LIVE v' + v + ': ' + F.length + ' file kode sama persis dengan laptop, server menjawab.');
  },
  'versi-lama'() { if (!existsSync(CAT)) process.exit(2); const c = JSON.parse(readFileSync(CAT, 'utf8')); console.log(c.versi_worker); },
  rekon() { // hanya SELECT: jejak koreksi yang pernah dikirim HP tetapi tidak ada di database
    const q = (s) => js(w('d1 execute jpos --remote --json --command "' + s + '"'))[0].results, J = "(instr(det,'saleEdit')>0 OR instr(det,'saleDelete')>0 OR instr(det,'cred'||char(215))>0)";
    const ev = {}, T = {}; for (const r of q("SELECT store_id s,k,COUNT(*) n FROM ev WHERE k IN ('sale','saleEdit','saleDelete','cred') GROUP BY store_id,k")) (ev[r.s] = ev[r.s] || {})[r.k] = r.n;
    for (const r of q("SELECT sid,name,t,det FROM act WHERE act='sinkron data' AND " + J + ' ORDER BY t')) (T[r.sid] = T[r.sid] || []).push({ waktu: new Date(r.t).toLocaleString('id-ID'), oleh: r.name, isi: r.det });
    const L = q("SELECT COUNT(*) n,MIN(t) a FROM act WHERE act='sinkron data'")[0]; console.log('Pemeriksaan server (hanya membaca). ' + L.n + ' log sinkron sejak ' + (L.a ? new Date(L.a).toLocaleDateString('id-ID') : '-'));
    console.table(Object.fromEntries(Object.entries(ev).map(([s, e]) => [s, { nota: e.sale || 0, edit: e.saleEdit || 0, hapus: e.saleDelete || 0, kredit: e.cred || 0, 'jejak koreksi di log': (T[s] || []).length }])));
    mkdirSync(OUT, { recursive: true }); const f = OUT + 'rekon-server-' + new Date().toISOString().slice(0, 10) + '.json'; writeFileSync(f, JSON.stringify({ log: L, toko: ev, jejak: T }, null, 1));
    console.log((Object.keys(T).length ? 'Ada jejak koreksi. Periksa toko di atas dari HP yang membuat koreksi.' : 'Tidak ada jejak koreksi di log server.') + '\nLog server tidak mencatat kiriman yang SELURUHNYA ditolak. Kepastian hanya dari HP: Pengaturan > Cocokkan data dengan server.\nLaporan: ' + f);
  },
  'apk-info'() { spawnSync(process.execPath, [fileURLToPath(new URL('apk-info.mjs', import.meta.url))], { cwd: ROOT, timeout: 180000, stdio: 'ignore' }); },
};
const c = CMD[process.argv[2]]; if (!c) gagal('Perintah: ' + Object.keys(CMD).join(' | ')); await c();
