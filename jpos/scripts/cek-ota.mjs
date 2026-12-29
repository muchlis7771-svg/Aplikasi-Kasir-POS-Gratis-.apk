// Memastikan ota.json cocok dengan isi file yang akan dikirim. Kalau tidak cocok, HP menolak pembaruan (sidik SHA-256 berbeda).
import { readFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
const R = new URL('../public/', import.meta.url), O = JSON.parse(readFileSync(new URL('ota.json', R), 'utf8')), v = +readFileSync(new URL('sw.js', R), 'utf8').match(/jpos-v(\d+)/)[1], bad = [];
for (const f of O.files) { if (!f.h) continue; let h = ''; try { h = createHash('sha256').update(readFileSync(new URL(f.p, R))).digest('hex').slice(0, 20); } catch (e) { } if (h != f.h) bad.push(f.p); }
if (v != O.v) bad.push('versi sw.js v' + v + ' berbeda dengan ota.json v' + O.v);
if (bad.length) { console.error('ota.json belum cocok:\n  ' + bad.slice(0, 15).join('\n  ') + '\nJalankan perintah: ota "catatan"'); process.exit(1); }
console.log('ota.json v' + v + ' cocok, ' + O.files.length + ' entri');
