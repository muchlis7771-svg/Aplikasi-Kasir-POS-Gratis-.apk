'use strict';
/* ============ HEAD ADMIN: kerangka, navigasi & komponen ============
   Halaman: ha-home (Ringkasan) · ha-inbox · ha-leads · ha-tx (Transaksi, Pesanan) · ha-tenant (Toko, Produk) · ha-set (Pengaturan)
   Semua badge & angka utama dari satu sumber: GET /api/admin/summary (HX.sum). */
const HX = { sum: null, r: 30, drawer: 0, d: {}, sync: 0, busy: 0, err: '' };
try { const r = localStorage.getItem('ha:r'); if (['0', '1', '7', '30'].includes(r)) HX.r = +r; } catch (e) { }
const HXN = [
  ['home', 'Ringkasan', 'layout-dashboard', [['home', 'Ringkasan']]],
  ['inbox', 'Inbox & Eskalasi', 'inbox', [['inbox', 'Percakapan'], ['tiket', 'Komplain Toko'], ['ulasan', 'Ulasan'], ['life', 'Log Follow-up & Broadcast']]],
  ['leads', 'Leads & Pemasaran', 'users', [['pipe', 'Pipeline Leads'], ['ib', 'Inbound Sosmed'], ['studio', 'Studio Konten'], ['agent', 'Grup Telegram'], ['web', 'Website & APK'], ['ref', 'Referral']]],
  ['tx', 'Transaksi & Penjualan', 'receipt', [['tx', 'Transaksi & Tagihan'], ['pesan', 'Pesanan'], ['lic', 'Lisensi']]],
  ['prod', 'Produk & Tenant', 'store', [['toko', 'J-POS Toko'], ['webprod', 'Produk Web'], ['apps', 'Aplikasi HomeTech'], ['act', 'Aktivitas']], ['jpdf', 'kv', 'jt']],
  ['set', 'Pengaturan', 'settings', [['harga', 'Harga Paket & Billing'], ['chan', 'Channel & Integrasi'], ['cs', 'AI & Sistem'], ['fu', 'Aturan Follow-up'], ['urls', 'Aplikasi & URL'], ['umum', 'Umum J-POS'], ['log', 'Sistem & Log'], ['akun', 'Akun Admin']]],
];
const HXSUB = { jpdf: 'JPDF', kv: 'JKonv', jt: 'JTemplate' };
// nama tab lama (dipakai tautan & kode lama) → halaman baru
const HXOLD = { hub: 'home', dash: 'toko', bayar: 'tx', sales: 'tx', lead: 'pesan', projreq: 'pesan', chat: 'inbox', set: 'harga' };
const hxTab = () => { const t = HA.tab || 'home'; return HXOLD[t] || t; };
const hxGrp = (t) => HXN.find((g) => g[3].some((x) => x[0] == t) || (g[4] || []).includes(t)) || HXN[0];
const hxNm = (t) => HXSUB[t] || ((hxGrp(t)[3].find((x) => x[0] == t) || [])[1]) || 'Ringkasan';
const HXV = {}; // tab → fungsi tampilan, diisi tiap modul halaman

