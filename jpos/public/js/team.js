'use strict';
/* ============ PENGGUNA ============ */
const LOWROLES = () => lowRoles();
const newRoles = () => (U.r == 'owner' ? [...LOWROLES(), 'akuntan', 'admin'] : LOWROLES());
const canEditUser = (u) => u.name == U.n || (u.role != 'owner' && (U.r == 'owner' || LOWROLES().includes(u.role)));
const ROLEDESC = { owner: 'Semua fitur, atur kredit outlet, modal, profil toko', admin: 'Kasir, produk & stok, outlet, laporan, kelola kasir/sales', akuntan: 'Keuangan, jurnal, laporan (tanpa transaksi jual)', kasir: 'Transaksi kasir, riwayat sendiri, absensi', spg: 'Penjaga toko: jual produk, tugas kebersihan harian, target omzet & item fokus, insentif', kanvas: 'Muat barang ke mobil, jual tunai/kredit langsung ke outlet, balik barang, rekap & setor', sales: 'Order ke outlet langsung jadi nota, check-in kunjungan & peta, absensi', sales_to: 'Taking order murni: kunjungan RKS F1–F4, order masuk antrean cetak admin, No Order, analisa potensi', dropping: 'Pengantaran barang order sales, tagih saat tiba, check-in/out outlet', barista: 'Proses pesanan/menu, lihat stok bahan baku, absensi', pelayan: 'Input/antar pesanan ke meja, lihat pesanan online & meja, absensi' };
const rolesOpt = (sel) => (newRoles().includes(sel) ? newRoles() : [sel, ...newRoles()]).map((r) => `<option value="${r}" ${sel == r ? 'selected' : ''}>${ROLE[r]}</option>`).join('');
const staffList = () => (S.srv ? S.staff : S.users.map((u) => ({ name: u.n, role: u.r })));
async function loadStaff() { if (!S.srv || !canNet()) return; try { S.staff = (await api('/api/staff')).staff; save(); const el = $('#stf'); if (el) el.innerHTML = stfH(); } catch (e) { toast(e.message); } }
const stfH = () => `<div class="stfl">${staffList().map((u, i) => `<div class="stf1"><b>${esc(u.name)}${u.name == U.n ? ' <span class="chip">Anda</span>' : ''}</b><span class="stfr">${S.srv && u.name != U.n && canEditUser(u) ? `<select onchange="setRole(${i},this.value)">${rolesOpt(u.role)}</select>` : `<span class="chip">${esc(ROLE[u.role] || u.role)}</span>`}</span><span class="stfa">${canEditUser(u) ? `<button class="gh" onclick="resetPin(${i})">Ubah PIN</button>${u.name != U.n ? ` <button class="gh d" onclick="delUser(${i})">Hapus</button>` : ''}` : ''}</span></div>`).join('')}</div>`;
VW.usr = () => `<div class="cd"><h3>Kode toko</h3><div class="row"><b style="font-size:22px;letter-spacing:2px">${esc(SID)}</b><button class="gh" onclick="shareText('Kode toko','Kode toko ${esc(SID)} — buka aplikasi J-POS, pilih Masuk, lalu isi kode toko, nama, dan PIN Anda.')">Bagikan</button></div><small class="mu">Staf masuk dengan kode ini + nama + PIN yang Anda buat di bawah.${S.srv ? '' : ' (Toko lokal: data hanya di perangkat ini.)'}</small></div>
<div class="cd usrf"><h3>Tambah pengguna</h3>${S.srv && S.lim ? `<small class="mu">Paket ${esc(S.tn || '')}: ${staffList().length} dari ${S.lim} pengguna terpakai.</small>` : ''}<div class="fm" style="margin-top:8px"><input id="un" placeholder="Nama (untuk login)" autocomplete="off"><select id="ux">${rolesOpt('kasir')}</select><input id="up" type="password" inputmode="numeric" maxlength="8" placeholder="PIN 4–8 angka" autocomplete="off"><button class="pr" onclick="addUser()">Tambah pengguna</button></div>${toMigH()}<details class="legd"><summary>Apa bedanya tiap peran?</summary><div class="rld">${['owner', 'admin', 'akuntan', ...LOWROLES()].map((r) => `<div><b>${ROLE[r]}</b><small class="mu">${ROLEDESC[r]}</small></div>`).join('')}</div></details></div>
<div class="cd"><div class="row" style="margin:0 0 6px"><h3 style="margin:0">Daftar pengguna</h3>${S.srv ? '<button class="gh" onclick="loadStaff()">Segarkan</button>' : ''}</div><div id="stf">${stfH()}</div></div>`;
VW.usr.after = loadStaff;
async function addUser() {
  const n = $('#un').value.trim(), p = $('#up').value, r = $('#ux').value;
  if (!/^[\p{L}\p{N} ._-]{2,40}$/u.test(n)) return toast('Nama 2–40 karakter (huruf/angka)'); if (!/^\d{4,8}$/.test(p)) return toast('PIN harus 4–8 angka');
  if (staffList().some((u) => u.name.toLowerCase() == n.toLowerCase())) return toast('Nama sudah dipakai');
  try { if (S.srv) await post('/api/staff', { name: n, role: r, pin: p }); else S.users.push({ n, r, h: await sha(SID + ':' + n.toLowerCase() + ':' + p) }); } catch (e) { return toast(e.message); }
  toast('Pengguna ditambahkan'); save(); S.srv ? await loadStaff() : R(); $('#un').value = ''; $('#up').value = '';
}
async function resetPin(i) {
  const u = staffList()[i], p = prompt('PIN baru untuk ' + u.name + ' (4–8 angka):'); if (p == null) return; if (!/^\d{4,8}$/.test(p)) return toast('PIN harus 4–8 angka');
  try { if (S.srv) await api('/api/staff/' + encodeURIComponent(u.name), { method: 'PATCH', body: JSON.stringify({ pin: p }) }); else { const x = S.users.find((y) => y.n == u.name); x.h = await sha(SID + ':' + x.n.toLowerCase() + ':' + p); save(); } toast('PIN diubah'); } catch (e) { toast(e.message); }
}
async function setRole(i, r) { const u = staffList()[i]; try { await api('/api/staff/' + encodeURIComponent(u.name), { method: 'PATCH', body: JSON.stringify({ role: r }) }); toast('Peran diubah'); loadStaff(); } catch (e) { toast(e.message); loadStaff(); } }
async function delUser(i) {
  const u = staffList()[i]; if (!confirm('Hapus pengguna ' + u.name + '?')) return;
  try { if (S.srv) await api('/api/staff/' + encodeURIComponent(u.name), { method: 'DELETE' }); else S.users = S.users.filter((x) => x.n != u.name); toast('Dihapus'); save(); S.srv ? loadStaff() : R(); } catch (e) { toast(e.message); }
}
function changeMyPin() {
  const m = modal(`<h3>Ubah PIN saya</h3><input id="p0" type="password" inputmode="numeric" placeholder="PIN lama"><input id="p1" type="password" inputmode="numeric" maxlength="8" placeholder="PIN baru (4–8 angka)"><button class="pr" id="ok">Simpan</button>`);
  $('#ok', m).onclick = async () => {
    const a = $('#p0', m).value, b = $('#p1', m).value; if (!/^\d{4,8}$/.test(b)) return toast('PIN baru harus 4–8 angka');
    try {
      if (S.srv) { if (!canNet()) return toast('Butuh internet untuk mengubah PIN'); await post('/api/me/pin', { old: a, pin: b }); }
      const u = S.users.find((x) => x.n == U.n);
      if (!S.srv) { if (u.pin ? u.pin != a : u.h != (await sha(SID + ':' + u.n.toLowerCase() + ':' + a))) return toast('PIN lama salah'); }
      if (u) { delete u.pin; u.h = await sha(SID + ':' + U.n.toLowerCase() + ':' + b); } save(); m.close(); toast('PIN diubah');
    } catch (e) { toast(e.message); }
  };
}

