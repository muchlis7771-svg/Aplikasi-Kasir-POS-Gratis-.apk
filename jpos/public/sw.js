// Service worker: cache aplikasi agar bisa dibuka offline. API tidak di-cache.
const V = 'jpos-v238', ASSETS = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'css/app.css', 'css/store.css', 'css/ha.css', 'js/device.js', 'fonts/inter-Regular.woff2', 'fonts/inter-Medium.woff2', 'fonts/inter-SemiBold.woff2', 'fonts/inter-Bold.woff2', 'fonts/inter-ExtraBold.woff2',
  'fonts/poppins-400.woff2', 'fonts/poppins-500.woff2', 'fonts/poppins-600.woff2', 'fonts/poppins-700.woff2', 'fonts/manrope-400.woff2', 'fonts/manrope-500.woff2', 'fonts/manrope-600.woff2', 'fonts/manrope-700.woff2', 'fonts/space-grotesk-400.woff2', 'fonts/space-grotesk-500.woff2', 'fonts/space-grotesk-600.woff2', 'fonts/space-grotesk-700.woff2',
  'icons/icon-192.png', 'icons/icon-512.png',
  'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/xlsx.full.min.js', 'vendor/jspdf.umd.min.js', 'vendor/jspdf.plugin.autotable.min.js', 'vendor/zxing.min.js', 'vendor/qrcode.js',
  ...['core', 'ico', 'ux', 'ui', 'native', 'capabilities', 'net', 'ota', 'charts', 'print', 'faktur', 'pos', 'guard', 'prod', 'outlet', 'report', 'export', 'team', 'face', 'webcap', 'cetak', 'bio', 'absen', 'buy', 'kas', 'kirim', 'retur', 'field', 'target', 'pay', 'shift', 'lapor', 'kios', 'mitra', 'kanvas', 'muat', 'gaji', 'gps', 'track', 'order', 'barcode', 'pusat', 'hub', 'inbound', 'web', 'xls', 'perm', 'dash', 'plus', 'kontrol', 'jaga', 'antrean', 'idbq', 'online', 'ana', 'kunj', 'jadwal', 'ana2', 'rks', 'freq', 'salesto', 'wilayah', 'area', 'mesin', 'buyer', 'demo', 'ha-ico', 'ha-core', 'ha-home', 'ha-inbox', 'ha-leads', 'ha-tx', 'ha-tenant', 'ha-set', 'ha-rilis', 'ha-vault', 'main'].map((n) => 'js/' + n + '.js')];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x != V).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