/* ---------- data: ambil sekali, simpan, tampil ulang ---------- */
const HXRT = new Set(['tx', 'pipe', 'pesan']); // data yang mengikuti rentang waktu di topbar
async function hxFetch(key, url) {
  HX.busy++; hxSpin();
  try { HX.d[key] = await haApi(url); HX.sync = Date.now(); } catch (e) { if (e.status == 401) { haOut(); return toast('Sesi berakhir, masuk ulang'); } if (!HX.d[key] || HX.d[key].ld) HX.d[key] = { err: e.message }; else toast(e.message); }
  HX.busy--; hxSpin(); hxDraw();
}
function hxGet(key, url) { if (!HX.d[key]) { HX.d[key] = { ld: 1 }; hxFetch(key, url); } return HX.d[key]; }
const hxDrop = (...k) => k.forEach((x) => delete HX.d[x]);
async function hxSum() { try { HX.sum = await haApi('/api/admin/summary?r=' + HX.r); HX.sync = Date.now(); HX.err = ''; } catch (e) { if (e.status == 401) return haOut(); HX.err = e.message; } hxDraw(); }
// setelah mengubah data: segarkan daftar terkait + ringkasan (badge ikut berubah)
function hxAfter(...keys) { hxDrop(...keys); hxSum(); }
const hxWait = (d) => (d.ld ? hxSkel() : `<div class="hx-card hx-empty">${hi('triangle-alert')}<b>Data gagal dimuat</b><small>${esc(d.err)}</small><button class="gh" onclick="hxReload()">Coba lagi</button></div>`);
const hxSkel = () => `<div class="hx-card">${'<i class="hx-sk"></i>'.repeat(5)}</div>`;
const hxNo = (t, d, ic = 'inbox') => `<div class="hx-empty">${hi(ic)}<b>${t}</b>${d ? `<small>${d}</small>` : ''}</div>`;
function hxReload() { HX.d = {}; HUB = null; HAG = HTG = HTC = HCS = HLF = HJT = HKV = HJP = HIB = HGM = HLX = null; HAK = HASL = null; HAC.ul = null; HAA.d = null; HAW.site = null; HAW.err = ''; hxSum(); if (['toko', 'umum'].includes(hxTab())) haLoad(); R(); }
function hxRange(r) { HX.r = +r; try { localStorage.setItem('ha:r', r); } catch (e) { } HXRT.forEach((k) => delete HX.d[k]); Object.values(HXS).forEach((s) => { if (s.pg) s.pg = 0; }); HX.sum = HX.sum ? { ...HX.sum, old: 1 } : null; hxSum(); R(); }
// target: 'tab' · 'tab:filter' · 'run:<jadwal>'
function hxGo(go) {
  const [t, a] = String(go).split(':'); if (t == 'run') return hxRun(null, a);
  if (a && HXS[t]) Object.assign(HXS[t], HXS[t].pre(a), { pg: 0 }); if (t == 'life' && a) { HLFF = a; HLF = null; HXS.life.v = 'cust'; }
  HA.tab = t; HX.drawer = 0; R(); window.scrollTo(0, 0);
}
const HXS = {}; // keadaan filter per halaman