/* ============ ABSENSI ============ */
function attRecap(f, t) {
  const m = {}, jn = String(S.set.jin || '08:00').split(':'), lim = +jn[0] * 60 + +jn[1] + 10;
  for (const a of S.att) {
    if (a.t < f || a.t > t) continue; const u = m[a.u] || (m[a.u] = { u: a.u, d: {}, visits: 0 });
    if (a.k == 'vout') continue; if (a.k == 'visit') { u.visits++; continue; }
    const d = u.d[dkey(a.t)] || (u.d[dkey(a.t)] = { in: 0, out: 0 });
    if (a.k == 'in' && (!d.in || a.t < d.in)) d.in = a.t; if (a.k == 'out' && a.t > d.out) d.out = a.t;
  }
  return Object.values(m).map((u) => { let days = 0, late = 0, hours = 0; for (const d of Object.values(u.d)) { if (!d.in) continue; days++; const dt = new Date(d.in); const jj = String(typeof jinOf == 'function' ? jinOf(u.u, d.in) : S.set.jin || '08:00').split(':'); if (dt.getHours() * 60 + dt.getMinutes() > +jj[0] * 60 + +jj[1] + 10) late++; if (d.out > d.in) hours += (d.out - d.in) / 36e5; } return { u: u.u, days, late, hours, visits: u.visits }; }).sort((a, b) => a.u.localeCompare(b.u));
}
const myToday = () => S.att.filter((a) => a.u == U.n && (a.k == 'in' || a.k == 'out') && dkey(a.t) == dkey(Date.now())).sort((a, b) => a.t - b.t);
async function clock(kind) {
  const td = myToday(), last = td[td.length - 1];
  if (kind == 'in' && last && last.k == 'in') return toast('Anda sudah absen masuk ' + hm(last.t));
  if (kind == 'out' && (!last || last.k == 'out')) return toast('Belum absen masuk');
  const anti = antiOn(), geo = S.set.glat != null && ['kasir', 'akuntan', 'admin'].includes(U.r);
  toast('Memverifikasi jam & lokasi…', 2500);
  const pr = await proof({ selfie: true, needPos: anti }); if (pr.err) return alertBox(pr.err, 'Absen ditolak'); // selfie WAJIB: kamera langsung, tidak bisa dari galeri
  const fc = await faceCheck(pr.ph); if (!fc.ok) return alertBox(fc.err, 'Absen ditolak');
  const fx = pr.fx.slice(); if (fc.baru) fx.push('wajah-baru');
  if (geo && pr.lat != null) { const d = haversine(pr.lat, pr.lng, S.set.glat, S.set.glng); if (d > (S.set.grad || 200)) { if (anti) return alertBox('Anda ' + distStr(d) + ' dari lokasi toko (batas ' + distStr(S.set.grad || 200) + '). Absen hanya bisa di toko.', 'Absen ditolak'); if (!confirm('Anda ' + distStr(d) + ' dari lokasi toko. Tetap absen?')) return; fx.push('lokasi'); } }
  emit(kind, { lat: pr.lat, lng: pr.lng, acc: pr.acc, on: pr.on, sk: pr.sk, fx: fxs(fx), ph: pr.ph || undefined, fm: fc.fm, note: ($('#an') || {}).value ? $('#an').value.trim() : pr.lat != null ? '' : 'tanpa GPS' }, pr.t);
  if (typeof trackSync == 'function') setTimeout(trackSync, 300); // mulai / hentikan pantau lokasi latar sesuai absen masuk / pulang
  toast((fc.baru ? 'Wajah Anda terdaftar · ' : fc.fm != null ? 'Wajah cocok ✓ · ' : '') + (kind == 'in' ? 'Absen masuk ' + hm(pr.t) + (lateMin() > 0 ? ' (terlambat)' : '') : 'Absen pulang ' + hm(pr.t))); R();
}
const lateMin = () => { const jn = String(typeof jinOf == 'function' ? jinOf(U.n) : S.set.jin || '08:00').split(':'), n = new Date(); return n.getHours() * 60 + n.getMinutes() - (+jn[0] * 60 + +jn[1] + 10); };
VW.abs = () => {
  const td = myToday(), last = td[td.length - 1], inn = last && last.k == 'in', mgr = MGR(U.r);
  const names = [...new Set([...staffList().map((u) => u.name), ...S.att.map((a) => a.u)])].sort();
  const board = names.map((n) => { const t = S.att.filter((a) => a.u == n && (a.k == 'in' || a.k == 'out') && dkey(a.t) == dkey(Date.now())).sort((a, b) => a.t - b.t), i = t.find((x) => x.k == 'in'), o = [...t].reverse().find((x) => x.k == 'out'); return [n, i, o && (!i || o.t > i.t) ? o : null]; });
  const mine = Object.entries(S.att.filter((a) => a.u == U.n && (a.k == 'in' || a.k == 'out')).reduce((g, a) => { (g[dkey(a.t)] = g[dkey(a.t)] || []).push(a); return g; }, {})).sort().reverse().slice(0, 14);
  return (typeof myCal == 'function' ? myCal() : '') + `<div class="cd"><h3>Absensi saya · ${dstr(Date.now())}</h3><div class="row"><span>Status</span><b class="${inn ? 'gr' : 'mu'}">${inn ? 'Masuk ' + hm(last.t) : last ? 'Pulang ' + hm(last.t) : 'Belum absen'}</b></div><input id="an" placeholder="Catatan (opsional)"><div class="fm2" style="margin-top:8px"><button class="pr" ${inn ? 'disabled' : ''} onclick="clock('in')">Absen masuk</button><button class="pr" style="background:linear-gradient(135deg,#ff9f43,#ff5d73)" ${inn ? '' : 'disabled'} onclick="clock('out')">Absen pulang</button></div><small class="mu">Jam masuk ${esc(S.set.jin || '08:00')} (toleransi 10 menit). Lokasi GPS dicatat saat absen.</small></div>
${mgr ? `<div class="cd"><h3>Kehadiran hari ini</h3><table>${board.map((r) => `<tr><td>${esc(r[0])}<td>${r[1] ? '<span class="chip g">Masuk ' + hm(r[1].t) + '</span>' + (r[1].ph ? ` <img src="${r[1].ph}" alt="" style="width:30px;border-radius:6px;vertical-align:middle">` : '') + (fxTxt(r[1]).length ? ' <span class="chip o" title="' + esc(fxTxt(r[1]).join(', ')) + '">⚠</span>' : '') : '<span class="chip r">Belum hadir</span>'}<td>${r[2] ? 'Pulang ' + hm(r[2].t) : ''}<td><button class="gh" style="padding:4px 8px" onclick="faceView('${esc(r[0])}')">${(S.face || {})[r[0]] ? '🙂 Wajah' : '— belum'}</button></tr>`).join('') || '<tr><td class="mu">Belum ada karyawan</tr>'}</table></div>${perBar()}${secH(RPT.absen(PF, PT)[0])}<div class="cd"><div class="wrap"><button class="gh" onclick="RT='absen';expXlsx('cur')">⬇ Rekap Excel</button><button class="gh" onclick="RT='absen';expPdf('cur')">Rekap PDF</button></div></div>` : ''}
<div class="cd"><h3>Riwayat saya</h3><table>${mine.map(([k, a]) => { const i = a.find((x) => x.k == 'in'), o = [...a].reverse().find((x) => x.k == 'out'); return `<tr><td>${k.split('-').reverse().join('/')}<td>${i ? hm(i.t) : '-'}<td>${o ? hm(o.t) : '-'}<td class="n">${i && o && o.t > i.t ? ((o.t - i.t) / 36e5).toFixed(1) + ' jam' : ''}</tr>`; }).join('') || '<tr><td class="mu">Belum ada riwayat</tr>'}</table></div>`;
};

