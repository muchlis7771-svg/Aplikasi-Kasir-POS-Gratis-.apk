'use strict';
/* ============ TAMBAHAN DASHBOARD TOKO (v226) ============
   Sidebar yang bisa dilipat · pusat notifikasi · pencarian cepat Ctrl+K · cek margin · kartu stok · umur piutang & tagih WA.
   Semua hanya MEMBACA data yang sudah ada di perangkat; tidak ada kejadian / endpoint baru. */
Object.assign(ICP, {
  search: '<circle class="a" cx="11" cy="11" r="6.5"/><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.500 4.500"/>',
  chev: '<path d="m7 10 5 5 5-5"/>',
  warn: '<path class="a" d="M12 4 3 19.500h18z"/><path d="M12 4 3 19.500h18zM12 10v4.500M12 17h.01"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  sync: '<path d="M19.500 11a7.500 7.500 0 0 0-13.300-3.800M4.500 13a7.500 7.500 0 0 0 13.300 3.800M6 3.500v4h4M18 20.500v-4h-4"/>',
  wait: '<circle class="a" cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  wifi0: '<path d="M4 4l16 16M8.500 15.500a5 5 0 0 1 6 0M5.500 12a9 9 0 0 1 4-2.300M14 9.600A9 9 0 0 1 18.500 12M12 19h.01"/>',
  wa: '<path class="a" d="M4 20l1.200-4A8 8 0 1 1 8.300 19z"/><path d="M4 20l1.200-4A8 8 0 1 1 8.300 19zM9 9.500c.3 2.800 2.700 5.200 5.500 5.500"/>',
  hist: '<path class="a" d="M5 4h14v16H5z"/><path d="M5 4h14v16H5zM8.500 9h4M8.500 12.500h7M8.500 16h7M15.500 7.500v3M14 9h3"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500H14zM17.500 17.500H20V20h-2.500z"/>',
});
const roleLbl = (n, r) => { const t = ROLE[r] || r; return String(t).toLowerCase().includes(String(n || '').toLowerCase()) ? t : n + ' · ' + t; }; // "Owner · Pemilik (Owner)" → "Pemilik (Owner)"

/* ---------- sidebar laptop: grup bisa dilipat, posisi gulir diingat, petunjuk masih ada menu di bawah ---------- */
let SBY = 0;
const sbCol = () => LS.get('jpos:sbc', {}) || {};
function sbH() {
  const col = sbCol(), btn = (k) => `<button class="${V == k ? 'a' : ''}" onclick="go('${k}')" title="${esc(pgName(k))}"><i>${pIco(k)}</i><span>${esc(pgName(k))}</span>${k == 'chat' ? '<em id="nb-chat2"></em>' : ''}</button>`;
  return `<div class="sbn" id="sbn">${sbGroups().map(([g, ks]) => { const shut = g && col[g] && !ks.includes(V); return `<div class="sbx ${shut ? 'c' : ''}">${g ? `<button class="sbg" type="button" aria-expanded="${!shut}" onclick="sbTog(this,'${esc(g)}')">${esc(g)}${ico('chev')}</button>` : ''}${ks.map(btn).join('')}</div>`; }).join('')}</div><div class="sbmore" id="sbmore" hidden><button type="button" onclick="$('#sbn').scrollBy({top:260,behavior:'smooth'})">Menu lainnya ${ico('chev')}</button></div>`;
}
function sbTog(b, g) { const c = sbCol(), x = b.parentNode, shut = !x.classList.contains('c'); c[g] = shut ? 1 : 0; LS.set('jpos:sbc', c); x.classList.toggle('c', shut); b.setAttribute('aria-expanded', !shut); sbHint(); }
function sbHint() { const n = $('#sbn'), m = $('#sbmore'); if (n && m) m.hidden = n.scrollHeight - n.scrollTop - n.clientHeight < 12; }
function sbAfter() {
  const n = $('#sbn'); if (!n || !n.clientHeight) return; n.scrollTop = SBY; n.onscroll = () => { SBY = n.scrollTop; sbHint(); };
  const a = $('.a', n); if (a) { const t = a.offsetTop - n.offsetTop; if (t < n.scrollTop || t + a.offsetHeight > n.scrollTop + n.clientHeight - 46) n.scrollTop = Math.max(0, t - n.clientHeight / 2); }
  sbHint();
}
addEventListener('resize', () => setTimeout(sbHint, 200));