/* ---------- menggambar tanpa kehilangan fokus, isian, dan posisi gulir ---------- */
const hxTyping = () => { const a = document.activeElement; return !!(a && a.closest('.ha') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.dataset.keep && !['checkbox', 'radio'].includes(a.type)); };
let HXQ = 0;
function hxDraw() { if (!HT || MODE != 'ha') return; if (document.querySelector('.md') || hxTyping()) { clearTimeout(HXQ); HXQ = setTimeout(hxDraw, 1500); return; } clearTimeout(HXQ); R(); }
function hxRender(app) {
  const f = document.activeElement, fid = f && f.dataset && f.dataset.keep && f.id, pos = fid ? [f.selectionStart, f.selectionEnd] : null, sc = {}; document.querySelectorAll('[data-sc]').forEach((e) => (sc[e.dataset.sc] = e.scrollTop));
  const op = new Set([...document.querySelectorAll('.ha details[data-k][open]')].map((e) => e.dataset.k));
  try { app.innerHTML = hxShell(); } catch (e) { console.error(e); app.innerHTML = `<div class="ha"><div class="hx-card"><b>Terjadi kesalahan</b><p class="rd">${esc(e.message)}</p><button class="gh" onclick="HA.tab='home';hxReload()">Kembali ke Ringkasan</button></div></div>`; }
  document.querySelectorAll('[data-sc]').forEach((e) => { if (sc[e.dataset.sc] != null) e.scrollTop = sc[e.dataset.sc]; }); document.querySelectorAll('.ha details[data-k]').forEach((e) => { if (op.has(e.dataset.k)) e.open = true; });
  if (fid) { const n = document.getElementById(fid); if (n) { n.focus({ preventScroll: true }); try { n.setSelectionRange(pos[0], pos[1]); } catch (e) { } } }
  const a = document.querySelector('.hx-tabs .a'), bar = a && a.parentElement; if (bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = a.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2;
  if (typeof hxAfterDraw == 'function') hxAfterDraw();
}
const hxSpin = () => { const e = document.getElementById('hxrf'); if (e) e.classList.toggle('sp', HX.busy > 0); };
const hxAgo = (t) => { if (!t) return '-'; const s = (Date.now() - t) / 1000; return s < 60 ? 'baru saja' : s < 3600 ? Math.floor(s / 60) + ' menit lalu' : s < 86400 ? Math.floor(s / 3600) + ' jam lalu' : s < 6048e2 ? Math.floor(s / 86400) + ' hari lalu' : dstr(t); };
const hxAge = (t) => { const h = Math.floor((Date.now() - t) / 36e5); return h < 1 ? Math.max(1, Math.floor((Date.now() - t) / 6e4)) + ' menit' : h < 48 ? h + ' jam' : Math.floor(h / 24) + ' hari'; };

/* ---------- kerangka: sidebar + topbar ---------- */
function hxShell() {
  const t = hxTab(), g = hxGrp(t), S0 = HX.sum, B = (S0 && S0.badge) || {};
  if (!S0 && !HX.err && !HX.ld) { HX.ld = 1; hxSum().then(() => (HX.ld = 0)); }
  const nav = HXN.map((x) => { const on = x == g, n = B[x[0]] || 0; return `<button class="hx-nv ${on ? 'a' : ''}" ${on ? 'aria-current="page"' : ''} onclick="hxGo('${x[3][0][0]}')">${hi(x[2])}<span>${x[1]}</span>${n ? `<em class="${x[0] == 'set' ? 'r' : ''}">${n > 99 ? '99+' : n}</em>` : ''}</button>`; }).join('');
  const sub = g[3].length > 1 ? `<nav class="hx-tabs" aria-label="${g[1]}">${g[3].map((x) => `<button class="${x[0] == t || (x[0] == 'webprod' && HXSUB[t]) ? 'a' : ''}" onclick="hxGo('${x[0]}')">${x[1]}</button>`).join('')}</nav>` : '';
  const u = (S0 && S0.user) || (HA.cfg && HA.cfg.user) || 'headadmin', rng = [['1', 'Hari ini'], ['7', '7 hari'], ['30', '30 hari'], ['0', 'Semua']];
  return `<div class="ha hx ${HX.drawer ? 'dr' : ''}"><div class="hx-dim" onclick="HX.drawer=0;R()"></div>
<aside class="hx-side"><div class="hx-logo"><i>H</i><span><b>HomeTech</b><small>Head Admin</small></span><button class="hx-ib hx-cl" onclick="HX.drawer=0;R()" aria-label="Tutup menu">${hi('x')}</button></div>${nav}<span class="hx-sp"></span><button class="gh hx-vt" onclick="HX.drawer=0;hxGo('urls');scrollTo(0,0)">${hi('key')}Brankas login</button><div class="hx-me"><i>${esc(u[0].toUpperCase())}</i><span><b>${esc(u)}</b><small>Pemilik aplikasi</small></span></div></aside>
<div class="hx-main"><header class="hx-top"><button class="hx-ib hx-bg" onclick="HX.drawer=1;R()" aria-label="Buka menu">${hi('menu')}</button><h1>${esc(HXSUB[t] ? HXSUB[t] : g[1])}</h1>
<div class="hx-tr"><button class="hx-ib" onclick="hxFind()" aria-label="Cari" title="Cari toko, lead, transaksi">${hi('search')}</button>${hxSeg(rng, String(HX.r), 'hxRange', 'hx-rng')}<small class="hx-sync" title="Terakhir sinkron">${HX.sync ? hm(HX.sync) : '--:--'}</small><button class="hx-ib" id="hxrf" onclick="hxReload()" aria-label="Segarkan" title="Segarkan data">${hi('refresh-cw')}</button><button class="hx-ib hx-out" onclick="hxOut()" aria-label="Keluar" title="Keluar">${hi('log-out')}<span>Keluar</span></button></div></header>
${sub}<div class="hx-body">${HX.err ? `<div class="hx-note r">${hi('triangle-alert')}<span>Ringkasan gagal dimuat: ${esc(HX.err)}</span><button class="gh" onclick="hxSum()">Coba lagi</button></div>` : ''}${(HXV[t] || HXV.home)()}</div></div></div>`;
}
async function hxOut() { if (await hxAsk({ t: 'Keluar dari Head Admin?', ok: 'Keluar' })) { haOut(); HX.sum = null; HX.d = {}; MODE = 'home'; R(); } }
// segarkan berkala: badge tiap 30 detik, inbox lebih sering (lihat ha-inbox)
setInterval(() => { if (HT && MODE == 'ha' && !document.hidden && !HX.ld) hxSum(); }, 30000);

/* ---------- komponen ---------- */
const HXTONE = { g: 'g', o: 'o', r: 'r', b: 'b', n: 'n' };
const hxB = (tone, txt, dot = 1) => `<span class="hx-b ${HXTONE[tone] || 'n'}">${dot ? '<i></i>' : ''}${txt}</span>`;
const hxSeg = (opts, cur, fn, cls = '') => `<div class="hx-seg ${cls}" role="group">${opts.filter(Boolean).map(([v, l, n]) => `<button class="${v == cur ? 'a' : ''}" aria-pressed="${v == cur}" onclick="${fn}('${v}')">${l}${n ? `<em>${n}</em>` : ''}</button>`).join('')}</div>`;
const hxTog = (on, js, label, sub = '') => `<div class="hx-tg"><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><button type="button" class="hx-sw ${on ? 'on' : ''}" role="switch" aria-checked="${!!on}" aria-label="${esc(String(label).replace(/<[^>]+>/g, ''))}" onclick="${js}"><i></i></button></div>`;
// saklar di dalam formulir: nilainya dibaca dengan hxOn(id)
const hxTgF = (id, on, label, sub = '') => hxTog(on, "this.classList.toggle('on');this.setAttribute('aria-checked',this.classList.contains('on'))", label, sub).replace('class="hx-sw', `id="${id}" class="hx-sw`);
const hxOn = (id) => { const e = document.getElementById(id); return !!(e && e.classList.contains('on')); };
const hxK = (items) => `<div class="hx-ks">${items.filter(Boolean).map((k) => { const tg = k.go ? 'button' : 'div'; return `<${tg} class="hx-k ${k.tone || ''}" ${k.go ? `onclick="${k.go}"` : ''}><small>${k.ic ? hi(k.ic) : ''}${k.l}</small><b>${k.v}</b>${k.s ? `<em>${k.s}</em>` : ''}</${tg}>`; }).join('')}</div>`;
const hxH = (t, d, act = '') => `<div class="hx-h"><span><h2>${t}</h2>${d ? `<small>${d}</small>` : ''}</span>${act ? `<div class="hx-ha">${act}</div>` : ''}</div>`;
const hxCard = (t, d, body, act = '') => `<section class="hx-card">${t ? hxH(t, d, act) : ''}${body}</section>`;
const hxDet = (k, t, d, body) => `<details class="hx-card hx-det" data-k="${k}"><summary><span><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span>${hi('chevron-down')}</summary><div>${body}</div></details>`;
const hxNote = (tone, txt, act = '') => `<div class="hx-note ${tone}">${hi(tone == 'g' ? 'circle-check' : tone == 'b' ? 'info' : 'triangle-alert')}<span>${txt}</span>${act}</div>`;
// tabel → di HP otomatis menjadi kartu (label dari judul kolom). cols: [judul, kelas]; rows: [[sel…], atribut]
const hxT = (cols, rows, no) => rows.length ? `<div class="hx-tw"><table class="hx-t"><thead><tr>${cols.map((c) => `<th class="${c[1] || ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(([c, at]) => `<tr ${at || ''}>${c.map((x, i) => `<td class="${cols[i][1] || ''}" data-l="${esc(String(cols[i][0]).replace(/<[^>]+>/g, ''))}"><div>${x}</div></td>`).join('')}</tr>`).join('')}</tbody></table></div>` : no || hxNo('Tidak ada data', 'Coba ubah filter atau rentang waktu.');
const HXPG = 20;
const hxPage = (L, s) => { const mx = Math.max(0, Math.ceil(L.length / HXPG) - 1); s.pg = Math.min(s.pg || 0, mx); return L.slice(s.pg * HXPG, (s.pg + 1) * HXPG); };
const hxPager = (n, k) => { const s = HXS[k], mx = Math.ceil(n / HXPG); return `<div class="hx-pg"><small>${n ? s.pg * HXPG + 1 : 0}–${Math.min(n, (s.pg + 1) * HXPG)} dari ${n.toLocaleString('id-ID')}</small>${mx > 1 ? `<span><button class="hx-ib" ${s.pg ? '' : 'disabled'} onclick="hxPg('${k}',-1)" aria-label="Sebelumnya">${hi('chevron-left')}</button><button class="hx-ib" ${s.pg < mx - 1 ? '' : 'disabled'} onclick="hxPg('${k}',1)" aria-label="Berikutnya">${hi('chevron-right')}</button></span>` : ''}</div>`; };
function hxPg(k, d) { HXS[k].pg += d; R(); const e = document.querySelector('.hx-tw'); if (e) e.scrollIntoView({ block: 'start' }); }
function hxSet(k, o) { Object.assign(HXS[k], o, { pg: 0 }); R(); }
let HXQT = 0;
const hxQ = (k, ph) => `<label class="hx-q">${hi('search')}<input id="hxq_${k}" data-keep="1" type="search" placeholder="${ph}" value="${esc(HXS[k].q || '')}" oninput="clearTimeout(HXQT);const v=this.value;HXQT=setTimeout(()=>hxSet('${k}',{q:v}),250)"></label>`;
const hxHit = (q, ...f) => !q || q.toLowerCase().split(/\s+/).every((w) => f.join(' ').toLowerCase().includes(w));
const hxWa = (no, txt, label = 'WhatsApp') => (no ? `<a class="gh" target="_blank" rel="noopener" href="${esc(waLink(no, txt))}">${hi('message-circle')}${label}</a>` : '');
const hxBtn = (ic, l, js, cls = '') => `<button class="gh ${cls}" onclick="${js}">${ic ? hi(ic) : ''}${l}</button>`;
const hxIBtn = (ic, l, js, cls = '') => `<button class="hx-ib ${cls}" onclick="event.stopPropagation();${js}" aria-label="${l}" title="${l}">${hi(ic)}</button>`;
const hxDl = (rows) => `<dl class="hx-dl">${rows.filter((r) => r && r[1] !== '' && r[1] != null).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

// modal konfirmasi. o: {t judul, d isi HTML, ok, danger, fields:[{id,l,ph,v,opts,area}]} → false atau {id: nilai}
function hxAsk(o) {
  return new Promise((done) => {
    const m = modal(`<h3>${o.t}</h3>${o.d ? `<div class="hx-ad">${o.d}</div>` : ''}${(o.fields || []).map((f) => `<label class="hx-f"><small>${f.l}</small>${f.opts ? `<select id="ax_${f.id}">${f.opts.map((x) => `<option value="${esc(x[0])}" ${x[0] == f.v ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</select>` : f.area ? `<textarea id="ax_${f.id}" rows="3" placeholder="${esc(f.ph || '')}">${esc(f.v || '')}</textarea>` : `<input id="ax_${f.id}" type="${f.type || 'text'}" ${f.type == 'number' ? 'min="0" inputmode="numeric"' : ''} placeholder="${esc(f.ph || '')}" value="${esc(f.v == null ? '' : f.v)}">`}</label>`).join('')}<div class="fm2 hx-af"><button class="gh" id="axn">Batal</button><button class="gh pri ${o.danger ? 'dg-r' : ''}" id="axy">${o.ok || 'Lanjutkan'}</button></div>`);
    let r = false; m.onclose = () => done(r); $('#axn', m).onclick = () => m.close();
    $('#axy', m).onclick = () => { r = Object.fromEntries((o.fields || []).map((f) => [f.id, $('#ax_' + f.id, m).value])); const e = o.check && o.check(r); if (e) { r = false; return toast(e); } m.close(); };
    const f = m.querySelector('input,textarea'); (f || $('#axy', m)).focus();
  });
}
async function hxPost(url, body, msg, method = 'POST') { try { const r = await haApi(url, { method, body: JSON.stringify(body || {}), ms: 60000 }); if (r && r.error) throw new Error(r.error); if (msg) toast(msg); return r || {}; } catch (e) { toast(e.message, 5000); return null; } }
// jalankan jadwal otomatis sekarang (kb = pengetahuan AI CS, dll.)
async function hxRun(b, job) { const go = async () => { toast('Sedang dijalankan…'); const r = await hxPost('/api/admin/cron/run', { job }, ''); if (r) { toast('Selesai dalam ' + (r.ms / 1000).toFixed(1) + ' detik'); HCS = null; hxAfter('system', 'audit'); } }; if (b) busy(b, go); else go(); }

