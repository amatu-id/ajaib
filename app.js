'use strict';
const $ = (s, e = document) => e.querySelector(s);
const $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = 'ajaib.st';
let D = null, BY = {}, LIVE = {};
const ST = Object.assign({ t: 'home', m: 'all', tier: 'p100', q: '', sec: '', minS: 0, setup: '', sort: null, dir: -1, calM: null, calSel: null }, JSON.parse(localStorage.getItem(LS) || '{}'));
const save = () => localStorage.setItem(LS, JSON.stringify({ t: ST.t, m: ST.m, tier: ST.tier, minS: ST.minS }));

const TIERL = { p30: '>30%', p100: '>100%', p300: '>300%', p1000: '>1000%' };
const TIERH = { p30: '60 bar', p100: '180 bar', p300: '365 bar', p1000: '365 bar' };
const TIERD = {
  p30: 'kripto ±2 bulan · saham ±3 bulan', p100: 'kripto ±6 bulan · saham ±9 bulan',
  p300: 'kripto ±1 tahun · saham ±1,5 tahun', p1000: 'kripto ±1 tahun · saham ±1,5 tahun'
};
const KIND = { event: 'Event', pre: 'Pasang lebih awal', proj: 'Proyeksi teknikal', div: 'Dividen', season: 'Musiman', signal: 'Sinyal strategi' };

// ---------- format
const nf = (x, d = 0) => x == null ? '–' : x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
function fpx(x, m) {
  if (x == null) return '–';
  if (m === 'saham') return 'Rp' + nf(Math.round(x));
  const a = Math.abs(x);
  return '$' + (a >= 1000 ? nf(x, 0) : a >= 100 ? nf(x, 2) : a >= 1 ? nf(x, 3) : a >= .01 ? nf(x, 4) : x.toPrecision(4));
}
const pct = (r, d = 1) => r == null ? '–' : (r > 0 ? '+' : '') + nf(r * 100, d) + '%';
const cpct = (r, d = 1) => `<span class="num ${r > 0 ? 'up' : r < 0 ? 'dn' : 'mut'}">${pct(r, d)}</span>`;
const fP = p => p == null ? '–' : p < .001 ? '<0,1%' : nf(p * 100, p < .1 ? 1 : 0) + '%';
const big = (x, m) => x == null ? '–' : (m === 'saham' ? 'Rp' : '$') + (x >= 1e12 ? nf(x / 1e12, 1) + ' T' : x >= 1e9 ? nf(x / 1e9, 1) + (m === 'saham' ? ' M' : ' B') : x >= 1e6 ? nf(x / 1e6, 1) + (m === 'saham' ? ' jt' : ' M') : nf(x / 1e3, 0) + ' rb');
const ago = iso => { const s = (Date.now() - new Date(iso)) / 1e3; return s < 3600 ? Math.max(1, Math.round(s / 60)) + ' mnt' : s < 86400 ? Math.round(s / 3600) + ' jam' : Math.round(s / 86400) + ' hr'; };
const mkTag = m => `<span class="mk ${m === 'kripto' ? 'k' : 's'}">${m === 'kripto' ? 'KRIPTO' : 'IDX'}</span>`;
const inM = a => ST.m === 'all' || a.m === ST.m || a.market === 'semua' || a.market === ST.m;
const scoreLbl = s => s >= 75 ? ['Strong Buy', 'bull'] : s >= 60 ? ['Buy', 'bull'] : s >= 45 ? ['Netral', ''] : s >= 30 ? ['Sell', 'bear'] : ['Strong Sell', 'bear'];
const scoreCell = s => `<span class="sc"><span class="bar"><i style="width:${s}%;background:${s >= 60 ? 'var(--up)' : s >= 45 ? 'var(--warn)' : 'var(--dn)'}"></i></span><b>${s}</b></span>`;
const rBar = p => p == null ? '<span class="dim">–</span>' : `<span class="sc"><span class="bar" style="width:46px"><i style="width:${Math.min(100, p * 100 / .6)}%;background:var(--dn)"></i></span><b class="num" style="width:auto">${fP(p)}</b></span>`;
const pBar = (p, max = 1) => `<span class="sc"><span class="bar" style="width:54px"><i style="width:${Math.min(100, p / max * 100)}%;background:var(--acc)"></i></span><b class="num" style="width:auto">${fP(p)}</b></span>`;
const px = a => LIVE[a.sym + a.m] ?? a.px;
const symCell = a => `<div class="sym">${esc(a.sym)}${mkTag(a.m)}${a.trending ? ' <span class="pill gold">trending</span>' : ''}<small>${esc(a.name)} · ${esc(a.sector)}</small></div>`;

const REG_FILTER = n => !/^(Skor 70 \+ MA200|Oversold Reversal)$/.test(n || '');
function rel(mk, k) {
  const c = D.calib?.[mk]?.[k]; if (!c || !c.lift) return null;
  const l = c.lift;
  return { c, l, lbl: l >= 1.5 ? 'kuat' : l >= 1.15 ? 'sedang' : 'lemah', cls: l >= 1.5 ? 'bull' : l >= 1.15 ? 'warn' : 'bear' };
}
const relPill = (mk, k) => { const r = rel(mk, k); return r ? `<span class="pill ${r.cls}" title="Uji out-of-sample sejak ${r.c.from}: 10% teratas kena ${nf(r.c.top10 * 100, 0)}% vs rata-rata ${nf(r.c.base * 100, 0)}%">${mk === 'kripto' ? 'Kripto' : 'Saham'}: daya pembeda ${r.lbl} (${nf(r.l, 2)}×)</span>` : ''; };

// ---------- load
async function load() {
  try {
    const r = await fetch('data/data.json?t=' + Math.floor(Date.now() / 6e4), { cache: 'no-store' });
    D = await r.json();
  } catch (e) {
    $('#view').innerHTML = '<div class="loading">Data belum tersedia. Coba muat ulang beberapa saat lagi.</div>';
    return;
  }
  BY = {};
  D.assets.forEach(a => BY[a.sym + '|' + a.m] = a);
  $('#stamp').textContent = 'Data ' + new Date(D.built).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' · ' + D.universe.kripto + ' koin · ' + D.universe.saham + ' saham';
  render();
  live();
}

