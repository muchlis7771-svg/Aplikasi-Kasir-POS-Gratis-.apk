/* ===== Head Admin › Leads & Pemasaran › Inbound Sosmed: DM kata kunci & komentar → Pipeline Leads. Pengaturannya di Pengaturan › Channel ===== */
let HIB = null;
const IBSRC = { tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram', whatsapp: 'WhatsApp', manual: 'Manual', lain: 'Lainnya', hook: 'Zapier / Make' };
const IBTIER = { hot: 'Prioritas tinggi', warm: 'Sedang', cold: 'Rendah' };
async function ibLoad() { if (ibLoad.b) return; ibLoad.b = 1; try { HIB = await haApi('/api/admin/ib'); } catch (e) { HIB = { err: e.message }; } ibLoad.b = 0; hxDraw(); }
const ibCopy = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg || 'Disalin'); } catch (e) { toast('Tidak bisa menyalin. Tekan lama lalu salin manual'); } };
const ibNet = () => { try { return localStorage.getItem('ib:src') || 'tiktok'; } catch (e) { return 'tiktok'; } };
function ibNetSet(v) { try { localStorage.setItem('ib:src', v); } catch (e) { } document.querySelectorAll('.hx-rc input').forEach((i) => i.closest('label').classList.toggle('a', i.value == v)); }
const ibStat = (T) => (!T.cfg.on ? hxB('n', 'Dimatikan') : T.lastHook ? hxB('g', 'Aktif') : hxB('o', 'Menunggu Webhook'));
function ibView() {
  if (!HIB) { ibLoad(); return hxSkel(); } if (HIB.err) return hxWait(HIB);
  const T = HIB, c = T.cfg, tot = T.tot || {}, t1 = T.t1 || {}, RC = { tiktok: 'music-2', facebook: 'thumbs-up', instagram: 'camera' }, day = (a) => { const m = Object.fromEntries((a || []).map((x) => [x.d, x.n])), d0 = Math.floor((Date.now() + 288e5) / 864e5); return Array.from({ length: 14 }, (_, i) => ({ l: hxDay(d0 - 13 + i), v: m[d0 - 13 + i] || 0 })); };
  return hxCard('Inbound TikTok, Facebook, Instagram', T.lastHook ? 'Data terakhir diterima ' + hxAgo(T.lastHook) : 'Webhook belum pernah menerima data. Komentar masih bisa dimasukkan manual di bawah.', hxK([{ l: 'Lead hari ini', v: t1.n || 0, s: (t1.hot || 0) + ' prioritas tinggi', ic: 'inbox', go: "hxGo('pipe:sosmed')" }, { l: 'Perlu dibalas', v: tot.todo || 0, ic: 'message-circle', go: "hxGo('pipe:sosmed')" }, { l: 'Sudah dibalas', v: tot.rep || 0, ic: 'circle-check' }, { l: 'Klik ke Lynk hari ini', v: (T.c1 || {}).lynk || 0, s: `${(T.c7 || {}).n || 0} klik dalam 7 hari`, ic: 'link' }]), ibStat(T) + hxBtn('settings', 'Atur', "hxGo('chan')"))
    + hxCard('Masukkan komentar atau DM', 'Salin dari aplikasinya, lalu tempel di sini. AI menilai dan menyiapkan balasannya.', `<div class="hx-rc" role="radiogroup" aria-label="Sumber">${Object.entries(RC).map(([k, ic]) => `<label class="${ibNet() == k ? 'a' : ''}"><input type="radio" name="ibCs" value="${k}" ${ibNet() == k ? 'checked' : ''} onchange="ibNetSet(this.value)">${hi(ic)}<b>${IBSRC[k]}</b></label>`).join('')}</div><button class="gh pri wd" onclick="ibClip(this)">${hi('clipboard-paste')}Tempel dari clipboard dan nilai</button>
<details class="hx-sub"><summary>Tempel banyak pesan sekaligus</summary><label class="hx-f"><small>Satu baris satu pesan. Boleh diawali nama, mis. rina: harganya berapa?</small><textarea id="ibIt" rows="4"></textarea></label><div class="hx-ha l"><select id="ibIs" aria-label="Sumber">${['tiktok', 'facebook', 'instagram', 'whatsapp', 'lain'].map((s) => `<option value="${s}">${IBSRC[s]}</option>`).join('')}</select><select id="ibIk" aria-label="Jenis"><option value="comment">Komentar</option><option value="dm">DM</option></select>${hxBtn('', 'Uji 1 pesan', 'ibTest(this)')}${hxBtn('', 'Masukkan dan nilai', 'ibImport(this)', 'pri')}</div><div id="ibTr"></div></details>`)
    + `<div class="hx-g2">${hxCard('Lead masuk 14 hari', '', hxLine(day(T.days), (v) => v + ' lead'))}${hxCard('Klik tautan dari balasan 14 hari', '', hxLine(day(T.cdays), (v) => v + ' klik', '#059669'))}</div>`
    + `<div class="hx-g2">${hxCard('Sumber, 30 hari', '', hxT([['Sumber'], ['Lead', 'n'], ['Tinggi', 'n'], ['Dibalas', 'n'], ['Klik', 'n']], (T.bySrc || []).map((x) => [[IBSRC[x.src] || esc(x.src), x.n, x.hot || 0, x.rep || 0, x.clk || 0], ''])))}${hxCard('Produk yang dicari, 30 hari', '', (T.byProd || []).length ? hxBars(T.byProd.map((x) => ({ l: x.name, v: x.n }))) : hxNo('Belum ada data'))}</div>`
    + hxDet('iblog', 'Log webhook', 'Data masuk, kiriman otomatis, dan kesalahan', (T.log || []).map((x) => `<div class="hx-lg"><small>${jtTime(x.t)} · ${esc(IBSRC[x.src] || x.src)}</small><span><b>${esc(x.ev)}</b> ${esc(x.det || '')}</span></div>`).join('') || hxNo('Belum ada catatan'));
}
function ibSetView(T) {
  const c = T.cfg, U = T.urls, cp = (l, v) => `<label class="hx-f"><small>${l}</small><span class="hx-cp"><input readonly value="${esc(v)}" onclick="this.select()">${hxIBtn('copy', 'Salin', `ibCopy('${esc(v)}','${l} disalin')`)}</span></label>`, sec = (id, l, v) => `<label class="hx-f"><small>${l}${v ? ` (tersimpan ${esc(v)})` : ''}</small><input id="${id}" type="password" autocomplete="off" placeholder="${v ? 'Isi untuk mengganti' : ''}"></label>`;
  return `<div class="hx-ha l">Status: ${ibStat(T)}</div>${hxTgF('ibOn', c.on, 'Terima DM dan komentar')}${hxTgF('ibAd', c.autoDm, 'Balas DM otomatis', 'Hanya yang berisi kata kunci atau skor tinggi, sekali per orang per 24 jam')}${hxTgF('ibAc', c.autoCm, 'Balas komentar publik otomatis', 'Paling banyak 30 per jam')}${hxTgF('ibAp', c.autoPr, 'Pesan pribadi pembuka dari komentar', 'Sekali per komentar, hanya skor tinggi')}
<label class="hx-f"><small>Kata kunci DM, pisahkan dengan koma</small><input id="ibKw" value="${esc(c.kw)}"></label><label class="hx-f"><small>Balasan publik untuk komentar</small><textarea id="ibPub" rows="2">${esc(c.pub)}</textarea></label><label class="hx-f in"><small>Batas skor prioritas tinggi</small><input type="number" id="ibMin" min="30" max="95" value="${c.min}"></label>
<details class="hx-sub"><summary>Link Lynk per produk</summary><small class="mu">Kosong berarti memakai ${esc(c.lynk)}</small>${['jpdf', 'jtemplate', 'jkonv', 'video', 'jpos', 'jcoffe', 'jdata', 'custom'].map((k) => `<label class="hx-f"><small>${esc(T.prods[k] || k)}</small><input data-ibl="${k}" value="${esc((c.links || {})[k] || '')}" placeholder="https://lynk.id/mucus/…"></label>`).join('')}</details>
<div class="hx-ha l">${hxBtn('save', 'Simpan', 'ibSave(this)', 'pri')}</div>
<details class="hx-sub" open><summary>Zapier, Make, atau n8n (paling mudah)</summary><p class="mu">Pemicu: komentar atau DM baru. Aksi: Webhooks, POST JSON ke alamat ini dengan kolom <code>src</code>, <code>kind</code> (dm/comment), <code>name</code>, <code>uid</code>, <code>id</code>, <code>text</code>, <code>url</code>.</p>${cp('URL webhook (rahasia)', U.hook)}<div class="hx-ha l">${hxBtn('rotate-ccw', 'Ganti kunci', "ibRegen(this,'hook')")}</div></details>
<details class="hx-sub"><summary>Facebook Page dan Instagram (Meta)</summary><p class="mu">developers.facebook.com, buka App Anda, menu Webhooks. Langganan <code>messages</code> dan <code>feed</code> untuk Page, <code>messages</code> dan <code>comments</code> untuk Instagram. Butuh Facebook Page, bukan profil pribadi.</p>${cp('Callback URL', U.meta)}${cp('Verify Token', c.verify)}${sec('ibMs', 'App Secret', c.metaSecret)}${sec('ibMt', 'Page Access Token', c.metaTok)}<div class="hx-ha l">${hxBtn('save', 'Simpan kunci Meta', 'ibSaveKeys(this)', 'pri')}${hxBtn('rotate-ccw', 'Ganti Verify Token', "ibRegen(this,'verify')")}</div></details>
<details class="hx-sub"><summary>TikTok</summary><p class="mu">TikTok for Developers, buka App, menu Webhooks. TikTok belum membuka pengiriman DM lewat API, jadi balasannya disalin manual dari Pipeline Leads.</p>${cp('Callback URL', U.tiktok)}${sec('ibTs', 'Client Secret', c.ttSecret)}<div class="hx-ha l">${hxBtn('save', 'Simpan kunci TikTok', 'ibSaveKeys(this)', 'pri')}</div></details>`;
}
function ibSave(b) {
  const links = {}; document.querySelectorAll('[data-ibl]').forEach((i) => { links[i.dataset.ibl] = i.value.trim(); });
  busy(b, async () => { await haApi('/api/admin/ib/cfg', { method: 'POST', body: hubJ({ on: hxOn('ibOn'), autoDm: hxOn('ibAd'), autoCm: hxOn('ibAc'), autoPr: hxOn('ibAp'), min: +$('#ibMin').value, kw: $('#ibKw').value, pub: $('#ibPub').value, links }) }); toast('Tersimpan'); HIB = null; hxDrop('system'); R(); });
}
function ibGen(b) { busy(b, async () => { try { const r = await haApi('/api/admin/ib/content', { method: 'POST', body: hubJ({ act: 'gen', n: 3 }), ms: 90000 }); toast(`${r.n} materi konten dibuat`); HIB = null; hxDrop('pipe'); R(); } catch (e) { toast(e.message); } }); }
function ibPost(b, id, act) { busy(b, async () => { try { await haApi('/api/admin/ib/content', { method: 'POST', body: hubJ({ act, id }) }); HIB = null; hxDrop('pipe'); R(); } catch (e) { toast(e.message); } }); }
async function ibPostCopy(id, capOnly) {
  const x = (HIB.content || []).find((p) => p.id == id); if (!x) return;
  const t = capOnly ? `${x.caption || ''}\n${x.cta || ''}\n${x.tags || ''}` : `${x.hook || ''}\n\n${x.caption || ''}\n\n${x.cta || ''}\n${x.tags || ''}`;
  await ibCopy(t, capOnly ? 'Caption disalin' : 'Materi disalin — tempel saat posting di TikTok');
  if (!capOnly) { try { await haApi('/api/admin/ib/content', { method: 'POST', body: hubJ({ act: 'use', id }) }); } catch (e) { } window.open('https://www.tiktok.com/tiktokstudio/upload', '_blank', 'noopener'); HIB = null; hxDrop('pipe'); R(); }
}
function ibSaveKeys(b) {
  const o = {}; const ms = $('#ibMs'), mt = $('#ibMt'), ts = $('#ibTs');
  if (ms && ms.value.trim()) o.metaSecret = ms.value.trim(); if (mt && mt.value.trim()) o.metaTok = mt.value.trim(); if (ts && ts.value.trim()) o.ttSecret = ts.value.trim();
  if (!Object.keys(o).length) return toast('Isi dulu kuncinya');
  busy(b, async () => { try { await haApi('/api/admin/ib/cfg', { method: 'POST', body: hubJ(o) }); toast('Kunci tersimpan (tidak ditampilkan lagi)'); HIB = null; hxDrop('pipe'); R(); } catch (e) { toast(e.message); } });
}
function ibRegen(b, what) { hxAsk({ t: 'Ganti kunci?', d: what == 'hook' ? 'Ganti kunci webhook? Zap/skenario lama harus memakai URL baru.' : 'Ganti Verify Token? Isi ulang di pengaturan Webhooks Meta.', ok: 'Ganti', danger: 1 }).then((y) => y && busy(b, async () => { try { await haApi('/api/admin/ib/cfg', { method: 'POST', body: hubJ({ regen: what }) }); HIB = null; hxDrop('pipe'); R(); } catch (e) { toast(e.message); } })); }
function ibImport(b) {
  const text = $('#ibIt').value.trim(); if (!text) return toast('Tempel komentar dulu');
  busy(b, async () => { try { const r = await haApi('/api/admin/ib/import', { method: 'POST', body: hubJ({ src: $('#ibIs').value, kind: $('#ibIk').value, text }), ms: 90000 }); toast(`${r.n} pesan dinilai · ${r.hot} hot${r.dup ? ' · ' + r.dup + ' sudah ada' : ''}`); HIB = null; hxDrop('pipe'); R(); } catch (e) { toast(e.message); } });
}
function ibTest(b) {
  const text = $('#ibIt').value.trim().split('\n')[0]; if (!text) return toast('Tulis 1 pesan untuk diuji');
  busy(b, async () => { try { const r = await haApi('/api/admin/ib/test', { method: 'POST', body: hubJ({ text, kind: $('#ibIk').value }) }); $('#ibTr').innerHTML = `${hxDl([['Skor', `${r.score}, ${IBTIER[r.tier]}`], ['Produk', esc(r.name)], ['Dinilai oleh', r.ai ? 'AI' : 'aturan']])}<p class="hx-pre">${esc(r.reply)}</p>`; } catch (e) { toast(e.message); } });
}

