'use strict';
/* ============ DASHBOARD per peran ============ */
const todayR = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return [d.getTime(), d.getTime() + 864e5 - 1]; };
const monthR = () => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return [d.getTime(), Date.now() + 864e5]; };
const dayAgg = (n, filt) => days(n).map((d) => ({ l: d.l, v: S.sales.filter((s) => dkey(s.t) == d.k && (!filt || filt(s))).reduce((a, s) => a + netSale(s), 0) }));
const arTotal = () => S.sales.reduce((a, s) => a + sOut(s), 0);
const apTotal = () => S.ap.reduce((a, x) => a + apOut(x), 0);
const quick = (L) => `<div class="qk">${L.map((q) => `<button onclick="go('${q[0]}')"><b>${q[1]}</b><span>${q[2]}</span></button>`).join('')}</div>`;

/* ---------- TEMA aplikasi & MODEL beranda: diatur pemilik untuk semua karyawan, bisa diizinkan diganti sendiri ---------- */
const THEMES = [['terang', '☀️', 'Terang', 'Putih bersih, aksen biru', ['#2456d6', '#e6eaf2', '#ffffff']], ['gelap', '🌙', 'Gelap', 'Nyaman di malam hari, hemat baterai', ['#7d9bff', '#1a2338', '#0c111d']], ['modern', '💎', 'Aksen Brand', 'Biru safir & emas khas J-POS', ['#22366e', '#c9a24a', '#f6f4ef']]];
// tema lama (sebelum v224) dipetakan ke 3 tema sekarang, jadi pilihan toko yang sudah tersimpan tetap berlaku
const THOLD = { klasik: 'terang', minimalis: 'terang', ceria: 'terang', alam: 'terang', cafe: 'terang', cahaya: 'terang', robot: 'gelap', mewah: 'gelap' };
const thNorm = (t) => (THEMES.some((x) => x[0] == t) ? t : THOLD[t] || 'terang');
const themePicks = () => THEMES;
const DLAY = [['auto', '✨', 'Otomatis', 'Menyesuaikan peran & ukuran layar'], ['lengkap', '📊', 'Lengkap', 'Semua kartu, angka, grafik & analisis'], ['ringkas', '⚡', 'Ringkas', 'Kartu utama + tombol cepat + yang perlu perhatian'], ['angka', '🔢', 'Fokus angka', 'Kartu angka besar, tanpa grafik di atas'], ['grafik', '📈', 'Fokus grafik', 'Grafik & analisis langsung terbuka di atas'], ['lapangan', '🧭', 'Lapangan', 'Kunjungan outlet & check-in di paling atas']];
const dlKey = () => 'jpos:dlay:' + SID + ':' + (U ? U.n : ''), thKey = () => 'jpos:thm:' + SID + ':' + (U ? U.n : '');
const ownOk = () => U && (U.r == 'owner' || S.set.uiOwn !== false); // karyawan boleh mengganti sendiri?
function themeNow() { const p = ownOk() ? LS.get(thKey(), '') : ''; return thNorm(p || (S && S.set.uiTheme) || 'terang'); } // toko baru / belum pernah memilih = Terang
function dlayNow() {
  const p = ownOk() ? LS.get(dlKey(), '') : '', v = p && p != 'org' ? p : ((S.set.uiModel || {})[U.r] || 'auto');
  if (v != 'auto') return v; if ((typeof vwE == "function" ? vwE() : innerWidth) >= 1000) return 'lengkap'; return ['owner', 'admin', 'akuntan'].includes(U.r) ? 'lengkap' : FLDR.includes(U.r) ? 'lapangan' : 'ringkas';
}
// tema Terang ikut tombol Otomatis / Terang / Gelap di Pengaturan: saat gelap, palet Gelap yang dipakai
const thShown = () => { const t = themeNow(); return t == 'terang' && wantDark() ? 'gelap' : t; };
function applyUiTheme() { try { document.body.dataset.th = document.documentElement.dataset.th = U && S ? thShown() : thNorm(LS.get('jpos:info', {}).th || 'modern'); if (typeof applyTheme == 'function') applyTheme(); document.body.dataset.fn = document.documentElement.dataset.fn = U && S ? (S.set.uiFont || '') : ''; } catch (e) { } }
// ---- gaya huruf modern (dipakai lewat Pengaturan → Gaya huruf, berlaku untuk semua karyawan seperti Tema) ----
const FONTS = [['', 'Aa', 'Ikuti tema', 'Huruf bawaan tema yang dipilih'], ['inter', 'Aa', 'Modern Bersih', 'Inter — tegas, mudah dibaca di layar kecil'], ['poppins', 'Aa', 'Bulat Ramah', 'Poppins — lembut & hangat, pas untuk coffee/retail'], ['manrope', 'Aa', 'Elegan Rapi', 'Manrope — modern & profesional'], ['spacegrotesk', 'Aa', 'Tegas Digital', 'Space Grotesk — khas teknologi, berkarakter']];
const FFAM = { inter: "Inter,sans-serif", poppins: "Poppins,sans-serif", manrope: "Manrope,sans-serif", spacegrotesk: "'Space Grotesk',sans-serif" };
function fontCard() {
  const f = S.set.uiFont || '';
  return `<div class="cd"><h3>🔤 Gaya huruf</h3><small class="mu">Pilih gaya huruf modern untuk tampilan aplikasi semua pengguna toko ini.</small><div class="mg pmg">${FONTS.map((x) => `<button data-uf="${x[0]}" class="fntpick ${f == x[0] ? 'a' : ''}"><i style="${x[0] ? 'font-family:' + FFAM[x[0]] : ''}">${x[1]}</i><b>${x[2]}</b><small>${x[3]}</small></button>`).join('')}</div></div>`;
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-uf]'); if (!b || typeof S == 'undefined' || !S) return; emit('set', { set: { uiFont: b.dataset.uf } }); $$('[data-uf]').forEach((x) => x.classList.toggle('a', x == b)); applyUiTheme(); toast('Gaya huruf disimpan'); });
const thSw = (t) => `<span class="thsw">${t[4].map((c) => `<i style="background:${c}"></i>`).join('')}</span>`;
function dlayPick() {
  if (!ownOk()) return alertBox('Tema & model beranda diatur oleh pemilik toko untuk semua karyawan.', 'Diatur pemilik');
  const curT = LS.get(thKey(), '') ? thNorm(LS.get(thKey(), '')) : '', curL = LS.get(dlKey(), '');
  const m = modal(`<h3>🎨 Tampilan saya</h3><small class="mu">Hanya untuk akun Anda di perangkat ini.${U.r == 'owner' ? ' Untuk mengatur semua karyawan: Pengaturan → Tampilan semua karyawan.' : ''}</small>
<b style="font-size:13px">Tema</b><div class="mg pmg"><button data-t="" class="${!curT ? 'a' : ''}"><i>🏢</i><b>Ikuti toko</b><small>${esc((THEMES.find((x) => x[0] == thNorm(S.set.uiTheme)) || THEMES[0])[2])}</small></button>${themePicks().map((x) => `<button data-t="${x[0]}" class="${curT == x[0] ? 'a' : ''}"><i>${x[1]}</i><b>${x[2]}</b>${thSw(x)}</button>`).join('')}</div>
<b style="font-size:13px">Model beranda</b><div class="mg pmg"><button data-l="" class="${!curL ? 'a' : ''}"><i>🏢</i><b>Ikuti toko</b><small>${esc((DLAY.find((x) => x[0] == ((S.set.uiModel || {})[U.r] || 'auto')) || DLAY[0])[2])}</small></button>${DLAY.map((x) => `<button data-l="${x[0]}" class="${curL == x[0] ? 'a' : ''}"><i>${x[1]}</i><b>${x[2]}</b><small>${x[3]}</small></button>`).join('')}</div>`, 'w');
  $$('[data-t]', m).forEach((b) => (b.onclick = () => { LS.set(thKey(), b.dataset.t); if (themeNow() == 'terang') LS.set('jpos:theme', 'light'); m.close(); R(); }));
  $$('[data-l]', m).forEach((b) => (b.onclick = () => { LS.set(dlKey(), b.dataset.l); m.close(); R(); }));
}
// pengaturan pemilik: tema & model untuk SEMUA karyawan
function uiOrgCard() {
  const th = thNorm(S.set.uiTheme), md = S.set.uiModel || {}, R0 = [['owner', 'Pemilik'], ['admin', 'Admin'], ['akuntan', 'Akuntan'], ...lowRoles().map((r) => [r, ROLE[r]])];
  return `<div class="cd"><h3>🎨 Tampilan semua karyawan</h3><small class="mu">Tema aplikasi & model beranda yang dipakai di HP / laptop semua pengguna toko ini.</small>
<b style="font-size:13px;display:block;margin-top:8px">Tema aplikasi</b><div class="mg pmg" id="uthm">${themePicks().map((x) => `<button data-ut="${x[0]}" class="${th == x[0] ? 'a' : ''}"><i>${x[1]}</i><b>${x[2]}</b>${thSw(x)}<small>${x[3]}</small></button>`).join('')}</div>
<b style="font-size:13px;display:block;margin-top:8px">Model beranda per peran</b>${R0.map(([r, n]) => `<label class="row" style="margin:4px 0"><span>${n}</span><select data-um="${r}" style="width:auto">${DLAY.map((x) => `<option value="${x[0]}" ${(md[r] || 'auto') == x[0] ? 'selected' : ''}>${x[1]} ${x[2]}</option>`).join('')}</select></label>`).join('')}
<label class="row" style="margin:8px 0"><span>Izinkan karyawan mengganti tampilan sendiri</span><input type="checkbox" id="uown" style="width:24px;height:24px" ${S.set.uiOwn !== false ? 'checked' : ''}></label>
<button class="gh a" onclick="uiOrgSave()">Simpan untuk semua karyawan</button></div>`;
}
let UTH = null;
function uiOrgSave() { const md = {}; $$('[data-um]').forEach((s) => (md[s.dataset.um] = s.value)); emit('set', { set: { uiTheme: UTH || thNorm(S.set.uiTheme), uiModel: md, uiOwn: $('#uown').checked } }); toast('Tampilan semua karyawan disimpan — berlaku setelah sinkron'); LS.set(thKey(), ''); if (themeNow() == 'terang') LS.set('jpos:theme', 'light'); R(); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ut]'); if (!b) return; UTH = b.dataset.ut; $$('[data-ut]').forEach((x) => x.classList.toggle('a', x == b)); document.body.dataset.th = document.documentElement.dataset.th = UTH; applyTheme(); });
/* ---- pemberitahuan penting untuk semua karyawan & pemilik — lonceng pojok kanan atas, muncul otomatis tiap ada perubahan (promo, harga, stok, pembelian dll) ---- */
const NOTIF_ICO = { promo: '🎁', harga: '💲', stok: '📦', beli: '📥', produk: '🆕', kredit: '💳', mitra: '🤝', reset: '🔄', to: '🧾' };
const notifSeenKey = () => 'jpos:notifSeen:' + (U ? U.n.toLowerCase() : '');
function notifBellUpd() { const b = $('#notifbell'); if (b) b.outerHTML = notifBellH(); }
// klik notifikasi → langsung ke halaman terkait; promo yang masih menunggu persetujuan langsung buka dialog persetujuan pemilik
function notifGo(x) {
  if (x.kind == 'promo') { go('prod'); if (U.r == 'owner' && /menunggu persetujuan/.test(x.msg) && typeof bundleAtur == 'function') setTimeout(bundleAtur, 150); return; }
  if (x.kind == 'to') return go(can('toq') ? 'toq' : can('toh') ? 'toh' : 'dash');
  if (x.kind == 'harga' || x.kind == 'produk' || x.kind == 'stok') return go('prod');
  if (x.kind == 'beli') return pkgHas('beli') && can('beli') ? go('beli') : go('prod');
  if (x.kind == 'kredit') { go('outlet'); if (U.r == 'owner' && /menunggu persetujuan/.test(x.msg) && typeof creditApproveGo == 'function') setTimeout(() => creditApproveGo(x), 150); return; }
  if (x.kind == 'mitra') return go(/menyetujui jadi mitra/.test(x.msg) ? 'dnet' : 'set');
  if (x.kind == 'reset') return pkgHas('jur') && can('jur') ? go('jur') : go('lap');
}
// bunyi notifikasi singkat saat ada pemberitahuan baru masuk (bukan saat pertama kali buka app)
let NOTIFLASTNO;
function notifBeep() { try { const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(), o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.18; o.connect(g); g.connect(ctx.destination); o.start(); o.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35); o.stop(ctx.currentTime + 0.36); setTimeout(() => ctx.close(), 500); } catch (e) { } }
function notifCheck() {
  const L = S.notif || []; if (!L.length) { NOTIFLASTNO = NOTIFLASTNO === undefined ? null : NOTIFLASTNO; notifBellUpd(); return; }
  if (NOTIFLASTNO === undefined) { NOTIFLASTNO = L[0].no; notifBellUpd(); return; } // muat pertama kali — tidak bunyi
  if (L[0].no != NOTIFLASTNO) { NOTIFLASTNO = L[0].no; notifBeep(); }
  notifBellUpd();
}
const dashWrap = (h) => { const l = dlayNow(), t = (THEMES.find((x) => x[0] == themeNow()) || THEMES[0]); return `<div class="dlay dl-${l}">${typeof tgtMini == 'function' && U.r != 'dropping' ? tgtMini() : ''}${['owner', 'admin'].includes(U.r) && typeof kvPend == 'function' && kvPend().length ? '<button class="cd fbar" style="width:100%;text-align:left;cursor:pointer" onclick="go(\'kanvas\')"><b>⏳ ' + kvPend().length + ' permintaan muat / balik barang kanvas</b><small class="mu">Ketuk untuk menyiapkan & menyetujui</small></button>' : ''}<div class="dlbar"><button class="gh" onclick="dlayPick()">🎨 ${esc(t[2])} · ${esc((DLAY.find((x) => x[0] == l) || DLAY[1])[2])}${ownOk() ? '' : ' 🔒'}</button></div>${l == 'grafik' ? h.replace('<details class="more"', '<details class="more" open') : h}</div>`; };
VW.dash = () => (U.r == 'dropping' ? VW.kirim() : dashWrap(U.r == 'kasir' || U.r == 'spg' ? dashKasir() : U.r == 'sales_to' ? dashTO() : U.r == 'sales' || U.r == 'kanvas' ? (typeof kvMini == 'function' ? kvMini() : '') + dashSales() : S.set.biz == 'cafe' ? dashCafe() : dashAdmin()));
VW.dash.after = () => { if (U.r == 'dropping') return VW.kirim.after(); if (SLSR.includes(U.r)) rkDraw(); if (teamMapPending) { teamMapPending = 0; drawTeamMap(); } };

