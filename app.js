'use strict';
const $ = (s, e = document) => e.querySelector(s);
const $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = 'ajaib.st';
let D = null, BY = {}, LIVE = {};
const ST = Object.assign({ t: 'home', m: 'all', cur: 'idr', dq: 2, dmk: 'all', dsort: 'yield', modal: 10000000, tier: 'p100', q: '', sec: '', minS: 0, setup: '', sort: null, dir: -1, calM: null, calSel: null }, JSON.parse(localStorage.getItem(LS) || '{}'));
const save = () => localStorage.setItem(LS, JSON.stringify({ t: ST.t, m: ST.m, tier: ST.tier, minS: ST.minS, cur: ST.cur, dq: ST.dq, dmk: ST.dmk, dsort: ST.dsort, modal: ST.modal }));
// Biaya Ajaib (estimasi; cek aplikasi): saham IDX beli 0,1513% jual 0,2513% (termasuk PPN & pajak jual); kripto ±0,2544% per transaksi
const FEE = { saham: { buy: .001513, sell: .002513 }, kripto: { buy: .002544, sell: .002544 } };
const fraksi = p => p < 200 ? 1 : p < 500 ? 2 : p < 2000 ? 5 : p < 5000 ? 10 : 25;
const araPct = p => p <= 200 ? .35 : p <= 5000 ? .25 : .20;
const fl = (p, f) => Math.floor(p / f) * f, ce = (p, f) => Math.ceil(p / f) * f;
const rp = x => (x < 0 ? '−Rp' : 'Rp') + nf(Math.round(Math.abs(x)));

const TIERL = { p30: '>30%', p100: '>100%', p300: '>300%', p1000: '>1000%' };
const TIERH = { p30: '60 bar', p100: '180 bar', p300: '365 bar', p1000: '365 bar' };
const TIERD = {
  p30: 'kripto ±2 bulan · saham ±3 bulan', p100: 'kripto ±6 bulan · saham ±9 bulan',
  p300: 'kripto ±1 tahun · saham ±1,5 tahun', p1000: 'kripto ±1 tahun · saham ±1,5 tahun'
};
const KIND = { event: 'Event', pre: 'Pasang lebih awal', proj: 'Proyeksi teknikal', div: 'Dividen', season: 'Musiman', signal: 'Sinyal strategi' };

// ---------- format
const nf = (x, d = 0) => x == null ? '–' : x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
function rpx(x) { const a = Math.abs(x); return 'Rp' + (a >= 1000 ? nf(Math.round(x)) : a >= 1 ? nf(x, 2) : nf(x, Math.min(8, 2 - Math.floor(Math.log10(a || 1)) + 1))); }
function fpx(x, m) {
  if (x == null) return '–';
  if (m === 'saham') return 'Rp' + nf(Math.round(x));
  if (m === 'kripto' && ST.cur === 'idr' && D && D.usdidr) return rpx(x * D.usdidr);
  if (m === 'us') return '$' + nf(x, 2);
  const a = Math.abs(x);
  return '$' + (a >= 1000 ? nf(x, 0) : a >= 100 ? nf(x, 2) : a >= 1 ? nf(x, 3) : a >= .01 ? nf(x, 4) : x.toPrecision(4));
}
const pct = (r, d = 1) => r == null ? '–' : (r > 0 ? '+' : '') + nf(r * 100, d) + '%';
const cpct = (r, d = 1) => `<span class="num ${r > 0 ? 'up' : r < 0 ? 'dn' : 'mut'}">${pct(r, d)}</span>`;
const fP = p => p == null ? '–' : p < .001 ? '<0,1%' : nf(p * 100, p < .1 ? 1 : 0) + '%';
const big = (x, m) => x == null ? '–' : (m === 'kripto' && ST.cur === 'idr' && D?.usdidr) ? big(x * D.usdidr, 'saham') : (m === 'saham' ? 'Rp' : '$') + (x >= 1e12 ? nf(x / 1e12, 1) + ' T' : x >= 1e9 ? nf(x / 1e9, 1) + (m === 'saham' ? ' M' : ' B') : x >= 1e6 ? nf(x / 1e6, 1) + (m === 'saham' ? ' jt' : ' M') : nf(x / 1e3, 0) + ' rb');
const ago = iso => { const s = (Date.now() - new Date(iso)) / 1e3; return s < 3600 ? Math.max(1, Math.round(s / 60)) + ' mnt' : s < 86400 ? Math.round(s / 3600) + ' jam' : Math.round(s / 86400) + ' hr'; };
const mkTag = m => `<span class="mk ${m === 'kripto' ? 'k' : m === 'us' ? 'u' : 's'}">${m === 'kripto' ? 'KRIPTO' : m === 'us' ? 'AS' : 'IDX'}</span>`;
const inM = a => ST.m === 'all' || a.m === ST.m || a.market === 'semua' || a.market === ST.m;
const scoreLbl = s => s >= 75 ? ['Strong Buy', 'bull'] : s >= 60 ? ['Buy', 'bull'] : s >= 45 ? ['Netral', ''] : s >= 30 ? ['Sell', 'bear'] : ['Strong Sell', 'bear'];
const scoreCell = s => `<span class="sc"><span class="bar"><i style="width:${s}%;background:${s >= 60 ? 'var(--up)' : s >= 45 ? 'var(--warn)' : 'var(--dn)'}"></i></span><b>${s}</b></span>`;
const rBar = p => p == null ? '<span class="dim">–</span>' : `<span class="sc"><span class="bar" style="width:46px"><i style="width:${Math.min(100, p * 100 / .6)}%;background:var(--dn)"></i></span><b class="num" style="width:auto">${fP(p)}</b></span>`;
const pBar = (p, max = 1) => `<span class="sc"><span class="bar" style="width:54px"><i style="width:${Math.min(100, p / max * 100)}%;background:var(--acc)"></i></span><b class="num" style="width:auto">${fP(p)}</b></span>`;
const px = a => LIVE[a.sym + a.m] ?? a.px;
const symCell = a => `<div class="sym">${starBtn(a.sym, a.m)}${esc(a.sym)}${mkTag(a.m)}${a.trending ? ' <span class="pill gold">trending</span>' : ''}<small>${esc(a.name)} · ${esc(a.sector)}</small></div>`;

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
  wCheck(true);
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
      wCheck();
      if (ST.t === 'watch' && !document.activeElement?.closest?.('.wc-in')) render();
    } catch (e) { }
  };
  tick();
  setInterval(() => { if (!document.hidden) tick(); }, 60000);
}