/* ---------- pusat notifikasi: hal yang perlu ditindak (dihitung langsung) + catatan perubahan toko ---------- */
const NCAT = [['', 'Semua'], ['tempo', 'Jatuh tempo'], ['stok', 'Stok'], ['lang', 'Langganan'], ['sis', 'Sistem']];
const nKeyR = () => 'jpos:nread:' + SID + ':' + (U ? U.n.toLowerCase() : ''), nKeyA = () => 'jpos:nal:' + SID + ':' + (U ? U.n.toLowerCase() : '');
let NAC = null, NTAB = '';
function nAlerts() {
  if (NAC && NAC.k == SID + U.n && Date.now() - NAC.t < 8000 && NAC.n == S.sales.length) return NAC.v;
  const L = [], now = Date.now(), boss = MGR(U.r);
  if (can('outlet') && (MGR(U.r) || SLSR.includes(U.r))) {
    const od = arScope(() => S.c.filter((c) => !c.x && (boss || c.sl == U.n || (U.r == 'sales_to' && toMine(c))) && overdue(c.id) > 0).map((c) => [c.n, overdue(c.id)])).sort((a, b) => b[1] - a[1]);
    if (od.length) L.push({ id: 'od', sig: od.length, cat: 'tempo', ic: 'abs', c: '#dc2626', t: od.length + ' outlet lewat jatuh tempo', s: rp(od.reduce((a, x) => a + x[1], 0)) + ' · ' + od.slice(0, 2).map((x) => x[0]).join(', '), go: () => oOpen('od') });
  }
  if (boss && (can('beli') || can('keu'))) {
    const ap = S.ap.filter((a) => apOut(a) > 0), late = ap.filter((a) => a.due < now), soon = ap.filter((a) => a.due >= now && a.due < now + 3 * 864e5), go1 = () => { if (can('beli')) { bTab = 'ut'; go('beli'); } else go('keu'); };
    if (late.length) L.push({ id: 'ap', sig: late.length, cat: 'tempo', ic: 'keu', c: '#dc2626', t: late.length + ' utang supplier lewat tempo', s: rp(late.reduce((a, x) => a + apOut(x), 0)), go: go1 });
    if (soon.length) L.push({ id: 'ap3', sig: soon.length, cat: 'tempo', ic: 'keu', c: '#d97706', t: soon.length + ' utang supplier jatuh tempo ≤ 3 hari', s: rp(soon.reduce((a, x) => a + apOut(x), 0)), go: go1 });
  }
  if (can('prod')) {
    const P = actProds(), out = P.filter((p) => pStock(p) <= 0), low = P.filter((p) => pStock(p) > 0 && pStock(p) <= (p.min ?? 10));
    if (out.length) L.push({ id: 'out', sig: out.length, cat: 'stok', ic: 'prod', c: '#dc2626', t: out.length + ' produk stok habis', s: out.slice(0, 3).map((p) => p.n).join(', '), go: () => { prF = 'out'; go('prod'); } });
    if (low.length) L.push({ id: 'low', sig: low.length, cat: 'stok', ic: 'prod', c: '#d97706', t: low.length + ' produk stok menipis', s: low.slice(0, 3).map((p) => p.n + ' (' + pStock(p) + ')').join(', '), go: () => { prF = 'low'; go('prod'); } });
  }
  const d = daysLeft();
  if (['owner', 'admin'].includes(U.r) && S.plan != 'lifetime' && d != null && d <= 14) L.push({ id: 'exp', sig: d < 0 ? 'x' : d <= 3 ? d : d <= 7 ? 7 : 14, cat: 'lang', ic: 'crown', c: d <= 3 ? '#dc2626' : '#d97706', t: d < 0 ? 'Masa aktif toko sudah habis' : d == 0 ? 'Langganan berakhir hari ini' : 'Langganan berakhir ' + d + ' hari lagi', s: 's/d ' + dstr(S.exp) + ' · ketuk untuk perpanjang', go: () => (U.r == 'owner' && S.srv ? renewOpen() : go('set')) });
  if (boss && can('keu')) { const kb = bal('1101') + bal('1102'); if (kb < 0) L.push({ id: 'kas', sig: 1, cat: 'sis', ic: 'kas', c: '#dc2626', t: 'Saldo kas + bank minus', s: rp(kb) + ' · cek catatan atau isi saldo awal', go: () => { if (can('kas')) kasOpen(); else go('keu'); } }); }
  NAC = { k: SID + U.n, t: Date.now(), n: S.sales.length, v: L }; return L;
}
function nItems() {
  const al = LS.get(nKeyA(), {}) || {}, rd = LS.get(nKeyR(), {}) || {}, seen = LS.get(notifSeenKey(), 0);
  const A = nAlerts().map((x) => ({ ...x, al: 1, nw: String(al[x.id]) !== String(x.sig) }));
  const N = (S.notif || []).map((x) => ({ id: x.no, cat: ['promo', 'harga', 'stok', 'beli', 'produk'].includes(x.kind) ? 'stok' : 'sis', ic: { promo: 'gift', harga: 'tag', stok: 'prod', beli: 'beli', produk: 'prod', kredit: 'keu', mitra: 'dnet', reset: 'sync', nota: 'his' }[x.kind] || 'bell', c: '#2563eb', t: String(x.msg).replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, ''), s: (x.u ? x.u + ' · ' : '') + agoTxt(x.t), nw: x.t > seen && !rd[x.no], go: () => notifGo(x) }));
  return [...A, ...N];
}
const notifUnseen = () => (S && U ? nItems().filter((x) => x.nw).length : 0);
function notifBellH() { const n = S && U ? notifUnseen() : 0; return `<button class="bellbtn" id="notifbell" onclick="notifPanel()" aria-label="Pemberitahuan${n ? ', ' + n + ' belum dibaca' : ''}" title="Pemberitahuan">${ico('bell')}${n ? '<em class="hbdg">' + (n > 9 ? '9+' : n) + '</em>' : ''}</button>`; }
function nRead(x) { if (x.al) { const a = LS.get(nKeyA(), {}) || {}; a[x.id] = x.sig; LS.set(nKeyA(), a); } else { const r = LS.get(nKeyR(), {}) || {}; r[x.id] = 1; const k = Object.keys(r); if (k.length > 150) k.slice(0, k.length - 150).forEach((y) => delete r[y]); LS.set(nKeyR(), r); } notifBellUpd(); }
function notifSeenAll(silent) { const a = {}; nAlerts().forEach((x) => (a[x.id] = x.sig)); LS.set(nKeyA(), a); LS.del(nKeyR()); LS.set(notifSeenKey(), Date.now()); notifBellUpd(); if (!silent) R(); }
function notifPanel() {
  NAC = null; let more = 0; const m = modal('<div class="row" style="margin:0"><h3 style="margin:0">Pemberitahuan</h3><span class="wrap"><button class="gh" id="npall">Tandai semua dibaca</button><button class="gh" id="npx" aria-label="Tutup">✕</button></span></div><div class="nptabs" id="npt" role="group" aria-label="Kategori"></div><div class="npl" id="notiflist"></div>'); m.classList.add('npop');
  const draw = () => {
    const A = nItems(), L = A.filter((x) => !NTAB || x.cat == NTAB), show = L.slice(0, more ? 200 : 12);
    $('#npt', m).innerHTML = NCAT.map(([k, n]) => { const c = A.filter((x) => (!k || x.cat == k) && x.nw).length; return `<button class="${NTAB == k ? 'a' : ''}" aria-pressed="${NTAB == k}" data-nt="${k}">${n}${c ? ` <b>${c}</b>` : ''}</button>`; }).join('');
    $('#notiflist', m).innerHTML = show.map((x, i) => `<button class="nprow ${x.nw ? 'new' : ''}" data-ni="${i}" style="--c:${x.c}"><i>${ico(x.ic)}</i><span><b>${esc(x.t)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</span><u title="Belum dibaca"></u></button>`).join('') + (L.length > show.length ? `<button class="gh" style="width:100%" id="npm">Tampilkan ${L.length - show.length} lagi</button>` : '') || `<div class="empt">${ico('check')}<p>Tidak ada pemberitahuan di kategori ini.</p></div>`;
    $$('[data-nt]', m).forEach((b) => (b.onclick = () => { NTAB = b.dataset.nt; more = 0; draw(); }));
    $$('[data-ni]', m).forEach((b) => (b.onclick = () => { const x = show[+b.dataset.ni]; nRead(x); m.close(); x.go(); }));
    const pm = $('#npm', m); if (pm) pm.onclick = () => { more = 1; draw(); };
  };
  NTAB = ''; draw(); $('#npx', m).onclick = () => m.close(); $('#npall', m).onclick = () => { notifSeenAll(true); draw(); };
}