/* ---- pantau lokasi & kehadiran tim lapangan (untuk owner/admin) ---- */
let teamMapPending = 0, tmap = null;
const agoTxt = (t) => { if (!t) return 'belum pernah'; const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'baru saja' : m < 60 ? m + ' mnt lalu' : m < 1440 ? Math.floor(m / 60) + ' jam lalu' : dstr(t); };
function teamStatus() {
  const field = (S.srv ? (S.staff || []).map((u) => ({ name: u.name, role: u.role })) : S.users.map((u) => ({ name: u.n, r: u.r }))).map((u) => ({ name: u.name, role: u.role || u.r }))
    .filter((u) => SLSR.includes(u.role) || u.role == 'kasir' || u.role == 'dropping');
  const td = dkey(Date.now()), locs = S.locs || {};
  return field.map((u) => {
    const at = S.att.filter((a) => a.u == u.name && dkey(a.t) == td), inn = at.filter((a) => a.k == 'in').sort((a, b) => a.t - b.t)[0], out = at.filter((a) => a.k == 'out').sort((a, b) => b.t - a.t)[0];
    const vis = S.att.filter((a) => a.k == 'visit' && a.u == u.name && dkey(a.t) == td), lastV = vis.sort((a, b) => b.t - a.t)[0], loc = locs[u.name];
    const sales = S.sales.filter((s) => s.u == u.name && dkey(s.t) == td), omz = sales.reduce((a, s) => a + netSale(s), 0);
    const clockedIn = inn && !out, live = loc && Date.now() - loc.t < 12 * 6e4;
    let st = 'off', lbl = 'Belum absen';
    if (clockedIn) { st = live ? 'on' : 'idle'; lbl = live ? 'Aktif di lapangan' : 'Absen, sinyal lama'; }
    else if (out) { st = 'done'; lbl = 'Sudah pulang'; }
    return { ...u, inn, out, clockedIn, loc, live, lastV, visN: vis.length, omz, sales: sales.length, st, lbl };
  }).sort((a, b) => ({ on: 0, idle: 1, off: 2, done: 3 }[a.st] - { on: 0, idle: 1, off: 2, done: 3 }[b.st]));
}
function teamCard() {
  const T = teamStatus(); if (!T.length) return '';
  teamMapPending = T.some((u) => u.loc) ? 1 : 0;
  const on = T.filter((u) => u.st == 'on').length, mangkir = T.filter((u) => u.st == 'idle' || (hrNow() >= 9 && hrNow() < 16 && u.st == 'off'));
  const dot = { on: '#00b894', idle: '#ff9f43', off: '#b2bec3', done: '#54a0ff' };
  return `<div class="cd"><div class="row" style="margin:0 0 4px"><h3 style="margin:0">📍 Lokasi & kehadiran tim</h3><small class="mu">${on}/${T.length} aktif</small></div>
<small class="mu">Posisi dibagikan oleh HP karyawan selama jam kerja (setelah absen masuk &amp; aplikasi dibuka).</small>
${teamMapPending ? '<div class="map" id="tmap" style="margin-top:8px"></div>' : ''}
${mangkir.length ? `<div class="warnbox">⚠️ ${mangkir.length} perlu dicek: ${mangkir.map((u) => esc(u.name)).join(', ')} — belum terlihat aktif di jam kerja.</div>` : ''}
<div class="tlist">${T.map((u) => `<div class="trow"><em class="tav" style="background:${dot[u.st]}">${esc(u.name[0].toUpperCase())}</em><span class="ti"><b>${esc(u.name)} <small class="mu">· ${u.role}</small></b><small class="mu">${u.lbl}${u.inn ? ' · masuk ' + hm(u.inn.t) : ''}${u.out ? ' · pulang ' + hm(u.out.t) : ''}</small><small class="mu">${u.visN ? '🏬 ' + u.visN + ' kunjungan' : 'belum berkunjung'}${u.sales ? ' · ' + u.sales + ' order (' + rp(u.omz) + ')' : ''}${u.loc ? ' · 📍 ' + agoTxt(u.loc.t) : ''}</small></span>${u.loc ? `<a class="gh" href="https://www.google.com/maps?q=${u.loc.lat},${u.loc.lng}" target="_blank" rel="noopener">Peta</a>` : ''}</div>`).join('')}</div></div>`;
}
const hrNow = () => new Date().getHours();
function drawTeamMap() {
  const el = $('#tmap'); if (!el || !window.L) return; const T = teamStatus().filter((u) => u.loc);
  if (tmap) { try { tmap.remove(); } catch (e) { } tmap = null; } if (!T.length) { el.innerHTML = '<p class="mu" style="padding:14px">Belum ada posisi diterima.</p>'; return; }
  tmap = L.map(el).setView([T[0].loc.lat, T[0].loc.lng], 13); tiles(tmap);
  const col = { on: '#00b894', idle: '#ff9f43', off: '#b2bec3', done: '#54a0ff' };
  const g = L.featureGroup(T.map((u) => L.circleMarker([u.loc.lat, u.loc.lng], { radius: 9, color: '#fff', weight: 2, fillColor: col[u.st], fillOpacity: 1 }).bindPopup(`<b>${esc(u.name)}</b><br>${esc(u.lbl)}<br>📍 ${agoTxt(u.loc.t)}${u.lastV ? '<br>Terakhir: ' + esc(u.lastV.cn || '') : ''}`).bindTooltip(esc(u.name), { permanent: true, direction: 'top', className: 'tmt' }))).addTo(tmap);
  tmap.fitBounds(g.getBounds().pad(0.3), { maxZoom: 15 }); setTimeout(() => { try { tmap && document.body.contains(tmap._container) && tmap.invalidateSize(); } catch (e) { } }, 200);
}

