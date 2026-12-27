// Payment gateway (QRIS / Midtrans / Tripay / Duitku) — kerangka siap sambung, MATI sampai kunci server diisi di Pengaturan.
// Alur: gateway memanggil POST /api/pay/gateway/<provider> → tanda tangan diperiksa → nomor invoice & nominal harus cocok persis
// → bila gw_auto=1 pembayaran disetujui otomatis; selain itu hanya dicatat (pay_events) dan admin tetap memverifikasi.
import { invPay } from './hq.js';
import { jpPay } from './jpdf.js';
import { genCode } from './sales.js';
const PROV = { midtrans: 'gw_midtrans', tripay: 'gw_tripay', duitku: 'gw_duitku' }, clip = (s, n) => String(s == null ? '' : s).slice(0, n), E = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const dig = async (alg, s) => hex(await crypto.subtle.digest(alg, E.encode(s)));
const hmac = async (key, s) => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', E.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), E.encode(s)));
const same = (a, b) => { a = String(a || '').toLowerCase(); b = String(b || '').toLowerCase(); if (!a || a.length != b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
export const gwCfg = (C) => ({ on: Object.keys(PROV).filter((k) => C[PROV[k]]), auto: C.gw_auto == '1' });
// → {inv, amount, paid, ref} atau null bila tanda tangan salah
async function parse(prov, key, raw, req) {
  let d = {}; try { d = JSON.parse(raw); } catch (e) { d = Object.fromEntries(new URLSearchParams(raw)); }
  if (prov == 'midtrans') { if (!same(d.signature_key, await dig('SHA-512', `${d.order_id}${d.status_code}${d.gross_amount}${key}`))) return null; return { inv: d.order_id, amount: Math.round(+d.gross_amount), paid: d.transaction_status == 'settlement' || (d.transaction_status == 'capture' && d.fraud_status == 'accept'), ref: d.transaction_id, st: d.transaction_status, how: d.payment_type }; }
  if (prov == 'tripay') { if (!same(req.headers.get('X-Callback-Signature'), await hmac(key, raw))) return null; return { inv: d.merchant_ref, amount: Math.round(+d.total_amount - (+d.fee_customer || 0)), paid: d.status == 'PAID', ref: d.reference, st: d.status, how: d.payment_method }; }
  if (!same(d.signature, await dig('MD5', `${d.merchantCode}${d.amount}${d.merchantOrderId}${key}`))) return null; return { inv: d.merchantOrderId, amount: Math.round(+d.amount), paid: d.resultCode == '00', ref: d.reference, st: d.resultCode, how: d.paymentCode };
}
export async function gwHook(env, req, prov, J, C) {
  const key = PROV[prov] && C[PROV[prov]]; if (!PROV[prov]) return J({ e: 'Provider tidak dikenal' }, 404); if (!key) return J({ e: 'Gateway belum diaktifkan' }, 503);
  const raw = clip(await req.text(), 20000), r = await parse(prov, key, raw, req).catch(() => null); if (!r) return J({ e: 'Tanda tangan tidak valid' }, 401);
  const m = String(r.inv || '').match(/^HT-\d{4}-(INV|JP|UO)(\d+)$/), tb = m && { INV: 'inv', JP: 'jp_code', UO: 'unified_orders' }[m[1]], row = m && await env.DB.prepare(`SELECT * FROM ${tb} WHERE id=?`).bind(+m[2]).first();
  let ok = 0, det = !m ? 'format invoice tidak dikenal' : !row ? 'invoice tidak ditemukan' : row.amount != r.amount ? 'nominal tidak cocok' : !r.paid ? 'belum lunas' : C.gw_auto != '1' ? 'cocok, menunggu admin' : '';
  if (!det) { // idempoten: hanya baris yang masih menunggu yang diproses
    const now = Date.now(), ref = prov + ':' + clip(r.ref, 60);
    if (m[1] == 'INV') ok = (await invPay(env, row.id, prov, ref)) ? 1 : 0; else if (m[1] == 'JP') ok = (await jpPay(env, row.id, prov, ref)) ? 1 : 0;
    else ok = (await env.DB.prepare("UPDATE unified_orders SET status='approved',approved_at=?,access_code=COALESCE(access_code,?) WHERE id=? AND status='pending'").bind(now, genCode(row.app_code), row.id).run()).meta.changes ? 1 : 0;
    if (ok) await env.DB.prepare(`UPDATE ${tb} SET payment_method=?,verified_by=?,verified_at=?,invoice_number=COALESCE(invoice_number,?) WHERE id=?`).bind(clip(prov + ' ' + (r.how || ''), 30), 'gateway:' + prov, now, r.inv, row.id).run();
    det = ok ? 'disetujui otomatis' : 'sudah diproses sebelumnya';
  }
  await env.DB.prepare('INSERT INTO pay_events(t,prov,ref,invoice,amount,status,ok,det) VALUES(?,?,?,?,?,?,?,?)').bind(Date.now(), prov, clip(r.ref, 80), clip(r.inv, 40), r.amount || 0, clip(r.st, 30), ok, det).run();
  return J({ success: true });
}