/* ---------- CSV (dibuka rapi di Excel: BOM + titik koma) ---------- */
async function hxCsv(name, head, rows) {
  if (!rows.length) return toast('Tidak ada data untuk diekspor');
  const q = (v) => { v = v == null ? '' : String(v); if (/^[=+\-@\t]/.test(v) && !/^-?\d+([.,]\d+)?$/.test(v)) v = "'" + v; return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  await saveFile(`${name}-${dkey(new Date())}.csv`, new Blob(['\ufeff' + [head, ...rows].map((r) => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'text/csv'); toast(rows.length + ' baris diekspor');
}

/* ---------- grafik SVG ringan ---------- */
// satu seri per grafik (satu sumbu). D: [{l label, v nilai}]
function hxLine(D, fmt, color = 'var(--hx-ac)') {
  const W = 640, H = 170, pl = 6, pr = 6, pt = 18, pb = 22, mx = Math.max(...D.map((d) => d.v), 1), X = (i) => pl + i * (W - pl - pr) / Math.max(1, D.length - 1), Y = (v) => H - pb - v / mx * (H - pt - pb), pts = D.map((d, i) => X(i).toFixed(1) + ',' + Y(d.v).toFixed(1)), w = (W - pl - pr) / D.length;
  if (!D.some((d) => d.v)) return `<div class="hx-empty sm"><small>Belum ada data pada 30 hari terakhir</small></div>`;
  return `<svg class="hx-ch" viewBox="0 0 ${W} ${H}" role="img"><line x1="${pl}" x2="${W - pr}" y1="${H - pb}" y2="${H - pb}" stroke="var(--hx-bd)"/><line x1="${pl}" x2="${W - pr}" y1="${Y(mx)}" y2="${Y(mx)}" stroke="var(--hx-bd)" stroke-dasharray="3 4"/><text x="${pl}" y="${Y(mx) - 6}">${esc(fmt(mx))}</text>
<polygon points="${pl},${H - pb} ${pts.join(' ')} ${W - pr},${H - pb}" fill="${color}" opacity=".09"/><polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
${D.map((d, i) => `<g class="pt"><rect x="${(X(i) - w / 2).toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${H - pb}" fill="transparent"/><circle cx="${X(i).toFixed(1)}" cy="${Y(d.v).toFixed(1)}" r="4" fill="${color}"/><title>${esc(d.l)}: ${esc(fmt(d.v))}</title></g>`).join('')}
${[0, Math.floor((D.length - 1) / 2), D.length - 1].map((i, k) => `<text x="${X(i)}" y="${H - 6}" text-anchor="${['start', 'middle', 'end'][k]}">${esc(D[i].l)}</text>`).join('')}</svg>`;
}
const hxBars = (D, fmt = (v) => v) => { const mx = Math.max(...D.map((d) => d.v), 1); return `<div class="hx-br">${D.map((d) => `<div><span>${esc(d.l)}</span><i><u style="width:${Math.max(d.v ? 2 : 0, d.v / mx * 100).toFixed(1)}%"></u></i><b>${fmt(d.v)}</b></div>`).join('')}</div>`; };
// funnel: tiap langkah dibanding langkah sebelumnya. Kunjungan jauh lebih besar → batang pakai skala akar supaya langkah kecil tetap terlihat
const hxFun = (F) => { const mx = Math.max(...F.map((f) => f[1]), 1); return `<div class="hx-fn">${F.map((f, i) => `<div><span>${esc(f[0])}</span><i><u style="width:${(f[1] ? Math.max(3, Math.sqrt(f[1] / mx) * 100) : 0).toFixed(1)}%"></u></i><b>${f[1].toLocaleString('id-ID')}</b><small>${i && F[i - 1][1] && f[1] <= F[i - 1][1] ? Math.round(f[1] / F[i - 1][1] * 100) + '%' : ''}</small></div>`).join('')}</div>`; };
const hxDay = (d) => { const t = new Date(d * 864e5); return t.getUTCDate() + '/' + (t.getUTCMonth() + 1); };

/* ---------- pencarian cepat lintas data ---------- */
function hxFind() {
  const m = modal(`<label class="hx-q big">${hi('search')}<input id="hxf" type="search" placeholder="Cari toko, lead, atau transaksi" autocomplete="off"></label><div id="hxfr" class="hx-fr"><small>Ketik nama, nomor HP, kode toko, atau nomor invoice.</small></div>`, 'w'), box = $('#hxfr', m); let D = null, tm = 0;
  const load = async () => { const [s, p, t] = await Promise.all([HA.stores.length ? { stores: HA.stores } : haApi('/api/admin/stores'), haApi('/api/admin/pipeline?r=0'), haApi('/api/admin/tx?r=0')]); if (!HA.stores.length) HA.stores = s.stores; D = { s: s.stores, p: p.list, t: t.list, names: t.names }; };
  const row = (ic, t, d, js) => `<button onclick="document.querySelector('.md').close();${js}">${hi(ic)}<span><b>${esc(t)}</b><small>${esc(d)}</small></span></button>`;
  $('#hxf', m).oninput = (e) => { clearTimeout(tm); const q = e.target.value.trim(); tm = setTimeout(async () => { if (q.length < 2) return; if (!D) { box.innerHTML = '<small>Memuat data…</small>'; try { await load(); } catch (er) { box.innerHTML = `<small>${esc(er.message)}</small>`; return; } }
    const s = D.s.filter((x) => hxHit(q, x.name, x.id, x.owner, x.phone, x.email)).slice(0, 6), t = D.t.filter((x) => hxHit(q, x.name, x.inv, x.phone, x.amount, x.access)).slice(0, 6), p = D.p.filter((x) => hxHit(q, x.name, x.phone, x.sum)).slice(0, 6);
    box.innerHTML = (s.length ? '<h4>Toko</h4>' + s.map((x) => row('store', x.name, x.id + ' · ' + (x.owner || ''), `haSum('${esc(x.id)}')`)).join('') : '') + (t.length ? '<h4>Transaksi</h4>' + t.map((x) => row('receipt', x.name, `${x.inv} · ${rp(x.amount)}`, `HX.d.tx=null;hxDrop('tx');hxRange(0);hxSet('tx',{q:'${esc(x.inv)}',st:''});hxGo('tx')`)).join('') : '') + (p.length ? '<h4>Leads</h4>' + p.map((x) => row('user', x.name || 'Tanpa nama', x.src + ' · ' + (x.sum || ''), `hxRange(0);hxSet('pipe',{q:'${esc((x.name || x.phone || '').replace(/['\\]/g, ''))}',st:'',sc:'',g:''});hxGo('pipe')`)).join('') : '') || '<small>Tidak ditemukan.</small>'; }, 250); };
  $('#hxf', m).focus();
}
document.addEventListener('keydown', (e) => { if (!HT || MODE != 'ha') return; if (e.key == 'Escape') { const m = [...document.querySelectorAll('.md')].pop(); if (m) m.close(); else if (HX.drawer) { HX.drawer = 0; R(); } } if (e.key == '/' && !document.querySelector('.md') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); hxFind(); } });