// Yang disimpan HANYA berkas aplikasi (sama untuk semua peran). Data toko, jawaban /api/, dan alamat berisi ?parameter tidak pernah masuk cache,
// jadi berganti pengguna / peran di browser yang sama tidak bisa memunculkan data orang lain. Hak akses tetap ditentukan token di server.
const SHELL = /^\/(index\.html|config\.js|manifest\.webmanifest|(css|js|fonts|icons|vendor|wil)\/[\w./-]+)$/, base = new URL('./', self.location).pathname, TILE = /(^|\.)(tile\.openstreetmap\.org|arcgisonline\.com)$/, TMAX = 600;
const bare = (u) => new Request(u.origin + u.pathname);
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), r0 = e.request; if (r0.method != 'GET' || r0.headers.has('Authorization') || r0.headers.has('range')) return;
  if (u.origin == location.origin) {
    const p = '/' + u.pathname.slice(base.length); if (!u.pathname.startsWith(base) || p.startsWith('/api/')) return;
    if (r0.mode == 'navigate' && (p == '/' || p == '/index.html')) { // buka aplikasi: jaringan dulu, salinan bila offline
      e.respondWith(fetch(r0).then((r) => { if (r.ok && !r.redirected && p == '/index.html') { const c = r.clone(); e.waitUntil(caches.open(V).then((x) => x.put(bare(u), c))); } return r; }).catch(() => caches.match(new Request(new URL('index.html', self.location))).then((r) => r || Response.error()))); return;
    }
    if (!SHELL.test(p)) return; // halaman promo, APK, dan lainnya: langsung ke jaringan, tidak memenuhi memori HP
    e.respondWith(fetch(r0).then((r) => { if (r.ok && r.status == 200) { const c = r.clone(); e.waitUntil(caches.open(V).then((x) => x.put(bare(u), c))); } return r; }).catch(() => caches.match(bare(u)).then((r) => r || Response.error())));
  } else if (TILE.test(u.hostname)) {
    e.respondWith(caches.open(V + '-t').then((c) => c.match(r0).then((r) => r || fetch(r0).then((n) => { if (n.ok || n.type == 'opaque') { const k = n.clone(); e.waitUntil(c.put(r0, k).then(() => c.keys()).then((K) => (K.length > TMAX ? Promise.all(K.slice(0, 100).map((q) => c.delete(q))) : 0)).catch(() => {})); } return n; }).catch(() => new Response('', { status: 504 })))));
  }
});
// Web Push datang tanpa isi. Kalimatnya diambil sendiri dari server; bila gagal, dianggap pengingat absen seperti sebelumnya
const API = 'https://aplikasi-kasir-pos-gratis--apk.muchlis7771.workers.dev', show = (t, body, tag) => self.registration.showNotification(t, { body, tag, renotify: true, requireInteraction: tag == 'absen', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { u: 'index.html' } });
self.addEventListener('push', (e) => { e.waitUntil((async () => {
  let L = []; try { const s = await self.registration.pushManager.getSubscription(), r = await fetch((/workers\.dev$/.test(location.hostname) || location.port ? location.origin : API) + '/api/push/msg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ep: s.endpoint }) }); if (r.ok) L = (await r.json()).m || []; } catch (x) { }
  if (!L.length) L = [{ title: 'Waktunya absen masuk', body: 'Buka J-POS lalu tekan Absen masuk.', tag: 'absen' }]; await Promise.all(L.slice(-3).map((m) => show(m.title, m.body, m.tag)));
})()); });
// Background Sync: tab sudah ditutup dan sinyal kembali → kirim antrean dari IndexedDB (js/idbq.js). Hasil per catatan ditulis di "res";
// J-POS membacanya saat dibuka lagi. Bila J-POS sedang terbuka, tidak melakukan apa-apa karena ia mengirim sendiri.
const dbq = () => new Promise((ok, no) => { const r = indexedDB.open('jpos-q', 1); r.onupgradeneeded = () => r.transaction.abort(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), rq = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function bgSend() {
  if ((await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).some((c) => /\/(index\.html)?$/.test(new URL(c.url).pathname))) return; let d; try { d = await dbq(); } catch (e) { return; } let rej = 0;
  try {
    for (const K of (await rq(d.transaction('kv').objectStore('kv').getAll())).filter((x) => String(x.k).startsWith('tk:'))) {
      const all = (await rq(d.transaction('q').objectStore('q').index('sid').getAll(K.sid))).filter((r) => r.st == 'pending' && r.e && !r.res && K.tk[r.u]).sort((a, b) => a.i - b.i);
      while (all.length) { // urutan asli dijaga; satu kiriman hanya milik satu pengguna
        const u = all[0].u, B = []; let sz = 0; while (all.length && all[0].u == u && B.length < 40 && (!B.length || sz < 250000)) { const r = all.shift(); sz += JSON.stringify(r.e).length; B.push(r); }
        const r = await fetch(K.api + '/api/ev', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + K.tk[u] }, body: JSON.stringify({ items: B.map((x) => x.e) }) }); if (r.status == 401 || r.status == 402 || r.status == 403) break; if (!r.ok) throw new Error('server ' + r.status);
        const j = await r.json(), dn = new Set(j.done || []), rj = new Map((j.rej || []).filter((x) => x && x.no).map((x) => [x.no, x.e])), T = d.transaction('q', 'readwrite'), q = T.objectStore('q'); for (const x of B) { if (rj.has(x.no)) { rej++; q.put({ ...x, res: String(rj.get(x.no) || 'ditolak') }); } else if (dn.has(x.no)) q.put({ ...x, res: 'ok' }); } await new Promise((ok, no) => { T.oncomplete = ok; T.onerror = () => no(T.error); });
      }
    }
  } finally { d.close(); } if (rej && Notification.permission == 'granted') await show(rej + ' catatan ditolak server', 'Buka J-POS untuk melihat dan memperbaikinya.', 'tolak');
}
self.addEventListener('sync', (e) => { if (e.tag == 'jpos-q') e.waitUntil(bgSend()); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const to = new URL((e.notification.data && e.notification.data.u) || 'index.html', self.location).href; e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((L) => { const w = L.find((c) => new URL(c.url).pathname == new URL(to).pathname); return w ? w.focus() : self.clients.openWindow(to); })); });
