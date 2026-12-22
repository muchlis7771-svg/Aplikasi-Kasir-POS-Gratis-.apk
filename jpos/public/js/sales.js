/* ---------- Head Admin: Penjualan / Pembayaran Paket terpusat (unified_orders) ---------- */
let SL = null;
async function slLoad() { try { SL = await haApi('/api/admin/sales'); } catch (e) { SL = { err: e.message }; } if (MODE == 'ha' && HA.tab == 'sales') R(); }
// ringkasan ringan untuk kartu di tab Ringkasan (per aplikasi: berbayar aktif + omzet bulan ini)
let SLSUM = null;
async function slSummaryLoad() { try { SLSUM = await haApi('/api/admin/sales/summary'); } catch (e) { SLSUM = { perApp: {}, n: 0 }; } if (MODE == 'ha' && HA.tab == 'hub' && !$('.md')) R(); }
const slNm = (a) => (SL && SL.names && SL.names[a]) || (SLSUM && SLSUM.names && SLSUM.names[a]) || a;

function slView() {
  if (!SL) { slLoad(); return '<div class="cd mu">Memuat pesanan paket…</div>'; }
  if (SL.err) return `<div class="cd rd">${esc(SL.err)}</div>`;
  const pend = SL.pending || [], hist = SL.history || [], per = SL.perApp || {};
  const paid = Object.values(per).reduce((a, x) => a + (x.paid || 0), 0), omz = Object.values(per).reduce((a, x) => a + (x.omzet30 || 0), 0);
  const perArr = Object.entries(per).map(([a, x]) => ({ l: slNm(a), v: x.omzet30 || 0 })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  return kpi([
    ['⏳ Menunggu konfirmasi', pend.length, pend.length ? 'ketuk: proses di bawah' : 'tidak ada antrean'],
    ['✅ Berlangganan aktif', paid, 'semua aplikasi'],
    ['💰 Omzet 30 hari', rp(omz), 'dari paket disetujui'],
  ])
    + `<div class="cd"><h3>⏳ Menunggu konfirmasi (${pend.length})</h3>`
    + (pend.length ? pend.map(slCard).join('') : '<p class="mu" style="margin-top:6px">Belum ada pesanan paket baru. Pesanan dari website akan muncul di sini.</p>')
    + `</div>`
    + (perArr.length ? `<div class="cd"><h3>📊 Pendapatan per aplikasi · 30 hari</h3>${bars(perArr, rp)}</div>` : '')
    + `<div class="cd"><h3>🧾 Riwayat (${hist.length})</h3>${hist.length ? hist.map(slHistRow).join('') : '<p class="mu" style="margin-top:6px">Belum ada.</p>'}</div>`
    + slCfgCard();
}

// satu kartu pesanan di antrean
function slCard(o) {
  const amt = o.amount > 0 ? rp(o.amount) : 'nominal via WA';
  const wa = o.user_wa || '';
  const msgPending = `Halo ${o.user_name}, kami terima pesanan paket *${slNm(o.app_code)} — ${o.package_name}*${o.amount > 0 ? ' (' + rp(o.amount) + ')' : ''}. Mohon kirim bukti transfer ya, nanti kami aktifkan. Terima kasih 🙏`;
  return `<div class="slc"><div class="row" style="margin:0"><span><b>${esc(o.user_name)}</b> <span class="chip o">${esc(slNm(o.app_code))}</span></span><small class="mu">${dstr(o.created_at)} ${hm(o.created_at)}</small></div>
<small style="display:block;margin-top:2px">📦 ${esc(o.package_name)} · <b>${esc(amt)}</b> · ${o.duration_days || 30} hari</small>
<small class="mu" style="display:block">📱 ${esc(wa || '-')}</small>
<div class="wrap" style="margin-top:8px"><button class="gh pri" onclick="slAct(${o.id},'approve',this)">✅ Setujui & aktifkan</button>${wa ? `<a class="gh" target="_blank" rel="noopener" href="${esc(waLink(wa, msgPending))}">💬 Chat WA</a>` : ''}<button class="gh d" onclick="slReject(${o.id})">✖ Tolak</button></div></div>`;
}
// baris riwayat
function slHistRow(o) {
  const ok = o.status == 'approved';
  const msgActive = `Halo ${o.user_name} 🎉 Paket *${slNm(o.app_code)} — ${o.package_name}* sudah AKTIF.\nKode akses Anda: *${o.access_code || '-'}*\nMasa aktif ${o.duration_days || 30} hari. Terima kasih sudah berlangganan 🙏`;
  return `<div class="slh"><div class="row" style="margin:0"><span><b>${esc(o.user_name)}</b> <span class="chip ${ok ? 'g' : 'r'}">${ok ? 'Aktif' : 'Ditolak'}</span> <small class="mu">${esc(slNm(o.app_code))}</small></span><small class="mu">${dstr(o.approved_at || o.created_at)}</small></div>
<small class="mu" style="display:block">📦 ${esc(o.package_name)}${o.amount > 0 ? ' · ' + rp(o.amount) : ''}${ok && o.access_code ? ' · kode <b>' + esc(o.access_code) + '</b>' : ''}</small>
${ok && o.user_wa ? `<div class="wrap" style="margin-top:6px"><a class="gh pri" target="_blank" rel="noopener" href="${esc(waLink(o.user_wa, msgActive))}">📤 Kirim info aktif ke WA</a><button class="gh" onclick="slAct(${o.id},'pending',this)">↩ Kembalikan ke antrean</button></div>` : ''}</div>`;
}

async function slAct(id, act, btn) {
  const fn = async () => {
    try {
      const r = await haApi('/api/admin/sales/' + id, { method: 'POST', body: JSON.stringify({ act }) });
      await slLoad();
      if (act == 'approve') { toast('Disetujui. Kode akses: ' + (r.code || '') + ' — kirim ke WA pelanggan lewat tombol "Kirim info aktif".', 7000); }
      else R();
    } catch (e) { toast(e.message); }
  };
  if (btn) busy(btn, fn); else fn();
}
function slReject(id) {
  const note = prompt('Alasan tolak (opsional):', '');
  if (note === null) return;
  haApi('/api/admin/sales/' + id, { method: 'POST', body: JSON.stringify({ act: 'reject', note }) }).then(() => { toast('Ditolak'); slLoad(); }).catch((e) => toast(e.message));
}

// pengaturan pembayaran + katalog harga (kontrol terpusat)
function slCfgCard() {
  const cat = SL.cat || {};
  const catRows = Object.entries(cat).map(([a, v]) => `<div class="slcat"><b>${esc(v.n || slNm(a))}</b>${(v.pkgs || []).map((r, i) => `<div class="row" style="margin:2px 0"><small>${esc(r[1])}</small><span class="wrap"><input type="number" min="0" step="1000" data-ca="${esc(a)}" data-ci="${i}" data-cf="price" value="${+r[2] || 0}" style="width:96px" title="Harga (Rp)"><input type="number" min="0" step="1" data-ca="${esc(a)}" data-ci="${i}" data-cf="days" value="${+r[3] || 0}" style="width:62px" title="Durasi (hari)"></span></div>`).join('')}</div>`).join('');
  return `<details class="hamore"><summary>⚙️ Pengaturan pembayaran & harga paket</summary>
<div class="cd"><h3>💳 Info pembayaran (tampil di website saat pesan)</h3>
<label><small class="mu">No. WhatsApp konfirmasi</small><input id="slwa" inputmode="tel" value="${esc(SL.wa || '')}" placeholder="62812xxxx"></label>
<label><small class="mu">Instruksi transfer bank</small><textarea id="slbank" rows="3" placeholder="Contoh: BCA 1234567890 a.n. Muchlis">${esc(SL.bank || '')}</textarea></label>
<label><small class="mu">Info QRIS (opsional — teks/link gambar QRIS)</small><input id="slqris" value="${esc(SL.qris || '')}" placeholder="https://… atau keterangan QRIS"></label>
<h3 style="margin-top:12px">💲 Harga & durasi paket</h3><small class="mu">Ubah angka lalu Simpan. Harga 0 = "nominal dikonfirmasi admin via WhatsApp".</small>${catRows}
<button class="pr" style="margin-top:10px" onclick="slSaveCfg(this)">Simpan pengaturan</button></div></details>`;
}
async function slSaveCfg(btn) {
  busy(btn, async () => {
    const cat = JSON.parse(JSON.stringify(SL.cat || {}));
    $$('[data-ca]').forEach((el) => { const a = el.dataset.ca, i = +el.dataset.ci, f = el.dataset.cf; if (cat[a] && cat[a].pkgs[i]) cat[a].pkgs[i][f == 'price' ? 2 : 3] = Math.max(0, Math.round(+el.value || 0)); });
    try { await haApi('/api/admin/sales/cfg', { method: 'POST', body: JSON.stringify({ wa: $('#slwa').value, bank: $('#slbank').value, qris: $('#slqris').value, cat }) }); toast('Tersimpan'); SL = null; R(); } catch (e) { toast(e.message); }
  });
}