/* ---------- pencarian cepat (Ctrl+K / ⌘K) ---------- */
function quickSearch() {
  if (!U || !S || MODE == 'buyer' || (HT && MODE == 'ha') || $('.md.qsm')) return;
  const m = modal(`<div class="nofl"><input id="qsi" placeholder="Cari produk, outlet, PO, nota, atau menu" autocomplete="off" aria-label="Cari"></div><div class="qsr" id="qsr" role="listbox"></div>`, 'w'); m.classList.add('qsm');
  let L = [], ix = 0;
  const find = () => {
    const q = $('#qsi', m).value.trim().toLowerCase(), hit = (...a) => a.some((x) => String(x || '').toLowerCase().includes(q)), G = [];
    const pg = pages().filter((k) => !q || hit(pgName(k), PAGES[k][2])).slice(0, q ? 4 : 6).map((k) => ({ ic: pIco(k), c: pCol(k), t: pgName(k), s: PAGES[k][2], go: () => go(k) }));
    if (q && can('prod')) G.push(['Produk', actProds().filter((p) => hit(p.n, p.sku, p.kd, p.b)).slice(0, 6).map((p) => ({ ic: ico('prod'), c: '#d97706', t: p.n, s: 'Stok ' + pStock(p).toLocaleString('id-ID') + ' · ' + rp(p.pr), go: () => { prF = ''; prCat = ''; pSup = ''; pFocus = false; prQ = p.sku && !/\s/.test(p.sku) ? p.sku : p.n; go('prod'); } }))]);
    if (q && can('outlet')) G.push(['Outlet', S.c.filter((c) => !c.x && hit(c.n, c.kd, c.ad, c.ph)).slice(0, 6).map((c) => { const o = outOf(c.id); return { ic: ico('outlet'), c: '#059669', t: c.n, s: (c.ad || 'Alamat belum diisi') + (o ? ' · piutang ' + rp(o) : ''), go: () => { go('outlet'); outletDetail(c.id); } }; })]);
    if (q && can('beli')) G.push(['PO pembelian', (S.po || []).filter((p) => hit(p.no, p.sn)).slice(-5).reverse().map((p) => ({ ic: ico('beli'), c: '#ea580c', t: p.no + ' · ' + (p.sn || '-'), s: POST[p.st][0] + ' · ' + rp(poTot(p)), go: () => { bTab = 'po'; bFil = ''; go('beli'); poDetail(p.id); } }))]);
    if (q && can('his')) { const H = []; for (let i = S.sales.length - 1; i >= 0 && H.length < 6; i--) { const s = S.sales[i]; if ((can('hisAll') || s.u == U.n) && hit(s.no, s.cn)) H.push(s); } G.push(['Riwayat transaksi', H.map((s) => ({ ic: ico('his'), c: '#2563eb', t: s.no + (s.cn ? ' · ' + s.cn : ''), s: tstr(s.t) + ' · ' + rp(s.tot), go: () => receipt(s) }))]); }
    G.push([q ? 'Menu' : 'Buka menu', pg]); const F = G.filter((g) => g[1].length); L = F.flatMap((g) => g[1]); ix = Math.min(ix, Math.max(0, L.length - 1)); let n = 0;
    $('#qsr', m).innerHTML = F.map(([h, a]) => `<h4>${h}</h4>${a.map((x) => `<button role="option" data-qi="${n++}" style="--c:${x.c}"><i>${x.ic}</i><span><b>${esc(x.t)}</b><small>${esc(x.s || '')}</small></span></button>`).join('')}`).join('') || `<div class="empt">${ico('search')}<p>Tidak ada yang cocok dengan “${esc(q)}”. Coba nama lain, SKU, atau nomor nota.</p></div>`;
    $$('[data-qi]', m).forEach((b) => (b.onclick = () => pick(+b.dataset.qi))); mark();
  };
  const mark = () => $$('[data-qi]', m).forEach((b) => { const on = +b.dataset.qi == ix; b.classList.toggle('a', on); b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ block: 'nearest' }); });
  const pick = (i) => { const x = L[i]; if (!x) return; m.close(); x.go(); };
  $('#qsi', m).oninput = () => { ix = 0; find(); };
  $('#qsi', m).onkeydown = (e) => { if (e.key == 'ArrowDown') { ix = Math.min(L.length - 1, ix + 1); mark(); e.preventDefault(); } else if (e.key == 'ArrowUp') { ix = Math.max(0, ix - 1); mark(); e.preventDefault(); } else if (e.key == 'Enter') pick(ix); else if (e.key == 'Escape') m.close(); };
  find(); $('#qsi', m).focus();
}
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() == 'k' && U && S && !(HT && MODE == 'ha')) { e.preventDefault(); quickSearch(); } });

