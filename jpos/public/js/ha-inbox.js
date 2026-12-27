'use strict';
/* ============ HEAD ADMIN › Inbox & Eskalasi: percakapan (2 kolom), ulasan, log follow-up & broadcast ============ */
HXS.inbox = { f: 'act', q: '', sel: '', pick: {}, m: null, sig: '', pre: (a) => ({ f: a, q: '', sel: '' }) };
const INBX = () => hxGet('inbox', '/api/admin/inbox');
const inbF = { act: (x) => x.need || x.esc, need: (x) => x.need, esc: (x) => x.esc, toko: (x) => x.ch == 'Toko', web: (x) => x.ch == 'Website', done: (x) => !x.need && !x.esc && !x.arc, arc: (x) => x.arc };
HXV.inbox = () => {
  const d = INBX(), s = HXS.inbox; if (d.ld || d.err) return hxWait(d);
  const L = d.list.filter((x) => inbF[s.f](x) && hxHit(s.q, x.name, x.phone, x.last, x.topic, x.sub)), c = (f) => d.list.filter(inbF[f]).length, sel = d.list.find((x) => x.k == s.sel), pk = Object.keys(s.pick);
  const chips = hxSeg([['act', 'Perlu tindakan', c('act')], ['need', 'Perlu Balasan', c('need')], ['esc', 'Eskalasi', c('esc')], ['toko', 'Toko'], ['web', 'Website'], ['done', 'Selesai'], ['arc', 'Arsip']], s.f, 'inbSetF', 'wr');
  const li = (x) => `<div class="hx-cv ${x.k == s.sel ? 'a' : ''}" role="button" tabindex="0" onclick="inbOpen('${x.k}')" onkeydown="if(event.key=='Enter')inbOpen('${x.k}')">${x.esc || x.need ? `<input type="checkbox" aria-label="Pilih ${esc(x.name)}" ${s.pick[x.k] ? 'checked' : ''} onclick="event.stopPropagation();inbPick('${x.k}',this.checked)">` : '<span class="cvp"></span>'}<div><div class="cv1"><b>${esc(x.name)}</b><small>${hxAgo(x.t)}</small></div><small class="cvt">${esc(x.last || x.sum || '')}</small><div class="cvb">${hxB('n', x.ch, 0)}${x.esc ? hxB('r', esc(x.topic || 'Eskalasi') + (x.hits > 1 ? ` ×${x.hits}` : '')) : ''}${x.need ? hxB('o', 'Belum dibalas') : ''}${inbLate(x)}</div></div></div>`;
  const list = `<div class="hx-il"><div class="hx-if">${hxQ('inbox', 'Cari nama atau isi pesan')}${chips}${pk.length ? `<div class="hx-bulk"><small>${pk.length} dipilih</small>${hxBtn('check', 'Tutup', "inbBulk('done')")}${hxBtn('archive', 'Arsip', "inbBulk('archive')")}${hxBtn('', 'Batal', 'HXS.inbox.pick={};R()')}</div>` : L.some((x) => x.esc || x.need) ? `<button class="hx-lk" onclick="inbAll()">Pilih semua untuk tutup massal</button>` : ''}</div><div class="hx-ls" data-sc="il">${L.map(li).join('') || hxNo(s.f == 'act' ? 'Semua sudah ditangani' : 'Tidak ada percakapan', '', 'circle-check')}</div></div>`;
  return `<div class="hx-in ${sel ? 'op' : ''}">${list}<div class="hx-ir">${sel ? inbPane(sel) : hxNo('Pilih percakapan', 'Isi chat dan detail pelanggan tampil di sini.', 'message-square')}</div></div>`;
};
const inbLate = (x) => { const t = Math.min(x.esc && x.et ? x.et : 9e15, x.need && x.wt ? x.wt : 9e15); if (t > 8e15) return ''; const l = Date.now() - t > 864e5; return hxB(l ? 'r' : 'n', (l ? 'Lewat SLA · ' : '') + hxAge(t), 0); };
function inbSetF(f) { Object.assign(HXS.inbox, { f, pick: {} }); R(); }
function inbPick(k, on) { if (on) HXS.inbox.pick[k] = 1; else delete HXS.inbox.pick[k]; R(); }
function inbAll() { const s = HXS.inbox; HX.d.inbox.list.filter((x) => inbF[s.f](x) && (x.esc || x.need) && hxHit(s.q, x.name, x.phone, x.last, x.topic, x.sub)).forEach((x) => (s.pick[x.k] = 1)); R(); }
async function inbAct(keys, act) { const r = await hxPost('/api/admin/inbox', { keys, act }, act == 'reopen' ? 'Dibuka lagi' : keys.length + ' percakapan ' + (act == 'archive' ? 'diarsipkan' : 'ditutup')); if (r) { HXS.inbox.pick = {}; await hxFetch('inbox', '/api/admin/inbox'); hxSum(); } }
async function inbBulk(act) { const k = Object.keys(HXS.inbox.pick); if (await hxAsk({ t: `${act == 'archive' ? 'Arsipkan' : 'Tutup'} ${k.length} percakapan?`, d: 'Kalau pelanggan menulis lagi, percakapan muncul kembali sebagai perlu dibalas.', ok: act == 'archive' ? 'Arsipkan' : 'Tutup semua' })) inbAct(k, act); }
/* ---- panel kanan ---- */
function inbOpen(k) { const s = HXS.inbox; s.sel = k; s.m = null; s.sig = ''; s.info = 0; HA.tab = 'inbox'; R(); inbLoad(true); }
const inbUrl = (k) => { const [t, id] = [k[0], k.slice(2)]; return t == 'w' ? '/api/admin/chat?cid=' + id : t == 's' ? '/api/admin/storechat?sid=' + id : '/api/admin/life/' + id; };
async function inbLoad(first) {
  const s = HXS.inbox, k = s.sel; if (!k) return;
  try {
    const r = await haApi(inbUrl(k)); if (s.sel != k) return;
    const m = k[0] == 'w' ? r.m.map((x) => ({ me: x.who != 'v', by: x.who == 'v' ? '' : x.who == 'a' ? 'Anda' : 'AI', tx: x.txt, t: x.t })) : k[0] == 's' ? r.m.map((x) => ({ me: x.sid == 'hq', by: x.sid == 'hq' ? (/Asisten/.test(x.un) ? 'Otomatis' : 'Anda') : x.un, tx: x.tx, t: x.t })) : r.msgs.map((x) => ({ me: x.who != 'u', by: { u: '', ai: 'AI', admin: 'Anda', sys: 'Sistem' }[x.who], tx: x.txt, t: x.t, bad: !x.ok }));
    const sig = m.length + ':' + (m.length ? m[m.length - 1].t : 0); if (sig == s.sig && !first) return; s.sig = sig; s.m = m;
  } catch (e) { s.m = []; toast(e.message); }
  const box = document.getElementById('hxth'); if (box) { box.innerHTML = inbMsgs(s.m); box.scrollTop = box.scrollHeight; }
}
const inbMsgs = (m) => { let day = ''; return m == null ? '<small class="hx-ld">Memuat percakapan…</small>' : m.length ? m.map((x) => { const d = dstr(x.t), h = d != day ? `<time>${d}</time>` : ''; day = d; return `${h}<div class="hx-ms ${x.me ? 'me' : ''} ${x.by == 'AI' || x.by == 'Otomatis' ? 'ai' : ''} ${x.by == 'Sistem' ? 'sys' : ''}"><p>${esc(x.tx || '')}</p><small>${x.by ? esc(x.by) + ' · ' : ''}${hm(x.t)}${x.bad ? ' · gagal terkirim' : ''}</small></div>`; }).join('') : '<small class="hx-ld">Belum ada pesan.</small>'; };
function inbPane(x) {
  const s = HXS.inbox, open = x.esc || x.need;
  const info = `<aside class="hx-id"><h4>Detail pelanggan</h4>${hxDl([['Nama', esc(x.name)], ['Nomor', x.phone ? esc(x.phone) : 'Belum diketahui'], ['Saluran', x.ch], [x.k[0] == 's' ? 'Pemilik' : 'Produk', esc(x.sub)], ['Status', open ? hxB(x.esc ? 'r' : 'o', x.esc ? 'Eskalasi' : 'Belum dibalas') : hxB('g', x.arc ? 'Diarsipkan' : 'Selesai')], ['Topik', esc(x.topic)], ['Umur tiket', x.esc && x.et ? hxAge(x.et) + (Date.now() - x.et > 864e5 ? ' (lewat 24 jam)' : '') : ''], ['Ditanyakan', x.hits > 1 ? x.hits + ' kali' : '']])}${x.sum ? `<h4>Ringkasan AI</h4><p class="hx-pre">${esc(x.sum)}</p>` : ''}<div class="hx-st">${hxWa(x.phone, 'Halo ' + x.name + ', saya dari tim HomeTech menindaklanjuti chat Anda.', 'Buka WhatsApp')}${x.k[0] == 's' ? hxBtn('store', 'Lihat toko', `haSum('${x.k.slice(2)}')`) : ''}${x.k[0] == 'w' ? hxBtn('trash-2', 'Hapus percakapan', `inbDel('${x.k.slice(2)}')`, 'd') : ''}</div></aside>`;
  return `<div class="hx-ic ${s.info ? 'if' : ''}"><div class="hx-ih"><button class="hx-ib hx-bk" onclick="HXS.inbox.sel='';R()" aria-label="Kembali ke daftar">${hi('arrow-left')}</button><span><b>${esc(x.name)}</b><small>${x.ch}${x.phone ? ' · ' + esc(x.phone) : ''}</small></span>${open ? hxBtn('check', 'Selesai', `inbAct(['${x.k}'],'done')`) : hxBtn('undo-2', 'Buka lagi', `inbAct(['${x.k}'],'reopen')`)}${hxIBtn('info', 'Detail pelanggan', 'HXS.inbox.info=!HXS.inbox.info;R()', 'hx-ifb')}</div>
<div class="hx-th" id="hxth">${inbMsgs(s.m)}</div><div class="hx-wr"><textarea id="hxtx" data-keep="1" rows="2" placeholder="Tulis balasan…" oninput="HXS.inbox.dr=this.value" onkeydown="if(event.key=='Enter'&&(event.ctrlKey||event.metaKey))inbSend()">${esc(s.drK == x.k ? s.dr || '' : '')}</textarea><button class="gh pri" onclick="inbSend(this)" aria-label="Kirim">${hi('send')}Kirim</button></div></div>${info}`;
}
const hxAfterDraw = () => { const s = HXS.inbox; if (hxTab() == 'inbox' && s.sel) { s.drK = s.sel; const b = document.getElementById('hxth'); if (b) b.scrollTop = b.scrollHeight; } };
async function inbSend(b) {
  const s = HXS.inbox, k = s.sel, e = $('#hxtx'), t = e.value.trim(); if (!t || s.snd) return; s.snd = 1; if (b) b.disabled = true;
  const r = await hxPost(inbUrl(k), { text: t }); s.snd = 0; if (b) b.disabled = false; if (!r) return;
  s.dr = ''; e.value = ''; await inbLoad(true); await hxFetch('inbox', '/api/admin/inbox'); hxSum();
}
async function inbDel(cid) { if (await hxAsk({ t: 'Hapus percakapan ini?', d: 'Semua pesan di percakapan ini dihapus permanen dan tidak bisa dikembalikan.', ok: 'Hapus', danger: 1 })) { if (await hxPost('/api/admin/chat?cid=' + cid, null, 'Percakapan dihapus', 'DELETE')) { await hxPost('/api/admin/inbox', { keys: ['w:' + cid], act: 'archive' }); HXS.inbox.sel = ''; hxAfter('inbox'); R(); } } }
setInterval(() => { if (HT && MODE == 'ha' && !document.hidden && hxTab() == 'inbox' && !$('.md') && HX.d.inbox && !HX.d.inbox.ld) { inbLoad(); if (!hxTyping()) hxFetch('inbox', '/api/admin/inbox'); } }, 12000);
// dipanggil tautan lama
function haChatOpen(cid) { inbOpen('w:' + cid); }
function haSChatOpen(sid) { inbOpen('s:' + sid); }