const greet = () => { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; };
const todayLong = () => new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
// grafik mini 7 hari: label tanggal di bawah, nilai muncul saat disentuh / diarahkan
const spark = (D) => { const vals = D.map((d) => d.v), mx = Math.max(1, ...vals), n = vals.length, w = 100, h = 40, pts = vals.map((v, i) => [((i + 0.5) / n) * w, h - (v / mx) * (h - 7) - 3]); const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' '); return `<div class="spw"><small>${n} hari terakhir</small><div class="spb"><svg class="spk" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d} L${pts[n - 1][0]} ${h} L${pts[0][0]} ${h}Z" fill="currentColor" opacity=".13"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg><div>${D.map((x) => `<button type="button" data-tip="${esc(x.l)} · ${rp(x.v)}" aria-label="${esc(x.l)}: ${rp(x.v)}"></button>`).join('')}</div></div><div class="spx">${D.map((x) => `<i>${esc(x.l)}</i>`).join('')}</div></div>`; };
const heroCard = (title, val, sub, chg, extra, vals, cafe) => `<div class="cd hero hero2${cafe ? ' hero-cafe' : ''}"><div class="row" style="margin:0;align-items:flex-start"><span><b class="hg">${greet()}, ${esc(U.n)}</b><br><small>${todayLong()}</small></span><span class="hbadge">${esc({ owner: 'Pemilik', admin: 'Admin', akuntan: 'Akuntan', kasir: 'Kasir', sales: 'Sales', sales_to: 'Sales TO', kanvas: 'Kanvas', dropping: 'Dropping' }[U.r] || U.r)}</span></div>
<div class="hmain"><span><small>${title}</small><h2>${val}</h2><small>${sub}${chg != null ? ` <b class="hchip ${chg < 0 ? 'dn' : ''}" title="Dibanding kemarin">${chg >= 0 ? '▲' : '▼'} ${Math.abs(chg)}%</b> <span class="hvs">dari kemarin</span>` : ''}</small></span>${vals ? spark(vals) : ''}</div>${extra ? `<div class="hsplit">${extra.map((x) => `<span><small>${x[0]}</small><b>${x[1]}</b></span>`).join('')}</div>` : ''}</div>`;
const tiles2 = (L) => `<div class="qt2">${L.filter((q) => can(q[0])).map((q) => `<button onclick="${q[3] || `go('${q[0]}')`}"><i style="--c:${q[4] || '#22366e'}">${tIco(q)}</i><span>${q[2]}</span>${q[5] ? `<em>${q[5]}</em>` : ''}</button>`).join('')}</div>`;
const lineItem = (ic, col, l, sub, v, cls, on) => `<button class="li2" ${on ? `onclick="${on}"` : ''}><i style="--c:${col}">${eIco(ic)}</i><span><b>${l}</b>${sub ? `<small>${sub}</small>` : ''}</span><b class="${cls || ''}">${v}</b>${on ? '<u>›</u>' : ''}</button>`;
const pctCh = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
// pergerakan neraca n hari terakhir, dipecah jadi 5 pos utama (dipakai di grafik "Pergerakan Neraca" beranda)
function neracaTrend(n) {
  const L = [], pts = [];
  for (let i = n - 1; i >= 0; i--) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i); L.push(d.getDate() + '/' + (d.getMonth() + 1)); pts.push(neraca(d.getTime() + 864e5 - 1)); }
  return {
    labels: L,
    series: [
      { name: 'Kas & Bank', color: '#00c2a8', vals: pts.map((p) => p.as[0][2] + p.as[1][2]) },
      { name: 'Piutang', color: '#54a0ff', vals: pts.map((p) => p.as[2][2]) },
      { name: 'Persediaan', color: '#ff9f43', vals: pts.map((p) => p.as[3][2] + p.as[4][2]) },
      { name: 'Utang', color: '#ff5d73', vals: pts.map((p) => p.tl) },
      { name: 'Modal / Ekuitas', color: '#27407e', vals: pts.map((p) => p.te) },
    ],
  };
}
const neracaChartCard = () => { const NT = neracaTrend(14); return `<div class="cd"><div class="row" style="margin:0"><h3 style="margin:0">📐 Pergerakan Neraca</h3><small class="mu">14 hari terakhir</small></div><small class="mu">Kas &amp; Bank, Piutang, Persediaan (aset) vs Utang &amp; Modal (kewajiban+ekuitas) — saldo per hari dari jurnal.</small><div style="margin-top:8px">${multiLine(NT.labels, NT.series)}</div></div>`; };
// saldo awal kas / bank = setoran modal pemilik (jurnal yang sama dengan Keuangan → Modal / prive)
function saldoAwal() {
  const k = bal('1101'), b = bal('1102');
  const m = modal(`<h3>Isi saldo awal</h3><small class="mu">Isi uang yang benar-benar ada sekarang. Selisihnya dicatat sebagai setoran modal pemilik, jadi Kas, Bank, dan Neraca langsung cocok.</small>${row('Kas tunai tercatat', rp(k), k < 0 ? 'rd' : '')}${row('Bank & QRIS tercatat', rp(b), b < 0 ? 'rd' : '')}<div class="fm2"><input id="sak" type="number" placeholder="Kas tunai sebenarnya (Rp)"><input id="sab" type="number" placeholder="Saldo bank sebenarnya (Rp)"></div><small class="mu" id="sai"></small><button class="pr" id="ok">Simpan saldo awal</button>`);
  const df = () => [[$('#sak', m).value, k, 'Tunai'], [$('#sab', m).value, b, 'Transfer']].filter((x) => String(x[0]).trim() !== '').map((x) => [num(x[0]) - x[1], x[2]]).filter((x) => x[0]);
  m.addEventListener('input', () => { $('#sai', m).textContent = df().map((x) => (x[1] == 'Tunai' ? 'Kas ' : 'Bank ') + (x[0] > 0 ? '+' : '−') + rp(Math.abs(x[0]))).join(' · '); });
  $('#ok', m).onclick = () => { const D = df(); if (!D.length) return toast('Isi saldo sebenarnya dulu'); if (D.some((x) => x[0] < 0) && !confirm('Saldo yang Anda isi lebih kecil dari catatan. Selisihnya dicatat sebagai pengambilan pemilik (prive). Lanjutkan?')) return; D.forEach((x) => emit('cap', { t2: x[0] > 0 ? 'modal' : 'prive', amt: Math.abs(x[0]), d: x[0] > 0 ? 'Saldo awal kas/bank' : 'Penyesuaian saldo kas/bank', m: x[1] })); m.close(); toast('Saldo awal disimpan'); R(); };
}
function dashAdmin() {
  const [t0, t1] = todayR(), [m0, m1] = monthR(), A = salesAgg(t0, t1), M = salesAgg(m0, m1), L = lr(m0, m1), Y = salesAgg(t0 - 864e5, t0 - 1);
  const low = actProds().filter((p) => pStock(p) > 0 && pStock(p) <= (p.min ?? 10)), out0 = actProds().filter((p) => pStock(p) <= 0), kb0 = bal('1101') + bal('1102'), dl = S.plan == 'lifetime' ? null : daysLeft(), od = S.c.filter((c) => !c.x && overdue(c.id) > 0).sort((a, b) => overdue(b.id) - overdue(a.id));
  const cats = Object.entries(M.byC).map(([k, v]) => ({ l: k, v: v.v })).sort((a, b) => b.v - a.v).slice(0, 6);
  const prods = Object.entries(M.byP).map(([k, v]) => ({ l: k, v: v.v })).sort((a, b) => b.v - a.v).slice(0, 6);
  const users = Object.entries(M.byU).map(([k, v]) => ({ l: k, v: v.v })).sort((a, b) => b.v - a.v);
  const hadir = S.att.filter((a) => a.k == 'in' && dkey(a.t) == dkey(Date.now())).length, d7 = dayAgg(7);
  const onl = typeof ONL != 'undefined' && S.srv ? ONL.orders.filter(needAct).length : 0, odSum = od.reduce((a, c) => a + overdue(c.id), 0);
  const dq = can('kirim') ? deliveries().filter((x) => dlSt(x) == 'baru').length : 0, dgo = can('kirim') ? deliveries().filter((x) => ['tugas', 'ambil', 'jalan', 'tiba'].includes(dlSt(x))).length : 0;
  const fl = can('aud') ? S.att.filter((a) => dkey(a.t) == dkey(Date.now()) && (fxTxt(a).length || (a.dist != null && a.dist > CIR()))).length + (S.sec || []).filter((x) => dkey(x.t) == dkey(Date.now())).length : 0;
  const poW = can('beli') ? (S.po || []).filter((x) => x.st == 'dipesan' || x.st == 'sebagian').length : 0, apOd = (can('beli') || can('keu')) ? S.ap.filter((a) => apOut(a) > 0 && a.due < Date.now()) : [];
  const nTo = can('toq') ? toNew() : 0, todo = [
    nTo ? lineItem('🧾', '#d97706', nTo + ' TO menunggu dicetak', 'Order dari Sales TO', 'Antrean', 'or', "TOQ.tab='antre';TOQ.c='belum_dicetak';TOQ.s='';go('toq')") : '',
    fl ? lineItem('🛡️', '#e17055', fl + ' catatan mencurigakan hari ini', 'Jam HP diubah, wajah tidak cocok, lokasi janggal', 'Audit', 'rd', "go('aud')") : '',
    dq ? lineItem('🚚', '#e17055', dq + ' order menunggu pengantaran', dgo + ' sedang diantar', 'Papan', 'or', "go('kirim')") : '',
    apOd.length ? lineItem('🏦', '#ff5d73', apOd.length + ' utang supplier lewat tempo', apOd.slice(0, 2).map((a) => esc(a.sup)).join(', '), rp(apOd.reduce((t, a) => t + apOut(a), 0)), 'rd', can('beli') ? "bTab='ut';go('beli')" : "go('keu')") : '',
    poW ? lineItem('📥', '#27407e', poW + ' PO menunggu barang', 'Terima barang saat tiba', 'Lihat', '', "bTab='po';go('beli')") : '',
    onl ? lineItem('🛎️', '#ff6b6b', onl + ' pesanan meja baru', 'Segera konfirmasi agar pembeli tidak menunggu', 'Proses', 'or', "ONL.tab='ord';go('onl')") : '',
    od.length ? lineItem('⏰', '#ff5d73', od.length + ' outlet lewat jatuh tempo', od.slice(0, 3).map((c) => esc(c.n)).join(', '), rp(odSum), 'rd', "oOpen('od')") : '',
    out0.length ? lineItem('📦', '#dc2626', '<span class="chip r">Stok habis</span> ' + out0.length + ' produk', out0.slice(0, 3).map((p) => esc(p.n)).join(', '), 'Lihat', 'rd', "prF='out';go('prod')") : '',
    low.length ? lineItem('📦', '#d97706', '<span class="chip o">Stok menipis</span> ' + low.length + ' produk', low.slice(0, 3).map((p) => esc(p.n) + ' (' + pStock(p) + ')').join(', '), 'Lihat', 'or', "prF='low';go('prod')") : '',
  ].filter(Boolean);
  if (dl != null && dl <= 14) todo.unshift(lineItem('⏰', '#d97706', dl < 0 ? 'Masa aktif toko sudah habis' : dl == 0 ? 'Langganan berakhir hari ini' : 'Langganan berakhir ' + dl + ' hari lagi', 's/d ' + dstr(S.exp), U.r == 'owner' && S.srv ? 'Perpanjang' : '', 'or', U.r == 'owner' && S.srv ? 'renewOpen()' : ''));
  if (kb0 < 0 && (can('kas') || can('keu'))) todo.unshift(lineItem('💵', '#dc2626', 'Saldo kas + bank minus', 'Pengeluaran yang dicatat lebih besar dari uang masuk. Biasanya saldo awal belum diisi.', rp(kb0), 'rd') + `<div class="li2x"><button class="gh" onclick="${can('kas') ? "kasOpen()" : "go('keu')"}">Lihat penyebab</button>${U.r == 'owner' ? '<button class="gh a" onclick="saldoAwal()">Isi saldo awal</button>' : ''}</div>`);
  const Q = [['pos', '🛒', 'Kasir', 0, '#22366e'], ...(can('onl') && S.srv ? [['onl', '🛎️', 'Pesanan', 0, '#ff6b6b', onl || '']] : []), ['prod', '📦', 'Produk', 0, '#ff9f43'], ...(S.set.biz == 'cafe' ? [['meja', '🪑', 'Meja', 0, '#6c5ce7']] : [['outlet', '📍', 'Outlet', 0, '#00b894']]), ...(can('beli') ? [['beli', '📥', 'Beli', 0, '#27407e', poW || '']] : []), ...(can('kirim') ? [['kirim', '🚚', 'Antar', 0, '#e17055', dq || '']] : []), ['lap', '📊', 'Laporan', 0, '#54a0ff'], ['abs', '🕒', 'Absen', 0, '#20bf6b'], ...(can('kas') ? [['kas', '📘', 'Kas', 0, '#00a58e']] : []), ...(can('aud') ? [['aud', '🛡️', 'Audit', 0, '#e84393', fl || '']] : []), ['keu', '🧾', 'Keuangan', 0, '#fd9644'], ['chat', '💬', 'Chat', 0, '#4b7bec'], ['set', '⚙️', 'Pengaturan', 0, '#778ca3']].filter((x, i, a) => a.findIndex((y) => y[0] == x[0]) == i && can(x[0])).slice(0, 8);
  const rk = (v) => v < 0 ? '−' + rk(-v) : ((typeof vwE == "function" ? vwE() : innerWidth) >= 760 ? rp(v) : Math.abs(v) >= 1e9 ? 'Rp' + (v / 1e9).toFixed(1).replace('.', ',') + ' M' : Math.abs(v) >= 1e6 ? 'Rp' + (v / 1e6).toFixed(1).replace('.', ',') + ' jt' : rp(v));
  const kpi = (ic, c, l, v, sub, on) => `<button class="kpi" style="--c:${c}" ${on ? `onclick="${on}"` : ''}><i>${eIco(ic)}</i><span><small>${l}</small><b class="${/^[−-]/.test(v) ? 'rd' : ''}">${v}</b>${sub ? `<em>${sub}</em>` : ''}</span></button>`;
  const kb = bal('1101') + bal('1102'), K = `<div class="kpis">${kpi('💵', '#10b981', 'Kas + Bank', rk(kb), kb < 0 ? 'minus · lihat penyebab' : 'uang tersedia', can('kas') ? "kasOpen()" : can('keu') ? "go('keu')" : '')}${kpi('📈', '#33508f', 'Laba bulan ini', rk(L.laba), L.net > 0 ? 'margin bersih ' + mgnTx((L.laba / L.net) * 100) : 'belum ada penjualan', can('lap') ? "go('lap')" : '')}${kpi('🧾', '#d97706', 'Piutang outlet', rk(arTotal()), arTotal() ? '<span class="' + (odSum ? 'rd' : '') + '">Jatuh tempo ' + rk(odSum) + '</span><span>Belum ' + rk(arTotal() - odSum) + '</span>' : 'tidak ada piutang', od.length ? "oOpen('od')" : "oOpen('ar')")}${kpi('📦', '#3b82f6', 'Stok layak jual', rk(stockValue()), (low.length + out0.length ? [out0.length ? out0.length + ' habis' : '', low.length ? low.length + ' menipis' : ''].filter(Boolean).join(' · ') : S.p.filter((p) => !p.x).length + ' produk') + (badUnits() ? ' · bad ' + badUnits() : ''), "go('prod')")}</div>`;
  return `<div class="dtop">` + heroCard('Omzet hari ini', rp(A.net), A.n ? A.n + ' transaksi' : 'Belum ada transaksi', A.n ? pctCh(A.net, Y.net) : null, [['Laba kotor', rp(A.profit)], ['Bulan ini', rp(M.net)], ['Hadir', hadir + ' orang']], d7) + K + `</div>`
    + tiles2(Q)
    + `<div class="cd todo"><div class="row" style="margin:0 0 6px"><h3 style="margin:0">Perlu perhatian</h3><small class="mu">${todo.length || ''}</small></div>${todo.slice(0, 7).join('') || '<div class="okbox">Semua aman hari ini</div>'}</div>`
    + visitCard(false)
    + `<details class="more" ${(typeof vwE == "function" ? vwE() : innerWidth) >= 760 ? 'open' : ''}><summary>Lihat analisis lengkap</summary>`
    + `<div class="cd"><h3>💼 Posisi keuangan</h3>${lineItem('💵', '#00b894', 'Kas + Bank', 'uang tersedia', rp(kb), kb < 0 ? 'rd' : 'gr', can('kas') ? "kasOpen()" : '')}${lineItem('📈', '#22366e', 'Laba bersih bulan ini', 'setelah semua beban', rp(L.laba), L.laba < 0 ? 'rd' : '')}${lineItem('🧾', '#ff9f43', 'Piutang outlet', od.length + ' jatuh tempo', rp(arTotal()), '', can('lap') ? "go('lap')" : '')}${lineItem('🏦', '#ff5d73', 'Utang usaha', 'ke supplier', rp(apTotal()))}${lineItem('📦', '#54a0ff', 'Stok layak jual', S.p.filter((p) => !p.x).length + ' produk', rp(stockValue()))}${badUnits() ? lineItem('🗑️', '#ef4444', 'Bad stock', badUnits() + ' unit menunggu pemusnahan / sortir', rp(badValue()), 'rd', "RTO.tab='bad';go('retur')") : ''}</div>`
    + `<div class="cd"><div class="row" style="margin:0"><h3 style="margin:0">Omzet 14 hari terakhir</h3><small class="mu">${M.n} transaksi bulan ini</small></div>${area(dayAgg(14))}</div>`
    + neracaChartCard()
    + `<div class="two"><div class="cd"><h3>🏆 Produk terlaris bulan ini</h3>${bars(prods, rp)}</div><div class="cd"><h3>Penjualan per kategori</h3>${donut(cats)}</div></div>`
    + teamCard()
    + `<div class="cd"><h3>👥 Kinerja tim bulan ini</h3>${bars(users, rp)}<small class="mu">Kehadiran hari ini: ${hadir} orang</small></div></details>`;
}
// dashboard khusus Coffee Shop/Resto/Rumah Makan (S.set.biz=='cafe'): ganti widget outlet/stok-barang-jadi
// retail dengan bahan baku, meja & persetujuan restok — supaya tampilannya tidak sama dengan toko retail/grosir/distributor
function dashCafe() {
  const [t0, t1] = todayR(), [m0, m1] = monthR(), A = salesAgg(t0, t1), M = salesAgg(m0, m1), L = lr(m0, m1), Y = salesAgg(t0 - 864e5, t0 - 1);
  const lowB = ingProds().filter((p) => p.st <= (p.min ?? 10)), nMeja = tables().length, bahanValue = ingProds().reduce((a, p) => a + Math.max(0, p.st) * p.co, 0);
  const cats = Object.entries(M.byC).map(([k, v]) => ({ l: k, v: v.v })).sort((a, b) => b.v - a.v).slice(0, 6);
  const prods = Object.entries(M.byP).map(([k, v]) => ({ l: k, v: v.v })).sort((a, b) => b.v - a.v).slice(0, 6);
  const users = Object.entries(M.byU).map(([k, v]) => ({ l: k, v: v.v })).sort((a, b) => b.v - a.v);
  const hadir = S.att.filter((a) => a.k == 'in' && dkey(a.t) == dkey(Date.now())).length, d7 = dayAgg(7);
  const onl = typeof ONL != 'undefined' && S.srv ? ONL.orders.filter(needAct).length : 0, pst = (S.pst || []).length;
  const poW = can('beli') ? (S.po || []).filter((x) => x.st == 'dipesan' || x.st == 'sebagian').length : 0, apOd = (can('beli') || can('keu')) ? S.ap.filter((a) => apOut(a) > 0 && a.due < Date.now()) : [];
  const todo = [
    onl ? lineItem('🛎️', '#ff6b6b', onl + ' pesanan meja baru', 'Segera konfirmasi & siapkan', 'Proses', 'or', "ONL.tab='ord';go('onl')") : '',
    pst ? lineItem('⏳', '#ff9f43', pst + ' restok bahan baku menunggu persetujuan', 'Harga beli naik dari HPP sekarang', 'Lihat', 'or', "pstAtur()") : '',
    apOd.length ? lineItem('🏦', '#ff5d73', apOd.length + ' utang supplier lewat tempo', apOd.slice(0, 2).map((a) => esc(a.sup)).join(', '), rp(apOd.reduce((t, a) => t + apOut(a), 0)), 'rd', can('beli') ? "bTab='ut';go('beli')" : "go('keu')") : '',
    poW ? lineItem('📥', '#27407e', poW + ' PO menunggu barang', 'Terima barang saat tiba', 'Lihat', '', "bTab='po';go('beli')") : '',
    lowB.length ? lineItem('🧂', '#ff9f43', lowB.length + ' bahan baku menipis', lowB.slice(0, 3).map((p) => esc(p.n) + ' (' + p.st + (p.unit ? ' ' + esc(p.unit) : '') + ')').join(', '), 'Lihat', 'or', "prTab='bhn';go('prod')") : '',
  ].filter(Boolean);
  const Q = [['pos', '🛒', 'Kasir', 0, '#22366e'], ...(can('onl') && S.srv ? [['onl', '🛎️', 'Pesanan', 0, '#ff6b6b', onl || '']] : []), ['prod', '🍽️', 'Menu', 0, '#ff9f43'], ['meja', '🪑', 'Meja', 0, '#6c5ce7', nMeja || ''], ...(can('beli') ? [['beli', '📥', 'Beli', 0, '#27407e', poW || '']] : []), ['lap', '📊', 'Laporan', 0, '#54a0ff'], ['abs', '🕒', 'Absen', 0, '#20bf6b'], ...(can('kas') ? [['kas', '📘', 'Kas', 0, '#00a58e']] : []), ['keu', '🧾', 'Keuangan', 0, '#fd9644'], ['chat', '💬', 'Chat', 0, '#4b7bec'], ['set', '⚙️', 'Pengaturan', 0, '#778ca3']].filter((x, i, a) => a.findIndex((y) => y[0] == x[0]) == i && can(x[0])).slice(0, 8);
  const rk = (v) => v < 0 ? '−' + rk(-v) : ((typeof vwE == "function" ? vwE() : innerWidth) >= 760 ? rp(v) : Math.abs(v) >= 1e9 ? 'Rp' + (v / 1e9).toFixed(1).replace('.', ',') + ' M' : Math.abs(v) >= 1e6 ? 'Rp' + (v / 1e6).toFixed(1).replace('.', ',') + ' jt' : rp(v));
  const kpi = (ic, c, l, v, sub, on) => `<button class="kpi" style="--c:${c}" ${on ? `onclick="${on}"` : ''}><i>${eIco(ic)}</i><span><small>${l}</small><b class="${/^[−-]/.test(v) ? 'rd' : ''}">${v}</b>${sub ? `<em>${sub}</em>` : ''}</span></button>`;
  const kb = bal('1101') + bal('1102'), K = `<div class="kpis">${kpi('💵', '#10b981', 'Kas + Bank', rk(kb), kb < 0 ? 'minus · lihat penyebab' : 'uang tersedia', can('kas') ? "kasOpen()" : can('keu') ? "go('keu')" : '')}${kpi('📈', '#33508f', 'Laba bulan ini', rk(L.laba), L.laba < 0 ? 'rugi' : 'setelah beban', can('lap') ? "go('lap')" : '')}${kpi('🪑', '#6c5ce7', 'Meja', nMeja, nMeja ? 'tersedia untuk QR pesan' : 'belum ada meja', "go('meja')")}${kpi('🧂', '#3b82f6', 'Bahan baku', rk(bahanValue), lowB.length ? lowB.length + ' menipis' : ingProds().length + ' jenis', "prTab='bhn';go('prod')")}</div>`;
  return `<div class="dtop">` + heroCard('Omzet hari ini', rp(A.net), A.n ? A.n + ' transaksi' : 'Belum ada transaksi', A.n ? pctCh(A.net, Y.net) : null, [['Laba kotor', rp(A.profit)], ['Bulan ini', rp(M.net)], ['Hadir', hadir + ' orang']], d7, true) + K + `</div>`
    + tiles2(Q)
    + `<div class="cd todo"><div class="row" style="margin:0 0 6px"><h3 style="margin:0">Perlu perhatian</h3><small class="mu">${todo.length || ''}</small></div>${todo.slice(0, 4).join('') || '<div class="okbox">✨ Semua aman hari ini</div>'}</div>`
    + `<details class="more" ${(typeof vwE == "function" ? vwE() : innerWidth) >= 760 ? 'open' : ''}><summary>Lihat analisis lengkap</summary>`
    + `<div class="cd"><h3>💼 Posisi keuangan</h3>${lineItem('💵', '#00b894', 'Kas + Bank', 'uang tersedia', rp(kb), kb < 0 ? 'rd' : 'gr', can('kas') ? "kasOpen()" : '')}${lineItem('📈', '#22366e', 'Laba bersih bulan ini', 'setelah semua beban', rp(L.laba), L.laba < 0 ? 'rd' : '')}${lineItem('🏦', '#ff5d73', 'Utang usaha', 'ke supplier', rp(apTotal()))}${lineItem('🧂', '#54a0ff', 'Nilai bahan baku', ingProds().length + ' jenis', rp(bahanValue))}${badUnits() ? lineItem('🗑️', '#ef4444', 'Bad stock', badUnits() + ' unit menunggu pemusnahan / sortir', rp(badValue()), 'rd', "RTO.tab='bad';go('retur')") : ''}</div>`
    + `<div class="cd"><div class="row" style="margin:0"><h3 style="margin:0">Omzet 14 hari terakhir</h3><small class="mu">${M.n} transaksi bulan ini</small></div>${area(dayAgg(14))}</div>`
    + neracaChartCard()
    + `<div class="two"><div class="cd"><h3>🏆 Menu terlaris bulan ini</h3>${bars(prods, rp)}</div><div class="cd"><h3>Penjualan per kategori</h3>${donut(cats)}</div></div>`
    + teamCard()
    + `<div class="cd"><h3>👥 Kinerja tim bulan ini</h3>${bars(users, rp)}<small class="mu">Kehadiran hari ini: ${hadir} orang</small></div></details>`;
}
const trackHint = () => (typeof BGEO == 'function' && BGEO() && typeof TRKon != 'undefined' && !TRKon && (LOCMUST() || LS.get('jpos:sharing', '1') != '0') ? ' <button onclick="trackAsk()">Aktifkan latar</button>' : '');
const shareBanner = () => { const bg = typeof BGEO == 'function' && BGEO() ? ' Posisi tetap terkirim walau aplikasi ditutup (ada notifikasi tetap di HP Anda).' : ''; if (LOCMUST()) return `<div class="sharebar"><span>📍 Lokasi Anda dibagikan ke pemilik toko pada jam kerja, walau aplikasi ditutup atau Anda keluar akun (wajib untuk peran ${esc(ROLE[U.r])}).${bg}</span>${trackHint()}</div>`; const on = LS.get('jpos:sharing', '1') != '0'; return `<div class="sharebar ${on ? '' : 'offb'}"><span>📍 ${on ? 'Lokasi Anda dibagikan ke pemilik toko selama jam kerja.' + bg : 'Berbagi lokasi dimatikan'}</span><button onclick="toggleShare()">${on ? 'Matikan' : 'Aktifkan'}</button>${on ? trackHint() : ''}</div>`; };
function toggleShare() { if (LOCMUST()) return toast('Berbagi lokasi wajib untuk peran Anda'); const on = LS.get('jpos:sharing', '1') != '0'; LS.set('jpos:sharing', on ? '0' : '1'); if (!on) locPing(1); if (typeof trackSync == 'function') trackSync(); toast(on ? 'Berbagi lokasi dimatikan' : 'Berbagi lokasi diaktifkan'); R(); }