/* ---------- cek margin: harga jual, grosir bertingkat, dan promo aktif dibanding HPP ---------- */
const MGNMIN = 10, mgnPct = (pr, co) => (pr > 0 ? ((pr - co) / pr) * 100 : 0), mgnTx = (v) => (Math.round(v * 10) / 10).toLocaleString('id-ID') + '%';
// → daftar { lv: 'b' rugi | 'w' tipis, t: keterangan }
function mgnChk(pr, co, tiers, pid) {
  if (!(pr > 0) || !(co > 0)) return []; const O = [], add = (nm, p) => { const v = mgnPct(p, co); if (p < co) O.push({ lv: 'b', t: nm + ' ' + rp(Math.round(p)) + ' di bawah HPP — rugi ' + rp(Math.round(co - p)) + '/unit' }); else if (v < MGNMIN) O.push({ lv: 'w', t: nm + ' ' + rp(Math.round(p)) + ' marginnya hanya ' + mgnTx(v) }); };
  add('Harga jual', pr); const T = (tiers || []).filter((t) => t.min > 1 && cfac(t.d) < 1).map((t) => ({ t, p: pr * cfac(t.d) })).sort((a, b) => a.p - b.p)[0]; if (T) add('Grosir ≥' + T.t.min, T.p);
  if (pid) for (const b of promoOf(pid)) {
    let g = 0, c = 0; for (const i of b.items || []) { const x = prod(i.id); if (x) { g += x.pr * i.q; c += x.co * i.q; } } for (const i of b.bonus || []) { const x = prod(i.id); if (x) c += x.co * i.q; }
    const n = g - (b.mode == 'pct' ? g * (Math.min(100, +b.val || 0) / 100) : +b.val || 0), v = mgnPct(n, c); if (g > 0 && c > 0 && v < MGNMIN) O.push(n < c ? { lv: 'b', t: 'Promo ' + b.n + ' membuat paket rugi ' + rp(Math.round(c - n)) } : { lv: 'w', t: 'Promo ' + b.n + ' menyisakan margin ' + mgnTx(v) });
  }
  return O;
}
const mgnH = (L) => L.map((x) => `<div class="mwarn ${x.lv == 'b' ? 'b' : ''}">${ico('warn')}<span>${esc(x.t)}</span></div>`).join('');
// peringatan di keranjang: harga bersih per unit setelah semua diskon. Kasir / sales tidak diberi angka HPP.
function cartMgn(l, r) {
  if (l.free || !(l.q > 0)) return ''; const p = prod(l.id), co = p ? +p.co || 0 : 0; if (!co) return '';
  const n0 = r.lines.reduce((a, x) => a + x.p * x.q - x.dd, 0), u = ((l.p * l.q - l.dd) * (n0 ? 1 - r.cdA / n0 : 1)) / l.q, v = mgnPct(u, co), bs = MGR(U.r);
  return u < co ? `<div class="mwarn b" style="margin-top:6px">${ico('warn')}<span>Harga setelah diskon di bawah modal${bs ? ' — rugi ' + rp(Math.round(co - u)) + '/unit' : '. Tanyakan ke pemilik dulu'}</span></div>` : v < MGNMIN ? `<div class="mwarn" style="margin-top:6px">${ico('warn')}<span>Margin tipis setelah diskon${bs ? ' (' + mgnTx(v) + ')' : ''}</span></div>` : '';
}