async function live() {
  const syms = D.assets.filter(a => a.m === 'kripto').map(a => a.sym + 'USDT');
  if (!syms.length) return;
  const tick = async () => {
    try {
      const r = await fetch('https://data-api.binance.vision/api/v3/ticker/price?symbols=' + encodeURIComponent(JSON.stringify(syms)));
      if (!r.ok) return;
      for (const t of await r.json()) LIVE[t.symbol.slice(0, -4) + 'kripto'] = +t.price;
      $$('[data-px]').forEach(el => { const [s, m] = el.dataset.px.split('|'); const a = BY[s + '|' + m]; if (a) el.textContent = fpx(px(a), m); });
    } catch (e) { }
  };
  tick();
  setInterval(() => { if (!document.hidden) tick(); }, 60000);
}

// ---------- shell
function render() {
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === ST.t));
  $$('#mk button').forEach(b => b.classList.toggle('on', b.dataset.m === ST.m));
  if (!D) return;
  const v = $('#view');
  v.innerHTML = ({ home, rank, perf, avoid, hype, cal })[ST.t]();
  requestAnimationFrame(() => drawAll(v));
}
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; ST.t = b.dataset.t; save(); render(); scrollTo(0, 0); };
$('#mk').onclick = e => { const b = e.target.closest('button'); if (!b) return; ST.m = b.dataset.m; save(); render(); };
document.addEventListener('click', e => {
  const r = e.target.closest('[data-a]');
  if (r && !e.target.closest('a')) { const [s, m] = r.dataset.a.split('|'); openAsset(s, m); }
});

// ---------- charts
function drawAll(root) {
  $$('canvas[data-spark]', root).forEach(c => { const a = BY[c.dataset.spark]; const mm = D.market[c.dataset.mstate]; spark(c, a ? a.spark : mm ? mm.spark : []); });
  $$('canvas[data-eq]', root).forEach(c => equity(c, D.perf[c.dataset.eq]));
}
function prep(c) {
  const r = c.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  c.width = Math.max(1, r.width * dpr); c.height = Math.max(1, r.height * dpr);
  const x = c.getContext('2d'); x.scale(dpr, dpr); return [x, r.width, r.height];
}
function spark(c, v, extra) {
  v = (v || []).filter(x => x != null);
  if (v.length < 2) return;
  const [x, W, H] = prep(c);
  const lo = Math.min(...v), hi = Math.max(...v), sx = W / (v.length - 1), sy = y => H - 4 - (y - lo) / (hi - lo || 1) * (H - 8);
  const up = v[v.length - 1] >= v[0];
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, up ? 'rgba(48,209,139,.25)' : 'rgba(255,92,108,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.beginPath(); v.forEach((y, i) => i ? x.lineTo(i * sx, sy(y)) : x.moveTo(0, sy(y)));
  x.lineTo(W, H); x.lineTo(0, H); x.fillStyle = g; x.fill();
  x.beginPath(); v.forEach((y, i) => i ? x.lineTo(i * sx, sy(y)) : x.moveTo(0, sy(y)));
  x.strokeStyle = up ? '#30d18b' : '#ff5c6c'; x.lineWidth = 1.6; x.stroke();
  if (extra) extra.forEach(s => {
    x.beginPath(); let st = false;
    s.v.forEach((y, i) => { if (y == null) return; st ? x.lineTo(i * sx, sy(y)) : x.moveTo(i * sx, sy(y)); st = true; });
    x.strokeStyle = s.c; x.lineWidth = 1; x.setLineDash(s.dash || []); x.stroke(); x.setLineDash([]);
  });
}
function equity(c, P) {
  if (!P || !P.curve.length) return;
  const [x, W, H] = prep(c);
  const pad = { l: 46, r: 10, t: 10, b: 22 };
  const s1 = P.curve.map(p => p[1]), s2 = P.curve.map(p => p[2]);
  const all = s1.concat(s2.filter(v => v != null));
  const lo = Math.min(...all), hi = Math.max(...all);
  const ly = v => Math.log(v);
  const sx = i => pad.l + i / (s1.length - 1) * (W - pad.l - pad.r);
  const sy = v => pad.t + (1 - (ly(v) - ly(lo)) / ((ly(hi) - ly(lo)) || 1)) * (H - pad.t - pad.b);
  x.font = '11px -apple-system,sans-serif'; x.fillStyle = '#5d6878'; x.strokeStyle = '#1c2431'; x.lineWidth = 1;
  const ticks = [lo, Math.sqrt(lo * hi), hi, 1].filter((v, i, a) => a.indexOf(v) === i);
  ticks.forEach(v => { const y = sy(v); x.beginPath(); x.moveTo(pad.l, y); x.lineTo(W - pad.r, y); x.stroke(); x.fillText(pct(v - 1, 0), 2, y + 4); });
  [0, Math.floor(s1.length / 2), s1.length - 1].forEach((i, k) => { const t = P.curve[i][0]; x.textAlign = k === 0 ? 'left' : k === 2 ? 'right' : 'center'; x.fillText(t, sx(i), H - 6); });
  x.textAlign = 'left';
  const line = (s, col, w) => { x.beginPath(); let st = false; s.forEach((v, i) => { if (v == null) return; st ? x.lineTo(sx(i), sy(v)) : x.moveTo(sx(i), sy(v)); st = true; }); x.strokeStyle = col; x.lineWidth = w; x.stroke(); };
  line(s2, '#5d6878', 1.2);
  line(s1, '#30d18b', 2);
}

