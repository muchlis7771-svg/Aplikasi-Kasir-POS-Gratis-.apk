// Pusat kontrol pembayaran paket semua aplikasi HomeTech (J-POS, JCOFFE, J-DATA, JagaAnak, JKam, JVC, JTRADING, dll).
// Pengunjung website memesan paket (status 'pending') -> Head Admin menyetujui (buat kode akses + kirim info ke WA) atau menolak.
// Murni tambahan: tidak mengubah tabel/rute lama. Satu tabel terpusat: unified_orders.
import { money } from './stat.js';
const DAY = 864e5;
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const digits = (s) => String(s || '').replace(/[^0-9]/g, '');

export const SLSCHEMA = [
  `CREATE TABLE IF NOT EXISTS unified_orders(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    app_code TEXT, user_name TEXT, user_wa TEXT,
    package_name TEXT, amount INTEGER DEFAULT 0, duration_days INTEGER DEFAULT 30,
    proof_url TEXT, status TEXT DEFAULT 'pending',
    access_code TEXT, note TEXT,
    created_at INTEGER, approved_at INTEGER, ip TEXT)`,
  'CREATE INDEX IF NOT EXISTS uo_status ON unified_orders(status, created_at)',
  'CREATE INDEX IF NOT EXISTS uo_app ON unified_orders(app_code)',
];

// Katalog bawaan (bisa ditimpa Head Admin lewat cfg sl_cat). Harga 0 = "nominal dikonfirmasi admin via WhatsApp".
const CAT0 = {
  jpos: { n: 'J-POS', pkgs: [['kios', 'Standar / Kios', 25000, 30], ['medium', 'Medium (punya sales)', 50000, 30], ['high', 'High (distributor)', 100000, 30]] },
  jcoffe: { n: 'JCOFFE POS', pkgs: [['lisensi', 'Lisensi 3 bulan', 0, 90]] },
  jdata: { n: 'J-DATA Report', pkgs: [['bulanan', 'Langganan 1 bulan', 0, 30]] },
  jaga: { n: 'JagaAnak', pkgs: [['bulanan', 'Langganan 1 bulan', 0, 30]] },
  jkam: { n: 'JKam', pkgs: [['basic', 'Basic', 50000, 30], ['pro', 'Pro', 0, 30], ['bisnis', 'Bisnis', 0, 30]] },
  jvc: { n: 'JVC', pkgs: [['token', 'Paket token', 0, 0]] },
  jtrading: { n: 'JTRADING', pkgs: [['bulanan', 'Langganan 1 bulan', 0, 30]] },
};
export const APPNAME = { jpos: 'J-POS', jcoffe: 'JCOFFE POS', jdata: 'J-DATA Report', jaga: 'JagaAnak', jkam: 'JKam', jvc: 'JVC', jtrading: 'JTRADING', lain: 'Lainnya', custom: 'Proyek', jpdf: 'JPDF' };
// harga J-POS hanya punya SATU sumber: paket aplikasi (cfg pkg_feat). Katalog website mengikuti otomatis.
const JKEY = { kios: 'biasa', medium: 'standar', high: 'high' };

