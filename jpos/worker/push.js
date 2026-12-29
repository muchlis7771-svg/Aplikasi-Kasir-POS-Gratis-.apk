// Web Push tanpa isi pesan (payload kosong): server hanya "membangunkan" browser; kalimat notifikasi ditulis service worker.
// Jadi tidak ada data toko yang lewat layanan push Google / Mozilla / Apple. Kunci VAPID dibuat sendiri sekali dan tersimpan di cfg.
export const PUSHSCHEMA = [
  'CREATE TABLE IF NOT EXISTS push_sub(ep TEXT PRIMARY KEY,store_id TEXT NOT NULL,name TEXT NOT NULL,next INTEGER,at TEXT,t INTEGER)',
  'CREATE TABLE IF NOT EXISTS push_msg(id INTEGER PRIMARY KEY AUTOINCREMENT,ep TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,tag TEXT NOT NULL,t INTEGER NOT NULL)', 'CREATE INDEX IF NOT EXISTS push_msg_ep ON push_msg(ep)',
  'CREATE INDEX IF NOT EXISTS push_next ON push_sub(next)', 'CREATE INDEX IF NOT EXISTS push_who ON push_sub(store_id,name)',
];
const E = new TextEncoder(), b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
// hanya alamat layanan push resmi: mencegah server dipakai mengirim permintaan ke alamat sembarangan
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+(push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com))$/;
export const pushEpOk = (s) => { try { const u = new URL(s); return u.protocol == 'https:' && !u.port && !u.username && HOSTS.test(u.hostname) && s.length < 1000; } catch { return false; } };
export async function vapid(env) {
  const get = () => env.DB.prepare("SELECT v FROM cfg WHERE k='vapid'").first(); let r = await get();
  if (!r) { const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); await env.DB.prepare("INSERT OR IGNORE INTO cfg(k,v) VALUES('vapid',?)").bind(JSON.stringify({ k: b64u(await crypto.subtle.exportKey('raw', k.publicKey)), j: await crypto.subtle.exportKey('jwk', k.privateKey) })).run(); r = await get(); }
  return JSON.parse(r.v);
}
export async function pushHead(V, ep, now = Date.now(), topic = 'absen') {
  const k = await crypto.subtle.importKey('jwk', V.j, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), d = b64u(E.encode('{"typ":"JWT","alg":"ES256"}')) + '.' + b64u(E.encode(JSON.stringify({ aud: new URL(ep).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: 'https://aplikasi-kasir-pos-gratis--apk.muchlis7771.workers.dev' })));
  return { Authorization: 'vapid t=' + d + '.' + b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, E.encode(d))) + ', k=' + V.k, TTL: '1800', Urgency: 'high', Topic: topic };
}
// Pemberitahuan lain (cetak macet dll.): kalimatnya disimpan sebentar di push_msg lalu diambil sendiri oleh service worker, jadi tetap tidak lewat layanan push luar
export async function pushTo(env, sid, names, title, body, tag, send = fetch) {
  if (!names.length) return 0; const now = Date.now(), L = (await env.DB.prepare('SELECT ep FROM push_sub WHERE store_id=? AND lower(name) IN (' + names.map(() => '?').join(',') + ') LIMIT 40').bind(sid, ...names.map((n) => String(n).toLowerCase())).all()).results; if (!L.length) return 0;
  await env.DB.batch([env.DB.prepare('DELETE FROM push_msg WHERE t<?').bind(now - 864e5), ...L.map((r) => env.DB.prepare('INSERT INTO push_msg(ep,title,body,tag,t) VALUES(?,?,?,?,?)').bind(r.ep, title.slice(0, 80), body.slice(0, 200), tag, now))]);
  const V = await vapid(env); let ok = 0; await Promise.all(L.map(async (r) => { try { const x = await send(r.ep, { method: 'POST', headers: await pushHead(V, r.ep, now, tag) }); if (x.ok) ok++; else if (x.status == 404 || x.status == 410) await env.DB.prepare('DELETE FROM push_sub WHERE ep=?').bind(r.ep).run(); } catch (e) { } })); return ok;
}
// dipanggil service worker setelah dibangunkan. Alamat push (ep) acak dan hanya diketahui browser itu sendiri, jadi berlaku sebagai kuncinya
export async function pushPull(env, b, J) { const ep = String(b.ep || ''); if (!pushEpOk(ep)) return J({ m: [] }); const L = (await env.DB.prepare('DELETE FROM push_msg WHERE ep=? AND t>? RETURNING title,body,tag').bind(ep, Date.now() - 6 * 36e5).all()).results; return J({ m: L }); }
// pengguna yang sudah masuk mendaftarkan browser ini + jam alarm berikutnya (maks 14)
export async function pushRoutes(env, p, M, b, sid, name, J, limited) {
  if (p == '/api/push/key' && M == 'GET') return J({ k: (await vapid(env)).k });
  if (p == '/api/push/sub' && M == 'POST') {
    if (!pushEpOk(String(b.ep || ''))) return J({ e: 'Layanan push browser ini tidak dikenal' }, 400);
    if (await limited(env, 'push:' + sid + ':' + name.toLowerCase(), 60, 36e5)) return J({ e: 'Terlalu sering, coba lagi nanti' }, 429);
    const now = Date.now(), at = [...new Set((Array.isArray(b.at) ? b.at : []).map(Number).filter((x) => Number.isFinite(x) && x > now && x < now + 20 * 864e5))].sort((a, c) => a - c).slice(0, 14);
    await env.DB.prepare('INSERT INTO push_sub(ep,store_id,name,next,at,t) VALUES(?,?,?,?,?,?) ON CONFLICT(ep) DO UPDATE SET store_id=excluded.store_id,name=excluded.name,next=excluded.next,at=excluded.at,t=excluded.t').bind(b.ep, sid, name, at[0] || null, JSON.stringify(at), now).run();
    await env.DB.prepare('DELETE FROM push_sub WHERE store_id=? AND name=? AND ep NOT IN (SELECT ep FROM push_sub WHERE store_id=? AND name=? ORDER BY t DESC LIMIT 4)').bind(sid, name, sid, name).run(); // maksimal 4 browser per orang
    return J({ ok: 1, n: at.length });
  }
  if (p == '/api/push/sub' && M == 'DELETE') { await env.DB.prepare('DELETE FROM push_sub WHERE store_id=? AND name=?').bind(sid, name).run(); return J({ ok: 1 }); }
  return null;
}
// dijalankan tiap 5 menit. Jadwal dimajukan SEBELUM mengirim, jadi tidak pernah terkirim dua kali
export async function pushCron(env, now = Date.now(), send = fetch) {
  const L = (await env.DB.prepare("SELECT p.ep,p.at,p.next FROM push_sub p JOIN stores s ON s.id=p.store_id AND s.status='active' JOIN staff f ON f.store_id=p.store_id AND f.name=p.name WHERE p.next IS NOT NULL AND p.next<=? LIMIT 200").bind(now).all()).results; if (!L.length) return { n: 0 };
  const V = await vapid(env); let ok = 0, gone = 0;
  await Promise.all(L.map(async (r) => {
    const nx = JSON.parse(r.at || '[]').find((x) => x > now) || null; await env.DB.prepare('UPDATE push_sub SET next=? WHERE ep=? AND next=?').bind(nx, r.ep, r.next).run(); if (now - r.next > 18e5) return;
    await env.DB.prepare("INSERT INTO push_msg(ep,title,body,tag,t) VALUES(?,'Waktunya absen masuk','Buka J-POS lalu tekan Absen masuk.','absen',?)").bind(r.ep, now).run(); // terlambat > 30 menit: tidak berguna lagi
    try { const x = await send(r.ep, { method: 'POST', headers: await pushHead(V, r.ep, now) }); if (x.status == 404 || x.status == 410) { gone++; await env.DB.prepare('DELETE FROM push_sub WHERE ep=?').bind(r.ep).run(); } else if (x.ok) ok++; } catch (e) { }
  }));
  await env.DB.prepare('DELETE FROM push_sub WHERE t<?').bind(now - 45 * 864e5).run(); return { n: L.length, ok, gone };
}
