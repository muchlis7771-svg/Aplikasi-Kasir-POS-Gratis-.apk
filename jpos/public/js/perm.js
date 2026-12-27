'use strict';
/* ============ PAKET APLIKASI (Head Admin) & HAK AKSES PERAN (Owner) ============ */
const tierName = (t) => ((HA.cfg && HA.cfg.pkg && HA.cfg.pkg[t || 'high']) || {}).n || { biasa: 'Standar · Kios', standar: 'Medium · Grosir', high: 'High · Distributor' }[t || 'high'] || 'High';
const FGROUP = [
  ['🛒 Penjualan', ['pos', 'his', 'hisAll', 'retur', 'terima']], ['📦 Produk & stok', ['prod', 'prodEdit', 'beli', 'xls']], ['📍 Outlet & lapangan', ['outlet', 'cek', 'ana', 'kirim', 'kiosMap', 'dnet', 'kanvas', 'gps']],
  ['💰 Keuangan', ['keu', 'jur', 'kas', 'lap', 'backup']], ['👥 Tim', ['abs', 'absAll', 'shiftSet', 'gaji', 'usr', 'aud', 'chat']], ['🏆 Target & insentif', ['tgt', 'tgtAll', 'tgtSet']], ['🛍️ Lainnya', ['onl', 'anti', 'perm', 'meja', 'tg']],
];
const FSUB = { prodEdit: 'prod', hisAll: 'his', absAll: 'abs', aud: 'abs', tgtAll: 'tgt', tgtSet: 'tgt' };

/* ---------- Head Admin: atur isi paket ---------- */
function haPkgCard() {
  const pk = HA.cfg && HA.cfg.pkg; if (!pk) return '';
  const all = (HA.cfg.allf || []).filter((f) => FEAT[f]);
  return `<div class="cd"><h3>Paket aplikasi</h3><small class="mu">Tentukan fitur & batas pengguna tiap paket. Pilih paket per toko lewat tombol “Kelola” di daftar toko. “Beranda” dan “Pengaturan” selalu ada.</small>
<label style="display:block;margin:8px 0"><small class="mu">Paket untuk masa coba (trial) toko baru</small><select id="ptt">${['biasa', 'standar', 'high'].map((t) => `<option value="${t}" ${(HA.cfg.trial_tier || 'high') == t ? 'selected' : ''}>${esc(tierName(t))}</option>`).join('')}</select></label>
${['biasa', 'standar', 'high'].map((t) => { const x = pk[t], fs = new Set(x.f.split(' ')); return `<details class="pkg" style="margin:6px 0"><summary><b>${esc(x.n)}</b> <small class="mu">· ${[...fs].filter((f) => FEAT[f]).length} fitur · maks ${x.max} pengguna</small></summary><div class="fm2" style="margin:8px 0"><label><small class="mu">Nama paket</small><input id="pn_${t}" value="${esc(x.n)}" maxlength="20"></label><label><small class="mu">Maks pengguna</small><input id="px_${t}" type="number" min="1" value="${x.max}"></label><label><small class="mu">Harga per bulan</small><button type="button" class="hx-lk" onclick="hxGo('harga')">${rp(x.pr || 0)}, ubah di Harga Paket</button></label></div>${FGROUP.map((g) => `<b style="font-size:12px">${g[0].replace(/^\S+ /, '')}</b><div class="wrap">${g[1].filter((f) => all.includes(f)).map((f) => `<label class="chip ${fs.has(f) ? 'g' : ''}" style="cursor:pointer;display:inline-flex;gap:4px;align-items:center"><input type="checkbox" style="width:auto" data-pk="${t}:${f}" ${fs.has(f) ? 'checked' : ''}>${esc(FEAT[f])}</label>`).join('')}</div>`).join('')}</details>`; }).join('')}
<div class="wrap" style="margin-top:8px"><button class="pr" onclick="haPkgSave()">Simpan paket</button><button class="gh" onclick="haPkgReset()">Kembalikan default</button></div></div>`;
}
/* harga paket — kartu khusus di atas dasbor Head Admin */
async function haPkgReset() {
  if (!(await hxAsk({ t: 'Kembalikan isi paket ke bawaan?', d: 'Fitur, batas pengguna, dan harga ketiga paket J-POS kembali ke pengaturan awal.', ok: 'Kembalikan', danger: 1 }))) return;
  try { HA.cfg = await haApi('/api/admin/cfg', { method: 'PUT', body: JSON.stringify({ pkg_reset: 1 }) }); toast('Paket dikembalikan ke default'); R(); } catch (e) { toast(e.message); }
}
async function haPkgSave() {
  const pkg = {};
  for (const t of ['biasa', 'standar', 'high']) pkg[t] = { n: $('#pn_' + t).value.trim() || t, max: num($('#px_' + t).value) || 5, pr: HA.cfg.pkg[t].pr, f: $$('[data-pk^="' + t + ':"]').filter((c) => c.checked).map((c) => c.dataset.pk.split(':')[1]).join(' ') };
  try { HA.cfg = await haApi('/api/admin/cfg', { method: 'PUT', body: JSON.stringify({ pkg, trial_tier: $('#ptt').value }) }); toast('Paket disimpan'); R(); } catch (e) { toast(e.message); }
}