/* ============ CHAT (antar pengguna, antar toko) ============ */
// CH.open: true selagi ikon chat mengambang (lihat chatBubble di bawah) sedang dibuka — dipakai supaya chatLoad/chatPoll
// tahu chat sedang aktif dilihat walau V (halaman) bukan 'chat' (mis. kasir sedang buka chat lewat ikon mengambang di
// halaman Kasir). chatBubRepaint: dipasang chatBubbleOpen() selagi modal mengambang terbuka, dipanggil chatSwitch()
// supaya tab & isi modal ikut ganti saat pindah ruang (Tim toko / Semua toko / Pesan toko lain).
const CH = { room: 'tk', msgs: [], last: 0, unread: 0, peer: null, timer: null, bg: null, dms: [], open: false };
let chatBubRepaint = null;
const roomKey = () => CH.room;
function stopChat() { clearInterval(CH.timer); clearInterval(CH.bg); CH.timer = CH.bg = null; CH.unread = 0; }
async function chatFlush() { // kirim pesan yang tertunda saat offline
  while (S.cq && S.cq.length) { const m = S.cq[0]; try { await post('/api/chat', { room: m.room, text: m.text }); S.cq.shift(); } catch (e) { if (e.net) return; S.cq.shift(); } }
}
function chatPoll(start) {
  if (!S || !S.srv) return; if (start && !CH.bg) CH.bg = setInterval(() => chatPoll(), 20000);
  if (!canNet() || !TK()) return;
  const viewing = (r) => CH.room == r && (V == 'chat' || CH.open); // ruang yang sedang benar-benar dilihat (halaman atau ikon mengambang) tidak dihitung "belum dibaca"
  Promise.all(['tk', 'net'].map((r) => api('/api/chat?room=' + r + '&since=' + (S.cs[r] || 0)).then((x) => x.m.filter((m) => !(m.sid == SID && m.un == U.n)).length).catch(() => 0))).then(([a, b]) => { CH.unread = (viewing('tk') ? 0 : a) + (viewing('net') ? 0 : b); const el = $('#nb-chat'); if (el) { el.textContent = CH.unread; el.style.display = CH.unread ? 'grid' : 'none'; } chatBubbleBadge(); });
}
const bubH = (m) => { const me = m.sid == SID && m.un == U.n, hq = m.sid == 'hq'; return `<div class="bub ${me ? 'me' : ''} ${hq ? 'hq' : ''}"><small>${me ? 'Saya' : esc(m.un) + (m.sid != SID ? ' · ' + esc(m.sn) : '')} · ${hm(m.t)}${m.pending ? ' ⏳' : ''}</small>${esc(m.tx)}</div>`; };
VW.chat = () => {
  if (!S.srv) return `<div class="cd"><h3>Chat</h3><p class="mu">Chat memerlukan toko yang terdaftar di server. Daftarkan toko dengan koneksi internet.</p></div>`;
  return `<div class="cd"><div class="seg" style="margin-top:0"><button class="${CH.room == 'tk' ? 'a' : ''}" onclick="chatRoom('tk')">Tim toko & Admin</button><button class="${CH.room == 'net' ? 'a' : ''}" onclick="chatRoom('net')">Semua toko</button><button class="${CH.room.startsWith('dm:') ? 'a' : ''}" onclick="chatDm()">Pesan toko lain</button></div>
<small class="mu" id="chh"></small><div class="chat" id="chm"></div><div class="cin"><input id="chi" placeholder="Tulis pesan…" maxlength="500" onkeydown="if(event.key=='Enter')chatSend()"><button onclick="chatSend()">Kirim</button></div></div>`;
};
VW.chat.after = () => { if (!S.srv) return; chatLoad(true); clearInterval(CH.timer); CH.timer = setInterval(() => { if (V == 'chat') chatLoad(false); else clearInterval(CH.timer); }, 4000); };
// ganti ruang chat & muat ulang — dipakai baik oleh halaman Chat biasa maupun ikon chat mengambang (lihat chatBubbleOpen)
function chatSwitch(r) { CH.room = r; CH.msgs = []; CH.last = 0; CH.peer = null; if (CH.open && chatBubRepaint) { chatBubRepaint(); chatLoad(true); } R(); }
function chatRoom(r) { chatSwitch(r); }
async function chatDm() {
  let dms = []; try { dms = (await api('/api/chat/rooms')).rooms; } catch (e) { }
  const m = modal(`<h3>Pesan ke toko lain</h3>${dms.map((d) => `<button class="gh" style="text-align:left" data-r="${esc(d.room)}">💬 ${esc(d.name)}</button>`).join('')}<input id="dc" placeholder="Kode toko tujuan"><button class="pr" id="ok">Buka percakapan</button><small class="mu">Minta kode toko dari pemilik toko lain (menu Pengguna → Kode toko).</small>`);
  const go = (r) => { m.close(); chatSwitch(r); };
  $$('[data-r]', m).forEach((b) => (b.onclick = () => go(b.dataset.r))); $('#ok', m).onclick = () => { const c = $('#dc', m).value.trim().toLowerCase(); if (!/^[a-z0-9]{6,20}$/.test(c)) return toast('Kode toko tidak valid'); go('dm:' + c); };
}
async function chatLoad(first) {
  if (!canNet()) { const h = $('#chh'); if (h) h.textContent = 'Offline — pesan akan terkirim saat online'; return; }
  const room = CH.room;
  try {
    const r = await api('/api/chat?room=' + encodeURIComponent(room) + '&since=' + (first ? 0 : CH.last)); if (room != CH.room || !(V == 'chat' || CH.open)) return;
    if (first) CH.msgs = []; r.m.forEach((m) => { CH.msgs.push(m); CH.last = Math.max(CH.last, m.seq); }); if (r.peer) CH.peer = r.peer;
    const el = $('#chm'); if (!el) return; const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (first || r.m.length) { el.innerHTML = CH.msgs.map(bubH).join('') + (S.cq || []).filter((x) => x.room == room).map((x) => bubH({ sid: SID, un: U.n, sn: S.name, t: x.t, tx: x.text, pending: 1 })).join('') || '<small class="mu">Belum ada pesan. Mulai percakapan!</small>'; if (first || near) el.scrollTop = el.scrollHeight; }
    const h = $('#chh'); if (h) h.textContent = room == 'tk' ? 'Percakapan tim ' + (S.name || '') + ' · juga dibaca & dibalas Head Admin (follow up perpanjangan paket bisa di sini)' : room == 'net' ? 'Percakapan terbuka seluruh toko pengguna J-POS — jaga etika, jangan bagikan data rahasia' : 'Percakapan pribadi dengan ' + (CH.peer ? CH.peer.name : room.slice(3));
    if (CH.last) { S.cs[room] = CH.last; save(); } chatPoll();
  } catch (e) { const h = $('#chh'); if (h) h.textContent = e.message; }
}
async function chatSend() {
  const i = $('#chi'), tx = i.value.trim(); if (!tx) return; i.value = '';
  if (!canNet()) { S.cq.push({ room: CH.room, text: tx, t: Date.now() }); save(); toast('Offline: pesan dikirim saat online'); return chatLoad(true); }
  try { await post('/api/chat', { room: CH.room, text: tx }); await chatLoad(false); const el = $('#chm'); if (el) el.scrollTop = el.scrollHeight; } catch (e) { i.value = tx; toast(e.message); }
}

