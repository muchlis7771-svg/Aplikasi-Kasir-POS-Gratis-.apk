// Log audit Head Admin: perubahan penting (harga, pembayaran, status toko, koneksi API) dicatat SETELAH server menjawab berhasil.
// Nilai rahasia (token, kunci, password) tidak pernah ditulis ke log — hanya nama kolomnya.
const clip = (s, n) => String(s == null ? '' : s).slice(0, n), rp = (n) => 'Rp' + Math.round(+n || 0).toLocaleString('id-ID');
export const actorOf = (env, C) => (C && C.admin_user) || env.ADMIN_USER || 'headadmin';
export async function audit(env, C, action, target, detail, ip) {
  try { await env.DB.prepare('INSERT INTO audit_logs(t,actor,action,target,detail,ip) VALUES(?,?,?,?,?,?)').bind(Date.now(), actorOf(env, C), clip(action, 60), clip(target, 80), clip(detail, 500), clip(ip, 45)).run(); } catch (e) { console.error('audit', e && e.message); }
}
const RX = /^\/api\/admin\/(cfg|pay|password|gemini|stores\/[a-z0-9]+(\/resetpin)?|inv\/\d+|sales(\/cfg|\/\d+)|jpdf\/(cfg|order|code)|serial(\/[A-Z0-9-]+)?|ib\/cfg|life\/cfg|hub|announce|backup\/run)$/;
export const auditable = (M, p) => M != 'GET' && RX.test(p);
const setOf = (o, ks) => ks.filter((k) => o[k] != null && String(o[k]).trim() !== '').map((k) => k + (String(o[k]).trim() == '-' ? ' dihapus' : ' diganti'));
// → [aksi, target, rincian] atau null bila tidak perlu dicatat
export function auditOf(M, p, b, C, pkg0) {
  b = b || {}; let m;
  if (p == '/api/admin/cfg') {
    const out = [];
    if (b.pkg && pkg0) for (const t of Object.keys(pkg0)) { const n = b.pkg[t]; if (n && n.pr != null && +n.pr != +pkg0[t].pr) out.push(`${pkg0[t].n}: ${rp(pkg0[t].pr)} → ${rp(n.pr)}`); }
    if (out.length) return ['Ubah harga paket', 'J-POS', out.join(' · ')];
    if (b.pkg || b.pkg_reset) return ['Ubah isi paket', 'J-POS', b.pkg_reset ? 'kembali ke bawaan' : 'fitur / batas pengguna'];
    const tok = setOf(b, ['wa_tok', 'mail_key', 'tg_tok', 'ts_secret']); if (tok.length) return [tok.some((x) => /dihapus/.test(x)) ? 'Putus koneksi API' : 'Ubah koneksi API', 'Channel', tok.join(', ')];
    const oth = Object.keys(b).filter((k) => !['pkg', 'ts_site', 'mail_from'].includes(k)); return oth.length ? ['Ubah pengaturan', 'Umum', oth.join(', ')] : null;
  }
  if (p == '/api/admin/pay') return ['Ubah rekening / cek mutasi', 'J-POS', [b.bank != null ? 'rekening' : '', b.moota ? 'secret Moota' + (b.moota == '-' ? ' dihapus' : ' diganti') : '', b.newkey ? 'kunci URL baru' : ''].filter(Boolean).join(', ')];
  if (p == '/api/admin/password') return ['Ganti password Head Admin', 'Akun', b.user ? 'username ikut diganti' : ''];
  if (p == '/api/admin/gemini') return b.key != null ? [b.key ? 'Ubah koneksi API' : 'Putus koneksi API', 'Gemini', ''] : ['Ubah pengaturan AI', 'Gemini', Object.keys(b).join(', ')];
  if ((m = p.match(/^\/api\/admin\/stores\/([a-z0-9]+)(\/resetpin)?$/))) {
    if (M == 'DELETE') return ['Hapus toko permanen', m[1], ''];
    if (m[2]) return ['Reset PIN', m[1], clip(b.name, 40)];
    return [b.status ? (b.status == 'active' ? 'Aktifkan toko' : 'Nonaktifkan toko') : 'Ubah langganan toko', m[1], Object.entries(b).filter(([k]) => k != 'status').map(([k, v]) => k + '=' + (k == 'exp' ? new Date(+v + 288e5).toISOString().slice(0, 10) : clip(v, 60))).join(' · ')];
  }
  if ((m = p.match(/^\/api\/admin\/inv\/(\d+)$/))) return [b.op == 'lunas' ? 'Setujui pembayaran' : 'Batalkan tagihan', 'J-POS #' + m[1], ''];
  if (p == '/api/admin/sales/cfg') return ['Ubah rekening / harga paket', 'Katalog aplikasi', Object.keys(b).join(', ')];
  if ((m = p.match(/^\/api\/admin\/sales\/(\d+)$/))) return [{ approve: 'Setujui pembayaran', reject: 'Tolak pembayaran', pending: 'Kembalikan ke antrean' }[b.act] || 'Ubah transaksi', 'Paket #' + m[1], clip(b.note, 100)];
  if (p == '/api/admin/jpdf/cfg') return ['Ubah pengaturan JPDF Pro', 'JPDF', `Pro ${b.on ? 'dikunci' : 'gratis'} · unduhan ${rp(b.dl)} · bulanan ${rp(b.month)}`];
  if (p == '/api/admin/jpdf/order') return [{ paid: 'Setujui pembayaran', revoke: 'Cabut akses', cancel: 'Batalkan tagihan', endplan: 'Hentikan paket', resetdev: 'Lepas perangkat', acctreset: 'Lepas perangkat akun' }[b.act] || 'Ubah transaksi', 'JPDF ' + (b.id ? '#' + b.id : clip(b.code, 24)), ''];
  if (p == '/api/admin/jpdf/code') return ['Ubah kode JPDF Pro', clip(b.code || b.name, 40), clip(b.act, 20)];
  if (p.startsWith('/api/admin/serial')) return [M == 'POST' ? 'Buat kode lisensi' : 'Ubah kode lisensi', p.split('/')[4] || '', M == 'POST' ? `${b.tier} · ${b.acts}× · ${rp(b.price)}` : Object.keys(b).join(', ')];
  if (p == '/api/admin/ib/cfg') { const t = setOf(b, ['metaTok', 'metaSecret', 'ttSecret']); return t.length ? ['Ubah koneksi API', 'Inbound', t.join(', ')] : b.regen ? ['Ganti kunci webhook', 'Inbound', clip(b.regen, 10)] : ['Ubah pengaturan', 'Inbound', Object.keys(b).join(', ')]; }
  if (p == '/api/admin/life/cfg') return ['Ubah aturan follow-up', 'Follow-up', Object.entries(b).map(([k, v]) => k + '=' + clip(v, 20)).join(' · ')];
  if (p == '/api/admin/hub') return ['Ubah alamat aplikasi', 'Aplikasi & URL', ''];
  if (p == '/api/admin/announce') return ['Siaran ke semua toko', 'Pengumuman', clip(b.text, 120)];
  if (p == '/api/admin/backup/run') return ['Jalankan backup', 'Sistem', ''];
  return null;
}
