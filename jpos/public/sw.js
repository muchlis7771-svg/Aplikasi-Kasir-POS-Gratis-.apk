// Service worker: cache aplikasi agar bisa dibuka offline. API tidak di-cache.
const V = 'jpos-v233', ASSETS = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'css/app.css', 'css/store.css', 'css/ha.css', 'js/device.js', 'fonts/inter-Regular.woff2', 'fonts/inter-Medium.woff2', 'fonts/inter-SemiBold.woff2', 'fonts/inter-Bold.woff2', 'fonts/inter-ExtraBold.woff2',
  'fonts/poppins-400.woff2', 'fonts/poppins-500.woff2', 'fonts/poppins-600.woff2', 'fonts/poppins-700.woff2', 'fonts/manrope-400.woff2', 'fonts/manrope-500.woff2', 'fonts/manrope-600.woff2', 'fonts/manrope-700.woff2', 'fonts/space-grotesk-400.woff2', 'fonts/space-grotesk-500.woff2', 'fonts/space-grotesk-600.woff2', 'fonts/space-grotesk-700.woff2',
  'icons/icon-192.png', 'icons/icon-512.png',
  'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/xlsx.full.min.js', 'vendor/jspdf.umd.min.js', 'vendor/jspdf.plugin.autotable.min.js', 'vendor/zxing.min.js', 'vendor/qrcode.js',
  ...['core', 'ico', 'ux', 'ui', 'native', 'net', 'ota', 'charts', 'print', 'faktur', 'pos', 'guard', 'prod', 'outlet', 'report', 'export', 'team', 'face', 'webcap', 'bio', 'absen', 'buy', 'kas', 'kirim', 'retur', 'field', 'target', 'pay', 'shift', 'lapor', 'kios', 'mitra', 'kanvas', 'gaji', 'gps', 'track', 'order', 'barcode', 'pusat', 'hub', 'inbound', 'web', 'xls', 'perm', 'dash', 'plus', 'kontrol', 'antrean', 'online', 'ana', 'kunj', 'jadwal', 'ana2', 'rks', 'freq', 'salesto', 'wilayah', 'area', 'mesin', 'buyer', 'demo', 'ha-ico', 'ha-core', 'ha-home', 'ha-inbox', 'ha-leads', 'ha-tx', 'ha-tenant', 'ha-set', 'ha-rilis', 'ha-vault', 'main'].map((n) => 'js/' + n + '.js')];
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
// Web Push datang tanpa isi, jadi teksnya tetap di sini
self.addEventListener('push', (e) => { e.waitUntil(self.registration.showNotification('Waktunya absen masuk', { body: 'Buka J-POS lalu tekan Absen masuk.', tag: 'absen', renotify: true, requireInteraction: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { u: 'index.html' } })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const to = new URL((e.notification.data && e.notification.data.u) || 'index.html', self.location).href; e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((L) => { const w = L.find((c) => new URL(c.url).pathname == new URL(to).pathname); return w ? w.focus() : self.clients.openWindow(to); })); });