/* ---------- kartu stok cepat: disusun dari nota, retur, restok, PO & opname yang sudah ada di perangkat ---------- */
function skMoves(p) {
  const M = [];
  for (const s of S.sales) for (const l of s.L || []) if (l.id == p.id && l.q) M.push({ t: s.t, q: -l.q, a: 'Terjual' + (l.free ? ' (bonus)' : ''), b: s.no + (s.cn ? ' · ' + s.cn : '') + ' · ' + s.u });
  for (const r of S.rtr || []) for (const l of r.L || []) if (l.id == p.id) M.push({ t: r.t, q: r.bad ? 0 : l.q, a: r.bad ? 'Retur ' + l.q + ' ke bad stock' : 'Retur dari pelanggan', b: r.sale + ' · ' + r.u });
  for (const o of S.opn || []) if (o.id == p.id) M.push({ t: o.t, q: o.delta, a: o.delta < 0 ? 'Stok keluar / opname' : 'Opname', b: (o.why ? o.why + ' · ' : '') + o.u });
  const pre = 'Restok ' + p.n + ' ×'; for (const j of S.j) if (j.k == 'stk' && String(j.d).startsWith(pre)) { const q = parseFloat(String(j.d).slice(pre.length)) || 0; if (q) M.push({ t: j.t, q, a: 'Restok', b: String(j.d).slice(pre.length).split(' · ').slice(1).join(' · ') || j.u || '' }); }
  for (const o of S.po || []) { const l = (o.L || []).find((x) => x.p == p.id), rc = o.rc || []; let dt = 0; for (const r of rc) { const g = (r.L || []).filter((x) => x.p == p.id).reduce((a, x) => a + x.q, 0); if (g) { dt += g; M.push({ t: r.t, q: g, a: 'Barang diterima', b: o.no + (o.sn ? ' · ' + o.sn : '') + ' · ' + r.u }); } }
    if (l && l.rq > dt && rc.length) M.push({ t: rc[rc.length - 1].t, q: l.rq - dt, a: 'Barang diterima', b: o.no + (o.sn ? ' · ' + o.sn : '') }); }
  for (const r of S.rtb || []) for (const l of r.L) if (l.id == p.id) M.push({ t: r.t, q: l.bad ? 0 : -l.q, a: 'Retur ke supplier' + (l.bad ? ' ' + l.q + ' (dari bad stock)' : ''), b: r.sn + ' · ' + r.u });
  return M.sort((a, b) => b.t - a.t);
}
function stokCard(id) {
  const p = prod(id); if (!p) return; const M = skMoves(p), rcp = Array.isArray(p.rcp) && p.rcp.length, f = Date.now() - 30 * 864e5, in30 = M.filter((x) => x.t >= f && x.q > 0).reduce((a, x) => a + x.q, 0), o30 = -M.filter((x) => x.t >= f && x.q < 0).reduce((a, x) => a + x.q, 0), nf = (v) => v.toLocaleString('id-ID'); let lim = 30;
  const m = modal(`<div class="row" style="margin:0"><h3 style="margin:0">Kartu stok</h3><button class="gh" id="skx" aria-label="Tutup">✕</button></div><b>${esc(p.n)}</b><div class="pnums"><span><small>Stok sekarang</small><b>${nf(pStock(p))}${p.u ? ' ' + esc(p.u) : ''}</b></span><span><small>Masuk 30 hari</small><b class="gr">+${nf(in30)}</b></span><span><small>Keluar 30 hari</small><b class="rd">−${nf(o30)}</b></span><span><small>Stok minimum</small><b>${nf(p.min ?? 10)}</b></span></div>${rcp ? '<small class="mu">Produk ini memakai resep, jadi stoknya mengikuti bahan baku. Riwayat di bawah hanya penjualannya.</small>' : ''}<div class="skt" id="skl"></div>`, 'w');
  const draw = () => { let s = p.st; const R1 = M.map((x) => { const r = { ...x, sal: s }; s -= x.q; return r; }); $('#skl', m).innerHTML = R1.slice(0, lim).map((x) => `<div><span><b>${esc(x.a)}</b><small>${tstr(x.t)} · ${esc(x.b)}</small></span><b class="n ${x.q > 0 ? 'gr' : x.q < 0 ? 'rd' : 'mu'}">${x.q > 0 ? '+' : x.q < 0 ? '−' : ''}${nf(Math.abs(x.q))}</b><b class="n">${rcp ? '' : nf(x.sal)}</b></div>`).join('') + (M.length > lim ? `<button class="gh" id="skm" style="margin-top:8px">Tampilkan ${Math.min(30, M.length - lim)} lagi</button>` : !rcp ? `<div><span><b>Stok awal</b><small>sebelum pergerakan pertama yang tercatat di perangkat ini</small></span><b></b><b class="n">${nf(s)}</b></div>` : ''); const b = $('#skm', m); if (b) b.onclick = () => { lim += 30; draw(); }; };
  draw(); $('#skx', m).onclick = () => m.close();
}

