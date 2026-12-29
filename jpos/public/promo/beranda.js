/* Beranda HomeTech: kategori & pencarian produk, lembar detail, info keamanan APK, bukti nyata, tabel paket,
   kalkulator proyek, video lightbox, status & pembaruan di footer. Semua data diambil dari server / file resmi —
   bila datanya belum ada, bagiannya disembunyikan (tidak pernah menampilkan angka karangan). */
(function () {
  var H = document.documentElement, $ = function (q, r) { return (r || document).querySelector(q); }, $$ = function (q, r) { return [].slice.call((r || document).querySelectorAll(q)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var rp = function (n) { return 'Rp' + Math.round(n || 0).toLocaleString('id-ID'); }, tgl = function (d) { var x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); };
  var J = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw 0; return r.json(); }); };
  var info = J('/api/info').catch(function () { return {}; }), site = J('/api/site').catch(function () { return {}; });
  var WA = String(window.PROMO_WA || ''), setWa = function (n) { n = String(n || '').replace(/\D/g, '').replace(/^0/, '62'); if (n.length < 9) return; WA = n; var f = $('#fWa'); f.href = 'https://wa.me/' + n; f.hidden = false; };
  setWa(WA); info.then(function (d) { setWa(d.wa); });
  var go = function (el) { if (typeof el == 'string') el = document.getElementById(el); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  var lock = function (on) { H.classList.toggle('lk', on); };

  /* ---------- kategori + pencarian ---------- */
  var apps = $$('#apps .app'), tabs = $$('.ptab button'), q = $('#pq'), G = 'bisnis';
  var NOTE = { bisnis: 'Kasir, stok dan laporan untuk toko, kafe dan distributor.', gratis: 'Langsung dipakai di browser, tanpa daftar.', personal: 'Untuk keluarga, kreator, trader dan kebutuhan khusus.' };
  apps.forEach(function (a) { a._t = (a.dataset.k + ' ' + $('.top', a).textContent + ' ' + $('.fit', a).textContent + ' ' + $('.dt', a).textContent).toLowerCase(); a._n = $('h3', a).textContent.toLowerCase(); });
  function draw() {
    var w = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean), n = 0;
    apps.forEach(function (a) {
      var ok = w.length ? w.every(function (x) { return a._t.indexOf(x) >= 0; }) : a.dataset.g == G; a.hidden = !ok; if (ok) n++;
      // hasil pencarian: nama produk dulu, lalu kata kunci utama, baru isi detail
      a.style.order = !w.length ? 0 : a._n.indexOf(w[0]) >= 0 ? 0 : (' ' + a.dataset.k).indexOf(' ' + w[0]) >= 0 ? 1 : 2;
    });
    tabs.forEach(function (b) { b.setAttribute('aria-selected', !w.length && b.dataset.g == G ? 'true' : 'false'); });
    $('#pfn').textContent = w.length ? (n ? n + ' produk cocok dengan "' + q.value.trim() + '"' : '') : NOTE[G];
    $('#pqx').hidden = !q.value; $('#pno').hidden = !!n;
  }
  tabs.forEach(function (b) { b.onclick = function () { G = b.dataset.g; q.value = ''; draw(); }; });
  q.addEventListener('input', draw); $('#pqx').onclick = function () { q.value = ''; draw(); q.focus(); };
  $('#pnoB').onclick = function () { if (window.htChat) htChat('Saya mencari aplikasi untuk: ' + q.value.trim()); };
  try { var cari = new URLSearchParams(location.search).get('cari'); if (cari) { q.value = cari.slice(0, 40); setTimeout(function () { go('aplikasi'); }, 300); } } catch (e) { }
  draw();

  /* ---------- lembar detail produk (tombol Kembali HP menutup lembar) ---------- */
  var sh = $('#shd'), cur = null, home = null, pushed = false, back = null;
  function shOpen(k, push) {
    var a = document.getElementById('app-' + k); if (!a) return; if (cur) shPut();
    cur = $('.dt', a); home = a; back = document.activeElement;
    var i = $('.top .ic', a); $('#shI').setAttribute('style', i.getAttribute('style') || ''); $('#shI').innerHTML = i.innerHTML; $('#shT').textContent = $('h3', a).textContent; $('#shS').textContent = $('.sub', a).textContent;
    cur.hidden = false; $('#shB').appendChild(cur); $('#shB').scrollTop = 0; sh.hidden = false; lock(true); $('#shX').focus({ preventScroll: true });
    if (push) { history.pushState({ d: k }, '', '#app-' + k); pushed = true; }
  }
  function shPut() { if (!cur) return; cur.hidden = true; home.appendChild(cur); cur = home = null; }
  function shHide() { if (sh.hidden) return; shPut(); sh.hidden = true; lock(false); if (back && back.focus) back.focus({ preventScroll: true }); }
  // tutup lembar; then dijalankan sesudah riwayat browser kembali supaya posisi gulir tidak tertimpa
  function shClose(then) { if (sh.hidden) { if (then) then(); return; } shHide(); if (pushed) { pushed = false; history.back(); if (then) setTimeout(then, 120); } else { history.replaceState(null, '', location.pathname + location.search); if (then) then(); } }
  addEventListener('popstate', function () { var m = /^#app-(\w+)$/.exec(location.hash); if (!m && !sh.hidden) { pushed = false; shHide(); } });
  $('#shX').onclick = function () { shClose(); }; sh.addEventListener('click', function (e) { if (e.target === sh) shClose(); });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-dt],[data-wz]'); if (!t) return; e.preventDefault();
    if (t.dataset.dt) shOpen(t.dataset.dt, true); else shClose(function () { htDaftar(t.dataset.wz); });
  });
  // fokus keyboard tetap di dalam lembar
  document.addEventListener('keydown', function (e) {
    if (e.key == 'Escape') { if (!$('#vlb').hidden) return vlHide(); if (!sh.hidden && $('#buyM').hidden && !$('#dlg').open) shClose(); return; }
    var box = !$('#vlb').hidden ? $('#vlb') : !sh.hidden && $('#buyM').hidden && !$('#dlg').open ? sh : null; if (e.key != 'Tab' || !box) return;
    var f = $$('button,a[href],summary,video,input', box).filter(function (x) { return x.offsetParent; }), a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });
  // tautan lama tetap berfungsi: #app-jdata, #jpos, #jparc, #jpdf, #fotovideo, #pesan …
  var OLD = { jpos: 'jpos', jcoffe: 'jcoffe', jdata: 'jdata', jparc: 'jaga', jaga: 'jaga', jpres: 'jpres', jkam: 'jkam', jvc: 'jvc', jtrading: 'jtrading', jtemplate: 'jtemplate', jpdf: 'jpdf', jkonv: 'jkonv', fotovideo: 'fotovideo', 'app-jparc': 'jaga' };
  function hash() {
    var h = decodeURIComponent(location.hash.slice(1)), k = OLD[h] || (/^app-/.test(h) && document.getElementById(h) ? h.slice(4) : '');
    if (k) { G = document.getElementById('app-' + k).dataset.g; q.value = ''; draw(); $('#aplikasi').scrollIntoView(); shOpen(k, false); } else if (h == 'pesan') go('daftar');
  }
  addEventListener('hashchange', function () { if (sh.hidden) hash(); }); hash();

  /* ---------- info & keamanan APK ---------- */
  var AI = {}, LIVE = {};
  // versi · ukuran · tanggal; bagian yang tidak diketahui dilewati
  function apkMeta(k) {
    var a = AI[k], L = LIVE[k] || {}, v = L.v || (a && a.v) || '', same = a && (!L.v || !a.v || L.v == a.v) && (!L.size || L.size == a.size), d = tgl(L.d || (same && a.d) || '');
    var p = [v ? 'v' + String(v).replace(/^v/, '') : '', same ? (a.size >= 1e6 ? (a.size / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' MB' : Math.ceil(a.size / 1024) + ' KB') : '', d ? 'rilis ' + d : ''].filter(Boolean);
    return { a: a, L: L, same: same, t: p.join(' · ') };
  }
  function apkRow(el) {
    var m = apkMeta(el.dataset.a), a = m.a, L = m.L, same = m.same;
    $('small', el).innerHTML = esc(m.t || 'File APK Android') + (L.note ? '<br>' + esc(L.note) : '');
    var nx = el.nextElementSibling; if (nx && nx.classList.contains('safe')) nx.remove(); if (!a) return;
    var s = document.createElement('details'); s.className = 'safe'; s.style.marginBottom = '8px';
    s.innerHTML = '<summary>🛡️ File resmi · cek keaslian</summary>' + (same ? '<p>Sidik SHA-256 file ini:<code>' + a.sha + '</code></p>' : '<p>File baru saja diperbarui. Sidik SHA-256-nya sedang disiapkan.</p>') +
      '<p><a href="#cek" data-cek>Cocokkan file yang sudah diunduh</a></p>' + (a.alt ? '<p><a href="' + esc(a.alt) + '" target="_blank" rel="noopener">Unduh lewat tautan alternatif (GitHub)</a></p>' : '') +
      '<p>Ingin pemeriksaan pihak ketiga? Unggah file ke <a href="https://www.virustotal.com/gui/home/upload" target="_blank" rel="noopener">VirusTotal</a>.</p>';
    el.after(s);
  }
  var rows = function () {
    $$('.apkr').forEach(apkRow);
    // ringkasan semua APK di panduan instalasi; tombolnya membuka lembar detail tempat unduhan berada
    var h = $$('.apkr').map(function (el) { var k = el.dataset.a, t = apkMeta(k).t, app = el.closest('.app') || home; return t && app ? '<li><div><b>' + esc(AI[k] ? AI[k].n : $('b', el).textContent) + '</b><small>' + esc(t) + '</small></div><button type="button" class="btn o s" data-dt="' + app.id.slice(4) + '">Unduh</button></li>' : ''; }).join('');
    $('#apkL').innerHTML = h; $('#apkD').hidden = !h;
  };
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-cek]'); if (!t) return; e.preventDefault(); shClose(function () { go('cek'); }); });
  var W = function (h) { return 'https://' + h + '.muchlis7771.workers.dev'; }, NEWS = [], RL = {};
  function live(keys, o) { keys.forEach(function (k) { if (RL[k] && !o.note) return; LIVE[k] = Object.assign(LIVE[k] || {}, o); }); rows(); }
  function setA(m) { Object.keys(m).forEach(function (id) { var e = document.getElementById(id); if (e && !e.dataset.apk && !e.dataset.w && /^https:\/\//.test(m[id] || '')) e.href = m[id]; }); }
  function news(n, v, d, t) { NEWS.push({ n: n, v: v, d: +new Date(d) || 0, t: t || '' }); }
  // rilis & link daftar/masuk yang diatur di Head Admin › Aplikasi & URL
  J('/api/public/products').then(function (d) { d.products.forEach(function (p) {
    document.querySelectorAll('[data-au="' + p.slug + '"] [data-w],[data-w][data-au="' + p.slug + '"]').forEach(function (a) { var h = p[a.dataset.w]; a.hidden = !h; if (h && a.href != h) a.href = h; });
    if (p.managed && p.info_key) { RL[p.info_key] = { n: p.name, v: p.version_name, size: p.file_size_bytes || 0, sha: p.sha256 || '', d: p.published_at, url: p.download_url }; AI[p.info_key] = RL[p.info_key]; }
  }); rows(); }).catch(function () { });
  J('apk-info.json').then(function (d) { AI = Object.assign({}, d.apps || {}, RL); rows();
    // file bisa berganti tanpa website ikut diperbarui → sidik hanya ditampilkan bila ukurannya masih sama
    ['jpos', 'jdata'].forEach(function (k) { if (AI[k] && !RL[k]) fetch(AI[k].url, { method: 'HEAD' }).then(function (r) { var n = +r.headers.get('content-length'); if (r.ok && n > 1e5 && n != AI[k].size) live([k], { size: n, d: ' ' }); }).catch(function () { }); });
  }).catch(function () { });
  var jobs = [
    J('/ota.json').then(function (a) { news('J-POS', a.v, a.t, a.note); live(['jpos'], { note: 'Setelah dipasang, memperbarui diri ke v' + a.v }); }),
    J('https://raw.githubusercontent.com/muchlis7771-svg/aplikasi-kasir-pos-gratis-.apk/main/jpos/apk-dist/report-version.json').then(function (a) { live(['jdata'], { v: a.versionCode }); return J('apk-info.json').then(function (i) { news('J-DATA Report', a.versionCode, i.apps.jdata.d, a.notes); }); }),
    J(W('jkam-api') + '/api/public/apps').then(function (a) { var d = a.downloads || {}; setA({ jkO: d.owner, jkU: d.user }); live(['jkamO', 'jkamU'], { v: a.version, d: a.built_at }); news('JKam', a.version, a.built_at); }),
    J(W('jvc') + '/api/public/apps').then(function (a) { setA({ jvDl: (a.downloads || {}).android }); live(['jvc'], { v: a.version, d: a.built_at }); news('JVC', a.version, a.built_at); }),
    J(W('trading-analisa') + '/api/public/apps').then(function (a) { setA({ jtApk: (a.downloads || {}).android, jtLog: a.login }); live(['jtrading'], { v: a.version, d: a.built_at }); news('JTRADING', a.version, a.built_at); }),
    J(W('parent-child-screenshot') + '/download/latest.json').then(function (a) { var b = W('parent-child-screenshot'); setA({ jrA: a.admin && a.admin.url ? b + a.admin.url : '', jrC: a.target && a.target.url ? b + a.target.url : '' }); live(['jpresA', 'jpresC'], { v: a.version }); }),
    J(W('jagaanak') + '/api/public/apps').then(function (a) { var d = a.downloads || {}; setA({ jgP: d.parent, jgC: d.child }); live(['jagaP', 'jagaC'], { v: a.version }); }),
  ].map(function (p) { return p.catch(function () { }); });
  Promise.all(jobs).then(function () {
    var L = NEWS.filter(function (x) { return x.d; }).sort(function (a, b) { return b.d - a.d; }); if (!L.length) return;
    $('#updL').innerHTML = L.map(function (x) { return '<li><b>' + esc(x.n) + ' v' + esc(x.v) + '</b> · ' + tgl(x.d) + (x.t ? '<br>' + esc(x.t) : '') + '</li>'; }).join(''); $('#upd').hidden = false;
  });

  /* cek keaslian: SHA-256 dihitung di perangkat, dicocokkan dengan semua APK resmi */
  $('#cekF').onchange = function () {
    var f = this.files[0], o = $('#cekO'), I = this; if (!f) return; o.hidden = false; o.className = 'cko'; o.textContent = 'Memeriksa ' + f.name + '…';
    var out = function (c, t) { o.className = 'cko ' + c; o.innerHTML = t; I.value = ''; };
    if (!window.crypto || !crypto.subtle) return out('no', 'Browser ini belum mendukung pemeriksaan. Coba di Chrome versi terbaru.');
    if (f.size > 3e8) return out('no', 'File ini terlalu besar untuk APK HomeTech.');
    Promise.all([f.arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', b); }), J('apk-info.json').then(function (d) { return { apps: Object.assign({}, d.apps, RL) }; })]).then(function (r) {
      var h = [].map.call(new Uint8Array(r[0]), function (x) { return x.toString(16).padStart(2, '0'); }).join(''), A = r[1].apps || {}, k = Object.keys(A).filter(function (x) { return A[x].sha == h; })[0];
      if (k) out('ok', '✅ <b>Cocok dengan ' + esc(A[k].n) + ' resmi' + (A[k].v ? ' v' + esc(A[k].v) : '') + '.</b> File ini sama persis dengan yang dibagikan HomeTech.');
      else out('no', '⚠️ <b>Tidak cocok dengan versi terbaru.</b> Bisa jadi ini versi lama, unduhan yang belum selesai, atau file dari tempat lain. Unduh ulang dari halaman ini sebelum memasang.<br><small>SHA-256: ' + h + '</small>');
    }).catch(function () { out('no', 'File belum bisa diperiksa. Pastikan ada internet, lalu coba lagi.'); });
  };
  if (H.dataset.lay != 'm') $('#caraD').open = $('#apkD').open = true;

  /* ---------- video lightbox ---------- */
  var V = $('#vlV'), vb = null;
  function vlHide() { if ($('#vlb').hidden) return; V.pause(); V.removeAttribute('src'); V.load(); $('#vlb').hidden = true; lock(!sh.hidden); if (vb) vb.focus({ preventScroll: true }); }
  $$('.vthumb').forEach(function (b) { b.onclick = function () { vb = b; $('#vlT').textContent = b.dataset.t; $('#vlb').hidden = false; lock(true); V.src = b.dataset.v; var p = V.play(); if (p) p.catch(function () { }); $('#vlX').focus({ preventScroll: true }); }; });
  $('#vlX').onclick = vlHide; $('#vlb').addEventListener('click', function (e) { if (e.target === this) vlHide(); });

  /* ---------- bukti nyata: ulasan yang disetujui admin + angka toko dari server ---------- */
  Promise.all([J('/api/ulasan').catch(function () { return {}; }), J('/api/site/bukti').catch(function () { return {}; }), site]).then(function (r) {
    var seen = {}, L = (r[0].list || []).filter(function (x) { var k = (x.name + '|' + x.txt).toLowerCase(); if (seen[k] || !x.txt) return false; return (seen[k] = 1); }).slice(0, 6), b = r[1], wil = ((r[2].info || {}).wilayah || '');
    $('#bkl').innerHTML = L.map(function (x) { var n = Math.max(1, Math.min(5, +x.stars || 5)); return '<div class="rv1"><i role="img" aria-label="' + n + ' dari 5 bintang">' + '★'.repeat(n) + '</i><p>' + esc(x.txt) + '</p><small><b>' + esc(x.name) + '</b>' + (x.store ? ' · ' + esc(x.store) : '') + (x.t ? ' · ' + new Date(x.t).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) : '') + '</small></div>'; }).join('');
    var N = []; if (b.toko) N.push([b.toko.toLocaleString('id-ID'), 'toko terdaftar di J-POS']); if (b.aktif) N.push([b.aktif.toLocaleString('id-ID'), 'toko bertransaksi 30 hari terakhir']); if (wil) N.push([wil, 'wilayah pengguna']);
    if (N.length) { $('#bkn').innerHTML = N.map(function (x) { return '<div><b>' + esc(x[0]) + '</b><span>' + x[1] + '</span></div>'; }).join(''); $('#bkn').hidden = false; }
    $('#bukti').hidden = !(L.length || N.length); $('.bkf').hidden = !L.length;
  });

  /* ---------- tabel paket J-POS: harga & fitur langsung dari setelan Head Admin ---------- */
  var F = [['Kasir & cetak struk', 'pos'], ['Stok & produk', 'prod'], ['Laporan', 'lap'], ['Kas & backup', 'kas'], ['Absen & gaji', 'gaji'], ['Buku keuangan', 'keu'], ['Pembelian supplier', 'beli'], ['Sales lapangan + GPS', 'gps'], ['Pengantaran', 'kirim'], ['Target sales', 'tgt'], ['Toko online', 'onl'], ['Jurnal akuntansi', 'jur'], ['Absen anti-curang', 'anti'], ['Laporan ke Telegram', 'tg']];
  info.then(function (d) {
    var P = d.pkg || {}, K = Object.keys(P).filter(function (k) { return P[k].pr > 0; }).sort(function (a, b) { return P[a].pr - P[b].pr; }); if (!K.length) return;
    MINP = P[K[0]].pr; $('#ptMin').textContent = 'mulai ' + rp(MINP) + '/bulan';
    var has = K.map(function (k) { return (' ' + (P[k].f || '') + ' '); });
    $('#ptJ').innerHTML = '<table class="ptb ptj"><thead><tr><th></th>' + K.map(function (k, i) { return '<th scope="col"' + (i == 1 ? ' class="mid"' : '') + '>' + esc(P[k].n.split('·')[0].trim()) + '<small>' + (P[k].pr % 1000 ? rp(P[k].pr) : 'Rp' + P[k].pr / 1000 + ' rb') + '/bln</small></th>'; }).join('') + '</tr></thead><tbody><tr><th scope="row">Pengguna</th>' + K.map(function (k, i) { return '<td' + (i == 1 ? ' class="mid"' : '') + '>maks ' + (+P[k].max || 0) + '</td>'; }).join('') + '</tr>' +
      F.map(function (f) { return '<tr><th scope="row">' + esc(f[0]) + '</th>' + has.map(function (h, i) { var y = h.indexOf(' ' + f[1] + ' ') >= 0; return '<td class="' + (i == 1 ? 'mid ' : '') + (y ? 'y" aria-label="Ada">✓' : 'n" aria-label="Tidak ada">–') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
    $('#ptD').hidden = false;
  });

  /* ---------- kalkulator proyek ---------- */
  var MINP = 25000, KQ = [
    ['Aplikasi seperti apa yang Anda butuhkan?', [['kasir', 'Kasir & stok toko'], ['kafe', 'Kasir kafe / resto'], ['lapor', 'Laporan & olah Excel'], ['tim', 'Sales, absensi, gudang'], ['web', 'Website / toko online'], ['lain', 'Lainnya']]],
    ['Dipakai di perangkat apa?', [['android', 'HP Android'], ['web', 'Browser / website'], ['desktop', 'Laptop / PC'], ['bot', 'Bot Telegram / WhatsApp']]],
    ['Harus tetap jalan tanpa internet?', [['ya', 'Ya, harus offline', 'Sinkron saat online lagi'], ['tidak', 'Tidak perlu', 'Selalu ada internet']]],
  ], KA = [];
  // produk jadi yang sudah menutup kebutuhan → lebih murah daripada membuat dari nol
  var REC = { kasir: ['jpos', 'J-POS'], tim: ['jpos', 'J-POS'], kafe: ['jcoffe', 'JCOFFE POS'], lapor: ['jdata', 'J-DATA Report'] };
  function kDraw() {
    var n = KA.length; $$('#kbar i').forEach(function (i, x) { i.className = x <= n ? 'on' : ''; });
    if (n < 3) {
      $('#kb').innerHTML = '<p class="kq">' + KQ[n][0] + '</p><div class="kop">' + KQ[n][1].map(function (o) { return '<button type="button" data-v="' + o[0] + '">' + esc(o[1]) + (o[2] ? '<small>' + esc(o[2]) + '</small>' : '') + '</button>'; }).join('') + '</div>' + (n ? '<button type="button" class="kbk">← Kembali</button>' : ''); return;
    }
    site.then(function (S) {
      var lb = KA.map(function (v, i) { return KQ[i][1].filter(function (o) { return o[0] == v; })[0][1]; }), off = KA[2] == 'ya', E = (S.est || {})[KA[1]] || {}, up = off ? 1 + (+((S.est || {}).off) || 0) / 100 : 1, r = REC[KA[0]], h = '', bulat = function (x) { return Math.round(x / 50000) * 50000; };
      var harga = E.a > 0 && E.b >= E.a ? rp(bulat(E.a * up)) + ' – ' + rp(bulat(E.b * up)) : '', waktu = E.w1 > 0 && E.w2 >= E.w1 ? E.w1 + '–' + E.w2 + ' minggu' : '';
      if (r) h += '<div class="krs rec"><small>Sudah ada produk jadinya</small><b class="big">' + r[1] + '</b><p>' + (r[0] == 'jpos' ? 'Mulai ' + rp(MINP) + '/bulan, gratis 30 hari' + (off ? ', dan tetap jalan offline.' : '.') : 'Gratis 14 hari, langsung bisa dipakai hari ini.') + ' <a href="#app-' + r[0] + '" data-dt="' + r[0] + '">Lihat detail</a></p></div>';
      h += '<div class="krs"><small>' + (r ? 'Atau dibuat khusus' : 'Dibuat khusus') + ': ' + esc(lb[1]) + ', ' + (off ? 'bisa offline' : 'online') + '</small>' + (harga ? '<b class="big">' + harga + '</b>' : '') + '<p>' + (waktu ? 'Perkiraan pengerjaan ' + waktu + '. ' : '') + (harga ? 'Ini kisaran awal. Harga pasti menyusul setelah daftar fitur disepakati.' : 'Kisaran harga dan waktu dihitung tim dari jawaban ini, gratis dan tanpa komitmen.') + '</p></div>';
      var msg = 'Halo HomeTech, saya mau konsultasi proyek.\n• Kebutuhan: ' + lb[0] + '\n• Perangkat: ' + lb[1] + '\n• Offline: ' + (off ? 'ya' : 'tidak') + (harga ? '\n• Estimasi di website: ' + harga + (waktu ? ', ' + waktu : '') : '') + '\nMohon info selanjutnya.';
      h += '<div class="kac"><a class="btn p" target="_blank" rel="noopener" href="https://wa.me/' + WA + '?text=' + encodeURIComponent(msg) + '">Kirim ke WhatsApp CS</a><button type="button" class="btn o" id="kF">Isi formulir proyek</button></div><button type="button" class="kbk" data-u="1">← Hitung ulang</button>';
      $('#kb').innerHTML = h;
      $('#kF').onclick = function () { var K = $('#pjK'); K.value = KA[1]; var n = $('#pjD'); if (!n.value) n.value = 'Kebutuhan: ' + lb[0] + '. Perangkat: ' + lb[1] + '. Offline: ' + (off ? 'ya' : 'tidak') + '.\nDetail: '; $('#pjD2').open = true; go('pjD2'); setTimeout(function () { $('#pjN').focus({ preventScroll: true }); }, 500); };
    });
  }
  $('#kb').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.id == 'kF') return; if (b.dataset.v) KA.push(b.dataset.v); else if (b.dataset.u) KA = []; else if (b.classList.contains('kbk')) KA.pop(); else return; kDraw(); });
  kDraw();

  /* ---------- footer ---------- */
  site.then(function (S) { var i = S.info || {}; if (i.kota) $('#fKota').textContent = '📍 ' + i.kota; if (i.jam) $('#fJam').textContent = '💬 ' + i.jam; });
  J('/api/ping').then(function () { $('#fSt').className = 'sts ok'; $('#fSt').lastChild.nodeValue = 'Server HomeTech normal'; }).catch(function () { $('#fSt').className = 'sts no'; $('#fSt').lastChild.nodeValue = 'Server sedang terganggu'; });
})();