/* ---------- ulasan website ---------- */
const HAC = { ul: null };
HXV.ulasan = () => {
  const d = hxGet('ulasan', '/api/admin/ulasan'); if (d.ld || d.err) return hxWait(d);
  return hxCard('Ulasan dari website', 'Ulasan baru belum tampil di website sampai disetujui.', d.list.length ? `<div class="hx-rv">${d.list.map((r) => `<div><div class="cv1"><span><b>${esc(r.name)}</b>${r.store ? ` <small>${esc(r.store)}</small>` : ''}</span>${hxB(r.ok ? 'g' : 'o', r.ok ? 'Tampil' : 'Menunggu')}</div><span class="hx-star" aria-label="${r.stars} dari 5">${'<i class="f"></i>'.repeat(r.stars)}${'<i></i>'.repeat(5 - r.stars)}</span><p>${esc(r.txt)}</p><div class="hx-ha">${r.ok ? hxBtn('eye-off', 'Sembunyikan', `ulAct(${r.id},'hide')`) : hxBtn('check', 'Setujui dan tampilkan', `ulAct(${r.id},'ok')`, 'pri')}${hxIBtn('trash-2', 'Hapus', `ulAct(${r.id},'del')`)}</div></div>`).join('')}</div>` : hxNo('Belum ada ulasan', '', 'star'));
};
async function ulAct(id, act) { if (act == 'del' && !(await hxAsk({ t: 'Hapus ulasan ini?', ok: 'Hapus', danger: 1 }))) return; if (await hxPost('/api/admin/ulasan', { id, act }, act == 'ok' ? 'Ulasan tampil di website' : act == 'hide' ? 'Ulasan disembunyikan' : 'Ulasan dihapus')) { hxDrop('ulasan'); R(); } }