/* ---------- umur piutang & tagih WhatsApp ---------- */
const AGE = [['a', '0–7 hari', 0, 7, '#059669'], ['b', '8–14 hari', 8, 14, '#d97706'], ['c', '15–30 hari', 15, 30, '#ea580c'], ['d', '> 30 hari', 31, 1e9, '#dc2626']];
const ageOf = (s) => Math.max(0, Math.floor((Date.now() - s.t) / 864e5)), ageIx = (d) => AGE.findIndex((a) => d >= a[2] && d <= a[3]);
function aging(cid) { const A = AGE.map(() => ({ v: 0, n: 0, c: new Set() })); for (const s of S.sales) { if (!s.cu || (cid && s.cu != cid)) continue; const o = sOut(s); if (o > 0) { const x = A[ageIx(ageOf(s))]; x.v += o; x.n++; x.c.add(s.cu); } } return A; }
const ageH = (A, sel, on) => `<div class="age4" role="group" aria-label="Umur piutang">${AGE.map((a, i) => `<button type="button" class="${sel == a[0] ? 'a' : ''}" style="--c:${a[4]}" ${on ? `aria-pressed="${sel == a[0]}" onclick="${on(a[0])}"` : 'disabled'}><small>${a[1]}</small><b>${rp(A[i].v)}</b><small>${A[i].n} nota${cidTxt(A[i])}</small></button>`).join('')}</div>`;
const cidTxt = (x) => (x.c.size > 1 ? ' · ' + x.c.size + ' outlet' : '');
function tagihMsg(c) {
  const inv = S.sales.filter((s) => s.cu == c.id && sOut(s) > 0).sort((a, b) => a.t - b.t), tot = inv.reduce((a, s) => a + sOut(s), 0), B = payB();
  return `Yth. *${c.n}*,\n\nBerikut rincian tagihan dari *${S.name || ''}* per ${dstr(Date.now())}:\n` + inv.slice(0, 25).map((s, i) => `${i + 1}. ${s.no} (${dstr(s.t)}) — sisa ${rp(sOut(s))}${s.due ? ', ' + (s.due < Date.now() ? 'jatuh tempo ' + dstr(s.due) + ' (lewat ' + Math.max(1, Math.ceil((Date.now() - s.due) / 864e5)) + ' hari)' : 'jatuh tempo ' + dstr(s.due)) : ''}`).join('\n') + (inv.length > 25 ? `\n…dan ${inv.length - 25} nota lain` : '') + `\n\n*Total: ${rp(tot)}*\n` + (B.length ? '\nPembayaran lewat transfer:\n' + B.map((b) => '• ' + bankLine(b)).join('\n') + '\n' : '') + (payQ() ? `\nBisa juga lewat QRIS a.n. ${S.set.qn || S.name}. Gambarnya kami kirim setelah pesan ini.\n` : '') + '\nMohon kabari kami bila sudah dibayar. Terima kasih 🙏';
}
function tagihWA(id) {
  const c = cust(id); if (!c) return; if (!(outOf(id) > 0)) return toast('Outlet ini tidak punya piutang');
  const m = modal(`<div class="row" style="margin:0"><h3 style="margin:0">Tagih lewat WhatsApp</h3><button class="gh" id="twx" aria-label="Tutup">✕</button></div><small class="mu">${esc(c.n)} · ${c.ph ? esc(c.ph) : 'nomor WhatsApp belum diisi'} · piutang ${rp(outOf(id))}</small>${ageH(aging(id))}<label style="display:block;margin-top:10px"><small class="mu">Isi pesan (boleh diubah sebelum dikirim)</small><textarea id="twt" rows="11">${esc(tagihMsg(c))}</textarea></label>${payB().length || payQ() ? '' : `<div class="mwarn">${ico('warn')}<span>Rekening & QRIS toko belum diisi, jadi pesan ini tanpa cara bayar. ${U.r == 'owner' ? 'Isi di Pengaturan → QRIS & rekening toko.' : 'Minta pemilik mengisinya di Pengaturan.'}</span></div>`}<div class="wrap" style="margin-top:10px"><button class="pr" id="twg" style="flex:1;width:auto">${c.ph ? 'Buka WhatsApp' : 'Bagikan pesan'}</button>${payQ() ? '<button class="gh" id="twq">Simpan gambar QRIS</button>' : ''}<button class="gh" id="twc">Salin</button></div>`, 'w');
  const tx = () => $('#twt', m).value; $('#twx', m).onclick = () => m.close(); $('#twc', m).onclick = () => { try { navigator.clipboard.writeText(tx()).then(() => toast('Pesan disalin')); } catch (e) { toast('Tidak bisa menyalin otomatis. Tahan teksnya lalu pilih Salin'); } };
  $('#twg', m).onclick = () => { if (c.ph) window.open(waLink(c.ph, tx()), '_blank'); else shareText('Tagihan ' + c.n, tx()); m.close(); };
  const q = $('#twq', m); if (q) q.onclick = async () => { try { saveFile('QRIS-' + FNAME(S.name) + '.png', await (await fetch(payQ())).blob()); } catch (e) { toast('Gambar QRIS tidak bisa disimpan'); } };
}