/* ---- tombol chat: menempel di bar atas (v227) ----
   Dulu melayang di kanan bawah dan menutupi nominal / tombol. Sekarang digambar bersama header (lihat R() di main.js),
   jadi selalu terlihat tetapi tidak pernah berada di atas isi halaman. Ketuk → jendela chat yang SAMA seperti halaman Chat. */
const chatOn = () => !!(U && S && S.srv && MODE != 'buyer' && !(HT && MODE == 'ha') && V != 'chat' && can('chat'));
const chatBtnH = () => (chatOn() ? `<button class="bellbtn" id="chatbub" onclick="chatBubbleOpen()" aria-label="Chat" title="Chat">${ico('chat')}<em class="hbdg" id="cbub-n" style="display:none"></em></button>` : '');
function chatBubbleSync() { chatBubbleBadge(); }
function chatBubbleBadge() { const n = $('#cbub-n'); if (n) { n.textContent = CH.unread; n.style.display = CH.unread ? 'grid' : 'none'; } }
function chatBubbleOpen() {
  if (!S.srv) return toast('Chat memerlukan toko yang terdaftar di server');
  CH.open = true;
  const m = modal(`<div class="row" style="margin:0"><h3 style="margin:0">💬 Chat</h3><button class="gh" id="cbx">✕</button></div><div id="cbw">${VW.chat()}</div>`);
  $('#cbx', m).onclick = () => m.close();
  chatBubRepaint = () => { const w = $('#cbw', m); if (w) w.innerHTML = VW.chat(); };
  chatLoad(true);
  const tm = setInterval(() => { if (!document.body.contains(m)) return clearInterval(tm); chatLoad(false); }, 4000);
  m.onclose = () => { CH.open = false; chatBubRepaint = null; clearInterval(tm); chatPoll(); chatBubbleSync(); };
}