function dashKasir() {
  const [t0, t1] = todayR(), mine = S.sales.filter((s) => s.u == U.n && s.t >= t0 && s.t <= t1), tot = mine.reduce((a, s) => a + s.tot - (s.rtot || 0), 0), cash = mine.filter((s) => s.pay == 'Tunai').reduce((a, s) => a + s.tot - (s.rtot || 0), 0);
  const td = myToday(), last = td[td.length - 1], inn = last && last.k == 'in', byPay = {}; mine.forEach((s) => { const k = s.pay == 'Piutang' ? 'Kredit' : s.pay; byPay[k] = (byPay[k] || 0) + s.tot - (s.rtot || 0); });
  return heroCard('Penjualan Anda hari ini', rp(tot), mine.length + ' transaksi', null, [['Tunai di laci', rp(cash)], ['Rata-rata', rp(mine.length ? tot / mine.length : 0)], ['Status', inn ? 'Sudah absen' : 'Belum absen']])
    + (U.r == 'spg' && typeof spgTasks == 'function' ? spgTasks() : '')
    + (typeof myCal == 'function' ? myCal() : '')
    + tiles2([['pos', '🛒', 'Mulai jual', 0, '#22366e'], ['his', '🧾', 'Riwayat', 0, '#54a0ff'], ['abs', '🕒', inn ? 'Absen pulang' : 'Absen masuk', 0, '#20bf6b'], ['chat', '💬', 'Chat', 0, '#4b7bec']])
    + `<div class="cd"><div class="row"><span><b>Tutup kasir</b><br><small class="mu">Rekap setoran shift hari ini</small></span><button class="gh a" onclick="tutupKasir()">Rekap shift</button></div></div>`
    + `<details class="more"><summary>Lihat rincian</summary><div class="cd"><h3>Metode pembayaran hari ini</h3>${donut(Object.entries(byPay).map(([l, v]) => ({ l, v })), 'metode')}</div>`
    + `<div class="cd"><h3>Transaksi terakhir</h3>${mine.slice(-6).reverse().map((s) => row(esc(s.no) + ' <small class="mu">' + hm(s.t) + ' · ' + esc(s.cn || 'Umum') + '</small>', rp(s.tot))).join('') || '<p class="mu">Belum ada transaksi hari ini</p>'}</div></details>`;
}