// ---------- views
function marketCard(k) {
  const m = D.market[k]; if (!m) return '';
  const [l, cl] = scoreLbl(m.score ?? 50);
  return `<div class="card"><h3>${k === 'kripto' ? 'Pasar Kripto' : 'Pasar Saham IDX'}<span class="r">${m.above200 ? '<span class="pill bull">Di atas MA200 · bullish</span>' : '<span class="pill bear">Di bawah MA200 · bearish</span>'}</span></h3>
  <div class="mstate"><div><div class="kpi"><div class="l">${esc(m.name)}</div><div class="v">${k === 'saham' ? nf(m.px, 0) : fpx(m.px, k)}</div></div><div>${cpct(m.r30)} <span class="dim">30 hari</span></div><div style="margin-top:4px"><span class="pill ${cl}">${l} · skor ${m.score}</span></div></div><canvas data-mstate="${k}"></canvas></div></div>`;
}
function topList(key, mk, n = 10) {
  const L = D.assets.filter(a => (mk ? a.m === mk : inM(a)) && a.score >= 45).sort((a, b) => b.P[key] - a.P[key] || (b.Praw?.[key] ?? 0) - (a.Praw?.[key] ?? 0) || b.score - a.score).slice(0, n);
  const mx = L[0] ? L[0].P[key] : 1;
  return `<div class="list">${L.map((a, i) => `<div class="it" data-a="${a.sym}|${a.m}"><span class="dim num" style="width:18px">${i + 1}</span><span class="grow"><b>${esc(a.sym)}</b>${mkTag(a.m)} <span class="dim">${esc(a.setup || a.sector)}</span></span>${cpct(a.r30, 0)}${pBar(a.P[key], mx)}</div>`).join('') || '<div class="dim">Tidak ada kandidat.</div>'}</div>`;
}
function home() {
  const mks = ST.m === 'all' ? ['kripto', 'saham'] : [ST.m];
  const mkts = D.markets.filter(inM).slice(0, 9);
  const mx = Math.max(...mkts.map(x => x.pot), 1);
  const td = new Date().toISOString().slice(0, 10), lim = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  const evs = D.calendar.filter(e => e.date >= td && e.date <= lim && inM(e) && e.kind !== 'season').slice(0, 9);
  const sig = mks.flatMap(k => (D.perf[k]?.open || []).map(t => ({ ...t, m: k }))).sort((a, b) => b.in.localeCompare(a.in)).slice(0, 8);
  const hy = D.hype.filter(inM).slice(0, 6);
  const nBuy = D.assets.filter(a => inM(a) && a.score >= 60).length, nAll = D.assets.filter(inM).length;
  const bear = mks.filter(k => D.market[k] && !D.market[k].above200);
  const banner = bear.length ? `<div class="card" style="margin-bottom:14px;border-color:rgba(255,181,71,.4);background:rgba(255,181,71,.06)"><b class="dn" style="color:var(--warn)">Pasar ${bear.map(k => k === 'kripto' ? 'kripto' : 'saham').join(' & ')} sedang bearish</b> <span class="mut">— ${bear.map(k => D.market[k].name).join(' & ')} di bawah MA200. Secara historis peluang naik besar jauh lebih kecil di fase ini; utamakan menunggu konfirmasi, posisi kecil, dan cek tab Hindari.</span></div>` : '';
  return `${banner}<div class="grid ${mks.length === 2 ? 'g2' : ''}">${mks.map(marketCard).join('')}</div>
  <div class="grid g4" style="margin-top:14px">
    ${mks.map(k => { const p = D.perf[k]; return p ? `<div class="card kpi"><div class="l">Strategi ${k === 'kripto' ? 'kripto' : 'saham'}: ${esc(p.chosen)} · 2 th</div><div class="v ${p.total >= 0 ? 'up' : 'dn'}">${pct(p.total, 0)}</div><div class="l">${p.benchName} ${pct(p.bench, 0)} · win ${nf(p.portfolio.win * 100, 0)}%</div></div>` : ''; }).join('')}
    <div class="card kpi"><div class="l">Aset sinyal Buy (skor ≥60)</div><div class="v">${nBuy}<span class="dim" style="font-size:14px"> / ${nAll}</span></div><div class="l">breadth ${nf(nBuy / Math.max(1, nAll) * 100, 0)}%</div></div>
    <div class="card kpi"><div class="l">Perlu dihindari</div><div class="v dn">${D.avoid.filter(inM).length}</div><div class="l">lihat tab Hindari</div></div>
  </div>
  <div class="grid g3" style="margin-top:14px">
    <div class="card"><h3>Peluang naik &gt;100%<span class="r dim">${TIERD.p100}</span></h3>${topList('p100')}</div>
    <div class="card"><h3>Peluang naik &gt;30%<span class="r dim">${TIERD.p30}</span></h3>${topList('p30')}</div>
    <div class="card"><h3>Ranking pasar / sektor<span class="r dim">potensi</span></h3><div class="list">${mkts.map((x, i) => `<div class="it" onclick="ST.t='rank';ST.sec='${esc(x.sector)}';ST.m='${x.m}';save();render()"><span class="dim num" style="width:18px">${i + 1}</span><span class="grow"><b>${esc(x.sector)}</b>${mkTag(x.m)} <span class="dim">${x.top.slice(0, 3).join(' · ')}</span></span><span class="sc"><span class="bar"><i style="width:${x.pot / mx * 100}%;background:var(--gold)"></i></span><b class="num">${nf(x.pot, 0)}</b></span></div>`).join('')}</div></div>
  </div>
  <div class="grid g3" style="margin-top:14px">
    <div class="card"><h3>Sinyal strategi aktif<span class="r dim">entry → sekarang</span></h3><div class="list">${sig.map(t => `<div class="it" data-a="${t.sym}|${t.m}"><span class="grow"><b>${esc(t.sym)}</b>${mkTag(t.m)} <span class="dim">${t.in} · ${esc(t.setup)}</span></span>${cpct(t.ret)}</div>`).join('') || '<div class="dim">Belum ada posisi terbuka.</div>'}</div></div>
    <div class="card"><h3>Kalender 14 hari<span class="r"><a href="#" onclick="ST.t='cal';render();return false">semua →</a></span></h3><div>${evs.map(evRow).join('') || '<div class="dim">Kosong.</div>'}</div></div>
    <div class="card"><h3>Sedang hype<span class="r"><a href="#" onclick="ST.t='hype';render();return false">berita →</a></span></h3><div class="list">${hy.map(h => { const a = BY[h.sym + '|' + h.m]; return a ? `<div class="it" data-a="${a.sym}|${a.m}"><span class="grow"><b>${esc(a.sym)}</b>${mkTag(a.m)} <span class="dim">${a.newsN || 0} berita · vol ${a.volx ?? '–'}×</span></span>${cpct(a.r7, 0)}</div>` : ''; }).join('')}</div></div>
  </div>`;
}