/* ============ PENGATURAN ============ */
// alamat server disamarkan di layar (semua peran bisa menguji koneksi, hanya pemilik yang bisa membuka alamat lengkapnya)
const maskUrl = (u) => { const m = String(u || '').match(/^(https?:\/\/)?([^/:]+)/); if (!m) return 'belum diatur'; const p = m[2].split('.'); return p[0].slice(0, 3) + '•••••' + (p[0].length > 6 ? p[0].slice(-2) : '') + (p.length > 2 ? '.•••' : '') + '.' + p.slice(-2).join('.'); };
const srvRow = () => row('Alamat', `<code style="font-size:12.5px">${esc(maskUrl(AP || location.origin))}</code>`) + `<div class="row"><small class="mu" id="svt">${S.srv ? 'Terakhir sinkron ' + (SY.last ? hm(SY.last) : 'belum pada sesi ini') : 'Toko lokal'}</small><button class="gh" onclick="srvTest()">Uji koneksi</button></div>`;
async function srvTest() { const el = $('#svt'); if (!el) return; el.className = 'mu'; el.textContent = 'Menguji…'; const t = Date.now(); try { const r = await fetch(AP + '/api/ping', { cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined }); if (!r.ok) throw 0; el.className = 'gr'; el.textContent = 'Terhubung · ' + (Date.now() - t) + ' ms'; } catch (e) { el.className = 'rd'; el.textContent = navigator.onLine ? 'Server tidak menjawab. Coba lagi sebentar' : 'HP sedang tidak ada internet'; } }
VW.set = () => {
  const adm = U.r == 'owner', th = modeNow();
  if (!adm) return `<div class="cd"><h3>Akun</h3>${row('Toko', esc(S.name))}${row('Pengguna', esc(roleLbl(U.n, U.r)))}${row('Kode toko', '<b>' + esc(SID) + '</b> <button class="gh" style="margin-left:6px" onclick="copyTx(SID)">Salin</button>')}${row('Mode', S.srv ? 'Online + offline (sinkron)' : 'Lokal')}<div class="wrap" style="margin-top:8px"><button class="gh" onclick="changeMyPin()">Ubah PIN saya</button>${typeof BIOP == 'function' && BIOP() ? (bioHas(SID, U.n) ? `<button class="gh" onclick="bioDisable(SID,U.n).then(()=>{toast('Login sidik jari dimatikan');R()})">👆 Matikan sidik jari</button>` : `<button class="gh a" onclick="bioSetup()">👆 Aktifkan login sidik jari</button>`) : ''}<button class="gh" onclick="sync().then(()=>{toast('Sinkron selesai');R()})">Sinkron sekarang</button><button class="gh d" onclick="logout()">Keluar</button></div></div>
${['kasir', 'admin'].includes(U.r) ? `<div class="cd"><div class="row" style="margin:0"><span><b>🖨️ Printer struk</b><br><small class="mu">${esc({ rawbt: 'Thermal RawBT', ble: 'Thermal BLE', a4: 'Faktur A4', a5: 'Faktur A5', text: 'Teks' }[PRN.mode])} · ${PRN.paper} mm</small></span><button class="gh a" onclick="printerSettings()">Atur</button></div></div>
<div class="cd"><div class="row" style="margin:0"><span><b>🔌 Scanner barcode eksternal</b><br><small class="mu">${SCN.hid ? 'Aktif — mesin USB/Bluetooth siap dipakai' : 'Belum aktif (pakai kamera HP)'}</small></span><button class="gh a" onclick="scannerSettings()">Atur</button></div></div>` : ''}
${webCard()}<div class="cd"><h3>Tampilan</h3><div class="seg"><button class="${th == 'auto' ? 'a' : ''}" onclick="setTheme('auto')">Otomatis</button><button class="${th == 'light' ? 'a' : ''}" onclick="setTheme('light')">Terang</button><button class="${th == 'dark' ? 'a' : ''}" onclick="setTheme('dark')">Gelap</button></div></div>
${S.srv ? `<div class="cd"><h3>Server</h3>${srvRow()}</div>` : ''}${rekonCard()}
<div class="cd info"><b>🔒 Pengaturan toko dikunci</b><br><small>Pengaturan toko, server, data, dan keamanan hanya bisa diubah oleh pemilik toko.</small></div>`;
  return `<div class="cd"><h3>Akun</h3>${row('Toko', esc(S.name))}${row('Pengguna', esc(roleLbl(U.n, U.r)))}${row('Kode toko', '<b>' + esc(SID) + '</b> <button class="gh" style="margin-left:6px" onclick="copyTx(SID)">Salin</button>')}${row('Mode', S.srv ? 'Online + offline (sinkron)' : 'Lokal (tanpa server)')}${row('Antrian kirim', (S.eq || []).length + ' kejadian')}${S.exp ? row('Masa aktif', expTxt() + (S.srv && S.plan != 'lifetime' ? ' <button class="gh a" style="margin-left:6px" onclick="renewOpen()">Perpanjang</button>' : '')) : ''}${!S.srv ? '<div class="cd warn" style="margin:8px 0"><b>⚠️ Toko ini belum terhubung ke server</b><br><small>Data hanya tersimpan di HP ini — tidak tercatat di Head Admin dan bisa hilang jika aplikasi dihapus/HP rusak. Sambungkan sekarang kalau HP ini ada internet.</small><div class="wrap" style="margin-top:6px"><button class="gh pri" onclick="connectToServer()">☁️ Hubungkan toko ke server</button></div></div>' : ''}<div class="wrap" style="margin-top:8px"><button class="gh" onclick="changeMyPin()">Ubah PIN saya</button>${typeof BIOP == 'function' && BIOP() ? (bioHas(SID, U.n) ? `<button class="gh" onclick="bioDisable(SID,U.n).then(()=>{toast('Login sidik jari dimatikan');R()})">👆 Matikan sidik jari</button>` : `<button class="gh a" onclick="bioSetup()">👆 Aktifkan login sidik jari</button>`) : ''}<button class="gh" onclick="sync().then(()=>{toast('Sinkron selesai');R()})">Sinkron sekarang</button><button class="gh d" onclick="logout()">Keluar</button></div></div>
${S.srv ? `<div class="cd"><div class="row" style="margin:0"><span><b>🤝 Referral</b><br><small class="mu">Ajak toko lain pakai J-POS dengan kode toko Anda</small></span><button class="gh a" onclick="referralOpen()">Lihat & bagikan</button></div></div>` : ''}
<div class="cd"><div class="row" style="margin:0"><span><b>🖨️ Printer struk</b><br><small class="mu">${esc({ rawbt: 'Thermal RawBT', ble: 'Thermal BLE', a4: 'Faktur A4', a5: 'Faktur A5', text: 'Teks' }[PRN.mode])} · ${PRN.paper} mm${PRN.auto ? ' · otomatis' : ''}</small></span><button class="gh a" onclick="printerSettings()">Atur</button></div></div>
<div class="cd"><div class="row" style="margin:0"><span><b>🔌 Scanner barcode eksternal</b><br><small class="mu">${SCN.hid ? 'Aktif — mesin USB/Bluetooth siap dipakai' : 'Belum aktif (pakai kamera HP)'}</small></span><button class="gh a" onclick="scannerSettings()">Atur</button></div></div>
${webCard()}<div class="cd"><h3>Tampilan</h3><div class="seg"><button class="${th == 'auto' ? 'a' : ''}" onclick="setTheme('auto')">Otomatis</button><button class="${th == 'light' ? 'a' : ''}" onclick="setTheme('light')">Terang</button><button class="${th == 'dark' ? 'a' : ''}" onclick="setTheme('dark')">Gelap</button></div></div>
${adm ? rptCard() + mitraCard() + payCard() + uiOrgCard() + fontCard() + absSetCard() : ''}${adm ? `<div class="cd"><h3>Profil & pajak toko</h3><div class="fm"><input id="sn" placeholder="Nama toko" value="${esc(S.name)}"><input id="sa" placeholder="Alamat (tampil di struk)" value="${esc(S.set.addr || '')}"><input id="st" placeholder="Telepon" value="${esc(S.set.tel || '')}"><div class="fm2"><input id="sp" type="number" min="0" max="100" step="0.5" placeholder="PPN %" value="${S.set.ppn ?? 11}"><input id="sd" type="number" placeholder="Tempo kredit bawaan (hari)" value="${S.set.tempo || 30}"></div><div class="fm2"><input id="sj" type="time" value="${esc(S.set.jin || '08:00')}"><label class="row" style="margin:0"><span>Blokir kredit jika ada tagihan jatuh tempo</span><input type="checkbox" id="so" ${S.set.od ? 'checked' : ''}></label></div><label class="gh">Logo toko<input type="file" accept="image/*" onchange="setLogo(this)"></label><button class="gh" onclick="setGeo()">📍 Set lokasi toko untuk absensi (${S.set.glat != null ? 'sudah diatur' : 'belum'})</button><button class="pr" onclick="saveSet()">Simpan pengaturan</button></div></div>` : ''}
<div class="cd"><h3>Server</h3>${srvRow()}<details class="casw"><summary><span>Lihat & ubah alamat server</span><u>Buka</u></summary><div class="fm"><input id="sv" placeholder="https://jpos-api.<akun>.workers.dev" value="${esc(AP)}"><button class="gh" onclick="if(confirm('Ubah alamat server? Alamat yang salah membuat HP ini tidak bisa sinkron.'))saveApi()">Simpan & tes koneksi</button>${apiCustom() ? '<button class="gh" onclick="srvReset()">↺ Kembalikan ke server bawaan</button>' : ''}</div></details><small class="mu">🔒 Hanya pemilik yang bisa mengubah. Karyawan tidak bisa mengubah alamat server, baik di dalam aplikasi maupun di layar awal.</small></div>
${U.r == 'owner' ? alogCard() : ''}${rekonCard()}
${can('backup') ? `<div class="cd"><h3>Data</h3><div class="wrap"><button class="gh" onclick="expBackup()">⬇ Backup JSON</button>${S.srv ? '' : '<label class="gh">Pulihkan backup<input type="file" accept=".json,application/json" onchange="restoreBackup(this)"></label>'}<button class="gh" onclick="expXlsx('all')">⬇ Laporan lengkap Excel</button></div><small class="mu">${S.srv ? 'Data toko tersimpan aman di server; backup ini hanya salinan.' : 'Toko lokal: backup berkala sangat disarankan.'}</small></div>` : ''}
${adm ? `<div class="cd warn" style="border:2px solid #e74c3c"><h3 style="margin:0">🔄 Reset data</h3><small class="mu">Pilih sendiri data yang mau dinolkan: laporan akuntansi &amp; kas, stok, piutang, utang, histori penjualan, PO/restok, atau mutasi kanvas — satu, dua, tiga, atau semuanya. Produk, pelanggan/outlet, pengguna &amp; pengaturan toko tidak dihapus.${S.lastRstSel || S.lastRstAll ? '<br>Terakhir reset: ' + tstr(Math.max(S.lastRstSel || 0, S.lastRstAll || 0)) : ''}</small><div class="wrap" style="margin-top:8px"><button class="pr d" onclick="resetOpen()">🔄 Pilih data &amp; reset</button></div></div>` : ''}`;
};
const RSTL = [
  ['akun', '📒 Laporan akuntansi & kas', () => S.j.length + ' jurnal · ' + (S.kn || []).length + ' catatan kas', 'Jurnal umum, buku kas, laba rugi & neraca mulai dari nol. Stok, piutang & utang yang tidak ikut dicentang tidak diubah, dan nilainya otomatis dimasukkan ke laporan baru sebagai saldo awal.'],
  ['stok', '📦 Data stok', () => S.p.length + ' produk', 'Stok semua produk jadi 0 dan catatan stok rusak dihapus. Produk (nama/harga) tetap ada.'],
  ['piutang', '💳 Piutang usaha', () => rp(S.sales.reduce((a, s) => a + sOut(s), 0)) + ' berjalan', 'Semua tagihan nota kredit ditandai lunas. Nota tetap ada.'],
  ['utang', '🧾 Utang usaha', () => rp(S.ap.reduce((a, x) => a + apOut(x), 0)) + ' berjalan', 'Seluruh daftar utang ke pemasok dihapus.'],
  ['penjualan', '🛒 Histori penjualan & retur', () => S.sales.length + ' nota · ' + (S.rtr || []).length + ' retur', 'Semua nota penjualan dan retur dihapus (termasuk piutangnya).'],
  ['po', '📥 PO / restok', () => (S.po || []).length + ' PO', 'Seluruh pesanan pembelian dihapus.'],
  ['kanvas', '🚚 Mutasi kanvas', () => (S.kv || []).length + ' catatan', 'Muatan & setoran sales kanvas dihapus.'],
];
function resetOpen(pre) {
  if (U.r != 'owner') return toast('Hanya pemilik yang bisa reset data');
  const sel = new Set(typeof pre == 'string' ? pre.split(',') : []);
  const m = modal(`<h3>🔄 Reset data</h3><small class="mu">Centang data yang mau dinolkan. Yang tidak dicentang tidak disentuh. Backup JSON diunduh otomatis sebelum reset.</small>
<div class="wrap" style="margin:8px 0"><button class="gh" id="rsa">Pilih semua</button><button class="gh" id="rsn">Kosongkan</button></div>
${RSTL.map(([k, n, c, d]) => `<label class="cd" style="display:flex;gap:10px;align-items:flex-start;margin:6px 0"><input type="checkbox" data-k="${k}" ${sel.has(k) ? 'checked' : ''} style="margin-top:4px"><span><b>${n}</b> <small class="mu">(${esc(c())})</small><br><small class="mu">${d}</small></span></label>`).join('')}
<small class="rd" id="rsh"></small><button class="pr d" id="rok">Reset terpilih</button><button class="gh" id="rcl">Batal</button>`);
  const cb = () => $$('[data-k]', m), pick = () => cb().filter((x) => x.checked).map((x) => x.dataset.k);
  const upd = () => {
    const P = pick(), h = [];
    if (!P.includes('akun') && P.some((x) => ['stok', 'piutang', 'utang', 'penjualan'].includes(x))) h.push('Jurnal & neraca tidak ikut berubah kecuali "Laporan akuntansi" juga dicentang.');
    $('#rsh', m).textContent = h.join(' '); $('#rok', m).textContent = 'Reset terpilih (' + P.length + ')'; $('#rok', m).disabled = !P.length;
  };
  m.addEventListener('change', upd); upd();
  $('#rsa', m).onclick = () => { cb().forEach((x) => (x.checked = true)); upd(); };
  $('#rsn', m).onclick = () => { cb().forEach((x) => (x.checked = false)); upd(); };
  $('#rcl', m).onclick = () => m.close();
  $('#rok', m).onclick = () => { const P = pick(); if (!P.length) return; m.close(); resetSelFlow(P); };
}
async function resetSelFlow(P) {
  if (U.r != 'owner') return toast('Hanya pemilik yang bisa reset data');
  const names = RSTL.filter((x) => P.includes(x[0])).map((x) => '• ' + x[1].replace(/^\S+\s/, '')).join('\n');
  if (!confirm('⚠️ RESET DATA TERPILIH?\n\n' + names + '\n\nData di atas akan DINOLKAN dan tidak bisa dikembalikan.\nYang tidak dipilih tidak diubah.\n\nBackup JSON akan diunduh otomatis sebelum reset. Lanjutkan?')) return;
  const sure = prompt('Ketik HAPUS untuk melanjutkan:');
  if ((sure || '').trim().toUpperCase() != 'HAPUS') return toast('Dibatalkan');
  const pin = prompt('Masukkan PIN pemilik (' + U.n + ') untuk konfirmasi:');
  if (!pin) return;
  const me = S.users.find((x) => x.n.toLowerCase() == U.n.toLowerCase());
  if (!me || !me.h) return toast('Tidak bisa memverifikasi PIN. Keluar lalu masuk ulang dengan PIN, lalu coba lagi.', 5000);
  if (me.h != (await sha(SID + ':' + U.n.toLowerCase() + ':' + pin))) return toast('PIN salah — reset dibatalkan');
  let rtk;
  if (S.srv) { // toko online: PIN dikonfirmasi ke server (token 10 menit) — tanpa ini server menolak kejadian reset
    if (!canNet()) return toast('Butuh internet untuk reset data toko online', 4500);
    try { rtk = (await post('/api/reset/auth', { pin })).tok; } catch (e) { const m = e.message || ''; return toast(/PIN|percobaan|pemilik/i.test(m) ? m : (m || 'Gagal') + ' — server J-POS mungkin belum diperbarui, hubungi admin.', 5000); }
  }
  try { await expBackup(true); } catch (e) { }
  emit('rstSel', { parts: P, rtk, rv: 2 });
  toast('Reset data selesai ✓ (' + P.length + ' bagian)', 4500);
  R();
}
async function referralOpen() {
  const m = modal(`<div id="refbody"><h3>🤝 Referral</h3><small class="mu">Memuat…</small></div>`);
  try {
    const r = await api('/api/referral');
    const base = ((typeof AP == 'string' && AP) || location.origin).replace(/\/$/, ''), link = base + '/promo/?ref=' + encodeURIComponent(SID);
    const txt = 'Pakai kode referral ' + SID + ' saat daftar J-POS: ' + link;
    $('#refbody', m).innerHTML = `<h3>🤝 Referral</h3><small class="mu">Bagikan kode toko Anda ke pemilik toko lain. Begitu mereka daftar pakai kode ini, langsung tercatat di sini — tanpa perlu menunggu persetujuan.</small>
<div class="cd" style="text-align:center;margin:10px 0"><small class="mu">Kode referral Anda</small><h2 style="margin:4px 0;letter-spacing:1px">${esc(SID)}</h2><small class="mu" style="overflow-wrap:anywhere">${esc(link)}</small></div>
<div class="fm2"><button class="gh" onclick="navigator.clipboard.writeText('${esc(link)}').then(()=>toast('Link disalin')).catch(()=>toast('Gagal menyalin'))">📋 Salin link</button><button class="gh pri" onclick='shareText("Daftar J-POS", ${JSON.stringify(txt)})'>↗️ Bagikan</button></div>
<div class="cd" style="margin-top:10px"><b>${r.count}</b> toko sudah daftar pakai kode Anda${r.list.length ? ':' : '.'}${r.list.length ? '<ul style="margin:6px 0 0;padding-left:18px">' + r.list.map((x) => `<li>${esc(x.new_name || x.new_store_id)} · ${new Date(x.t).toLocaleDateString('id-ID')}</li>`).join('') + '</ul>' : ''}</div>`;
  } catch (e) { $('#refbody', m).innerHTML = `<h3>🤝 Referral</h3><p class="rd">${esc(e.message)}</p>`; }
}
// pilihan warna di HP / laptop ini; bila sedang memakai tema Gelap lalu memilih Terang / Otomatis, tema pribadi pindah ke Terang
const modeNow = () => (themeNow() == 'gelap' ? 'dark' : LS.get('jpos:theme', 'light'));
const wantDark = () => { const t = LS.get('jpos:theme', 'light'); return t == 'dark' || (t == 'auto' && matchMedia('(prefers-color-scheme:dark)').matches); };
function setTheme(t) { if (themeNow() == 'gelap' && t != 'dark') { if (!ownOk()) return toast('Tema diatur pemilik toko untuk semua karyawan'); LS.set(thKey(), 'terang'); } LS.set('jpos:theme', t); R(); }
// tema Terang / Gelap menentukan mode warnanya sendiri; tema Aksen Brand mengikuti pilihan Terang/Gelap di HP ini
function applyTheme() { const th = document.documentElement.dataset.th, t = th == 'gelap' ? 'dark' : th == 'terang' ? 'light' : LS.get('jpos:theme', 'light'), auto = t == 'auto' && matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : t; if (auto == 'dark') document.documentElement.setAttribute('data-theme', 'dark'); else if (t == 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); }
try { matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => (U && S && typeof applyUiTheme == 'function' ? applyUiTheme() : applyTheme())); } catch (e) { }
function saveSet() {
  const set = { addr: $('#sa').value.trim(), tel: $('#st').value.trim(), ppn: Math.max(0, Math.min(100, parseFloat($('#sp').value) || 0)), tempo: num($('#sd').value) || 30, jin: $('#sj').value || '08:00', od: $('#so').checked };
  emit('set', { set, name: $('#sn').value.trim() || S.name }); toast('Pengaturan disimpan'); R();
}
async function setLogo(el) { const f = el.files[0]; if (!f) return; emit('set', { set: {}, logo: await imgData(f, 96) }); R(); }
async function setGeo() { toast('Mengambil lokasi…', 1500); const p = await getPos(); if (!p) return toast('Lokasi tidak tersedia'); emit('set', { set: { glat: p.lat, glng: p.lng, grad: 200 } }); if (S.srv && canNet()) try { await api('/api/shop/loc', { method: 'POST', body: JSON.stringify({ lat: p.lat, lng: p.lng, addr: S.set.addr || '' }) }); } catch (e) { } toast('Lokasi toko tersimpan (radius 200 m untuk kasir/akuntan, tampil di Peta Kios)'); R(); }
async function saveApi() {
  if (!SRVOK && !(U && S && U.r == 'owner')) return toast('Alamat server hanya bisa diubah pemilik toko');
  const v = $('#sv').value.trim().replace(/\/$/, ''); LS.set('jpos:api', v); AP = v || AP;
  if (!v) { AP = ''; return toast('Mode lokal'); }
  try { await fetch(v + '/api/ping').then((r) => { if (!r.ok) throw 0; }); toast('Terhubung ke server ✓'); kick(); } catch (e) { toast('Tidak bisa terhubung ke server'); }
}

function bioSetup() { const m = modal(`<h3>👆 Login sidik jari</h3><small class="mu">Masukkan PIN Anda sekali untuk mengaktifkan.</small><input id="bp" type="password" inputmode="numeric" placeholder="PIN"><button class="pr" id="ok">Lanjut</button>`); $('#ok', m).onclick = async () => { const pin = $('#bp', m).value; const u = S.users.find((x) => x.n == U.n); if (u && u.h && u.h != (await sha(SID + ':' + U.n.toLowerCase() + ':' + pin))) return toast('PIN salah'); m.close(); if (await bioEnable(SID, U.n, pin)) R(); }; }
