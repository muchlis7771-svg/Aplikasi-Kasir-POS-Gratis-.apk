'use strict';
/* ============ ANTREAN KEDUA DI IndexedDB ============
   Sumber utama tetap S.eq + jurnal (js/antrean.js). Di sini disimpan salinannya dengan status pending / synced / conflict, untuk dua hal:
   1) kalau penyimpanan utama hilang atau penuh, catatan yang belum terkirim dipulihkan dari sini;
   2) service worker bisa mengirim antrean saat tab sudah ditutup (Background Sync: Chrome / Edge). Server menolak nomor ganda, jadi aman dikirim dua kali. */
const IQ = { db: null, on: 0, busy: 0, again: 0, n: { pending: 0, synced: 0, conflict: 0 } };
const iqOpen = () => (IQ.db ? Promise.resolve(IQ.db) : new Promise((ok, no) => { const r = indexedDB.open('jpos-q', 1); r.onupgradeneeded = () => { const d = r.result, q = d.createObjectStore('q', { keyPath: ['sid', 'no'] }); q.createIndex('sid', 'sid'); d.createObjectStore('kv', { keyPath: 'k' }); }; r.onsuccess = () => { IQ.db = r.result; IQ.db.onversionchange = () => { IQ.db.close(); IQ.db = null; }; ok(IQ.db); }; r.onerror = () => no(r.error); }));
const iqAll = (d, sid) => new Promise((ok, no) => { const r = d.transaction('q').objectStore('q').index('sid').getAll(sid); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const iqEnd = (t) => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });
// samakan IndexedDB dengan antrean utama. Yang hilang dari antrean = sudah diterima server (synced) atau dibuang pemilik
async function iqSync() {
  if (!CAP.idb || !S || !S.srv || IQ.on != SID) return; if (IQ.busy) { IQ.again = 1; return; } IQ.busy = 1; const sid = SID, S0 = S;
  try {
    const d = await iqOpen(), O = new Map((await iqAll(d, sid)).map((r) => [r.no, r])); if (S !== S0) return; const now = Date.now(), T = d.transaction(['q', 'kv'], 'readwrite'), q = T.objectStore('q'), E1 = iqEnd(T), rj = new Map((S.rejq || []).map((x) => [x.e.no, x])), eq = new Set(S.eq.map((e) => e.no)), n = { pending: 0, synced: 0, conflict: 0 }; let i = 0;
    for (const e of S.eq) { const o = O.get(e.no); n.pending++; i++; if (!o || o.st != 'pending') q.put({ sid, no: e.no, u: String(e.u || U && U.n || '').toLowerCase(), i: now * 1000 + i, t: e.t, st: 'pending', e }); }
    for (const [no, x] of rj) { if (eq.has(no)) continue; const o = O.get(no); n.conflict++; if (!o || o.st != 'conflict') q.put({ sid, no, u: String(x.e.u || '').toLowerCase(), i: now * 1000, t: x.e.t, st: 'conflict', why: x.why, e: x.e }); }
    for (const [no, o] of O) { if (eq.has(no) || rj.has(no)) continue; if (o.st == 'conflict') q.delete([sid, no]); else if (o.st == 'pending') { q.put({ sid, no, u: o.u, t: o.t, st: 'synced', at: now }); n.synced++; } else if (now - (o.at || 0) > 7 * 864e5) q.delete([sid, no]); else n.synced++; } // isi catatan yang sudah terkirim tidak disimpan lagi
    const who = [...new Set(S.eq.map((e) => String(e.u || U && U.n || '').toLowerCase()))], tk = {}; for (const u of who) { const k = tkOf(u); if (k) tk[u] = k; } if (n.pending) T.objectStore('kv').put({ k: 'tk:' + sid, sid, api: AP, tk }); else T.objectStore('kv').delete('tk:' + sid); // token hanya dititipkan selama masih ada antrean
    await E1; IQ.n = n;
  } catch (e) { console.warn('idb', e && e.message); } finally { IQ.busy = 0; if (IQ.again) { IQ.again = 0; iqSoon(); } }
}
let iqT = 0; const iqSoon = () => { clearTimeout(iqT); iqT = setTimeout(iqSync, 250); };
// saat toko dibuka: pakai hasil kiriman service worker, lalu pulihkan catatan pending yang hilang dari penyimpanan utama
async function iqBoot() {
  if (!CAP.idb || !S || !S.srv) return; const sid = SID, S0 = S; if (IQ.on == sid) return;
  try {
    const d = await iqOpen(), A = await iqAll(d, sid); if (S !== S0) return; const by = new Map(A.map((r) => [r.no, r])); let sent = 0, rej = 0, back = 0;
    S.eq = S.eq.filter((e) => { const o = by.get(e.no); if (!o || !o.res) return true; if (o.res == 'ok') { sent++; return false; } rejAdd(e, o.res); rej++; return false; });
    const lost = A.filter((r) => r.st == 'pending' && r.e && !r.res && !S.done[r.no] && !S.eq.some((e) => e.no == r.no)).sort((a, b) => a.i - b.i).map((r) => r.e); if (lost.length) back = qjTake(lost);
    IQ.on = sid; if (sent || rej || back) { save(); updBadge(); } if (back) toast(back + ' catatan yang belum terkirim dipulihkan dari salinan cadangan', 6000); if (rej) toast(rej + ' catatan ditolak server saat J-POS tertutup. Ketuk status sinkron untuk melihat.', 7000); iqSoon();
  } catch (e) { IQ.on = sid; console.warn('idb', e && e.message); }
}
// minta browser mengirim antrean begitu ada sinyal, walau tab sudah ditutup
async function iqBg() { if (!CAP.bgsync || !S || !S.srv || !S.eq.length) return; try { const r = await swReg(); if (r && r.sync) await r.sync.register('jpos-q'); } catch (e) { } }
addEventListener('pagehide', () => { iqSync(); iqBg(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { iqSync(); iqBg(); } });
{ const f = pushQueue; pushQueue = async function () { await iqBoot(); try { return await f(); } finally { iqSoon(); } }; }
{ const f = qjAdd; qjAdd = function (e) { f(e); iqSoon(); if (navigator.onLine === false) setTimeout(iqBg, 600); }; }