function rank() {
  let L = D.assets.filter(inM);
  const secs = [...new Set(L.map(a => a.sector))].sort();
  if (ST.sec && !secs.includes(ST.sec)) ST.sec = '';
  const q = ST.q.trim().toUpperCase();
  L = L.filter(a => (!ST.sec || a.sector === ST.sec) && a.score >= ST.minS && (!ST.setup || a.setup === ST.setup) && (!q || a.sym.includes(q) || a.name.toUpperCase().includes(q)));
  const key = ST.sort || ST.tier;
  const val = a => /^(p\d|r25)/.test(key) && a.P[key] != null ? a.P[key] : a[key] ?? -1e9;
  const dir = ST.sort ? ST.dir : -1;
  L.sort((a, b) => (val(a) - val(b)) * dir || ((a.Praw?.[ST.tier] ?? 0) - (b.Praw?.[ST.tier] ?? 0)) * dir || (a.score - b.score) * dir);
  const mx = {}; ['p30', 'p100', 'p300', 'p1000'].forEach(k => mx[k] = Math.max(...L.map(a => a.P[k]), 1e-6));
  const setups = [...new Set(D.assets.map(a => a.setup).filter(Boolean))].sort();
  const th = (k, l, cls = '') => `<th class="s ${cls}" data-sort="${k}">${l}${key === k ? (ST.sort && ST.dir === 1 ? ' ↑' : ' ↓') : ''}</th>`;
  const rows = L.slice(0, 300).map((a, i) => `<tr class="row" data-a="${a.sym}|${a.m}"><td class="dim num">${i + 1}</td><td>${symCell(a)}</td>
    <td class="r num" data-px="${a.sym}|${a.m}">${fpx(px(a), a.m)}</td><td class="r">${cpct(a.r7)}</td><td class="r">${cpct(a.r30)}</td>
    <td>${scoreCell(a.score)}</td><td>${a.setup ? `<span class="pill acc">${esc(a.setup)}</span>` : '<span class="dim">–</span>'}</td>
    ${['p30', 'p100', 'p300', 'p1000'].map(k => `<td class="${k === ST.tier ? '' : 'hide-m'}" style="${k === ST.tier ? '' : 'opacity:.75'}">${pBar(a.P[k], mx[k])}</td>`).join('')}
    <td class="hide-m">${rBar(a.P.r25)}</td><td class="r num hide-m">${big(a.m === 'kripto' ? a.qv : a.liq, a.m)}</td></tr>`).join('');
  return `<div class="tiers">${Object.keys(TIERL).map(k => `<button class="tier ${ST.tier === k ? 'on' : ''}" data-tier="${k}"><b>Naik ${TIERL[k]}</b><span>${TIERD[k]}</span></button>`).join('')}</div>
  <p class="note">Risiko ↓25% = seberapa sering harga sempat turun ≥25% dalam 60 bar pada kondisi serupa. Pilih yang peluang naiknya tinggi dan risikonya rendah.</p>
  <p class="note">Peluang = seberapa sering aset dengan kondisi indikator serupa (skor, volatilitas, jarak dari puncak 1 tahun, tren pasar) mencapai kenaikan tersebut dalam ${TIERH[ST.tier]} ke depan, dari ${D.universe.kripto} koin (Binance, ±2,7 th) dan ${D.universe.saham} saham IDX (5 th). Sudah dikalibrasi dengan uji out-of-sample. Hanya aset yang masih terdaftar, jadi angka cenderung optimistis.</p>
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${(ST.m === 'all' ? ['kripto', 'saham'] : [ST.m]).map(m => relPill(m, ST.tier)).join('')}</div>
  <div class="toolbar" style="margin-top:12px"><input id="q" placeholder="Cari kode / nama…" value="${esc(ST.q)}">
    <select id="sec"><option value="">Semua sektor</option>${secs.map(s => `<option ${s === ST.sec ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
    <select id="minS">${[[0, 'Semua skor'], [45, 'Skor ≥ 45'], [60, 'Skor ≥ 60 (Buy)'], [75, 'Skor ≥ 75 (Strong)']].map(([v, l]) => `<option value="${v}" ${+ST.minS === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select id="setup"><option value="">Semua setup</option>${setups.map(s => `<option ${s === ST.setup ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
    <span class="dim">${L.length} aset</span></div>
  <div class="card" style="padding:0"><div class="tw"><table><thead><tr><th>#</th><th>Aset</th>${th('px', 'Harga', 'r')}${th('r7', '7h', 'r')}${th('r30', '30h', 'r')}${th('score', 'Skor')}<th>Setup</th>
  ${['p30', 'p100', 'p300', 'p1000'].map(k => th(k, 'P ' + TIERL[k], k === ST.tier ? '' : 'hide-m')).join('')}${th('r25', 'Risiko ↓25%', 'hide-m')}${th(ST.m === 'saham' ? 'liq' : 'qv', 'Likuiditas', 'r hide-m')}</tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tier]'); if (t) { ST.tier = t.dataset.tier; ST.sort = null; save(); render(); return; }
  const s = e.target.closest('th[data-sort]');
  if (s) { const k = s.dataset.sort; if (ST.sort === k) ST.dir = -ST.dir; else { ST.sort = k; ST.dir = -1; } if (k === ST.tier && ST.dir === -1) ST.sort = null; render(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { ST.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'sec') ST.sec = e.target.value;
  else if (e.target.id === 'minS') ST.minS = +e.target.value;
  else if (e.target.id === 'setup') ST.setup = e.target.value;
  else return;
  save(); render();
});

function statRow(l, s) {
  if (!s || !s.n) return `<tr><td>${esc(l)}</td><td colspan="7" class="dim">–</td></tr>`;
  return `<tr><td>${esc(l)}</td><td class="r num">${s.n}</td><td class="r num">${nf(s.win * 100, 0)}%</td><td class="r">${cpct(s.avg)}</td><td class="r">${cpct(s.med)}</td><td class="r num">${s.pf == null ? '–' : nf(s.pf, 2)}</td><td class="r num">${nf(s.days, 0)}</td><td class="r num">${nf(s.hit30 * 100, 0)}% / ${nf(s.hit100 * 100, 0)}%</td></tr>`;
}
function perf() {
  const mks = ST.m === 'all' ? ['kripto', 'saham'] : [ST.m];
  return mks.map(k => {
    const P = D.perf[k]; if (!P) return '';
    const S = P.portfolio, C = D.calib[k] || {};
    const sets = Object.entries(P.setups).sort((a, b) => b[1].n - a[1].n);
    const wait = REG_FILTER(P.chosen) && !P.regimeNow;
    return `<h2 style="margin:4px 0 12px;font-size:18px">${k === 'kripto' ? 'Kripto' : 'Saham IDX'} · strategi pilihan: ${esc(P.chosen)} <span class="dim" style="font-size:13px;font-weight:400">${P.start} → ${P.end} · biaya ${nf(P.fee * 100, 1)}% pulang-pergi</span></h2>
    ${wait ? `<div class="card" style="margin-bottom:14px;border-color:rgba(255,181,71,.4);background:rgba(255,181,71,.06)"><b style="color:var(--warn)">Status: MENUNGGU.</b> <span class="mut">${P.benchName} di bawah MA200, strategi ini hanya membuka posisi saat pasar bullish. Tidak ada sinyal beli baru sampai ${P.benchName} kembali di atas MA200.</span></div>` : ''}
    <div class="grid g6">
      <div class="card kpi"><div class="l">Total return</div><div class="v ${P.total >= 0 ? 'up' : 'dn'}">${pct(P.total, 0)}</div><div class="l">${P.benchName} ${pct(P.bench, 0)}</div></div>
      <div class="card kpi"><div class="l">CAGR</div><div class="v">${pct(P.cagr, 0)}</div><div class="l">per tahun</div></div>
      <div class="card kpi"><div class="l">Max drawdown</div><div class="v dn">${pct(P.mdd, 0)}</div><div class="l">ekuitas portofolio</div></div>
      <div class="card kpi"><div class="l">Win rate</div><div class="v">${nf(S.win * 100, 0)}%</div><div class="l">${S.n} trade portofolio</div></div>
      <div class="card kpi"><div class="l">Profit factor</div><div class="v">${S.pf == null ? '–' : nf(S.pf, 2)}</div><div class="l">rata² ${pct(S.avgWin, 0)} / ${pct(S.avgLoss, 0)}</div></div>
      <div class="card kpi"><div class="l">Trade terbaik</div><div class="v up">${pct(S.best, 0)}</div><div class="l">capai +30%: ${nf(S.hit30 * 100, 0)}%</div></div>
    </div>
    <div class="grid g3" style="margin-top:14px">
      <div class="card span2"><h3>Kurva ekuitas (skala log)<span class="r"><span class="pill bull">Strategi</span> <span class="pill">${P.benchName}</span></span></h3><canvas class="eq" data-eq="${k}"></canvas></div>
      <div class="card"><h3>Aturan strategi</h3><ol style="margin:0;padding-left:18px;color:#c6cfdc;font-size:13px">
        <li><b>Beli</b>: ${esc(P.chosenDesc)}</li>
        <li><b>Jual</b> saat harga close turun di bawah puncak sejak entry − 3×ATR (trailing stop), atau skor jatuh di bawah 35.</li>
        <li>Maks 10 posisi, masing-masing 10% ekuitas; sinyal dengan skor tertinggi didahulukan.</li></ol>
        <li>Dipilih otomatis dari ${P.variants.length} varian berdasarkan hasil paruh pertama (${P.start} → ${P.mid}); paruh kedua = uji jujur.</li>
        ${['p30', 'p100'].map(t => C[t] ? `<p class="note"><b>Uji akurasi peluang ${TIERL[t]}</b> (sejak ${C[t].from}, tidak dipakai melatih): 10% aset dengan peluang tertinggi naik ${TIERL[t]} sebanyak <b class="${C[t].lift >= 1.15 ? 'up' : 'dn'}">${nf(C[t].top10 * 100, 0)}%</b>, rata-rata ${nf(C[t].base * 100, 0)}%, 10% terendah ${nf(C[t].bot10 * 100, 0)}% → daya pembeda ${rel(k, t).lbl}.</p>` : '').join('')}
      </div>
    </div>
    <div class="card" style="margin-top:14px"><h3>Perbandingan strategi<span class="r dim">portofolio 10 slot · paruh 1 memilih, paruh 2 menguji</span></h3><div class="tw" style="max-height:none"><table><thead><tr><th>Strategi</th><th class="r">Paruh 1</th><th class="r">Paruh 2 (uji)</th><th class="r">Total 2 th</th><th class="r">Max DD</th><th class="r">Trade 1 / 2</th><th class="r">PF uji</th></tr></thead><tbody>
      ${P.variants.map(v => `<tr style="${v.name === P.chosen ? 'background:rgba(48,209,139,.07)' : ''}"><td>${v.name === P.chosen ? '<b>✓ ' + esc(v.name) + '</b>' : esc(v.name)}<div class="dim" style="font-size:11.5px;white-space:normal;max-width:420px">${esc(v.desc)}</div></td><td class="r">${cpct(v.train, 0)}</td><td class="r">${cpct(v.test, 0)}</td><td class="r">${cpct(v.total, 0)}</td><td class="r num dn">${pct(v.mdd, 0)}</td><td class="r num">${v.nA} / ${v.nB}</td><td class="r num">${v.pfB == null ? '–' : nf(v.pfB, 2)}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card" style="margin-top:14px"><h3>Performa per setup<span class="r dim">semua sinyal, tanpa batas slot</span></h3><div class="tw" style="max-height:none"><table><thead><tr><th>Setup</th><th class="r">Trade</th><th class="r">Win</th><th class="r">Rata²</th><th class="r">Median</th><th class="r">PF</th><th class="r">Hari</th><th class="r">Sentuh +30% / +100%</th></tr></thead><tbody>
      ${statRow('Semua sinyal', P.all)}${statRow('Portofolio (10 slot)', P.portfolio)}${sets.map(([n, s]) => statRow(n, s)).join('')}</tbody></table></div></div>
    <div class="grid g2" style="margin:14px 0 26px">
      <div class="card"><h3>Posisi terbuka<span class="r dim">${P.open.length}</span></h3><div class="tw" style="max-height:420px"><table><thead><tr><th>Aset</th><th>Entry</th><th class="r">Harga entry</th><th class="r">P/L</th><th>Setup</th></tr></thead><tbody>
        ${P.open.map(t => `<tr class="row" data-a="${t.sym}|${k}"><td><b>${esc(t.sym)}</b></td><td class="num dim">${t.in}</td><td class="r num">${fpx(t.px, k)}</td><td class="r">${cpct(t.ret)}</td><td><span class="pill acc">${esc(t.setup)}</span></td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><h3>Trade selesai terakhir</h3><div class="tw" style="max-height:420px"><table><thead><tr><th>Aset</th><th>Masuk → keluar</th><th class="r">Hasil</th><th class="r">Puncak</th></tr></thead><tbody>
        ${P.recent.map(t => `<tr class="row" data-a="${t.sym}|${k}"><td><b>${esc(t.sym)}</b></td><td class="num dim">${t.in} → ${t.out}</td><td class="r">${cpct(t.ret)}</td><td class="r">${cpct(t.max, 0)}</td></tr>`).join('')}</tbody></table></div></div>
    </div>`;
  }).join('');
}

function avoid() {
  const L = D.avoid.filter(inM);
  return `<p class="note" style="margin-top:0">Aset dengan tanda bahaya: tren turun, death cross, overbought/FOMO, likuiditas tipis, pola pump &amp; dump, atau jadwal token unlock dalam 3 minggu. Bukan berarti pasti turun, tapi peluang/risiko tidak menguntungkan untuk posisi spot baru.</p>
  <div class="card" style="padding:0;margin-top:10px"><div class="tw"><table><thead><tr><th>Aset</th><th class="r">Harga</th><th class="r">30h</th><th>Skor</th><th>Alasan</th></tr></thead><tbody>
  ${L.map(v => { const a = BY[v.sym + '|' + v.m]; if (!a) return ''; return `<tr class="row" data-a="${a.sym}|${a.m}"><td>${symCell(a)}</td><td class="r num" data-px="${a.sym}|${a.m}">${fpx(px(a), a.m)}</td><td class="r">${cpct(a.r30)}</td><td>${scoreCell(a.score)}</td><td style="white-space:normal">${v.why.map(w => `<span class="pill ${/unlock|pump|FOMO/i.test(w) ? 'warn' : 'bear'}" style="margin:2px 3px 2px 0">${esc(w)}</span>`).join('')}</td></tr>`; }).join('')}
  </tbody></table></div></div>`;
}

function summary(a) {
  const [l] = scoreLbl(a.score);
  let s = `${a.sym} ${a.r7 >= 0 ? 'naik' : 'turun'} ${pct(Math.abs(a.r7 || 0), 1).replace('+', '')} dalam 7 hari`;
  if (a.volx > 1.5) s += `, volume ${nf(a.volx, 1)}× rata-rata 20 hari`;
  if (a.newsN) s += `, disebut di ${a.newsN} berita 4 hari terakhir`;
  if (a.trending) s += ', masuk daftar trending CoinGecko';
  s += `. Skor indikator ${a.score} (${l})${a.setup ? ', setup ' + a.setup : ''}. Peluang historis naik >30%: ${fP(a.P.p30)}, >100%: ${fP(a.P.p100)}.`;
  if (a.rsi >= 75) s += ` RSI ${nf(a.rsi, 0)} sudah panas — lebih aman tunggu pullback ke MA20.`;
  else if (a.score < 45) s += ' Hype belum didukung tren; hati-hati.';
  return s;
}
function hype() {
  const H = D.hype.filter(inM).slice(0, 18);
  const N = D.news.filter(inM).slice(0, 80);
  return `<div class="hype">${H.map(h => { const a = BY[h.sym + '|' + h.m]; if (!a) return ''; return `<div class="card hc"><div class="hd" data-a="${a.sym}|${a.m}" style="cursor:pointer"><span class="sym">${esc(a.sym)}</span>${mkTag(a.m)}<span class="dim" style="font-size:12px">${esc(a.name)}</span><span style="margin-left:auto">${cpct(a.r7)}</span></div>
    <p class="sum">${esc(summary(a))}</p>${h.news.length ? `<ul>${h.news.map(n => `<li><a href="${esc(n.u)}" target="_blank" rel="noopener">${esc(n.t)}</a> <span class="dim">· ${esc(n.src)} · ${ago(n.ts)}</span></li>`).join('')}</ul>` : '<div class="dim" style="font-size:12.5px">Naik daun dari harga/volume, belum banyak diberitakan.</div>'}</div>`; }).join('')}</div>
  <div class="card news" style="margin-top:14px"><h3>Berita terbaru<span class="r dim">${N.length} judul · 4 hari</span></h3>
  ${N.map(n => `<div class="it"><a href="${esc(n.u)}" target="_blank" rel="noopener">${esc(n.t)}</a><div class="meta">${mkTag(n.m)} ${esc(n.src)} · ${ago(n.ts)} lalu ${(n.syms || []).map(s => `<span class="pill acc" data-a="${s}|${n.m}" style="cursor:pointer">${esc(s)}</span>`).join(' ')}</div></div>`).join('')}</div>`;
}

function evRow(e) {
  const tags = (e.assets || []).map(s => { const a = BY[s + '|' + (e.market === 'semua' ? 'kripto' : e.market)] || BY[s + '|kripto'] || BY[s + '|saham']; return a ? `<span class="pill acc" data-a="${a.sym}|${a.m}" style="cursor:pointer">${esc(s)} ${a.score}</span>` : `<span class="pill">${esc(s)}</span>`; }).join('');
  return `<div class="ev"><div class="t"><span class="chip k-${e.kind} b-${e.bias}" style="display:inline-block;margin-right:6px">${KIND[e.kind] || e.kind}</span>${esc(e.title)}${e.cek ? ' <span class="pill warn">cek ulang</span>' : ''}</div>
  <div class="m"><span class="num">${e.date}</span>${e.note ? ' · ' + esc(e.note) : ''}${e.p != null ? ` · peluang >30%: <b>${fP(e.p)}</b>` : ''}${e.src ? ` <span class="dim">(${esc(e.src)})</span>` : ''}</div>${tags ? `<div class="tags">${tags}</div>` : ''}</div>`;
}
function cal() {
  const td = new Date(); const tds = td.toISOString().slice(0, 10);
  if (!ST.calM) ST.calM = tds.slice(0, 7);
  const [Y, M] = ST.calM.split('-').map(Number);
  const first = new Date(Y, M - 1, 1), days = new Date(Y, M, 0).getDate();
  const off = (first.getDay() + 6) % 7;
  const E = D.calendar.filter(inM);
  const byD = {}; E.forEach(e => (byD[e.date] = byD[e.date] || []).push(e));
  let cells = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(d => `<div class="dh">${d}</div>`).join('');
  for (let i = 0; i < off; i++) cells += '<div class="d x"></div>';
  for (let d = 1; d <= days; d++) {
    const ds = `${Y}-${String(M).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const L = (byD[ds] || []).slice().sort((a, b) => (a.kind === 'event' ? 0 : a.kind === 'pre' ? 1 : 2) - (b.kind === 'event' ? 0 : b.kind === 'pre' ? 1 : 2));
    const chips = L.slice(0, 4).map(e => `<span class="chip k-${e.kind} b-${e.bias}" title="${esc(e.title)}">${esc((e.assets || []).slice(0, 2).join(' ') || e.title)}${e.kind === 'event' ? ' · ' + esc(e.title.split(' ').slice(0, 3).join(' ')) : ''}</span>`).join('');
    cells += `<div class="d ${ds === tds ? 'today' : ''} ${ds === ST.calSel ? 'sel' : ''}" data-day="${ds}"><div class="n"><span>${d}</span>${L.length > 4 ? `<span class="dim">+${L.length - 4}</span>` : ''}</div>${chips}</div>`;
  }
  const sel = ST.calSel;
  const side = sel ? (byD[sel] || []) : E.filter(e => e.date >= tds && e.kind !== 'season').slice(0, 30);
  const mn = first.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  return `<div class="calwrap"><div><div class="calhd"><button data-cm="-1">‹</button><b>${mn}</b><button data-cm="1">›</button><button data-cm="0">Hari ini</button><span class="dim" style="margin-left:auto;font-size:12px">${E.length} catatan</span></div>
    <div class="cal">${cells}</div>
    <div class="legend">${Object.entries(KIND).map(([k, l]) => `<span class="chip k-${k} b-bull">${l}</span>`).join('')}<span class="chip k-event b-bear">Event negatif</span><span class="chip k-event b-netral">Event netral</span></div>
    <p class="note">Proyeksi golden cross = ekstrapolasi garis MA beberapa hari terakhir; dividen = perkiraan dari ex-date tahun lalu; musiman = bulan yang secara historis naik ≥75% dari tahun yang tersedia. Event manual dari pelacak publik — tanggal bisa bergeser, pastikan di sumber resmi.</p></div>
    <div class="card" style="align-self:start;max-height:calc(100vh - 140px);overflow:auto;position:sticky;top:70px"><h3>${sel ? new Date(sel + 'T00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Akan datang'}${sel ? '<span class="r"><a href="#" data-cm="x">tutup</a></span>' : ''}</h3>${side.map(evRow).join('') || '<div class="dim">Tidak ada catatan.</div>'}</div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-cm]');
  if (b) {
    e.preventDefault();
    const v = b.dataset.cm;
    if (v === 'x') ST.calSel = null;
    else if (v === '0') { ST.calM = null; ST.calSel = null; }
    else { const [Y, M] = ST.calM.split('-').map(Number); const d = new Date(Y, M - 1 + +v, 1); ST.calM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
    render(); return;
  }
  const d = e.target.closest('[data-day]');
  if (d && !e.target.closest('[data-a]')) { ST.calSel = ST.calSel === d.dataset.day ? null : d.dataset.day; render(); }
});

// ---------- detail drawer
function ma(v, n) { return v.map((_, i) => i < n - 1 ? null : v.slice(i - n + 1, i + 1).reduce((s, x) => s + x, 0) / n); }
function openAsset(sym, m) {
  const a = BY[sym + '|' + m]; if (!a) return;
  const p = px(a), ck = a.ck, [l, cl] = scoreLbl(a.score);
  const yes = b => b == null ? '<span class="na">–</span>' : b ? '<span class="ok">✓</span>' : '<span class="no">✗</span>';
  const maRows = ['ma5', 'ma10', 'ma20', 'ma50', 'ma200'].filter(k => a.ma[k]).map(k => `<div>${k.toUpperCase()}</div><div class="num">${fpx(a.ma[k], m)}</div><div>${yes(a.px > a.ma[k])}</div>`).join('');
  const av = D.avoid.find(v => v.sym === sym && v.m === m);
  const op = (D.perf[m]?.open || []).find(t => t.sym === sym);
  const nw = D.news.filter(n => (n.syms || []).includes(sym) && n.m === m).slice(0, 6);
  const ev = D.calendar.filter(e => (e.assets || []).includes(sym)).slice(0, 8);
  const tv = m === 'kripto' ? `BINANCE:${sym}USDT` : `IDX:${sym}`;
  const rsiZ = a.rsi >= 80 ? 'jenuh beli' : a.rsi >= 70 ? 'kuat, mulai panas' : a.rsi >= 50 ? 'zona bullish' : a.rsi >= 30 ? 'lemah' : 'jenuh jual';
  $('#dw').innerHTML = `<div class="dw-hd"><div><h2>${esc(sym)} ${mkTag(m)}</h2><div class="mut">${esc(a.name)} · ${esc(a.sector)}${a.rank ? ' · peringkat mcap #' + a.rank : ''}</div></div><button class="x" onclick="closeDw()">×</button></div>
  <div class="dw-px" data-px="${sym}|${m}">${fpx(p, m)}</div>
  <div>${cpct(a.r1)} <span class="dim">1h</span> · ${cpct(a.r7)} <span class="dim">7h</span> · ${cpct(a.r30)} <span class="dim">30h</span> · ${cpct(a.r90)} <span class="dim">90h</span></div>
  <canvas id="dwc"></canvas>
  <div class="dim" style="font-size:11.5px;margin-top:-6px">120 bar terakhir · garis putus = MA20, abu = MA50 (dihitung dari close)</div>
  <div style="margin:14px 0 6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="pill ${cl}" style="font-size:13px;padding:3px 10px">${l} · skor ${a.score}${a.prev != null ? ` (kemarin ${a.prev})` : ''}</span>${a.setup ? `<span class="pill acc">${esc(a.setup)}</span>` : ''}${op ? `<span class="pill bull">Posisi strategi sejak ${op.in} ${pct(op.ret)}</span>` : ''}</div>
  <h3 style="font-size:13px;color:var(--mut);margin:16px 0 4px">Peluang historis kenaikan</h3>
  <table class="ptab">${['p30', 'p100', 'p300', 'p1000'].map(k => `<tr><td>Naik ${TIERL[k]}</td><td class="dim">${TIERD[k]}</td><td class="r">${pBar(a.P[k], Math.max(a.P.p30, .01))}</td><td class="r num dim">${fpx(p * (1 + D.tiers.find(t => t.key === k).thr), m)}</td></tr>`).join('')}</table>
  <table class="ptab"><tr><td>Risiko turun &gt;25%</td><td class="dim">dalam 60 bar</td><td class="r">${rBar(a.P.r25)}</td><td class="r num dim">${fpx(p * .75, m)}</td></tr></table>
  <div class="dim" style="font-size:11.5px">Dari ${nf(a.nCell)} kejadian historis dengan kondisi serupa (sel paling spesifik; dihaluskan ke kelompok lebih luas).</div>
  <h3 style="font-size:13px;color:var(--mut);margin:18px 0 4px">Indikator (seperti chart Ajaib)</h3>
  <div class="ckl">${maRows}
    <div>BOLL (20,2) ${ck.squeeze ? '<span class="pill gold">squeeze</span>' : ''}${ck.boll_break ? ' <span class="pill bull">tembus atas</span>' : ''}</div><div class="num">${fpx(a.boll[0], m)} · ${fpx(a.boll[2], m)}</div><div>${yes(ck.boll_mid)}</div>
    <div>MACD (12,26,9) hist ${ck.macd_up ? '↑' : '↓'}</div><div class="num">${a.macd[2] == null ? '–' : a.macd[2].toPrecision(3)}</div><div>${yes(ck.macd)}</div>
    <div>RSI (14) · ${rsiZ}</div><div class="num">${nf(a.rsi, 1)}</div><div>${yes(a.rsi >= 50 && a.rsi < 80)}</div>
    <div>KDJ (9,3,3) K/D/J${ck.kdj_low ? ' <span class="pill bull">J naik dari bawah</span>' : ''}</div><div class="num">${a.kdj.map(x => nf(x, 0)).join(' / ')}</div><div>${yes(ck.kdj)}</div>
    <div>Parabolic SAR</div><div class="num">${fpx(a.sar, m)}</div><div>${yes(ck.sar)}</div>
    <div>Volume vs MA20</div><div class="num">${a.volx == null ? '–' : nf(a.volx, 2) + '×'}</div><div>${yes(ck.vol)}</div>
    <div>Jarak dari puncak 1 th</div><div class="num">${pct(a.dd - 1, 0)}</div><div></div>
    <div>ATR harian</div><div class="num">${pct(a.atrp, 1).replace('+', '')}</div><div></div>
  </div>
  ${av ? `<h3 style="font-size:13px;color:var(--dn);margin:18px 0 4px">Peringatan</h3>${av.why.map(w => `<span class="pill bear" style="margin:2px 3px 2px 0">${esc(w)}</span>`).join('')}` : ''}
  ${ev.length ? `<h3 style="font-size:13px;color:var(--mut);margin:18px 0 0">Kalender</h3>${ev.map(evRow).join('')}` : ''}
  ${nw.length ? `<h3 style="font-size:13px;color:var(--mut);margin:18px 0 0">Berita</h3><div class="news">${nw.map(n => `<div class="it"><a href="${esc(n.u)}" target="_blank" rel="noopener">${esc(n.t)}</a><div class="meta">${esc(n.src)} · ${ago(n.ts)} lalu</div></div>`).join('')}</div>` : ''}
  <p style="margin-top:18px"><a href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tv)}" target="_blank" rel="noopener">Buka chart lengkap ${esc(tv)} ↗</a></p>`;
  $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); $('#drawer').setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => { const c = $('#dwc'); c.style.height = '200px'; spark(c, a.spark, [{ v: ma(a.spark, 20), c: '#ffd166', dash: [4, 3] }, { v: ma(a.spark, 50), c: '#8b96a8' }]); });
}
function closeDw() { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); $('#drawer').setAttribute('aria-hidden', 'true'); }
$('#scrim').onclick = closeDw;
addEventListener('keydown', e => { if (e.key === 'Escape') closeDw(); });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => D && drawAll($('#view')), 150); });
setInterval(() => { if (!document.hidden && D && Date.now() - new Date(D.built) > 5 * 3600e3) load(); }, 15 * 60e3);
load();