// ---------- shell
function render() {
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === ST.t));
  $$('#mk button').forEach(b => b.classList.toggle('on', b.dataset.m === ST.m));
  $$('#cur button').forEach(b => b.classList.toggle('on', b.dataset.c === ST.cur));
  if (!D) return;
  const v = $('#view');
  if (ST.t === 'watch') wCheck();
  v.innerHTML = ({ home, watch, rank, perf, avoid, hype, div: divv, cal })[ST.t]();
  requestAnimationFrame(() => drawAll(v));
}
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; ST.t = b.dataset.t; save(); render(); scrollTo(0, 0); };
$('#cur').onclick = e => { const b = e.target.closest('button'); if (!b) return; ST.cur = b.dataset.c; save(); render(); const o = $('#drawer.on'); if (o && OPEN) openAsset(...OPEN); };
$('#mk').onclick = e => { const b = e.target.closest('button'); if (!b) return; ST.m = b.dataset.m; save(); render(); };
document.addEventListener('click', e => {
  const r = e.target.closest('[data-a]');
  if (r && !e.target.closest('a,[data-star],input,.wc-in')) { const [s, m] = r.dataset.a.split('|'); openAsset(s, m); }
});

// ---------- charts
function drawAll(root) {
  $$('canvas[data-spark],canvas[data-mstate]', root).forEach(c => { const a = BY[c.dataset.spark]; const mm = D.market[c.dataset.mstate]; spark(c, a ? a.spark : mm ? mm.spark : []); });
  $$('canvas[data-eq]', root).forEach(c => equity(c, D.perf[c.dataset.eq]));
  $$('canvas[data-wspark]', root).forEach(wDraw);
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
  return `<div class="list">${L.map((a, i) => `<div class="it" data-a="${a.sym}|${a.m}"><span class="dim num" style="width:18px">${i + 1}</span><span class="grow">${starBtn(a.sym, a.m)}<b>${esc(a.sym)}</b>${mkTag(a.m)} <span class="dim">${esc(a.setup || a.sector)}</span></span>${cpct(a.r30, 0)}${pBar(a.P[key], mx)}</div>`).join('') || '<div class="dim">Tidak ada kandidat.</div>'}</div>`;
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
  return `${banner}${wBanner()}<div class="grid ${mks.length === 2 ? 'g2' : ''}">${mks.map(marketCard).join('')}</div>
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
  <div class="grid g4" style="margin-top:14px">
    <div class="card"><h3>Sinyal strategi aktif<span class="r dim">entry → sekarang</span></h3><div class="list">${sig.map(t => `<div class="it" data-a="${t.sym}|${t.m}"><span class="grow"><b>${esc(t.sym)}</b>${mkTag(t.m)} <span class="dim">${t.in} · ${esc(t.setup)}</span></span>${cpct(t.ret)}</div>`).join('') || '<div class="dim">Belum ada posisi terbuka.</div>'}</div></div>
    <div class="card"><h3>Kalender 14 hari<span class="r"><a href="#" onclick="ST.t='cal';render();return false">semua →</a></span></h3><div>${evs.map(evRow).join('') || '<div class="dim">Kosong.</div>'}</div></div>
    <div class="card"><h3>Dividen rutin ≥2×/th<span class="r"><a href="#" onclick="ST.t='div';ST.dq=2;save();render();return false">semua →</a></span></h3><div class="list">${(D.dividends || []).filter(x => x.n >= 2 && ST.m !== 'kripto' && x.m === 'saham').sort((a, b) => b.yield - a.yield).slice(0, 7).map(x => `<div class="it" data-dv="${x.sym}|${x.m}"><span class="grow"><b>${esc(x.sym)}</b>${mkTag(x.m)} <span class="dim">${esc(x.freq)} · ex ${x.next[0] || '–'}</span></span><span class="num up">${pct(x.yield, 1).replace('+', '')}</span></div>`).join('') || '<div class="dim">–</div>'}</div></div>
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

// ---------- dividen
const fDiv = (x, cur) => cur === 'IDR' ? 'Rp' + nf(x, x < 10 ? 2 : 0) : '$' + nf(x, 3);
function divv() {
  const DV = D.dividends || [];
  const mkOk = x => ST.m === 'kripto' ? false : ST.dmk === 'all' || x.m === ST.dmk;
  let L = DV.filter(x => mkOk(x) && x.n >= ST.dq && (ST.dq < 10 || x.freq === 'Bulanan'));
  const sk = { yield: x => -(x.yield || 0), freq: x => -(x.n * 10 + (x.yield || 0)), next: x => x.next[0] || '9999', score: x => -(x.score || 0) }[ST.dsort];
  L.sort((a, b) => { const A = sk(a), B = sk(b); return A < B ? -1 : A > B ? 1 : 0; });
  const cnt = q => DV.filter(x => mkOk(x) && x.n >= q && (q < 10 || x.freq === 'Bulanan')).length;
  if (ST.m === 'kripto') return '<div class="loading">Dividen hanya untuk saham. Pilih <b>Semua</b> atau <b>Saham</b> di atas.</div>';
  return `<div class="toolbar"><div class="chips">${[[1, 'Semua pembagi'], [2, '≥ 2× setahun'], [4, '≥ 4× setahun'], [10, 'Bulanan']].map(([q, l]) => `<button data-dq="${q}" class="${ST.dq === q ? 'on' : ''}">${l} <span class="dim">${cnt(q)}</span></button>`).join('')}</div>
    <div class="chips">${[['all', 'IDX + AS'], ['saham', 'Saham IDX'], ['us', 'Saham AS']].map(([k, l]) => `<button data-dmk="${k}" class="${ST.dmk === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <select id="dsort">${[['yield', 'Urut: yield tertinggi'], ['freq', 'Urut: paling sering'], ['next', 'Urut: ex-date terdekat'], ['score', 'Urut: skor tren']].map(([k, l]) => `<option value="${k}" ${ST.dsort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <p class="note" style="margin-top:0">Frekuensi = rata-rata jumlah pembagian per tahun (3 tahun penuh terakhir); yield = total dividen 12 bulan terakhir ÷ harga sekarang. Ex-date berikutnya diperkirakan dari pola tahun lalu. Di BEI beli paling lambat <b>cum date</b> (1 hari bursa sebelum ex-date); pajak dividen saham IDX 10% (bisa bebas bila diinvestasikan kembali), saham AS dipotong ±15%. Saham AS: cek ketersediaannya di menu Saham AS Ajaib.</p>
  <div class="card" style="padding:0;margin-top:10px"><div class="tw"><table><thead><tr><th>Saham</th><th>Frekuensi</th><th class="r">12 bln</th><th class="r hide-m">2023 / 24 / 25</th><th class="r">Yield</th><th class="r hide-m">Dividen 12 bln</th><th class="r">Harga</th><th>Ex-date berikutnya (perkiraan)</th><th class="r hide-m">1 th</th><th>Skor</th></tr></thead><tbody>
  ${L.map(x => `<tr class="row" data-dv="${x.sym}|${x.m}"><td><div class="sym">${esc(x.sym)}${mkTag(x.m)}<small>${esc(x.name)}${x.sector && x.m === 'saham' ? ' · ' + esc(x.sector) : ''}</small></div></td>
    <td><span class="pill ${x.n >= 10 ? 'gold' : x.n >= 4 ? 'bull' : x.n >= 2 ? 'acc' : ''}">${esc(x.freq)}</span></td><td class="r num">${x.nTtm}×</td>
    <td class="r num dim hide-m">${Object.values(x.cnt || {}).join(' / ') || '–'}</td><td class="r num ${x.yield >= .06 ? 'up' : ''}">${pct(x.yield, 1).replace('+', '')}</td>
    <td class="r num hide-m">${fDiv(x.amtTtm, x.cur)}</td><td class="r num">${x.cur === 'IDR' ? 'Rp' + nf(Math.round(x.px)) : '$' + nf(x.px, 2)}</td>
    <td class="num">${x.next.slice(0, 2).join(' · ') || '<span class="dim">–</span>'}</td><td class="r hide-m">${cpct(x.r365, 0)}</td><td>${x.score == null ? '–' : scoreCell(x.score)}</td></tr>`).join('')}
  </tbody></table></div></div>`;
}
document.addEventListener('click', e => {
  const q = e.target.closest('[data-dq]'); if (q) { ST.dq = +q.dataset.dq; save(); render(); return; }
  const k = e.target.closest('[data-dmk]'); if (k) { ST.dmk = k.dataset.dmk; save(); render(); return; }
  const r = e.target.closest('[data-dv]');
  if (r) { const [s, m] = r.dataset.dv.split('|'); if (m === 'saham' && BY[s + '|saham']) openAsset(s, 'saham'); else openDiv(s, m); }
});
document.addEventListener('change', e => { if (e.target.id === 'dsort') { ST.dsort = e.target.value; save(); render(); } });
function divBlock(x) {
  if (!x) return '';
  return `<h3 style="font-size:13px;color:var(--mut);margin:18px 0 4px">Dividen · ${esc(x.freq)} · yield ${pct(x.yield, 1).replace('+', '')}</h3>
  <table class="ptab">${(x.hist || []).slice().reverse().map(([d, a]) => `<tr><td class="num">${d}</td><td class="r num">${fDiv(a, x.cur)}</td><td class="r num dim">${pct(a / x.px, 2).replace('+', '')}</td></tr>`).join('')}</table>
  <div class="dim" style="font-size:12px;margin-top:4px">Perkiraan ex-date berikutnya: ${x.next.join(' · ') || '–'}</div>`;
}
function openDiv(sym, m) {
  const x = (D.dividends || []).find(v => v.sym === sym && v.m === m); if (!x) return;
  OPEN = null;
  const tv = m === 'us' ? sym : 'IDX:' + sym;
  const lot = m === 'us' ? Math.floor(ST.modal / ((D.usdidr || 16000) * x.px)) : 0;
  const perYear = x.amtTtm * lot * (D.usdidr || 16000) * .85;
  $('#dw').innerHTML = `<div class="dw-hd"><div><h2>${esc(sym)} ${mkTag(m)}</h2><div class="mut">${esc(x.name)}</div></div><button class="x" onclick="closeDw()">×</button></div>
  <div class="dw-px">$${nf(x.px, 2)}</div><div>${cpct(x.r365)} <span class="dim">1 tahun</span> · skor ${x.score ?? '–'}</div>
  ${divBlock(x)}
  ${m === 'us' ? `<div class="plan"><h4>Rencana di Ajaib (Saham AS)</h4><div class="row2">Modal <input id="modal" inputmode="numeric" value="${nf(ST.modal)}"> <span class="dim">kurs ${D.usdidr ? 'Rp' + nf(Math.round(D.usdidr)) : '±Rp16.000'}/USD</span></div>
    <div>±<b class="num">${nf(lot)}</b> lembar · dividen bersih (setelah pajak ±15%) ±<b class="up">${rp(perYear)}</b>/tahun, dibayar ${esc(x.freq.toLowerCase())}.</div>
    <ol class="steps"><li>Buka Ajaib → <b>Saham AS</b> → cari <b>${esc(sym)}</b> (bila tersedia).</li><li>Beli sebelum ex-date ${x.next[0] || ''} agar berhak atas dividen berikutnya.</li></ol></div>` : ''}
  <p style="margin-top:18px"><a href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tv)}" target="_blank" rel="noopener">Buka chart ${esc(tv)} ↗</a></p>`;
  $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); $('#drawer').setAttribute('aria-hidden', 'false');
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

// ---------- watching (favorit ★) + sinyal keluar
const WK = 'ajaib.watch';
let WL = (() => { try { return JSON.parse(localStorage.getItem(WK) || '{}') || {}; } catch (e) { return {}; } })();
const wSave = () => localStorage.setItem(WK, JSON.stringify(WL));
const rate = () => D?.usdidr || 16000;
const toRp = (x, m) => m === 'kripto' ? x * rate() : x;
const isW = (s, m) => !!WL[s + '|' + m];
const starBtn = (s, m) => `<button class="star ${isW(s, m) ? 'on' : ''}" data-star="${s}|${m}" title="${isW(s, m) ? 'Hapus dari' : 'Tandai ke'} Watching">${isW(s, m) ? '★' : '☆'}</button>`;
const today = () => new Date().toISOString().slice(0, 10);
const LVL = { exit: { r: 3, l: 'KELUAR', c: 'bear' }, tp: { r: 2, l: 'AMBIL UNTUNG', c: 'gold' }, warn: { r: 1, l: 'WASPADA', c: 'warn' }, hold: { r: 0, l: 'TAHAN', c: 'bull' } };
const numIn = x => x == null || !x ? '' : x >= 1000 ? nf(Math.round(x)) : nf(x, x >= 1 ? 2 : 6);
const numParse = v => { const t = String(v).replace(/\s|Rp|\$/gi, ''); if (!t) return 0; return +(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t) || 0; };

function toggleStar(k) {
  const a = BY[k];
  if (WL[k]) delete WL[k];
  else if (a) WL[k] = { e: toRp(px(a), a.m), d: today(), q: 0, pk: px(a), at: Date.now() };
  else return;
  wSave(); wCheck(true);
  if (ST.t === 'watch') render();
  $$(`[data-star="${k}"]`).forEach(b => { const on = !!WL[k]; b.classList.toggle('on', on); b.textContent = on ? '★' : '☆'; b.title = (on ? 'Hapus dari' : 'Tandai ke') + ' Watching'; });
  if (OPEN && OPEN.join('|') === k) openAsset(...OPEN);
  toast(WL[k] ? `★ ${k.split('|')[0]} masuk Watching — harga beli diisi harga sekarang, ubah di tab Watching.` : `${k.split('|')[0]} dihapus dari Watching.`);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-star]'); if (!b) return;
  e.preventDefault(); e.stopPropagation(); toggleStar(b.dataset.star);
}, true);