function slCat(C) {
  let cat = CAT0; try { const o = JSON.parse(C.sl_cat || 'null'); if (o && typeof o == 'object' && Object.keys(o).length) cat = o; } catch (e) { }
  return cat;
}
export function slCfg(C, pkgAll) {
  const cat = { ...slCat(C) };
  if (pkgAll) { const pk = pkgAll(); if (cat.jpos) cat.jpos = { ...cat.jpos, pkgs: cat.jpos.pkgs.map((r) => { const p = pk[JKEY[r[0]] || r[0]]; return p ? [r[0], r[1], p.pr || 0, r[3]] : r; }) }; }
  return {
    wa: digits(C.sl_wa || C.wa || '628134064173'),
    bank: clip(C.sl_bank || '', 600),
    qris: clip(C.sl_qris || '', 400),
    cat,
  };
}
export const genCode = (app) => (String(app || 'HT').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'HT') + '-' +
  [...crypto.getRandomValues(new Uint8Array(5))].map((x) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join('');

// ---------- publik (dari website promo) ----------
export async function slPublic(x) {
  const { env, p, M, b, ip, J, limited, C } = x;
  if (p != '/api/hs/order') return null;
  const cfg = slCfg(C, x.pkgAll);
  if (M == 'GET') return J({ wa: cfg.wa, bank: cfg.bank, qris: cfg.qris, cat: cfg.cat });
  if (M != 'POST') return null;
  if (await limited(env, 'order:' + ip, 20, 36e5)) return J({ e: 'Terlalu banyak percobaan, coba lagi nanti.' }, 429);
  const app = clip((b.app || '').toLowerCase().replace(/[^a-z0-9]/g, ''), 12) || 'lain';
  const name = clip(b.name, 60).trim(), wa = digits(b.wa).slice(0, 20);
  if (name.length < 2) return J({ e: 'Nama wajib diisi.' }, 400);
  if (wa.length < 8) return J({ e: 'Nomor WhatsApp wajib diisi (8–20 angka).' }, 400);
  // harga & durasi diambil dari katalog server (bukan dari klien) agar tak bisa dimanipulasi
  const cat = cfg.cat[app]; let pkgName = clip(b.pkg, 60), amount = 0, days = 30;
  if (cat) { const row = cat.pkgs.find((r) => r[0] == b.pkgKey) || cat.pkgs[0]; if (row) { pkgName = row[1]; amount = +row[2] || 0; days = +row[3] || 30; } }
  const r = await env.DB.prepare(
    'INSERT INTO unified_orders(app_code,user_name,user_wa,package_name,amount,duration_days,status,created_at,ip) VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(app, name, wa, pkgName, amount, days, 'pending', Date.now(), clip(ip, 45)).run();
  return J({ ok: 1, id: r.meta.last_row_id, app: APPNAME[app] || app, pkg: pkgName, amount, wa: cfg.wa, bank: cfg.bank, qris: cfg.qris });
}

// ---------- Head Admin ----------
export async function slAdmin(x) {
  const { env, p, M, b, J, C, cfgSet } = x;
  if (!p.startsWith('/api/admin/sales')) return null;

  // ringkasan ringan untuk kartu Ringkasan (per aplikasi: berbayar aktif + omzet bulan ini)
  if (p == '/api/admin/sales/summary' && M == 'GET') return J({ perApp: await perApp(env), n: await pendingN(env) });

  if (p == '/api/admin/sales' && M == 'GET') {
    const cfg = slCfg(C, x.pkgAll);
    const [pend, appr, per] = await Promise.all([
      env.DB.prepare("SELECT * FROM unified_orders WHERE status='pending' ORDER BY id DESC LIMIT 100").all(),
      env.DB.prepare("SELECT * FROM unified_orders WHERE status IN('approved','rejected') ORDER BY COALESCE(approved_at,created_at) DESC LIMIT 60").all(),
      perApp(env),
    ]);
    return J({ pending: pend.results, history: appr.results, perApp: per, wa: cfg.wa, bank: cfg.bank, qris: cfg.qris, cat: cfg.cat, names: APPNAME });
  }

  // simpan pengaturan pembayaran (WA, bank/QRIS, katalog) — dari form Head Admin
  if (p == '/api/admin/sales/cfg' && M == 'POST') {
    if (b.wa != null) await cfgSet(env, 'sl_wa', digits(b.wa).slice(0, 20));
    if (b.bank != null) await cfgSet(env, 'sl_bank', clip(b.bank, 600));
    if (b.qris != null) await cfgSet(env, 'sl_qris', clip(b.qris, 400));
    if (b.cat && typeof b.cat == 'object') {
      const o = {};
      for (const [k, v] of Object.entries(b.cat).slice(0, 20)) {
        if (!v || !Array.isArray(v.pkgs)) continue;
        o[clip(k, 12)] = { n: clip(v.n, 30), pkgs: v.pkgs.slice(0, 8).map((r) => [clip(r[0], 16), clip(r[1], 50), Math.max(0, Math.round(+r[2] || 0)), Math.max(0, Math.round(+r[3] || 0))]) };
      }
      await cfgSet(env, 'sl_cat', JSON.stringify(o));
    }
    return J({ ok: 1 });
  }

  // aksi 1-klik: setujui (buat kode akses) / tolak
  const m = p.match(/^\/api\/admin\/sales\/(\d+)$/);
  if (m && M == 'POST') {
    const id = +m[1], o = await env.DB.prepare('SELECT * FROM unified_orders WHERE id=?').bind(id).first();
    if (!o) return J({ e: 'Pesanan tidak ditemukan' }, 404);
    if (b.act == 'approve') {
      const code = o.access_code || genCode(o.app_code);
      await env.DB.prepare("UPDATE unified_orders SET status='approved',access_code=?,approved_at=?,note=? WHERE id=?")
        .bind(code, Date.now(), clip(b.note, 200) || o.note || null, id).run();
      return J({ ok: 1, code });
    }
    if (b.act == 'reject') {
      await env.DB.prepare("UPDATE unified_orders SET status='rejected',note=? WHERE id=?").bind(clip(b.note, 200) || 'Ditolak', id).run();
      return J({ ok: 1 });
    }
    if (b.act == 'pending') { // batal / kembalikan ke antrean
      await env.DB.prepare("UPDATE unified_orders SET status='pending',approved_at=NULL WHERE id=?").bind(id).run();
      return J({ ok: 1 });
    }
    if (b.act == 'proof' && b.proof_url != null) { await env.DB.prepare('UPDATE unified_orders SET proof_url=? WHERE id=?').bind(clip(b.proof_url, 300), id).run(); return J({ ok: 1 }); }
    return J({ e: 'Aksi tidak dikenal' }, 400);
  }
  return null;
}

async function pendingN(env) { try { return (await env.DB.prepare("SELECT COUNT(*) n FROM unified_orders WHERE status='pending'").first()).n || 0; } catch (e) { return 0; } }
// per aplikasi: angka dari money() (ha.js) supaya sama persis dengan Ringkasan, Transaksi & J-POS Toko
async function perApp(env) {
  const m = await money(env, 0), r = await env.DB.prepare("SELECT app_code app,COUNT(*) n FROM unified_orders WHERE status='pending' GROUP BY app_code").all().catch(() => ({ results: [] })), out = {};
  for (const [a, x] of Object.entries(m.per)) out[a] = { paid: x.paid, omzet30: x.omzet30, pending: 0 };
  for (const x of r.results) (out[x.app] = out[x.app] || { paid: 0, omzet30: 0, pending: 0 }).pending = x.n;
  return out;
}