function dashSales() {
  const [t0, t1] = todayR(), [m0, m1] = monthR(), mine = (a, b) => S.sales.filter((s) => s.u == U.n && s.t >= a && s.t <= b);
  const mm = mine(m0, m1), omz = mm.reduce((a, s) => a + netSale(s), 0), vis = S.att.filter((a) => a.k == 'visit' && a.u == U.n);
  const vToday = vis.filter((a) => a.t >= t0 && a.t <= t1).length, vMonth = vis.filter((a) => a.t >= m0).length;
  const myc = S.c.filter((c) => !c.x && (c.sl == U.n || S.sales.some((s) => s.u == U.n && s.cu == c.id))), ar = myc.reduce((a, c) => a + outOf(c.id), 0);
  const myInv = S.sales.filter((s) => sOut(s) > 0 && myc.some((c) => c.id == s.cu)).sort((a, b) => a.due - b.due);
  const perC = {}; mm.forEach((s) => { const k = s.cn || 'Umum'; perC[k] = (perC[k] || 0) + netSale(s); });
  const lastV = {}; vis.forEach((v) => (lastV[v.cid] = Math.max(lastV[v.cid] || 0, v.t)));
  const due = myc.filter((c) => !lastV[c.id] || Date.now() - lastV[c.id] > 14 * 864e5).slice(0, 5);
  return ciBar() + fsTop() + heroCard('Omzet Anda bulan ini', rp(omz), mm.length + ' order', null, [['Order hari ini', mine(t0, t1).length], ['Kunjungan', vToday + ' hari ini'], ['Outlet saya', myc.length]], dayAgg(7, (s) => s.u == U.n))
    + visitCard(true) + fsMid()
    + tiles2([['outlet', '➕', 'Outlet baru', 'go(\'outlet\');setTimeout(()=>outletForm(),80)', '#00b894'], ['outlet', '📍', 'Outlet & peta', 0, '#22366e'], ['pos', '📝', 'Buat order', 0, '#ff9f43'], ['abs', '🕒', 'Absen', 0, '#20bf6b'], ['retur', '↩️', 'Ambil retur', 0, '#ef4444'], ...fsTiles()])
    + `<div class="cd">${lineItem('🧾', '#ff9f43', 'Piutang outlet saya', 'tagih saat kunjungan', rp(ar), ar ? 'or' : '', "oSort='debt';go('outlet')")}${lineItem('🚶', '#22366e', 'Kunjungan bulan ini', 'check-in di outlet', vMonth)}</div>`
    + (myInv.length ? `<div class="cd"><h3>🧾 Rincian piutang outlet saya</h3>${myInv.slice(0, 8).map((s) => `<div class="row" style="align-items:flex-start"><span style="min-width:0"><b>${esc(s.cn || '')}</b> · ${esc(s.no)}<br><small class="mu">${esc(odSkuTxt(s))}</small><br><small class="${s.due < Date.now() ? 'rd bo' : ''}">${s.due < Date.now() ? '⚠️ ' : ''}${odDueTxt(s.due)}</small></span><span style="text-align:right;white-space:nowrap"><b>${rp(sOut(s))}</b></span></div>`).join('')}${myInv.length > 8 ? `<small class="mu">+${myInv.length - 8} faktur lainnya · lihat di Outlet</small>` : ''}</div>` : '')
    + (() => { if (!can('ana')) return ''; const P = reorderPlan(true).filter((x) => x.st != 'aman'); return P.length ? `<div class="cd info"><div class="row" style="margin:0"><span><b>🎯 Saran order hari ini</b><br><small>${P.length} outlet perlu dikunjungi · potensi ${rp(P.reduce((a, x) => a + x.val, 0))}</small></span><button class="gh a" onclick="ANA.tab='order';go('ana')">Lihat</button></div><small class="mu">${P.slice(0, 3).map((x) => esc(x.c.n)).join(', ')}${P.length > 3 ? '…' : ''}</small></div>` : ''; })()
    + `<details class="more"><summary>Lihat rincian</summary><div class="cd"><h3>Omzet saya 14 hari</h3>${area(dayAgg(14, (s) => s.u == U.n))}</div>`
    + `<div class="two"><div class="cd"><h3>Outlet teratas bulan ini</h3>${bars(Object.entries(perC).map(([l, v]) => ({ l, v })).sort((a, b) => b.v - a.v).slice(0, 6), rp)}</div><div class="cd"><h3>Belum dikunjungi 14 hari+</h3>${due.map((c) => `<div class="row"><span>${esc(c.n)}</span><button class="gh" onclick="go('outlet');setTimeout(()=>outletDetail('${esc(c.id)}'),50)">Lihat</button></div>`).join('') || '<p class="mu">Semua outlet sudah dikunjungi 👍</p>'}</div></div></details>`;
}

