/* ===== Head Admin › Pemasaran › Inbound TikTok/FB/IG — DM kata kunci & komentar → leads → balasan dengan link website/Lynk ===== */
let HIB = null, HIBF = { tier: '', st: '', src: '', q: '' }, HIBSET = false;
const IBSRC = { tiktok: '🎵 TikTok', facebook: '📘 Facebook', instagram: '📸 Instagram', whatsapp: '🟢 WhatsApp', manual: '✍️ Manual', lain: '🔗 Lainnya', hook: '🔗 Zapier/Make' };
const IBTIER = { hot: '<span style="color:#ff6b3d">🔥 Hot</span>', warm: '<span style="color:#f5a524">🌤 Warm</span>', cold: '<span class="mu">❄️ Biasa</span>' };
async function ibLoad() { try { const q = new URLSearchParams(Object.entries(HIBF).filter(([, v]) => v)).toString(); HIB = await haApi('/api/admin/ib' + (q ? '?' + q : '')); } catch (e) { HIB = { err: e.message }; } if (MODE == 'ha' && HA.tab == 'ib') R(); }
const ibCopy = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg || 'Disalin'); } catch (e) { toast('Tidak bisa menyalin — tekan lama lalu salin manual'); } };
function ibBars(days, key, col) {
  const mx = Math.max(1, ...days.map((d) => d.n || 0));
  return days.map((d) => { const dt = new Date(d.d * 864e5); return `<div class="jtb" title="${dt.toLocaleDateString('id-ID')}: ${d.n || 0}${key ? ' · ' + key + ' ' + (d[key] || 0) : ''}"><i style="height:${Math.round((d.n || 0) / mx * 100)}%;background:${col}"></i><small>${dt.getUTCDate()}</small></div>`; }).join('');
}
function ibView() {
  if (!HIB) { ibLoad(); return '<div class="cd"><p class="mu">Memuat Inbound Leads…</p></div>'; }
  if (HIB.err) return `<div class="cd"><p class="r">${esc(HIB.err)}</p><button class="gh" onclick="HIB=null;R()">Coba lagi</button></div>`;
  const T = HIB, c = T.cfg, tot = T.tot || {}, t1 = T.t1 || {};
  const live = T.lastHook ? `terakhir menerima data ${jtTime(T.lastHook)}` : 'belum pernah menerima data dari webhook';
  const head = `<div class="cd"><div class="row" style="margin:0"><h3 style="margin:0">📥 Inbound TikTok · Facebook · Instagram</h3><span class="wrap"><button class="gh" onclick="HIBSET=!HIBSET;R()">${HIBSET ? '✕ Tutup pengaturan' : '⚙️ Pengaturan & koneksi'}</button></span></div>
    <small class="mu">Calon pembeli yang <b>DM kata kunci</b> (${esc(c.kw)}) atau <b>berkomentar</b> di video/postingan HomeTech otomatis masuk ke sini, dinilai AI (${esc(T.ai)}), lalu dibalas dengan link website & Lynk yang terlacak. Pesan hanya dikirim ke orang yang menghubungi lebih dulu, lewat API resmi. Status: <b style="color:${c.on ? '#1fbf75' : '#ff6b6b'}">${c.on ? 'AKTIF' : 'MATI'}</b> · ${live}</small>
    <div class="jtst"><div><b>${t1.n || 0}</b><small>lead hari ini</small></div><div><b>${t1.hot || 0}</b><small>🔥 hot hari ini</small></div><div><b>${tot.todo || 0}</b><small>perlu dibalas</small></div><div><b>${tot.rep || 0}</b><small>sudah dibalas</small></div><div><b>${(T.c1 || {}).lynk || 0}</b><small>klik ke Lynk hari ini</small></div><div><b>${(T.c7 || {}).n || 0}</b><small>klik link 7 hari</small></div></div></div>`;
  const set = HIBSET ? ibSetView(T) : '';
  const chart = `<div class="hubg"><div class="cd"><b>Lead masuk per hari (14 hari)</b><div class="jtbars">${ibBars(T.days || [], 'hot', 'linear-gradient(#ff8a3d,#c2410c)') || '<small class="mu">Belum ada data</small>'}</div></div>
    <div class="cd"><b>Klik link dari balasan (14 hari)</b><div class="jtbars">${ibBars(T.cdays || [], 'lynk', 'linear-gradient(#2fd38a,#0f7a4b)') || '<small class="mu">Belum ada klik</small>'}</div></div>
    <div class="cd"><b>Sumber (30 hari)</b>${(T.bySrc || []).map((x) => `<div class="row" style="margin:3px 0"><span>${IBSRC[x.src] || esc(x.src)}</span><span><b>${x.n}</b> <small class="mu">· 🔥${x.hot || 0} · dibalas ${x.rep || 0} · klik ${x.clk || 0}</small></span></div>`).join('') || '<small class="mu" style="display:block">Belum ada data</small>'}
      <b style="display:block;margin-top:10px">Produk yang dicari</b>${(T.byProd || []).map((x) => `<div class="row" style="margin:3px 0"><span>${esc(x.name)}</span><span><b>${x.n}</b> <small class="mu">🔥${x.hot || 0}</small></span></div>`).join('') || '<small class="mu" style="display:block">Belum ada data</small>'}</div></div>`;
  const quick = `<div class="cd" style="border-color:#1fbf75"><b>⚡ Cara tercepat dari HP</b><small class="mu" style="display:block;margin:2px 0 8px">Di TikTok/Facebook: tekan lama komentar → <b>Salin</b> → kembali ke sini → tekan tombol hijau. Atau pilih teks → <b>Bagikan</b> → <b>J-POS</b> (bila aplikasi sudah dipasang ke layar utama) — langsung dinilai otomatis.</small><button class="gh pri" style="width:100%;padding:14px;font-size:16px" onclick="ibClip(this)">📋 Tempel dari clipboard & nilai otomatis</button><div class="row" style="gap:6px;margin:6px 0 0">${['tiktok', 'facebook', 'instagram'].map((s) => `<label style="flex:1;text-align:center"><input type="radio" name="ibCs" value="${s}"${(localStorage.getItem('ib:src') || 'tiktok') == s ? ' checked' : ''} onchange="localStorage.setItem('ib:src',this.value)"> ${IBSRC[s]}</label>`).join('')}</div></div>`;
  const tools = `<div class="cd"><b>✍️ Tempel komentar / DM (tanpa API)</b><small class="mu" style="display:block;margin:2px 0 6px">Salin komentar dari TikTok/FB lalu tempel di sini — 1 baris = 1 pesan, boleh format <code>nama: isi komentar</code>. AI langsung memisahkan calon pembeli & menyiapkan balasan.</small>
    <div class="row" style="gap:6px;flex-wrap:wrap;margin:0 0 6px"><select id="ibIs">${['tiktok', 'facebook', 'instagram', 'whatsapp', 'lain'].map((s) => `<option value="${s}">${IBSRC[s]}</option>`).join('')}</select><select id="ibIk"><option value="comment">Komentar</option><option value="dm">DM</option></select></div>
    <textarea id="ibIt" rows="4" style="width:100%" placeholder="rina: kak harganya berapa? bisa buat warung?\nbudi: mantap 🔥\nsari: linknya mana kak"></textarea>
    <div class="row" style="margin:6px 0 0"><button class="gh" onclick="ibTest(this)">🧪 Uji 1 pesan</button><button class="gh pri" onclick="ibImport(this)">Masukkan & nilai</button></div><div id="ibTr"></div></div>`;
  const f = HIBF, sel = (id, o, v) => `<select onchange="HIBF.${id}=this.value;HIB=null;R()">${o.map(([k, n]) => `<option value="${k}"${k == v ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
  const filt = `<div class="row" style="gap:6px;flex-wrap:wrap;margin:0 0 8px">${sel('tier', [['', 'Semua tingkat'], ['hot', '🔥 Hot'], ['warm', '🌤 Warm'], ['cold', '❄️ Biasa']], f.tier)}${sel('st', [['', 'Semua status'], ['baru', 'Belum dibalas'], ['dibalas', 'Sudah dibalas'], ['abaikan', 'Diabaikan']], f.st)}${sel('src', [['', 'Semua sumber'], ...Object.entries(IBSRC)], f.src)}<input placeholder="Cari isi / nama…" value="${esc(f.q)}" onchange="HIBF.q=this.value;HIB=null;R()" style="flex:1;min-width:140px"></div>`;
  const rows = (T.leads || []).map((L) => ibCard(L, T)).join('') || '<p class="mu">Belum ada lead. Hubungkan webhook di ⚙️ Pengaturan, atau tempel komentar di atas.</p>';
  const log = `<details class="cd"><summary><b>Log sistem</b> <small class="mu">(webhook, kirim otomatis, error)</small></summary>${(T.log || []).map((x) => `<div class="row" style="margin:2px 0;font-size:12px"><span>${jtTime(x.t)} · ${esc(x.src)} · <b>${esc(x.ev)}</b></span><span class="mu">${esc(x.det || '')}</span></div>`).join('') || '<small class="mu">Kosong</small>'}</details>`;
  return head + ibContentCard(T) + quick + set + chart + tools + `<div class="cd"><b>Leads</b>${filt}${rows}</div>` + log;
}
function ibContentCard(T) {
  const ct = T.ctot || {}, posts = T.content || [];
  const cards = posts.map((x) => `<div class="cd" style="margin:8px 0"><div class="row" style="margin:0"><span>🎬 <b>${esc(x.name)}</b>${x.ai ? ' · 🤖' : ''}</span><small class="mu">${jtTime(x.t)}</small></div>
      <div style="white-space:pre-wrap;font-size:13px;margin:6px 0;line-height:1.45"><b>${esc(x.hook || '')}</b>\n\n${esc(x.caption || '')}\n\n${esc(x.cta || '')}\n<span style="color:#7aa2ff">${esc(x.tags || '')}</span></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin:0"><button class="gh pri" onclick="ibPostCopy(${x.id})">⧉ Salin & buka TikTok</button><button class="gh" onclick="ibPostCopy(${x.id},1)">Salin caption</button><button class="gh d" onclick="ibPost(this,${x.id},'del')">🗑</button></div></div>`).join('') || '<p class="mu" style="margin:6px 0">Belum ada konten. Tekan "Buat konten sekarang" atau tunggu dibuat otomatis tiap jam.</p>';
  return `<div class="cd" style="border-color:#b45309"><div class="row" style="margin:0"><h3 style="margin:0">🎬 Studio Konten Otomatis</h3><span class="wrap"><button class="gh pri" onclick="ibGen(this)">✨ Buat konten sekarang</button></span></div>
    <small class="mu">Head Admin membuat materi promosi siap-posting (hook + caption + hashtag + link terlacak) secara otomatis tiap jam. Kamu tinggal <b>Salin & buka TikTok</b>, tempel, posting. <b>${ct.siap || 0}</b> siap dipakai · <b>${ct.dipakai || 0}</b> sudah dipakai.</small>
    <details style="margin-top:8px"><summary><b>${(T.content || []).length} materi siap diposting</b> <small class="mu">(tekan untuk lihat)</small></summary>${cards}</details></div>`;
}
function ibCard(L, T) {
  const prod = T.prods[L.prod] || 'Umum', canApi = (L.src == 'facebook' || L.src == 'instagram') && T.cfg.metaTok;
  const st = L.st == 'dibalas' ? `<span style="color:#1fbf75">✅ Dibalas</span> <small class="mu">${esc(L.how || '')} ${L.sent_t ? jtTime(L.sent_t) : ''}</small>` : L.st == 'abaikan' ? '<span class="mu">Diabaikan</span>' : '<span style="color:#7aa2ff">● Baru</span>';
  const send = canApi ? (L.kind == 'dm' ? `<button class="gh pri" onclick="ibSend(this,${L.id},'dm')">📤 Kirim balasan DM</button>` : `<button class="gh pri" onclick="ibSend(this,${L.id},'pub')">💬 Balas komentar (publik)</button> <button class="gh" onclick="ibSend(this,${L.id},'pr')" title="1 pesan pribadi pembuka dari komentar (maks 1x, ≤7 hari)">✉️ Pesan pribadi</button>`) : `<button class="gh pri" onclick="ibCopyOpen(${L.id},'${L.src}')">⧉ Salin & buka ${IBSRC[L.src] ? IBSRC[L.src].split(' ').slice(1).join(' ') : 'aplikasi'}</button>`;
  return `<div class="cd" style="margin:8px 0;${L.tier == 'hot' && L.st == 'baru' ? 'border-color:#ff6b3d' : ''}"><div class="row" style="margin:0"><span>${IBTIER[L.tier] || ''} <b>${L.score}</b> · ${IBSRC[L.src] || esc(L.src)} · ${L.kind == 'dm' ? 'DM' : 'Komentar'}${L.kw ? ` · kata <b>${esc(L.kw)}</b>` : ''}${L.ai ? ' · 🤖' : ''}</span><small class="mu">${jtTime(L.t)}</small></div>
    <div style="margin:6px 0"><b>${esc(L.uname || L.uid || 'Tanpa nama')}</b>: ${esc(L.txt)}${L.url ? ` <a href="${esc(L.url)}" target="_blank" rel="noopener">↗</a>` : ''}</div>
    <small class="mu">Produk: <b>${esc(prod)}</b> · ${esc(L.summary || '')} · ${st}${L.clicks ? ` · 🔗 <b>${L.clicks}</b> klik link` : ''}${L.err ? `<br><span style="color:#ff6b6b">⚠️ ${esc(L.err)}</span>` : ''}</small>
    ${L.kind == 'comment' && L.pub ? `<div style="margin:6px 0 0"><small class="mu">Balasan publik:</small><div style="font-size:13px">${esc(L.pub)}</div></div>` : ''}
    <textarea id="ibd${L.id}" rows="4" style="width:100%;margin-top:6px" onchange="ibAct(null,${L.id},'draft',this.value)">${esc(L.draft || '')}</textarea>
    <div class="row" style="gap:6px;flex-wrap:wrap;margin:6px 0 0;justify-content:flex-start">${send}<button class="gh" onclick="ibFu(this,${L.id})" title="Buat pesan follow-up untuk mendorong closing">🔁 Follow-up closing${L.fu ? ' (' + L.fu + ')' : ''}</button>${L.st != 'dibalas' ? `<button class="gh" onclick="ibAct(this,${L.id},'mark')">✓ Tandai dibalas</button>` : ''}${L.st == 'baru' ? `<button class="gh" onclick="ibAct(this,${L.id},'ignore')">Abaikan</button>` : `<button class="gh" onclick="ibAct(this,${L.id},'reopen')">↺ Buka lagi</button>`}<button class="gh d" onclick="if(confirm('Hapus lead ini?'))ibAct(this,${L.id},'del')">🗑</button></div></div>`;
}
function ibSetView(T) {
  const c = T.cfg, U = T.urls, ln = (k) => esc((c.links || {})[k] || '');
  const cp = (v, n) => `<div class="row" style="margin:3px 0;gap:6px"><code style="flex:1;overflow:auto;white-space:nowrap;font-size:12px">${esc(v)}</code><button class="gh" onclick="ibCopy('${esc(v)}','${n} disalin')">⧉</button></div>`;
  return `<div class="cd" style="border-color:#7aa2ff"><b>⚙️ Pengaturan otomatis</b>
    <label class="row" style="margin:6px 0"><span>Sistem Inbound aktif</span><input type="checkbox" id="ibOn"${c.on ? ' checked' : ''}></label>
    <label class="row" style="margin:6px 0"><span>Balas DM otomatis <small class="mu">(🔥 hot / berisi kata kunci, 1x per orang per 24 jam — Facebook & Instagram)</small></span><input type="checkbox" id="ibAd"${c.autoDm ? ' checked' : ''}></label>
    <label class="row" style="margin:6px 0"><span>Balas komentar publik otomatis <small class="mu">("cek DM / ketik INFO", maks 30/jam)</small></span><input type="checkbox" id="ibAc"${c.autoCm ? ' checked' : ''}></label>
    <label class="row" style="margin:6px 0"><span>Pesan pribadi pembuka dari komentar 🔥 <small class="mu">(private reply, maks 1x per komentar)</small></span><input type="checkbox" id="ibAp"${c.autoPr ? ' checked' : ''}></label>
    <label class="row" style="margin:6px 0"><span>🎬 Buat konten promosi otomatis tiap jam <small class="mu">(materi siap-posting, bukan auto-posting)</small></span><input type="checkbox" id="ibAco"${c.autoContent ? ' checked' : ''}></label>
    <div class="row" style="margin:6px 0;gap:6px"><span>Jumlah materi di bank</span><input type="number" id="ibBank" min="6" max="40" value="${c.bank || 15}" style="width:80px"></div>
    <div class="row" style="margin:6px 0;gap:6px"><span>Batas skor 🔥 Hot</span><input type="number" id="ibMin" min="30" max="95" value="${c.min}" style="width:80px"></div>
    <div style="margin:6px 0"><small class="mu">Kata kunci DM (pisahkan koma) — sebut di video: "DM kata <b>INFO</b> untuk link-nya"</small><input id="ibKw" value="${esc(c.kw)}" style="width:100%"></div>
    <div style="margin:6px 0"><small class="mu">Balasan publik untuk komentar</small><textarea id="ibPub" rows="2" style="width:100%">${esc(c.pub)}</textarea></div>
    <details style="margin:6px 0"><summary><b>Link Lynk per produk</b> <small class="mu">(kosong = ${esc(c.lynk)})</small></summary>${['jpdf', 'jtemplate', 'jkonv', 'video', 'jpos', 'jcoffe', 'jdata', 'custom'].map((k) => `<div class="row" style="margin:3px 0;gap:6px"><span style="min-width:110px">${esc(T.prods[k] || k)}</span><input data-ibl="${k}" value="${ln(k)}" placeholder="https://lynk.id/mucus/…" style="flex:1"></div>`).join('')}</details>
    <button class="gh pri" onclick="ibSave(this)">💾 Simpan pengaturan</button></div>
  <div class="cd"><b>🔌 Koneksi</b>
    <details open style="margin:6px 0"><summary><b>🔗 Zapier / Make / n8n</b> <small class="mu">— cara termudah meneruskan DM & komentar TikTok/FB/IG</small></summary>
      <small class="mu">Buat Zap: <i>Trigger</i> = DM/komentar baru di TikTok, Facebook Page atau Instagram → <i>Action</i> = Webhooks by Zapier → POST (JSON) ke URL ini. Kirim field: <code>src</code> (tiktok/facebook/instagram), <code>kind</code> (dm/comment), <code>name</code>, <code>uid</code>, <code>id</code>, <code>text</code>, <code>url</code>.</small>${cp(U.hook, 'URL webhook')}<button class="gh" onclick="ibRegen(this,'hook')">↻ Ganti kunci</button></details>
    <details style="margin:6px 0"><summary><b>📘 Facebook Page & 📸 Instagram (Meta)</b> <small class="mu">— terima & kirim otomatis</small></summary>
      <small class="mu">developers.facebook.com → App Anda → Webhooks: Callback URL & Verify Token di bawah, langganan <code>messages</code> & <code>feed</code> (Page) serta <code>messages</code> & <code>comments</code> (Instagram). Butuh <b>Facebook Page</b> (bukan profil pribadi) & akun Instagram profesional yang tersambung.</small>
      ${cp(U.meta, 'Callback URL')}${cp(c.verify, 'Verify Token')}
      <input id="ibMs" placeholder="App Secret (32 karakter)${c.metaSecret ? ' — tersimpan ' + esc(c.metaSecret) : ''}" style="width:100%;margin:3px 0"><input id="ibMt" placeholder="Page Access Token${c.metaTok ? ' — tersimpan ' + esc(c.metaTok) : ''}" style="width:100%;margin:3px 0">
      <button class="gh" onclick="ibSaveKeys(this)">Simpan kunci Meta</button> <button class="gh" onclick="ibRegen(this,'verify')">↻ Ganti Verify Token</button></details>
    <details style="margin:6px 0"><summary><b>🎵 TikTok</b> <small class="mu">— terima pesan & komentar</small></summary>
      <small class="mu">TikTok for Developers → App → Webhooks: isi Callback URL di bawah & simpan Client Secret untuk memeriksa tanda tangan. Balasan TikTok dikirim dengan tombol <b>Salin & buka TikTok</b> (API kirim DM TikTok belum terbuka untuk akun umum).</small>
      ${cp(U.tiktok, 'Callback URL')}<input id="ibTs" placeholder="Client Secret TikTok${c.ttSecret ? ' — tersimpan ' + esc(c.ttSecret) : ''}" style="width:100%;margin:3px 0"><button class="gh" onclick="ibSaveKeys(this)">Simpan kunci TikTok</button></details></div>`;
}
function ibSave(b) {
  const links = {}; document.querySelectorAll('[data-ibl]').forEach((i) => { links[i.dataset.ibl] = i.value.trim(); });
  busy(b, async () => { try { await haApi('/api/admin/ib/cfg', { method: 'POST', body: hubJ({ on: $('#ibOn').checked, autoDm: $('#ibAd').checked, autoCm: $('#ibAc').checked, autoPr: $('#ibAp').checked, autoContent: $('#ibAco').checked, bank: +$('#ibBank').value, min: +$('#ibMin').value, kw: $('#ibKw').value, pub: $('#ibPub').value, links }) }); toast('✅ Tersimpan'); HIB = null; R(); } catch (e) { toast(e.message); } });
}
function ibGen(b) { busy(b, async () => { try { const r = await haApi('/api/admin/ib/content', { method: 'POST', body: hubJ({ act: 'gen', n: 3 }), ms: 90000 }); toast(`✅ ${r.n} materi konten dibuat`); HIB = null; R(); } catch (e) { toast(e.message); } }); }
function ibPost(b, id, act) { busy(b, async () => { try { await haApi('/api/admin/ib/content', { method: 'POST', body: hubJ({ act, id }) }); HIB = null; R(); } catch (e) { toast(e.message); } }); }
async function ibPostCopy(id, capOnly) {
  const x = (HIB.content || []).find((p) => p.id == id); if (!x) return;
  const t = capOnly ? `${x.caption || ''}\n${x.cta || ''}\n${x.tags || ''}` : `${x.hook || ''}\n\n${x.caption || ''}\n\n${x.cta || ''}\n${x.tags || ''}`;
  await ibCopy(t, capOnly ? 'Caption disalin' : 'Materi disalin — tempel saat posting di TikTok');
  if (!capOnly) { try { await haApi('/api/admin/ib/content', { method: 'POST', body: hubJ({ act: 'use', id }) }); } catch (e) { } window.open('https://www.tiktok.com/tiktokstudio/upload', '_blank', 'noopener'); HIB = null; R(); }
}
function ibFu(b, id) { busy(b, async () => { try { const r = await haApi('/api/admin/ib/lead', { method: 'POST', body: hubJ({ id, act: 'fu' }), ms: 60000 }); toast('✅ Follow-up dibuat — cek draf lalu kirim'); HIB = null; R(); } catch (e) { toast(e.message); } }); }
function ibSaveKeys(b) {
  const o = {}; const ms = $('#ibMs'), mt = $('#ibMt'), ts = $('#ibTs');
  if (ms && ms.value.trim()) o.metaSecret = ms.value.trim(); if (mt && mt.value.trim()) o.metaTok = mt.value.trim(); if (ts && ts.value.trim()) o.ttSecret = ts.value.trim();
  if (!Object.keys(o).length) return toast('Isi dulu kuncinya');
  busy(b, async () => { try { await haApi('/api/admin/ib/cfg', { method: 'POST', body: hubJ(o) }); toast('✅ Kunci tersimpan (tidak ditampilkan lagi)'); HIB = null; R(); } catch (e) { toast(e.message); } });
}
function ibRegen(b, what) { if (!confirm(what == 'hook' ? 'Ganti kunci webhook? Zap/skenario lama harus memakai URL baru.' : 'Ganti Verify Token? Isi ulang di pengaturan Webhooks Meta.')) return; busy(b, async () => { try { await haApi('/api/admin/ib/cfg', { method: 'POST', body: hubJ({ regen: what }) }); HIB = null; R(); } catch (e) { toast(e.message); } }); }
function ibAct(b, id, act, text) {
  const run = async () => { try { await haApi('/api/admin/ib/lead', { method: 'POST', body: hubJ({ id, act, text }) }); if (act != 'draft') { HIB = null; R(); } } catch (e) { toast(e.message); } };
  b ? busy(b, run) : run();
}
function ibSend(b, id, how) {
  const t = how == 'pub' ? (HIB.leads.find((x) => x.id == id) || {}).pub || HIB.cfg.pub : $('#ibd' + id).value;
  if (!confirm((how == 'dm' ? 'Kirim balasan DM ini?' : how == 'pub' ? 'Balas komentar ini secara publik?' : 'Kirim 1 pesan pribadi pembuka dari komentar ini?') + '\n\n' + t)) return;
  busy(b, async () => { try { await haApi('/api/admin/ib/lead', { method: 'POST', body: hubJ({ id, act: 'send', how, text: t }) }); toast('✅ Terkirim'); HIB = null; R(); } catch (e) { toast(e.message); HIB = null; R(); } });
}
async function ibCopyOpen(id, src) {
  const t = $('#ibd' + id).value; await ibCopy(t, 'Balasan disalin — tempel di ' + (IBSRC[src] || 'aplikasi'));
  const url = { tiktok: 'https://www.tiktok.com/messages', facebook: 'https://www.facebook.com/messages', instagram: 'https://www.instagram.com/direct/inbox/', whatsapp: 'https://web.whatsapp.com/' }[src];
  if (url) window.open(url, '_blank', 'noopener');
  if (confirm('Sudah dikirim? Tandai lead ini "dibalas".')) ibAct(null, id, 'mark');
}
function ibImport(b) {
  const text = $('#ibIt').value.trim(); if (!text) return toast('Tempel komentar dulu');
  busy(b, async () => { try { const r = await haApi('/api/admin/ib/import', { method: 'POST', body: hubJ({ src: $('#ibIs').value, kind: $('#ibIk').value, text }), ms: 90000 }); toast(`✅ ${r.n} pesan dinilai · 🔥 ${r.hot} hot${r.dup ? ' · ' + r.dup + ' sudah ada' : ''}`); HIB = null; R(); } catch (e) { toast(e.message); } });
}
function ibTest(b) {
  const text = $('#ibIt').value.trim().split('\n')[0]; if (!text) return toast('Tulis 1 pesan untuk diuji');
  busy(b, async () => { try { const r = await haApi('/api/admin/ib/test', { method: 'POST', body: hubJ({ text, kind: $('#ibIk').value }) }); $('#ibTr').innerHTML = `<div class="cd" style="margin-top:8px">${IBTIER[r.tier]} skor <b>${r.score}</b> · produk <b>${esc(r.name)}</b>${r.ai ? ' · 🤖 AI' : ' · aturan'}<pre style="white-space:pre-wrap;margin:6px 0 0;font-family:inherit">${esc(r.reply)}</pre></div>`; } catch (e) { toast(e.message); } });
}

// 1 ketukan: baca clipboard (komentar/DM yang disalin dari TikTok/FB) → langsung dinilai & masuk Leads
const ibSrcOf = (t) => (/tiktok\.com|vt\.tiktok/i.test(t) ? 'tiktok' : /facebook\.com|fb\.watch|fb\.com/i.test(t) ? 'facebook' : /instagram\.com/i.test(t) ? 'instagram' : '');
async function ibRun(text, src, b) {
  text = String(text || '').replace(/https?:\/\/\S+/g, ' ').replace(/[ \t]+/g, ' ').trim();
  if (text.length < 2) return toast('Teks kosong — salin komentarnya dulu (tekan lama → Salin)', 4000);
  const go = async () => { const r = await haApi('/api/admin/ib/import', { method: 'POST', body: hubJ({ src, kind: 'comment', text }), ms: 90000 }); toast(r.n ? `✅ ${r.n} pesan masuk · 🔥 ${r.hot} hot — balasan siap di bawah` : 'Pesan ini sudah pernah dimasukkan', 4500); HIB = null; HIBF = { tier: '', st: 'baru', src: '', q: '' }; R(); };
  try { b ? await busy(b, go) : await go(); } catch (e) { toast(e.message); }
}
async function ibClip(b) {
  let t = ''; try { t = await navigator.clipboard.readText(); } catch (e) { }
  if (!t) { t = prompt('Tempel komentar di sini (tekan lama → Tempel):') || ''; }
  const sel = document.querySelector('input[name=ibCs]:checked'); ibRun(t, ibSrcOf(t) || (sel ? sel.value : 'tiktok'), b);
}
function ibShared(sh) { const src = ibSrcOf(sh.url + ' ' + sh.text) || localStorage.getItem('ib:src') || 'tiktok'; ibRun(sh.text, src); }