// jumlah bar sejak tanggal beli (kripto = hari kalender, saham = hari bursa Sen–Jum)
function barsSince(a, d) {
  const end = new Date(a.d + 'T00:00Z'), st = new Date((d || a.d) + 'T00:00Z');
  if (!(st < end)) return 0;
  if (a.m === 'kripto') return Math.round((end - st) / 864e5);
  let n = 0; for (let t = new Date(st), i = 0; t < end && i < 2000; t.setUTCDate(t.getUTCDate() + 1), i++) { const w = t.getUTCDay(); if (w && w < 6) n++; }
  return n;
}

function wEval(a, w) {
  const m = a.m, p = px(a), r = m === 'kripto' ? rate() : 1, fee = FEE[m];
  const eN = (w.e > 0 ? w.e : toRp(p, m)) / r;
  const atr = (a.atrp || .03) * p;
  const sp = (a.spark || []).filter(x => x != null), n = barsSince(a, w.d);
  const seg = n >= sp.length ? sp : sp.slice(sp.length - 1 - n);
  const peak = Math.max(eN, p, w.pk || 0, ...seg);
  const trail = peak - 3 * atr;                                     // aturan keluar strategi: puncak sejak beli − 3×ATR
  const sl = Math.max(eN - 2 * atr, eN * (m === 'saham' ? .85 : .7)); // stop loss awal rencana Ajaib
  const g = p / eN - 1, peakG = peak / eN - 1;
  const be = eN * (1 + fee.buy + fee.sell);                         // titik impas setelah biaya
  let stop = Math.max(trail, sl, peakG >= .3 ? be : -Infinity), why = trail >= sl ? 'trailing' : 'sl';
  if (peakG >= .3 && be >= Math.max(trail, sl)) why = 'be';
  if (m === 'saham') stop = fl(stop, fraksi(stop));
  const av = D.avoid.find(v => v.sym === a.sym && v.m === m), mk = D.market[m], ck = a.ck || {};
  const X = [], T = [], W = [], OK = [];
  if (p <= stop) X.push(why === 'trailing' ? `Harga tembus trailing stop ${fpx(stop, m)} (puncak ${fpx(peak, m)} − 3×ATR)` : why === 'be' ? `Harga kembali ke titik impas ${fpx(stop, m)} setelah sempat +${nf(peakG * 100, 0)}%` : `Harga tembus stop loss ${fpx(stop, m)} (harga beli − 2×ATR)`);
  if (a.score < 35) X.push(`Skor indikator ${a.score} di bawah 35 — aturan keluar strategi`);
  const hot = [];
  if (a.rsi >= 80) hot.push(`RSI ${nf(a.rsi, 0)} jenuh beli`);
  if (a.kdj && a.kdj[2] > 100) hot.push(`KDJ J ${nf(a.kdj[2], 0)} > 100`);
  if (a.boll && p > a.boll[2]) hot.push('harga di atas BOLL atas');
  if (g >= 1) T.push(`Sudah ${pct(g, 0)} — target 2 (+100%) tercapai`);
  else if (g >= .3 && hot.length) T.push(`Sudah ${pct(g, 0)} (target 1 +30%) dan mulai panas: ${hot.join(', ')}`);
  else if (g >= .1 && hot.length >= 2) T.push(`Untung ${pct(g, 0)}, indikator panas: ${hot.join(', ')}`);
  else if (hot.length) W.push(...hot);
  if (g >= .3 && g < 1 && !hot.length) OK.push(`Sudah ${pct(g, 0)} — stop dinaikkan ke titik impas, untung terkunci`);
  if (a.ma?.ma20 && p < a.ma.ma20) W.push('Close di bawah MA20'); else if (a.ma?.ma20) OK.push('Di atas MA20');
  if (a.ma?.ma50 && p < a.ma.ma50) W.push('Close di bawah MA50');
  if (ck.ma20_50 === false) W.push('MA20 di bawah MA50 (death cross)');
  if (ck.macd === false && !ck.macd_up) W.push('MACD negatif & melemah'); else if (ck.macd) OK.push('MACD positif');
  if (ck.sar === false) W.push('Parabolic SAR di atas harga');
  if (a.prev != null && a.score - a.prev <= -10) W.push(`Skor turun ${a.prev} → ${a.score}`);
  if (a.volx >= 2 && a.r1 < 0) W.push(`Turun dengan volume ${nf(a.volx, 1)}× (distribusi)`);
  if (av) av.why.forEach(x => W.push(x));
  if (mk && !mk.above200) W.push(`${mk.name} di bawah MA200 (pasar bearish)`);
  if (p > stop && (p - stop) < .5 * atr) W.push(`Harga dekat stop (sisa ${nf((1 - stop / p) * 100, 1)}%)`);
  if (a.score >= 60) OK.push(`Skor ${a.score} (${scoreLbl(a.score)[0]})`);
  const lvl = X.length ? 'exit' : T.length ? 'tp' : W.length >= 3 ? 'warn' : 'hold';
  const pS = m === 'saham' ? fl(p, fraksi(p)) : p;
  const act = {
    exit: `Jual semua di ±${fpx(pS, m)} (order Limit di harga bid agar langsung terisi). Masuk lagi hanya bila skor kembali ≥60.`,
    tp: g >= 1 ? `Jual ±50–70% di ±${fpx(pS, m)}; sisanya tahan dengan Auto Order jual di ${fpx(stop, m)}.` : `Jual 1/3–1/2 di ±${fpx(pS, m)}; sisanya pasang Auto Order jual di ${fpx(stop, m)}.`,
    warn: `Siapkan keluar: kurangi posisi atau pasang Auto Order jual ketat di ${fpx(Math.max(stop, m === 'saham' ? fl(p - atr, fraksi(p - atr)) : p - atr), m)}. Keluar bila close di bawah ${fpx(stop, m)}.`,
    hold: `Tahan. Pasang Auto Order/alert jual di ${fpx(stop, m)}${stop >= be ? ' (untung sudah terkunci)' : ''}; naikkan bila harga membuat puncak baru.`
  }[lvl];
  let val = null, pl = null;
  if (w.q > 0) {
    const units = m === 'saham' ? w.q * 100 : w.q;
    const cost = units * eN * r * (1 + fee.buy);
    val = units * p * r * (1 - fee.sell); pl = val - cost;
  }
  return { lvl, X, T, W, OK, act, p, eN, g, peak, peakG, stop, trail, sl, be, atr, val, pl, n };
}

