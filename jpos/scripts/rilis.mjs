// Menaikkan nomor versi bila perlu (harus lebih besar dari yang live), lalu membuat ulang ota.json.   node jpos/scripts/rilis.mjs "catatan"
import { readFileSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const sw = new URL('../public/sw.js', import.meta.url), t = readFileSync(sw, 'utf8'), v = +t.match(/jpos-v(\d+)/)[1]; let live = 0;
try { live = (await (await fetch('https://aplikasi-kasir-pos-gratis--apk.muchlis7771.workers.dev/ota.json?t=' + Date.now(), { signal: AbortSignal.timeout(15000) })).json()).v; } catch (e) { console.log('Versi live tidak terbaca, versi dinaikkan 1'); live = v; }
const n = Math.max(v, live + 1); if (n != v) { writeFileSync(sw, t.replace('jpos-v' + v, 'jpos-v' + n)); console.log('Versi v' + v + ' menjadi v' + n); }
process.stdout.write(execFileSync(process.execPath, [fileURLToPath(new URL('make-ota.js', import.meta.url)), '--min=134', process.argv.slice(2).join(' ') || 'Perbaikan']));