// 1 ketukan: baca clipboard (komentar/DM yang disalin dari TikTok/FB) → langsung dinilai & masuk Leads
const ibSrcOf = (t) => (/tiktok\.com|vt\.tiktok/i.test(t) ? 'tiktok' : /facebook\.com|fb\.watch|fb\.com/i.test(t) ? 'facebook' : /instagram\.com/i.test(t) ? 'instagram' : '');
async function ibRun(text, src, b) {
  text = String(text || '').replace(/https?:\/\/\S+/g, ' ').replace(/[ \t]+/g, ' ').trim();
  if (text.length < 2) return toast('Teks kosong — salin komentarnya dulu (tekan lama → Salin)', 4000);
  const go = async () => { const r = await haApi('/api/admin/ib/import', { method: 'POST', body: hubJ({ src, kind: 'comment', text }), ms: 90000 }); toast(r.n ? `${r.n} pesan masuk · ${r.hot} hot — balasan siap di bawah` : 'Pesan ini sudah pernah dimasukkan', 4500); HIB = null; hxDrop('pipe'); R(); };
  try { b ? await busy(b, go) : await go(); } catch (e) { toast(e.message); }
}
async function ibClip(b) {
  let t = ''; try { t = await navigator.clipboard.readText(); } catch (e) { }
  if (!t) { t = prompt('Tempel komentar di sini (tekan lama → Tempel):') || ''; }
  const sel = document.querySelector('input[name=ibCs]:checked'); ibRun(t, ibSrcOf(t) || (sel ? sel.value : 'tiktok'), b);
}
function ibShared(sh) { const src = ibSrcOf(sh.url + ' ' + sh.text) || localStorage.getItem('ib:src') || 'tiktok'; ibRun(sh.text, src); }