function wCheck(silent) {
  if (!D) return;
  let ch = false; const msgs = [];
  for (const k in WL) {
    const a = BY[k], w = WL[k]; if (!a) continue;
    const p = px(a); if (!(w.pk >= p * .998)) { w.pk = Math.max(w.pk || 0, p); ch = true; }
    const v = wEval(a, w);
    if (w.s !== v.lvl) {
      if (!silent && w.s && LVL[v.lvl].r > LVL[w.s].r) msgs.push(`${a.sym}: ${LVL[v.lvl].l} — ${(v.X[0] || v.T[0] || v.W[0] || '')}`);
      w.s = v.lvl; ch = true;
    }
  }
  if (ch) wSave();
  if (msgs.length) { toast(msgs.join('\n'), 9000); if (window.Notification && Notification.permission === 'granted') msgs.forEach(t => { try { new Notification('Radar Spot · Watching', { body: t }); } catch (e) { } }); }
  updBadge();
}
function wStats() {
  const c = { exit: 0, tp: 0, warn: 0, hold: 0 };
  for (const k in WL) { const a = BY[k]; if (a) c[wEval(a, WL[k]).lvl]++; }
  return c;
}
function updBadge() {
  const b = $('#wbadge'); if (!b || !D) return;
  const n = Object.keys(WL).length, c = wStats(), hot = c.exit + c.tp;
  b.className = hot ? 'wb hot' : 'wb';
  b.textContent = hot ? hot : n ? n : '';
  b.title = hot ? `${c.exit} sinyal keluar, ${c.tp} ambil untung` : '';
}
let tT;
function toast(t, ms = 3500) { const el = $('#toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => el.classList.remove('on'), ms); }

function wBanner() {
  if (!Object.keys(WL).length) return '';
  const c = wStats(); if (!c.exit && !c.tp && !c.warn) return '';
  return `<div class="card wban" onclick="ST.t='watch';save();render();scrollTo(0,0)"><b>★ Watching:</b> ${c.exit ? `<span class="pill bear">${c.exit} KELUAR</span> ` : ''}${c.tp ? `<span class="pill gold">${c.tp} AMBIL UNTUNG</span> ` : ''}${c.warn ? `<span class="pill warn">${c.warn} WASPADA</span>` : ''} <span class="mut">— buka tab Watching →</span></div>`;
}
const whyList = v => [...v.X.map(t => ['bear', t]), ...v.T.map(t => ['gold', t]), ...v.W.map(t => ['warn', t]), ...v.OK.map(t => ['bull', t])]
  .map(([c, t]) => `<li class="${c}">${esc(t)}</li>`).join('');
function wBlock(a) {
  const k = a.sym + '|' + a.m, v = wEval(a, WL[k]), L = LVL[v.lvl];
  return `<div class="wblk lv-${v.lvl}"><div class="wb-hd"><span class="pill ${L.c}">★ ${L.l}</span> <span class="mut">beli ${fpx(v.eN, a.m)} · ${cpct(v.g)} · stop ${fpx(v.stop, a.m)}</span></div>
  <div class="wc-act">${esc(v.act)}</div><ul class="wc-why">${whyList(v)}</ul></div>`;
}

function watch() {
  const keys = Object.keys(WL);
  if (!keys.length) return `<div class="card wempty"><div style="font-size:34px;color:var(--gold)">☆</div><h2>Belum ada aset favorit</h2>
    <p class="mut">Tandai bintang <b class="gold-t">☆</b> di tab <a href="#" onclick="ST.t='rank';save();render();return false">Ranking</a>, Hindari, daftar Ringkasan, atau di detail aset. Aset bertanda masuk ke sini, dipantau setiap pembaruan data (kripto tiap menit), dan diberi sinyal kapan harus keluar.</p></div>`;
  const R = keys.map(k => { const a = BY[k]; return a ? { k, a, w: WL[k], v: wEval(a, WL[k]) } : { k, miss: true }; }).filter(r => r.miss || inM(r.a));
  R.sort((x, y) => (x.miss ? -1 : LVL[y.v.lvl].r - LVL[x.v.lvl].r) || (x.miss || y.miss ? 0 : x.v.g - y.v.g));
  const c = { exit: 0, tp: 0, warn: 0, hold: 0 }; let val = 0, pl = 0, nq = 0;
  R.forEach(r => { if (r.miss) return; c[r.v.lvl]++; if (r.v.val != null) { val += r.v.val; pl += r.v.pl; nq++; } });
  const perm = window.Notification ? Notification.permission : 'unsupported';
  const cards = R.map(r => {
    if (r.miss) { const [s, m] = r.k.split('|'); return `<div class="card wc"><div class="wc-hd">${starBtn(s, m)}<b class="sym">${esc(s)}</b>${mkTag(m)}</div><div class="dim">Data aset ini tidak ada di pembaruan terakhir (keluar dari universe/likuiditas). Hapus bintang atau tunggu pembaruan.</div></div>`; }
    const { a, w, v } = r, m = a.m, L = LVL[v.lvl], unit = m === 'saham' ? 'lot' : a.sym;
    return `<div class="card wc lv-${v.lvl}">
      <div class="wc-hd" data-a="${a.sym}|${m}">${starBtn(a.sym, m)}<b class="sym">${esc(a.sym)}</b>${mkTag(m)}<span class="pill ${L.c} wl">${L.l}</span><span class="r num" data-px="${a.sym}|${m}">${fpx(v.p, m)}</span></div>
      <div class="wc-sub"><span class="dim">${esc(a.name)}</span><span class="r">${cpct(v.g)}${v.pl != null ? ` <span class="num ${v.pl >= 0 ? 'up' : 'dn'}">${rp(v.pl)}</span>` : ''}</span></div>
      <canvas data-wspark="${r.k}"></canvas>
      <div class="wc-lv"><span><i style="background:var(--acc)"></i>Beli ${fpx(v.eN, m)}</span><span><i style="background:var(--dn)"></i>Stop ${fpx(v.stop, m)} <span class="dim">(${pct(v.stop / v.p - 1, 1)})</span></span><span><i style="background:var(--gold)"></i>Puncak ${fpx(v.peak, m)}</span><span class="dim">Skor ${a.prev != null && a.prev !== a.score ? a.prev + '→' : ''}${a.score}</span></div>
      <div class="wc-act"><b>${L.l}:</b> ${esc(v.act)}</div>
      <ul class="wc-why">${whyList(v)}</ul>
      <div class="wc-in"><label>Harga beli (Rp)<input class="wi" data-wk="${r.k}" data-f="e" inputmode="decimal" value="${numIn(w.e)}"></label>
        <label>Tanggal beli<input class="wi" type="date" data-wk="${r.k}" data-f="d" value="${esc(w.d || '')}" max="${today()}"></label>
        <label>Jumlah (${unit})<input class="wi" data-wk="${r.k}" data-f="q" inputmode="decimal" placeholder="opsional" value="${w.q ? numIn(w.q) : ''}"></label></div>
    </div>`;
  }).join('');
  return `<div class="grid g6 wk">
    <div class="card kpi"><div class="l">Aset dipantau</div><div class="v">${R.length}</div><div class="l">${ST.m === 'all' ? 'semua pasar' : ST.m}</div></div>
    <div class="card kpi"><div class="l">Sinyal KELUAR</div><div class="v ${c.exit ? 'dn' : ''}">${c.exit}</div><div class="l">jual semua</div></div>
    <div class="card kpi"><div class="l">AMBIL UNTUNG</div><div class="v" style="${c.tp ? 'color:var(--gold)' : ''}">${c.tp}</div><div class="l">jual sebagian</div></div>
    <div class="card kpi"><div class="l">WASPADA</div><div class="v" style="${c.warn ? 'color:var(--warn)' : ''}">${c.warn}</div><div class="l">≥3 tanda melemah</div></div>
    <div class="card kpi"><div class="l">TAHAN</div><div class="v up">${c.hold}</div><div class="l">tren masih sehat</div></div>
    <div class="card kpi"><div class="l">Nilai bersih${nq ? ` · ${nq} aset` : ''}</div><div class="v">${nq ? rp(val) : '–'}</div><div class="l">${nq ? `P/L <span class="${pl >= 0 ? 'up' : 'dn'}">${rp(pl)}</span>` : 'isi Jumlah untuk menghitung'}</div></div>
  </div>
  <div class="toolbar" style="margin:12px 0"><span class="note" style="margin:0;flex:1;min-width:260px">Sinyal keluar memakai aturan strategi yang diuji di tab Strategi: <b>trailing stop</b> = puncak sejak beli − 3×ATR, <b>stop loss</b> awal = harga beli − 2×ATR, keluar bila <b>skor &lt; 35</b>; setelah sempat +30% stop naik ke titik impas. Ambil untung saat +100% atau +30% yang mulai jenuh beli (RSI/KDJ/BOLL). WASPADA = ≥3 tanda melemah (MA20/MA50, MACD, SAR, skor turun, pasar bearish, daftar Hindari).</span>
    ${perm === 'default' ? '<button class="btn" id="wnotif">🔔 Aktifkan notifikasi</button>' : perm === 'granted' ? '<span class="pill bull">🔔 Notifikasi aktif</span>' : ''}</div>
  <div class="wgrid">${cards}</div>`;
}
document.addEventListener('change', e => {
  const i = e.target.closest('.wi'); if (!i) return;
  const k = i.dataset.wk, w = WL[k], a = BY[k]; if (!w) return;
  if (i.dataset.f === 'd') w.d = i.value || today();
  else { const v = numParse(i.value); if (i.dataset.f === 'e') { if (v > 0) w.e = v; } else w.q = v > 0 ? v : 0; }
  if (a && i.dataset.f !== 'q') { w.pk = px(a); w.s = null; }
  wSave(); wCheck(true); render();
});
document.addEventListener('click', e => {
  if (e.target.id !== 'wnotif') return;
  Notification.requestPermission().then(() => render());
});
function wDraw(c) {
  const k = c.dataset.wspark, a = BY[k]; if (!a) return;
  const v = wEval(a, WL[k]);
  const s = (a.spark || []).filter(x => x != null).slice(-90); if (s.length < 2) return;
  const [x, W, H] = prep(c);
  const lv = [[v.eN, '#4f8cff', [4, 3]], [v.stop, '#ff5c6c', [3, 3]], [v.peak, '#ffd166', [1, 3]]];
  const all = s.concat(lv.map(l => l[0]));
  const lo = Math.min(...all), hi = Math.max(...all);
  const sx = W / (s.length - 1), sy = y => H - 4 - (y - lo) / (hi - lo || 1) * (H - 8);
  const up = s[s.length - 1] >= s[0];
  const n = Math.min(v.n, s.length - 1), ix = s.length - 1 - n;
  if (v.n < s.length) { x.fillStyle = 'rgba(79,140,255,.07)'; x.fillRect(ix * sx, 0, W - ix * sx, H); }
  x.beginPath(); s.forEach((y, i) => i ? x.lineTo(i * sx, sy(y)) : x.moveTo(0, sy(y)));
  x.strokeStyle = up ? '#30d18b' : '#ff5c6c'; x.lineWidth = 1.5; x.stroke();
  lv.forEach(([y, col, d]) => { x.beginPath(); x.moveTo(0, sy(y)); x.lineTo(W, sy(y)); x.strokeStyle = col; x.lineWidth = 1; x.setLineDash(d); x.stroke(); x.setLineDash([]); });
}

// ---------- detail drawer
function ma(v, n) { return v.map((_, i) => i < n - 1 ? null : v.slice(i - n + 1, i + 1).reduce((s, x) => s + x, 0) / n); }
let OPEN = null;
function planHtml(a) {
  const m = a.m, p = px(a), atr = (a.atrp || .03) * p, fee = FEE[m];
  if (m === 'saham') {
    const f = fraksi(p), entry = fl(p, f);
    const lot = Math.floor(ST.modal / (entry * 100 * (1 + fee.buy)));
    const cost = lot * 100 * entry * (1 + fee.buy);
    const sl = fl(Math.max(entry - 2 * atr, entry * .85), fraksi(entry * .85)), t1 = ce(entry * 1.3, fraksi(entry * 1.3)), t2 = ce(entry * 2, fraksi(entry * 2));
    const net = x => lot * 100 * x * (1 - fee.sell) - cost;
    const dv = (D.dividends || []).find(v => v.sym === a.sym && v.m === 'saham');
    if (!lot) return `<div class="plan"><h4>Rencana di Ajaib</h4><div class="row2">Modal <input id="modal" inputmode="numeric" value="${nf(ST.modal)}"></div><div class="dn">Modal kurang untuk 1 lot (${rp(entry * 100 * (1 + fee.buy))}).</div></div>`;
    return `<div class="plan"><h4>Rencana di Ajaib (Saham IDX)</h4><div class="row2">Modal <input id="modal" inputmode="numeric" value="${nf(ST.modal)}"> <span class="dim">fraksi Rp${f} · ARA/ARB ±${nf(araPct(entry) * 100)}%/hari</span></div>
    <table style="width:100%"><tr><td>Beli (limit)</td><td class="r num">${rp(entry)}</td><td class="r num">${nf(lot)} lot</td><td class="r num">${rp(cost)}</td></tr>
    <tr><td>Stop loss (2×ATR)</td><td class="r num dn">${rp(sl)}</td><td class="r dim">${pct(sl / entry - 1, 1)}</td><td class="r num dn">${rp(net(sl))}</td></tr>
    <tr><td>Target 1 (+30%)</td><td class="r num up">${rp(t1)}</td><td class="r dim">${fP(a.P.p30)}</td><td class="r num up">${rp(net(t1))}</td></tr>
    <tr><td>Target 2 (+100%)</td><td class="r num up">${rp(t2)}</td><td class="r dim">${fP(a.P.p100)}</td><td class="r num up">${rp(net(t2))}</td></tr>
    ${dv && dv.yield ? `<tr><td>Dividen/tahun (${esc(dv.freq)})</td><td class="r num">${pct(dv.yield, 1).replace('+', '')}</td><td></td><td class="r num up">${rp(lot * 100 * dv.amtTtm * .9)}</td></tr>` : ''}</table>
    <div class="dim" style="font-size:11.5px;margin-top:4px">Hasil bersih setelah biaya Ajaib beli ${nf(fee.buy * 100, 4)}% / jual ${nf(fee.sell * 100, 4)}%${dv ? ', dividen setelah pajak 10%' : ''}. Kolom tengah = peluang historis.</div>
    <ol class="steps"><li>Ajaib → <b>Saham</b> → cari <b>${esc(a.sym)}</b> → <b>Beli</b>.</li><li>Tipe order <b>Limit</b>, harga <b>${rp(entry)}</b>, jumlah <b>${nf(lot)} lot</b> (1 lot = 100 lembar). Hindari Market Order (biaya +0,1%).</li><li>Pasang <b>Auto Order</b>/alert: jual bila turun ke ${rp(sl)}, ambil untung bertahap di ${rp(t1)} dan ${rp(t2)}.</li></ol></div>`;
  }
  const r = D.usdidr || 16000, pr = p * r;
  const units = ST.modal * (1 - fee.buy) / pr;
  const sl = Math.max(pr - 2 * atr * r, pr * .7), t1 = pr * 1.3, t2 = pr * 2;
  const net = x => units * x * (1 - fee.sell) - ST.modal;
  return `<div class="plan"><h4>Rencana di Ajaib Kripto</h4><div class="row2">Modal <input id="modal" inputmode="numeric" value="${nf(ST.modal)}"> <span class="dim">kurs USDT ${rp(r)}</span></div>
  <table style="width:100%"><tr><td>Beli (limit)</td><td class="r num">${rpx(pr)}</td><td class="r num">${units >= 1 ? nf(units, 2) : units.toPrecision(4)} ${esc(a.sym)}</td><td class="r num">${rp(ST.modal)}</td></tr>
  <tr><td>Stop loss (2×ATR)</td><td class="r num dn">${rpx(sl)}</td><td class="r dim">${pct(sl / pr - 1, 1)}</td><td class="r num dn">${rp(net(sl))}</td></tr>
  <tr><td>Target 1 (+30%)</td><td class="r num up">${rpx(t1)}</td><td class="r dim">${fP(a.P.p30)}</td><td class="r num up">${rp(net(t1))}</td></tr>
  <tr><td>Target 2 (+100%)</td><td class="r num up">${rpx(t2)}</td><td class="r dim">${fP(a.P.p100)}</td><td class="r num up">${rp(net(t2))}</td></tr></table>
  <div class="dim" style="font-size:11.5px;margin-top:4px">Estimasi biaya Ajaib Kripto ±${nf(fee.buy * 100, 4)}% per transaksi (cek di aplikasi). Pastikan ${esc(a.sym)} terdaftar di Ajaib Kripto. Kolom tengah = peluang historis.</div>
  <ol class="steps"><li>Ajaib → <b>Kripto</b> → cari <b>${esc(a.sym)}</b> → <b>Beli</b>.</li><li>Order <b>Limit</b> di ${rpx(pr)} senilai ${rp(ST.modal)}.</li><li>Pasang order jual/alert di ${rpx(sl)} (batas rugi) dan ${rpx(t1)} / ${rpx(t2)} (ambil untung).</li></ol></div>`;
}
document.addEventListener('change', e => {
  if (e.target.id !== 'modal') return;
  const v = +String(e.target.value).replace(/[^0-9]/g, '');
  if (v > 0) { ST.modal = v; save(); }
  if (OPEN) openAsset(...OPEN); else { const h = $('#dw h2'); if (h) { const s = h.firstChild.textContent.trim(); const tag = $('#dw h2 .mk'); openDiv(s, tag && tag.textContent === 'AS' ? 'us' : 'saham'); } }
});
function openAsset(sym, m) {
  const a = BY[sym + '|' + m]; if (!a) return;
  OPEN = [sym, m];
  const p = px(a), ck = a.ck, [l, cl] = scoreLbl(a.score);
  const yes = b => b == null ? '<span class="na">–</span>' : b ? '<span class="ok">✓</span>' : '<span class="no">✗</span>';
  const maRows = ['ma5', 'ma10', 'ma20', 'ma50', 'ma200'].filter(k => a.ma[k]).map(k => `<div>${k.toUpperCase()}</div><div class="num">${fpx(a.ma[k], m)}</div><div>${yes(a.px > a.ma[k])}</div>`).join('');
  const av = D.avoid.find(v => v.sym === sym && v.m === m);
  const op = (D.perf[m]?.open || []).find(t => t.sym === sym);
  const nw = D.news.filter(n => (n.syms || []).includes(sym) && n.m === m).slice(0, 6);
  const ev = D.calendar.filter(e => (e.assets || []).includes(sym)).slice(0, 8);
  const tv = m === 'kripto' ? `BINANCE:${sym}USDT` : `IDX:${sym}`;
  const rsiZ = a.rsi >= 80 ? 'jenuh beli' : a.rsi >= 70 ? 'kuat, mulai panas' : a.rsi >= 50 ? 'zona bullish' : a.rsi >= 30 ? 'lemah' : 'jenuh jual';
  $('#dw').innerHTML = `<div class="dw-hd"><div><h2>${esc(sym)} ${mkTag(m)}</h2><div class="mut">${esc(a.name)} · ${esc(a.sector)}${a.rank ? ' · peringkat mcap #' + a.rank : ''}</div></div><span class="dw-star">${starBtn(sym, m)}</span><button class="x" onclick="closeDw()">×</button></div>
  <div class="dw-px" data-px="${sym}|${m}">${fpx(p, m)}</div>
  <div>${cpct(a.r1)} <span class="dim">1h</span> · ${cpct(a.r7)} <span class="dim">7h</span> · ${cpct(a.r30)} <span class="dim">30h</span> · ${cpct(a.r90)} <span class="dim">90h</span></div>
  ${WL[sym + '|' + m] ? wBlock(a) : ''}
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
  ${planHtml(a)}
  ${m === 'saham' ? divBlock((D.dividends || []).find(v => v.sym === sym && v.m === 'saham')) : ''}
  ${av ? `<h3 style="font-size:13px;color:var(--dn);margin:18px 0 4px">Peringatan</h3>${av.why.map(w => `<span class="pill bear" style="margin:2px 3px 2px 0">${esc(w)}</span>`).join('')}` : ''}
  ${ev.length ? `<h3 style="font-size:13px;color:var(--mut);margin:18px 0 0">Kalender</h3>${ev.map(evRow).join('')}` : ''}
  ${nw.length ? `<h3 style="font-size:13px;color:var(--mut);margin:18px 0 0">Berita</h3><div class="news">${nw.map(n => `<div class="it"><a href="${esc(n.u)}" target="_blank" rel="noopener">${esc(n.t)}</a><div class="meta">${esc(n.src)} · ${ago(n.ts)} lalu</div></div>`).join('')}</div>` : ''}
  <p style="margin-top:18px"><a href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tv)}" target="_blank" rel="noopener">Buka chart lengkap ${esc(tv)} ↗</a></p>`;
  $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); $('#drawer').setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => { const c = $('#dwc'); c.style.height = '200px'; spark(c, a.spark, [{ v: ma(a.spark, 20), c: '#ffd166', dash: [4, 3] }, { v: ma(a.spark, 50), c: '#8b96a8' }]); });
}
function closeDw() { OPEN = null; $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); $('#drawer').setAttribute('aria-hidden', 'true'); }
$('#scrim').onclick = closeDw;
addEventListener('keydown', e => { if (e.key === 'Escape') closeDw(); });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => D && drawAll($('#view')), 150); });
setInterval(() => { if (!document.hidden && D && Date.now() - new Date(D.built) > 5 * 3600e3) load(); }, 15 * 60e3);
load();