/* ---------- Owner: matriks hak akses ---------- */
const PROLES = () => ['admin', 'akuntan', ...lowRoles()];
let PMD = null;
function pmInit(force) { if (PMD && !force) return; PMD = {}; for (const r of PROLES()) PMD[r] = new Set(pmRole(S.pm || {}, r).split(' ').filter(Boolean)); }
function pmTog(r, f) {
  const s = PMD[r]; if (!pkgHas(f)) return toast('Fitur ini ada di paket yang lebih tinggi');
  if (s.has(f)) { s.delete(f); for (const k in FSUB) if (FSUB[k] == f) s.delete(k); } else { s.add(f); if (FSUB[f]) s.add(FSUB[f]); }
  R();
}
function pmReset(r) { PMD[r] = new Set((DEFPERM[r] || '').split(' ').filter((f) => f && pkgHas(f))); R(); }
async function pmSave() {
  if (!S.srv || !canNet()) return toast('Butuh internet untuk menyimpan hak akses');
  const pm = {}; for (const r of PROLES()) pm[r] = [...PMD[r]].filter((f) => f != 'dash' && f != 'set').concat('dash', 'set').join(' ');
  try { const r = await api('/api/perm', { method: 'PUT', body: JSON.stringify({ pm }) }); S.pm = r.pm; save(); toast('Hak akses disimpan — berlaku untuk semua perangkat'); R(); } catch (e) { toast(e.message); }
}
VW.perm = () => {
  pmInit(); const info = LS.get('jpos:info', { wa: '' }), nU = staffList().length, tot = (S.pf || PKGHI).split(' ').filter((f) => FEAT[f]).length, PR = PROLES();
  return `<div class="cd hero hero2"><div class="row" style="margin:0"><span><small>Paket aplikasi Anda</small><h2>${esc(S.tn || 'High')}</h2></span><span class="hbadge">${tot} fitur</span></div><small>${S.lim ? nU + ' dari ' + S.lim + ' pengguna terpakai' : ''}${S.exp ? ' · ' + expTxt() : ''}</small>${info.wa ? `<div style="margin-top:10px"><a class="gh" style="text-decoration:none;color:#fff;border-color:#fff8" target="_blank" rel="noopener" href="${esc(waLink(info.wa, 'Halo, saya ingin naik paket J-POS untuk toko ' + (S.name || '') + ' (kode ' + SID + ')'))}">⬆ Naik paket via WhatsApp</a></div>` : ''}</div>
<div class="cd"><h3>🔐 Hak akses karyawan</h3><small class="mu">Centang fitur yang boleh dipakai tiap peran. Fitur 🔒 belum termasuk paket Anda. Pemilik selalu punya semua fitur paket.</small>
<div class="ov" style="margin-top:8px"><table class="pmt"><tr><th>Fitur${PR.map((r) => `<th class="c"><small>${esc({ admin: 'Admin', akuntan: 'Akuntan', kasir: 'Kasir', spg: 'SPG', sales: 'Sales', kanvas: 'Kanvas', dropping: 'Drop', barista: 'Barista', pelayan: 'Pelayan' }[r])}</small>`).join('')}</tr>
${FGROUP.map((g) => `<tr class="gh2"><td colspan="${PR.length + 1}"><b>${g[0]}</b></tr>${g[1].filter((f) => f != 'perm' && f != 'anti').map((f) => `<tr><td>${esc(FEAT[f])}${FSUB[f] ? '' : ''}${pkgHas(f) ? '' : ' 🔒'}${PR.map((r) => `<td class="c"><input type="checkbox" style="width:20px;height:20px" ${PMD[r].has(f) ? 'checked' : ''} ${pkgHas(f) ? '' : 'disabled'} onchange="pmTog('${r}','${f}')">`).join('')}</tr>`).join('')}`).join('')}</table></div>
<div class="wrap" style="margin-top:10px">${PR.map((r) => `<button class="gh" onclick="pmReset('${r}')">Reset ${esc(ROLE[r].replace('Tim ', ''))}</button>`).join('')}</div>
<button class="pr" style="margin-top:10px" onclick="pmSave()">Simpan hak akses</button>${pkgHas('perm') ? '' : '<small class="rd">Pengaturan hak akses tersedia di paket Standar / High. Perubahan tidak akan diterima server.</small>'}</div>
<div class="cd"><h3>Keamanan & anti-curang</h3>${secForm()}</div>`;
};
VW.perm.after = () => { if (S.srv && canNet() && !VW.perm.ld) { VW.perm.ld = 1; api('/api/staff').then((r) => { const ch = (S.staff || []).length != r.staff.length; S.staff = r.staff; save(); if (ch && V == 'perm' && !$('.md')) R(); }).catch(() => { }).finally(() => setTimeout(() => (VW.perm.ld = 0), 8000)); } };
function secForm() {
  const x = S.set, anti = pkgHas('anti'), sw = (id, lb, on, dis, hint) => `<label class="row" style="margin:6px 0"><span>${lb}${dis ? ' 🔒' : ''}${hint ? '<br><small class="mu">' + hint + '</small>' : ''}</span><input type="checkbox" id="${id}" style="width:24px;height:24px" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}></label>`;
  return `${sw('sc9', 'Verifikasi wajah saat absen', x.fv !== false, false, 'Wajah dicocokkan dengan wajah acuan karyawan; tidak cocok = absen ditolak & dilaporkan')}${sw('sc1', 'Selfie berstempel saat absen', true, true, 'Selalu wajib: foto langsung dari kamera (tidak bisa dari galeri) + stempel jam')}${sw('sc2', 'Wajibkan ONLINE saat absen / check-in', x.onReq === true, !anti, 'Mati (disarankan) = tetap bisa saat offline, ditandai “offline” di audit & dikirim saat ada sinyal. Menyala = harus ada internet')}${sw('sc3', 'Wajib check-in sebelum order (sales/kanvas/dropping)', x.cireq !== false, false, 'Berlaku untuk semua tim lapangan — hanya bisa buat order bila sedang check-in di outlet tsb. Kasir & pemilik selalu dikecualikan.')}${sw('sc4', 'Foto bukti serah terima (dropping)', x.pod !== false, !anti)}
${sw('sc10', 'Order sales otomatis diantar tim dropping', x.autoKirim !== false, !pkgHas('kirim'), 'Order dari sales langsung masuk papan pengantaran (sales tetap bisa mematikannya per order)')}${sw('sc7', 'Tolak serah terima di luar titik outlet', x.dlb !== false, false, 'Tim dropping hanya bisa menyelesaikan pengantaran dalam radius serah terima dari titik outlet')}<label><small class="mu">Radius serah terima dropping (meter)</small><input id="sc8" type="number" min="50" value="${+x.dlr || 300}"></label><label><small class="mu">Check-in otomatis ditutup bila lupa check-out setelah (jam)</small><input id="sc11" type="number" min="1" max="12" value="${+x.ciMax || 4}"></label><div class="fm2"><label><small class="mu">Radius check-in / check-out (meter)<br><small class="mu">Dikunci maksimal 100 m demi keamanan, walau diisi lebih besar</small></small><input id="sc5" type="number" min="10" max="100" value="${Math.min(100, +x.cir || 100)}"></label><label><small class="mu">Akurasi GPS maksimal (meter)</small><input id="sc6" type="number" min="20" value="${+x.gacc || 150}" ${anti ? '' : 'disabled'}></label></div>
<button class="gh a" style="margin-top:8px" onclick="secSave()">Simpan keamanan</button><small class="mu">Catatan: aplikasi tidak bisa mengunci jam Android. Yang dilakukan: stempel waktu dari server, jam HP dibandingkan server, deteksi jam diubah / mundur, deteksi lokasi melompat, dan semua anomali masuk menu Audit.</small>`;
}
function secSave() {
  const g = (i) => $('#' + i); const set = { fv: g('sc9').checked, cireq: g('sc3').checked, cir: Math.max(10, Math.min(100, num(g('sc5').value) || 100)), dlb: g('sc7').checked, autoKirim: g('sc10').checked, ciMax: Math.max(1, Math.min(12, num(g('sc11').value) || 4)), dlr: Math.max(50, num(g('sc8').value) || 300) };
  if (!g('sc1').disabled) { set.selfie = g('sc1').checked; set.onReq = g('sc2').checked; set.pod = g('sc4').checked; set.gacc = Math.max(20, num(g('sc6').value) || 150); }
  emit('set', { set }); toast('Pengaturan keamanan disimpan'); R();
}