/* ---------- log follow-up & broadcast ---------- */
HXS.life = { v: 'cust', q: '', ty: '', pg: 0 }; HXS.out = { q: '', ty: '', pg: 0 };
const LFB = { baru: 'n', diarahkan: 'b', bayar: 'o', cek: 'o', selesai: 'g', stop: 'n', batal: 'n', gagal: 'r', habis: 'n' };
HXV.life = () => {
  const s = HXS.life, sw = hxSeg([['cust', 'Progres pelanggan'], ['out', 'Pesan keluar']], s.v, 'lfV');
  const act = hxBtn('megaphone', 'Kirim siaran', 'lfSiar()') + hxBtn('settings', 'Aturan follow-up', "hxGo('fu')");
  if (s.v == 'out') {
    const d = hxGet('outbox', '/api/admin/outbox'), o = HXS.out, TY = { tagihan: ['Pengingat tagihan', 'o'], panduan: ['Panduan daftar', 'b'], referral: ['Ajakan referral', 'g'], siaran: ['Siaran', 'b'], admin: ['Dari Anda', 'n'] };
    if (d.ld || d.err) return hxCard('Log Follow-up & Broadcast', 'Pesan keluar otomatis. Tidak dihitung sebagai pesan belum dibaca.', sw, act) + hxWait(d);
    const L = d.list.filter((x) => (!o.ty || x.ty == o.ty) && hxHit(o.q, x.to, x.txt)), P = hxPage(L, o);
    return hxCard('Log Follow-up & Broadcast', 'Pesan keluar otomatis. Tidak dihitung sebagai pesan belum dibaca.', sw + `<div class="hx-fl">${hxQ('out', 'Cari penerima atau isi')}${hxSeg([['', 'Semua'], ...Object.entries(TY).map(([k, v]) => [k, v[0]])], o.ty, 'outTy', 'wr')}</div>` + hxT([['Waktu'], ['Penerima'], ['Jenis'], ['Isi', 'w'], ['Saluran']], P.map((x) => [[`<small>${dstr(x.t)} ${hm(x.t)}</small>`, `<b>${esc(x.to)}</b>${x.prod ? `<small>${esc(x.prod)}</small>` : ''}`, hxB(TY[x.ty][1], TY[x.ty][0], 0), `<span class="cl2">${esc(x.txt)}</span>`, `${x.ok ? '' : hxB('r', 'Gagal') + ' '}<small>${esc(hxCh(x.ch))}</small>`], x.cid ? `class="ck" onclick="lfOpen(${x.cid})"` : ''])) + hxPager(L.length, 'out'), act);
  }
  if (!HLF) { lfLoad(); return hxCard('Log Follow-up & Broadcast', '', sw, act) + hxSkel(); } if (HLF.err) return hxWait(HLF);
  const n = HLF.n || {}, P = HLF.prods, S = HLF.stages, c = HLF.cfg, F = HLF.funnel || [];
  const L = HLF.list.filter((x) => hxHit(s.q, x.name, x.phone, x.email, x.ref, P[x.prod])), pg = hxPage(L, s);
  const fn = S.daftar.map((a, i) => { const x = a.replace(' ✓', ''), y = (S.perpanjang[i] || '').replace(' ✓', ''); return [x == y || !y ? x : `${x} atau ${y.toLowerCase()}`, F[i] || 0]; });
  return (c.on ? '' : hxNote('o', 'Follow-up otomatis sedang mati.', hxBtn('', 'Aktifkan', "hxGo('fu')")))
    + hxK([{ l: 'Sedang dipandu', v: n.open || 0, s: (n.renew || 0) + ' perpanjangan', ic: 'bot' }, { l: 'Selesai 7 hari', v: n.d7 || 0, s: 'total ' + (n.selesai || 0), ic: 'circle-check' }, { l: 'Perlu dilihat', v: n.perlu || 0, s: 'klaim, eskalasi, gagal kirim', ic: 'triangle-alert', go: "HLFF='perlu';HLF=null;R()" }, { l: 'Batas per pelanggan', v: c.max + ' kali', s: `jarak ${c.gap} hari, berhenti bila STOP`, ic: 'ban', go: "hxGo('fu')" }])
    + hxCard('Progres pelanggan', 'AI memandu pendaftar dan mengingatkan perpanjangan.', sw + `<div class="hx-fl">${hxQ('life', 'Cari nama, nomor, atau kode toko')}${hxSeg([['open', 'Berjalan'], ['perlu', 'Perlu dilihat'], ['selesai', 'Selesai'], ['stop', 'Berhenti (STOP)'], ['habis', 'Batas tercapai'], ['', 'Semua']], HLFF, 'lfF', 'wr')}</div>`
      + hxT([['Pelanggan'], ['Tujuan'], ['Tahap', 'w'], ['Follow-up'], ['Status'], ['', 'r']], pg.map((x) => { const st = LFST[x.st] || [x.st], k = S[x.kind] || S.daftar; return [[`<b>${esc(x.name || x.phone || x.email || 'Pelanggan')}</b><small>${esc(x.phone || x.email || '')}</small>`, `${esc(P[x.prod] || x.prod)}<small>${x.kind == 'perpanjang' ? 'Perpanjang' : x.kind == 'tanya' ? 'Bertanya' : 'Daftar'}${x.ref ? ' · ' + esc(x.ref) : ''}</small>`, `<span class="hx-sg">${k.map((_, i) => `<i class="${i <= x.stage ? 'on' : ''}"></i>`).join('')}</span><small>${esc((k[x.stage] || '').replace(' ✓', ''))}</small>`, `${x.fu_n || 0} dari ${c.max}<small>${['baru', 'diarahkan', 'bayar'].includes(x.st) && !x.esc ? 'berikutnya ' + lfTime(x.fu_next) : (x.replies || 0) + ' balasan'}</small>`, hxB(x.esc && x.st != 'selesai' ? 'r' : LFB[x.st], x.esc && x.st != 'selesai' ? 'Minta admin' : st[0]), hxIBtn('chevron-right', 'Detail', `lfOpen(${x.id})`)], `class="ck" onclick="lfOpen(${x.id})"`]; })) + hxPager(L.length, 'life'), act)
    + hxDet('lfn', 'Funnel follow-up 30 hari', 'Dari antrean sampai selesai', hxFun(fn));
};
const hxCh = (s) => String(s || '').replace(/ ✓/g, '').replace(/ ✗/g, ' (gagal)').replace(/ · /g, ', ');
function lfV(v) { HXS.life.v = v; HXS.life.pg = 0; R(); } function lfF(f) { HLFF = f; HLF = null; HXS.life.pg = 0; R(); } function outTy(t) { hxSet('out', { ty: t }); }
async function lfSiar() { const r = await hxAsk({ t: 'Kirim siaran ke semua toko', d: 'Tampil di menu Chat aplikasi J-POS setiap toko. Siaran tidak bisa ditarik kembali.', fields: [{ id: 'text', l: 'Isi pengumuman (maks 500 huruf)', area: 1 }], ok: 'Kirim ke semua toko', check: (v) => (v.text.trim() ? '' : 'Tulis pengumumannya dulu') }); if (r && await hxPost('/api/admin/announce', { text: r.text.trim() }, 'Siaran terkirim')) { hxDrop('outbox'); R(); } }