function tutupKasir() {
  const [t0, t1] = todayR(), mine = S.sales.filter((s) => s.u == U.n && s.t >= t0 && s.t <= t1), by = {};
  mine.forEach((s) => { const k = s.pay == 'Piutang' ? 'Kredit' : s.pay; by[k] = (by[k] || 0) + s.tot - (s.rtot || 0); });
  const pays = S.sales.flatMap((s) => (s.pays || []).filter((p) => p.u == U.n && p.t >= t0 && p.t <= t1)), pc = pays.filter((p) => p.m == 'Tunai').reduce((a, p) => a + p.amt, 0);
  const dp = mine.filter((s) => s.pay == 'Piutang' && (s.dpm || 'Tunai') == 'Tunai').reduce((a, s) => a + (s.dpay || 0), 0);
  const cash = (by.Tunai || 0) + pc + dp, tot = Object.values(by).reduce((a, v) => a + v, 0);
  const txt = [`REKAP KASIR — ${S.name}`, `${U.n} · ${dstr(Date.now())} ${hm(Date.now())}`, '-'.repeat(28), `Transaksi: ${mine.length}`, ...Object.entries(by).map(([k, v]) => `${k}: ${rp(v)}`), `Pelunasan piutang tunai: ${rp(pc)}`, `DP kredit tunai: ${rp(dp)}`, '-'.repeat(28), `TOTAL PENJUALAN: ${rp(tot)}`, `UANG TUNAI DI LACI: ${rp(cash)}`].join('\n');
  const m = modal(`<h3>Rekap shift · ${esc(U.n)}</h3>${row('Transaksi', mine.length)}${Object.entries(by).map(([k, v]) => row(esc(k), rp(v))).join('')}${row('Pelunasan piutang (tunai)', rp(pc))}${row('DP kredit (tunai)', rp(dp))}<hr style="border:0;border-top:1px dashed var(--bd);width:100%">${row('<b>Total penjualan</b>', rp(tot))}${row('<b>Uang tunai seharusnya di laci</b>', '<span class="gr">' + rp(cash) + '</span>')}<input id="kc" type="number" placeholder="Uang tunai dihitung (opsional)"><small id="ks" class="mu"></small><div class="fm2"><button class="gh" id="sh">Bagikan / kirim WA</button><button class="gh" id="cl">Tutup</button></div>`);
  $('#kc', m).oninput = (e) => { const d = num(e.target.value) - cash; $('#ks', m).innerHTML = e.target.value ? (d == 0 ? '<b class="gr">Pas ✓</b>' : d > 0 ? '<b class="or">Lebih ' + rp(d) + '</b>' : '<b class="rd">Kurang ' + rp(-d) + '</b>') : ''; };
  $('#sh', m).onclick = () => shareText('Rekap kasir', txt + ($('#kc', m).value ? '\nDihitung: ' + rp(num($('#kc', m).value)) : '')); $('#cl', m).onclick = () => m.close();
}

