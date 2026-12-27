'use strict';
/* ============ HEAD ADMIN › Ringkasan: tindakan hari ini → angka utama → tren → lead terbaru ============ */
const ACIC = { tx: 'banknote', esc: 'life-buoy', need: 'message-square', tiket: 'tickets', hot: 'flame', fu: 'triangle-alert', soon: 'clock', exp: 'store', nocron: 'timer', cron: 'timer', kb: 'book-open', off: 'globe', int: 'plug', bank: 'wallet', dup: 'users' };
const hxRn = () => ({ 1: 'hari ini', 7: '7 hari', 30: '30 hari', 0: 'semua waktu' }[HX.r]);
HXV.home = () => {
  const s = HX.sum; if (!s) return HX.err ? '' : hxSkel() + hxSkel();
  const m = s.money, l = s.leads, A = s.act, dg = A.filter((a) => a.lvl == 'danger').length;
  const act = `<section class="hx-card hx-act">${hxH('Perlu Tindakan Hari Ini', A.length ? `${A.length} hal menunggu${dg ? `, ${dg} mendesak` : ''}` : '')}${A.length ? `<div class="hx-al">${A.map((a) => `<div class="hx-ai ${a.lvl}"><i>${hi(ACIC[a.id] || 'circle-alert')}</i><span><b>${a.n > 1 || !['nocron', 'kb', 'bank'].includes(a.id) ? a.n + ' ' : ''}${esc(a.n > 1 || !['nocron', 'kb', 'bank'].includes(a.id) ? a.t : a.t[0].toUpperCase() + a.t.slice(1))}</b><small>${esc(a.d)}</small></span><button class="gh ${a.lvl == 'danger' ? 'pri' : ''}" onclick="hxGo('${a.go}')">${a.btn}</button></div>`).join('')}</div>` : hxNo('Semua beres', 'Tidak ada yang perlu ditangani sekarang.', 'circle-check')}</section>`;
  const kp = hxK([
    { l: 'Berlangganan aktif', v: m.subs, s: Object.entries(m.per).filter(([, x]) => x.paid).map(([a, x]) => `${s.names[a] || a} ${x.paid}`).join(', ') || 'semua aplikasi', ic: 'crown', go: "hxGo('tx')" },
    { l: HX.r == 30 ? 'Omzet 30 hari' : 'Omzet ' + hxRn(), v: rp(m.omzet), s: HX.r == 30 ? m.n + ' transaksi lunas' : '30 hari: ' + rp(m.omzet30), ic: 'banknote', go: "hxGo('tx:paid')" },
    { l: 'Lead masuk', v: l.n.toLocaleString('id-ID'), s: `${l.baru} belum dihubungi`, ic: 'users', go: "hxGo('pipe:semua')" },
    { l: 'Konversi lead', v: String(l.conv).replace('.', ',') + '%', s: `${l.deal} deal`, ic: 'target', go: "hxGo('pipe:deal')" },
    { l: 'Pengunjung website', v: s.visit.toLocaleString('id-ID'), s: hxRn(), ic: 'globe', go: "hxGo('web')" }]);
  const dy = s.days, tot = dy.reduce((a, d) => a + d.s, 0), nw = dy.reduce((a, d) => a + d.n, 0);
  const ch = `<div class="hx-g2">${hxCard('Pendapatan 30 hari', `Total ${rp(tot)}, pembayaran terverifikasi`, hxLine(dy.map((d) => ({ l: hxDay(d.d), v: d.s })), rp))}${hxCard('Toko baru 30 hari', `${nw} toko mendaftar`, hxLine(dy.map((d) => ({ l: hxDay(d.d), v: d.n })), (v) => v + ' toko', '#059669'))}</div>`;
  const fn = hxCard('Funnel konversi', `Rentang ${hxRn()}. Persen dihitung dari langkah sebelumnya.`, hxFun(s.funnel));
  const top = hxCard('Lead terbaru prioritas tinggi', 'Belum dihubungi, urut skor', s.top.length ? `<div class="hx-ll">${s.top.map((x) => `<button onclick="pipeOpen('${x.k}')">${hxScore(x.score)}<span><b>${esc(x.name || 'Tanpa nama')}</b><small>${esc(x.sum || x.txt)}</small></span><em>${esc(s.prods[x.prod] || x.prod || 'Umum')}<br>${hxAgo(x.t)}</em></button>`).join('')}</div>` : hxNo('Belum ada lead baru', 'Lead dari website, Telegram, dan sosmed muncul di sini.', 'users'), hxBtn('', 'Lihat semua', "hxGo('pipe')"));
  return act + kp + ch + `<div class="hx-g2">${fn}${top}</div>`;
};
const hxScore = (n) => `<span class="hx-sc ${n >= 75 ? 'h' : n >= 50 ? 'm' : ''}" title="Skor niat beli">${n}</span>`;
