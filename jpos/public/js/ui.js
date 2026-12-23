'use strict';
/* ============ KOMPONEN TAMPILAN BERSAMA ============
   eIco: emoji → ikon duotone seragam · skeleton saat pindah halaman · sheet aksi "Lainnya" · daftar antrean offline */
Object.assign(ICP, {
  bell: '<path class="a" d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4"/>',
  trash: '<path class="a" d="M6 7.5h12l-.9 12.5H6.9z"/><path d="M4.5 7.5h15M6 7.5l.9 12.5h10.2L18 7.5M9.5 7.5V4.5h5v3M10 11v5.5M14 11v5.5"/>',
  tag: '<path class="a" d="M4 4h8l8 8-8 8-8-8z"/><path d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8.2" cy="8.2" r="1.2"/>',
  gift: '<path class="a" d="M4.5 11h15v9.5h-15z"/><path d="M3.5 7.5h17V11h-17zM4.5 11v9.5h15V11M12 7.5v13M12 7.5C9 7.5 7 6.2 7.5 4.500S11 3.5 12 7.500c1-4 4-4.7 4.5-3S15 7.5 12 7.500z"/>',
  xls: '<path class="a" d="M5 3.5h9l5 5v12H5z"/><path d="M5 3.500h9l5 5v12H5zM14 3.500v5h5M9 12.500l5 5M14 12.500l-5 5"/>',
  count: '<path class="a" d="M6 5h12v16H6z"/><path d="M9 5H6v16h12V5h-3M9 3.500h6v3H9zM9 13l2 2 4-4"/>',
  more: '<circle cx="12" cy="5.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="18.5" r="1.3"/>',
  filter: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle class="a" cx="16" cy="7" r="2.2"/><circle cx="16" cy="7" r="2.2"/><circle class="a" cx="8" cy="17" r="2.2"/><circle cx="8" cy="17" r="2.2"/>',
  nav: '<path class="a" d="M20 4 4 11l7 2 2 7z"/><path d="M20 4 4 11l7 2 2 7z"/>',
  redo: '<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.500M19.5 3.500v4h-4"/>',
  info: '<circle class="a" cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
});
const EICO = { '💵': 'kas', '📈': 'ana', '🧾': 'his', '📦': 'prod', '🪑': 'meja', '🧂': 'bag', '⏰': 'abs', '🚚': 'kirim', '📥': 'beli', '🛎️': 'onl', '🏦': 'keu', '🛡️': 'aud', '🗑️': 'trash', '⏳': 'shiftSet' };
const eIco = (e) => (EICO[e] ? ico(EICO[e]) : e);

/* ---------- skeleton: kerangka halaman tampil seketika saat pindah menu, isi menyusul ---------- */
const SKELPG = new Set(['set', 'outlet', 'prod', 'ana', 'lap', 'keu', 'his', 'beli', 'kirim', 'tgt', 'gaji', 'usr', 'kas', 'perm', 'aud', 'jur']);
const skelH = (v) => {
  const b = (w, h) => `<i class="sk" style="width:${w};height:${h}px"></i>`, card = `<div class="cd">${b('55%', 15)}${b('85%', 11)}${b('38%', 11)}</div>`;
  const top = ['outlet', 'prod', 'keu', 'lap'].includes(v) ? `<div class="skr">${`<div class="cd">${b('60%', 10)}${b('80%', 18)}</div>`.repeat(3)}</div>` : '';
  return `<div class="skel" role="status" aria-label="Memuat">${top}${card.repeat(5)}</div>`;
};
let SKELT = 0;
function skelGo(v) { // true = kerangka sudah tampil dan halaman digambar menyusul
  const mn = $('#app main'); if (!U || !S || !mn || !SKELPG.has(v) || !can(v) || !VW[v]) return false;
  if (typeof mapsDrop == 'function') mapsDrop();
  mn.innerHTML = `<div class="pt"><span style="--c:${pCol(v)}">${pIco(v)}</span><h2>${esc(pgName(v))}</h2></div>${skelH(v)}`;
  const tk = ++SKELT, run = () => { if (tk == SKELT && V == v && $('.skel')) R(); };
  requestAnimationFrame(() => setTimeout(run, 16)); setTimeout(run, 150); // cadangan bila rAF ditunda (layar di latar belakang)
  return true;
}

/* ---------- sheet daftar aksi (⋮ Lainnya) ---------- */
// items: [ikon, judul, keterangan, onclick, jumlah] — atau HTML siap pakai
function actSheet(title, items) {
  const m = modal(`<div class="row" style="margin:0"><h3 style="margin:0">${title}</h3><button class="gh" id="asx" aria-label="Tutup">✕</button></div><div class="aslist">${items.filter(Boolean).map((x) => typeof x == 'string' ? x : `<button class="asit" data-as onclick="${x[3]}"><i>${ico(x[0])}</i><span><b>${x[1]}</b>${x[2] ? `<small>${x[2]}</small>` : ''}</span>${x[4] ? `<em class="hbdg">${x[4]}</em>` : ''}</button>`).join('')}</div>`);
  m.classList.add('assheet'); $('#asx', m).onclick = () => m.close();
  m.addEventListener('click', (e) => { if (e.target.closest('[data-as]')) m.remove(); }, true); // tutup dulu, lalu jalankan aksinya
  return m;
}

/* ---------- antrean data yang belum terkirim ---------- */
const EVN = { sale: 'Transaksi penjualan', saleEdit: 'Perubahan nota', saleDelete: 'Penghapusan nota', pay: 'Pembayaran piutang', retur: 'Retur', stk: 'Restok', opn: 'Opname stok', pu: 'Data produk', cu: 'Data outlet', in: 'Absen masuk', out: 'Absen pulang', visit: 'Check-in outlet', vout: 'Check-out outlet', kas: 'Buku kas', exp: 'Biaya', po: 'PO pembelian', rcv: 'Penerimaan barang', dlv: 'Pengantaran', shf: 'Buka / tutup kasir', set: 'Pengaturan', loc: 'Lokasi' };
function syTap() {
  const q = (S && S.eq) || [];
  if (!S.srv || !q.length) return sync().then(R);
  const n = {}; q.forEach((e) => { const k = EVN[e.k] || 'Data lainnya'; n[k] = (n[k] || 0) + 1; });
  const m = modal(`<h3>${q.length} data belum terkirim</h3><small class="mu">Semuanya tersimpan aman di HP ini sejak ${tstr(Math.min(...q.map((e) => e.t)))} dan dikirim otomatis begitu ada sinyal. Jangan hapus aplikasi sebelum terkirim.</small>${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => row(k, v)).join('')}<button class="pr" id="syk">Kirim sekarang</button><button class="gh" id="syx">Tutup</button>`);
  $('#syx', m).onclick = () => m.close();
  $('#syk', m).onclick = () => busy($('#syk', m), async () => { await sync(); m.close(); const s = S.eq.length; toast(s ? s + ' data masih menunggu sinyal' : '✓ Semua data sudah terkirim'); R(); });
}