/* ============ HEAD ADMIN (pemilik aplikasi) ============ */
const HA = { d: null, stores: [], q: '', f: 'all', cfg: null, err: '', ref: null, dl: null };
const PLANS = [['trial', 'Trial'], ['bulanan', 'Bulanan'], ['3bulan', '3 Bulan'], ['tahunan', 'Tahunan'], ['premium', 'Premium'], ['lifetime', 'Lisensi Lifetime']];
const planName = (p) => (PLANS.find((x) => x[0] == p) || [p, p || '-'])[1];
const sDays = (s) => (s.exp ? calDays(s.exp) : null);
const sState = (s) => (s.status != 'active' ? 'sus' : s.plan == 'lifetime' ? 'ok' : sDays(s) == null ? 'ok' : sDays(s) < 0 ? 'exp' : sDays(s) <= 7 ? 'soon' : 'ok');
const expChip = (s) => { if (s.status == 'active' && s.plan == 'lifetime') return '<span class="chip g">Lifetime</span>'; const d = sDays(s), st = sState(s); return st == 'sus' ? '<span class="chip r">Nonaktif</span>' : d == null ? '<span class="chip">-</span>' : d < 0 ? `<span class="chip r">Habis ${-d} hr lalu</span>` : d <= 7 ? `<span class="chip o">${d == 0 ? 'berakhir hari ini' : d + ' hari lagi'}</span>` : `<span class="chip g">${d} hari lagi</span>`; };
const waLink = (no, txt) => 'https://wa.me/' + String(no || '').replace(/^0/, '62').replace(/\D/g, '') + '?text=' + encodeURIComponent(txt);
async function haLoad() {
  try {
    const [st, ss, cf, rf, dl] = await Promise.all([haApi('/api/admin/stats?tz=' + -new Date().getTimezoneOffset() / 60), haApi('/api/admin/stores'), haApi('/api/admin/cfg'), haApi('/api/admin/referrals').catch(() => null), haApi('/api/admin/dl').catch(() => null)]);
    HA.d = st; HA.stores = ss.stores; HA.cfg = cf; HA.ref = rf; HA.dl = dl; HA.err = ''; HT && hxDraw();
  } catch (e) { if (e.status == 401) { haOut(); toast('Sesi berakhir, login ulang'); } else { HA.err = e.message; R(); } }
  haPulse();
}
// ringkasan cepat hari ini (kunjungan website, buka app tanpa login, login karyawan/pemilik) — lencana di tab Aktivitas
let HPULSE = null;
async function haPulse() { try { HPULSE = await haApi('/api/admin/pulse'); const b = $('#habdg'); if (b) { const n = HPULSE.visit + HPULSE.app + HPULSE.login; b.textContent = n || ''; b.style.display = n ? '' : 'none'; } if (HA.tab == 'act') R(); } catch (e) { } }
function haOut() { HT = ''; LS.del('jpos:ht'); HA.d = null; HX.sum = null; HX.d = {}; R(); }
const fill14 = (rows) => days(14).map((d) => ({ l: d.l, v: (rows.find((r) => r.d == d.k) || {}).v || 0 }));
async function haPatch(id, body, msg) { try { await haApi('/api/admin/stores/' + id, { method: 'PATCH', body: JSON.stringify(body) }); toast(msg || 'Tersimpan'); await haLoad(); hxSum(); return true; } catch (e) { toast(e.message); } }
const haExt = (id, d) => haPatch(id, { add_days: d }, 'Masa aktif diperpanjang ' + d + ' hari');
// backup harian ke R2 (lihat backup.js) — daftar & unduh manual per toko, jaring pengaman bencana
async function haBackupLoad(sid, el) {
  try {
    const r = await haApi('/api/admin/backup?sid=' + encodeURIComponent(sid));
    el.innerHTML = r.list.length ? r.list.map((x) => `<div class="row" style="margin:4px 0"><span>${esc(x.day)} <small class="mu">· ${Math.round(x.size / 1024)} KB</small></span><button class="gh" data-dl="${esc(x.day)}">Unduh</button></div>`).join('') : '<p class="mu">Belum ada backup toko ini (backup berjalan otomatis tiap jam, 1× per hari per toko).</p>';
    $$('[data-dl]', el).forEach((b) => (b.onclick = () => haBackupDl(sid, b.dataset.dl)));
  } catch (e) { el.innerHTML = '<p class="rd">' + esc(e.message) + '</p>'; }
}
async function haBackupDl(sid, day) {
  try {
    const r = await fetch(AP + '/api/admin/backup/dl?sid=' + encodeURIComponent(sid) + '&day=' + encodeURIComponent(day), { headers: { Authorization: 'Bearer ' + HT } });
    if (!r.ok) throw new Error('Gagal mengunduh (' + r.status + ')');
    await saveFile(sid + '-' + day + '.json', await r.blob(), 'application/json');
  } catch (e) { toast(e.message); }
}
async function haBackupRun() {
  try { const r = await haApi('/api/admin/backup/run', { method: 'POST' }); toast(r.e ? r.e : 'Backup selesai: ' + r.n + ' toko baru dibackup (dari ' + r.total + ' toko aktif)' + (r.err ? ', ' + r.err + ' gagal' : '')); } catch (e) { toast(e.message); }
}
async function haCfg() { try { HA.cfg = await haApi('/api/admin/cfg', { method: 'PUT', body: JSON.stringify({ wa: $('#cw').value, price: $('#cp').value, trial_days: num($('#ctd').value) }) }); toast('Pengaturan disimpan'); } catch (e) { toast(e.message); } }
// tema layar login/registrasi (sebelum ada yang login) & tema bawaan toko baru — satu pilihan berlaku untuk SEMUA pengguna J-POS
function haThemeCard() {
  const cur = HA.cfg && HA.cfg.loginTheme ? thNorm(HA.cfg.loginTheme) : '';
  return `<div class="cd"><h3>Tema layar login</h3><small class="mu">Tema tampilan layar masuk/daftar toko (sebelum ada yang login) untuk SEMUA pengguna J-POS di semua HP. Tema toko yang sudah login tidak ikut berubah — itu diatur masing-masing pemilik toko lewat Pengaturan → Tampilan semua karyawan.</small>
<div class="mg pmg" style="margin-top:8px"><button data-ht="" class="${!cur ? 'a' : ''}"><b>Bawaan</b><small>Aksen Brand</small></button>${THEMES.map((x) => `<button data-ht="${x[0]}" class="${cur == x[0] ? 'a' : ''}"><b>${x[2]}</b>${thSw(x)}</button>`).join('')}</div></div>`;
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ht]'); if (!b || typeof HA == 'undefined' || !HA.cfg) return; haTheme(b.dataset.ht); });
async function haTheme(key) { try { HA.cfg = await haApi('/api/admin/cfg', { method: 'PUT', body: JSON.stringify({ login_theme: key }) }); toast('Tema layar login disimpan'); R(); } catch (e) { toast(e.message); } }
async function haPass() { try { await haApi('/api/admin/password', { method: 'POST', body: JSON.stringify({ user: $('#pu').value.trim(), old: $('#po').value, pass: $('#pn').value }) }); toast('Password diganti. Login ulang.'); haOut(); MODE = 'ha'; R(); } catch (e) { toast(e.message); } }
async function haAnn() { const tx = $('#an').value.trim(); if (!tx) return; try { await haApi('/api/admin/announce', { method: 'POST', body: JSON.stringify({ text: tx }) }); $('#an').value = ''; toast('Pengumuman terkirim'); } catch (e) { toast(e.message); } }
async function haStore(id) {
  const s = HA.stores.find((x) => x.id == id); let st = []; try { st = (await haApi('/api/admin/stores/' + id + '/staff')).staff; } catch (e) { }
  const ed = s.exp ? new Date(s.exp - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) : '';
  const m = modal(`<h3>${esc(s.name)}</h3><small class="mu">Kode ${esc(s.id)} · pemilik ${esc(s.owner || '')} · ${esc(s.email || '-')} · ${esc(s.phone || '-')}</small>
<div class="row"><span>Masa aktif</span>${expChip(s)}</div>
<b>Perpanjang</b><div class="wrap">${[7, 30, 90, 180, 365].map((d) => `<button class="gh a" data-d="${d}">+${d} hari</button>`).join('')}</div>
<div class="fm2"><label><small class="mu">Atau atur tanggal habis</small><input id="xd" type="date" value="${ed}"></label><label><small class="mu">Jenis langganan</small><select id="xp">${(PLANS.some((p) => p[0] == s.plan) || !s.plan ? PLANS : [[s.plan, s.plan], ...PLANS]).map((p) => `<option value="${p[0]}" ${s.plan == p[0] ? 'selected' : ''}>${p[1]}</option>`).join('')}</select></label></div>
<label><small class="mu">Tingkat paket aplikasi (fitur yang dipakai toko)</small><select id="xt">${['biasa', 'standar', 'high'].map((t) => `<option value="${t}" ${(s.tier || 'high') == t ? 'selected' : ''}>${tierName(t)}</option>`).join('')}</select></label>
<input id="xn" placeholder="Catatan (mis. sudah bayar 1 bulan)" value="${esc(s.note || '')}"><button class="pr" id="xs">Simpan tanggal, paket & catatan</button>
<b>Pengguna toko</b><div class="ov"><table>${st.map((u) => `<tr><td>${esc(u.name)}<td>${esc(ROLE[u.role] || u.role)}<td class="n"><button class="gh" data-n="${esc(u.name)}">Reset PIN</button></tr>`).join('')}</table></div>
<details id="bkd"><summary>Backup toko ini (jaring pengaman, diperbarui otomatis 1×/hari)</summary><div id="bku" style="margin-top:6px"><p class="mu">Memuat…</p></div></details>
<div class="wrap"><button class="gh ${s.status == 'active' ? 'd' : 'a'}" id="tg">${s.status == 'active' ? 'Nonaktifkan toko' : 'Aktifkan toko'}</button><button class="gh d" id="dl">Hapus permanen</button><button class="gh" id="cx">Tutup</button></div>`, 'w');
  $$('[data-d]', m).forEach((b) => (b.onclick = async () => { if (await haExt(id, +b.dataset.d)) m.close(); }));
  $('#xs', m).onclick = async () => { const v = $('#xd', m).value, body = { plan: $('#xp', m).value, tier: $('#xt', m).value, note: $('#xn', m).value }; if (v) body.exp = new Date(v + 'T23:59:59').getTime(); if (await haPatch(id, body)) m.close(); };
  $$('[data-n]', m).forEach((b) => (b.onclick = async () => { const v = await hxAsk({ t: 'PIN baru untuk ' + esc(b.dataset.n), ok: 'Ganti PIN', fields: [{ id: 'p', l: 'PIN (4–8 angka)', type: 'tel' }], check: (x) => (/^\d{4,8}$/.test(x.p) ? '' : 'PIN harus 4–8 angka') }), p = v && v.p; if (!p) return; try { await haApi('/api/admin/stores/' + id + '/resetpin', { method: 'POST', body: JSON.stringify({ name: b.dataset.n, pin: p }) }); toast('PIN direset'); } catch (e) { toast(e.message); } }));
  $('#tg', m).onclick = async () => { if (!(await hxAsk(s.status == 'active' ? { t: 'Nonaktifkan toko ini?', d: esc(s.name) + ' tidak bisa dipakai sampai diaktifkan lagi. Datanya tetap tersimpan.', ok: 'Nonaktifkan', danger: 1 } : { t: 'Aktifkan toko ini?', d: esc(s.name), ok: 'Aktifkan' }))) return; if (await haPatch(id, { status: s.status == 'active' ? 'suspended' : 'active' })) m.close(); };
  $('#dl', m).onclick = async () => { if (!(await hxAsk({ t: 'Hapus toko permanen?', d: `Semua data <b>${esc(s.name)}</b> dihapus dan tidak bisa dikembalikan. Ketik kode toko <b>${esc(id)}</b> untuk melanjutkan.`, ok: 'Hapus permanen', danger: 1, fields: [{ id: 'k', l: 'Kode toko' }], check: (x) => (x.k.trim() == id ? '' : 'Kode toko tidak cocok') }))) return; try { await haApi('/api/admin/stores/' + id, { method: 'DELETE' }); m.close(); toast('Toko dihapus'); haLoad(); hxAfter('dup'); } catch (e) { toast(e.message); } };
  $('#cx', m).onclick = () => m.close();
  const bkd = $('#bkd', m); bkd.ontoggle = () => { if (bkd.open) haBackupLoad(id, $('#bku', m)); };
}

async function haShip() { const v = (i) => +$('#' + i).value; try { HA.cfg = await haApi('/api/admin/cfg', { method: 'PUT', body: JSON.stringify({ ship_base: v('s1'), ship_per_m: v('s2'), ship_road: v('s3'), ship_min: v('s4'), ship_max_km: v('s5'), ship_round: v('s6') }) }); toast('Tarif ongkir disimpan'); R(); } catch (e) { toast(e.message); } }

/* ---------- Head Admin: pantau pengunjung & aktivitas ---------- */
const HAA = { d: null, typ: '', q: '', f: '', t: null };
async function haAct() {
  try { HAA.d = await haApi('/api/admin/activity?typ=' + HAA.typ + '&q=' + encodeURIComponent(HAA.q)); } catch (e) { if (e.status == 401) return haOut(); toast(e.message); }
  if (hxTab() == 'act') hxDraw();
}
const PGN = (p) => ({ beli: 'Pembelian', kas: 'Buku Kas', kirim: 'Pengantaran', perm: 'Hak Akses', aud: 'Audit Lapangan', dash: 'Beranda', pos: 'Kasir', onl: 'Pesanan Meja', prod: 'Produk', outlet: 'Outlet', meja: 'Meja', ana: 'Analisa', lap: 'Laporan', keu: 'Keuangan', jur: 'Jurnal', abs: 'Absensi', chat: 'Chat', usr: 'Pengguna', set: 'Pengaturan', his: 'Riwayat', ha: 'Panel Head Admin', login: 'Baru login', 'b:home': 'Beranda belanja', 'b:search': 'Mencari produk', 'b:prod': 'Lihat produk', 'b:store': 'Lihat toko', 'b:cart': 'Keranjang', 'b:ord': 'Pesanan', 'b:feed': 'Feed Untukmu', 'b:acc': 'Akun', 'b:chat': 'Chat' }[p] || p || '-');
function haActView() {
  const d = HAA.d; if (!d) return '<div class="cd"><p class="mu">Memuat aktivitas…</p></div>';
  const q = HAA.q.trim();
  const sbox = `<div class="srch"><input id="aq" placeholder="Cari toko, atau ketik kata untuk mencari aktivitas…" value="${esc(HAA.q)}" onkeydown="if(event.key=='Enter'){HAA.q=this.value;haAct()}"><button class="gh" onclick="HAA.q=$('#aq').value;haAct()"></button></div>`;
  if (d.search) return `<div class="cd"><h3>Hasil pencarian “${esc(q)}”</h3>${sbox}<button class="gh" onclick="HAA.q='';haAct()">← Kembali ke ringkasan</button></div><div class="cd">${d.log.map(haLogRow).join('') || '<small class="mu">Tidak ada hasil.</small>'}</div>`;
  const on = d.online, by = (r) => on.filter((x) => (x.role || x.typ) == r).length;
  const tod = {}; d.today.forEach((x) => (tod[x.role || x.typ] = (tod[x.role || x.typ] || 0) + x.n));
  const hours = Array.from({ length: 24 }, (_, h) => ({ l: String(h).padStart(2, '0'), v: (d.hourly.find((x) => +x.h == h) || {}).n || 0 }));
  const act = d.stores.filter((s) => s.n24 > 0).length, tot24 = d.stores.reduce((a, s) => a + s.n24, 0) + (d.buyers.n24 || 0);
  const fl = HAA.f.toLowerCase(), L = d.stores.filter((s) => !fl || (s.name + s.id).toLowerCase().includes(fl));
  const row = (id, nm, sub, n24, u24, on_n, last) => `<button class="halr hact" onclick="haActStore('${esc(id)}')"><em class="${on_n ? 'live' : n24 ? 'near' : ''}"></em><span><b>${esc(nm)}</b><small>${esc(sub)}</small></span><span class="r"><b>${n24}</b><small>aktivitas 24 jam</small><small>${u24} pengguna${on_n ? ' · <b class="gr">' + on_n + ' online</b>' : ''} · ${last ? agoTxt(last) : 'belum ada'}</small></span></button>`;
  return `<div class="cd hero"><small>Sedang online (5 menit terakhir)</small><h2>${on.length} orang</h2><small>${['pembeli', 'owner', 'admin', 'kasir', 'sales', 'akuntan'].filter(by).map((r) => by(r) + ' ' + r).join(', ') || 'Belum ada yang online'}</small></div>
${HPULSE ? `<div class="cd"><h3>Hari ini</h3>${kpi([['Kunjungan website', HPULSE.visit], ['Buka app (belum login)', HPULSE.app], ['Login (karyawan + pemilik)', HPULSE.login]])}</div>` : ''}
${kpi([['Toko aktif 24 jam', act + ' / ' + d.stores.length], ['Total aktivitas 24 jam', tot24.toLocaleString('id-ID')], ...Object.entries(tod).slice(0, 4).map(([r, n]) => [r[0].toUpperCase() + r.slice(1) + ' aktif', n])])}
<div class="cd"><h3>Aktivitas per jam (24 jam)</h3>${vbars24(hours, new Date().getHours())}</div>
<div class="cd"><div class="row" style="margin:0"><h3 style="margin:0">Aktivitas per toko</h3><small class="mu">ketuk toko → pengguna → log</small></div>
<div class="srch" style="margin-top:8px"><input id="af" placeholder="Filter nama / kode toko" value="${esc(HAA.f)}" oninput="HAA.f=this.value;haFilt()"><button class="gh" onclick="HAA.q=$('#af').value;HAA.f='';haAct()" title="Cari di seluruh log aktivitas">Cari log</button></div>
<div class="hal" id="haal">${(d.buyers.n24 || d.buyers.last) ? row('-buyer', 'Pembeli (Belanja)', 'pasar online', d.buyers.n24 || 0, d.buyers.u24 || 0, on.filter((x) => x.typ == 'buyer').length, d.buyers.last) : ''}${L.map((s) => row(s.id, s.name, s.id + ' · ' + tierName(s.tier), s.n24, s.u24, s.on_n, s.last)).join('') || '<small class="mu">Tidak ada toko.</small>'}</div></div>`;
}
let HAAFT = 0;
function haFilt() { clearTimeout(HAAFT); HAAFT = setTimeout(() => { const e = $('#haal'); if (e) { const sc = e.scrollTop; R(); const f = $('#af'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } } }, 250); }
const haLogRow = (a) => `<div class="je"><small>${tstr(a.t)} · <b>${esc(a.name)}</b>${a.sn ? ' · ' + esc(a.sn) : ''}</small><p><span>${esc(a.act)}</span><small class="mu">${esc(a.det || '')}</small></p></div>`;
// rincian satu toko → daftar pengguna; ketuk pengguna → log aktivitasnya
async function haActStore(sid, user) {
  const m = modal('<p class="mu">Memuat…</p>', 'w');
  try {
    const d = await haApi('/api/admin/activity?sid=' + encodeURIComponent(sid) + (user ? '&user=' + encodeURIComponent(user) : '')), nm = (d.store && d.store.name) || sid, on = new Set(d.online.map((x) => x.name));
    m.querySelector('.dg').innerHTML = user
      ? `<div class="row" style="margin:0"><span><button class="gh" id="bk">←</button> <b>${esc(user)}</b> <small class="mu">· ${esc(nm)}</small></span><button class="hx-ib" id="x" aria-label="Tutup">${hi('x')}</button></div><small class="mu">${d.log.length} aktivitas terakhir</small><div class="hal">${d.log.map(haLogRow).join('') || '<small class="mu">Belum ada aktivitas.</small>'}</div>`
      : `<div class="row" style="margin:0"><span><h3 style="margin:0">${esc(nm)}</h3><small class="mu">${d.store && d.store.owner ? esc(d.store.owner) + ' · ' : ''}${d.users.length} pengguna tercatat</small></span><button class="hx-ib" id="x" aria-label="Tutup">${hi('x')}</button></div>
<h4 style="margin:12px 0 4px">Pengguna</h4><div class="hal" style="max-height:38vh">${d.users.map((u) => { const p = d.online.find((x) => x.name == u.name); return `<button class="halr hact" data-u="${esc(u.name)}"><em class="${p ? 'live' : (Date.now() - u.last < 864e5 ? 'near' : '')}"></em><span><b>${esc(u.name)}</b><small>${p ? '<b class="gr">online</b> · ' + esc(PGN(p.page)) : 'terakhir ' + agoTxt(u.last)}</small></span><span class="r"><b>${u.n24}</b><small>aktivitas 24 jam</small><small>${u.n} total</small></span></button>`; }).join('') || '<small class="mu">Belum ada aktivitas.</small>'}</div>
<h4 style="margin:12px 0 4px">Aktivitas terbaru toko</h4><div class="hal" style="max-height:30vh">${d.log.map(haLogRow).join('') || '<small class="mu">Belum ada.</small>'}</div>`;
    $('#x', m).onclick = () => m.close(); const bk = $('#bk', m); if (bk) bk.onclick = () => { m.close(); haActStore(sid); };
    $$('[data-u]', m).forEach((b) => (b.onclick = () => { m.close(); haActStore(sid, b.dataset.u); }));
  } catch (e) { m.close(); toast(e.message); }
}
