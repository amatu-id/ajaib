#!/usr/bin/env python3
"""Radar Spot AMATU — builds data/data.json (runs in GitHub Actions, stdlib only).

Universe : kripto = pasangan USDT Binance yang juga terdaftar di Indodax (proksi koin legal di Indonesia),
           saham  = daftar saham IDX populer (Yahoo Finance .JK).
Indikator: MA, EMA, BOLL, MACD, RSI, KDJ, SAR, Volume — indikator yang ada di chart aplikasi Ajaib.
Peluang  : frekuensi historis (base rate) kenaikan >= X% dalam horizon H, dikelompokkan menurut
           skor indikator, volatilitas, jarak dari puncak 1 th, dan rezim pasar. Bukan ramalan.
"""
import json, math, os, re, sys, time, html, urllib.request, urllib.parse
import concurrent.futures as cf
import datetime as dt
from collections import deque, defaultdict
from email.utils import parsedate_to_datetime
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'data.json')
UA = {'User-Agent': 'Mozilla/5.0'}  # UA Chrome lengkap tanpa cookie diblok Yahoo (429)
NOW = dt.datetime.now(dt.timezone.utc)
WIB = dt.timezone(dt.timedelta(hours=7))
TODAY = NOW.astimezone(WIB).date()

TIERS = [  # key, threshold, horizon (hari bursa/bar harian)
    ('p30', 0.30, 60), ('p100', 1.0, 180), ('p300', 3.0, 365), ('p1000', 10.0, 365),
    ('r25', -0.25, 60)]  # risiko: low turun >= 25% dalam 60 bar

STABLE = {'USDT', 'USDC', 'TUSD', 'FDUSD', 'DAI', 'USDP', 'BUSD', 'AUSD', 'USDX', 'OKUSD', 'USAT', 'EUR', 'IDR',
          'PAXG', 'XAUT', 'WBTC', 'BFUSD', 'USD1', 'USDE', 'RLUSD', 'XUSD'}
TOKENIZED = {'AAPLX', 'AMZNX', 'GOOGLX', 'NVDAX', 'TSLAX', 'CRCLX', 'COINX', 'ACN'}
ALIAS = {'RENDER': 'RENDER', 'GALAGAMES': 'GALA', 'NEIROCTO': 'NEIRO', 'SPACEID': 'ID', 'THRESHOLD': 'T',
         'VIRTUALS': 'VIRTUAL', 'WORMHOLE': 'W', 'HUMANITY': 'H', 'BANANAS31': 'BANANAS31', 'ALTLAYER': 'ALT',
         'SUPERVERSE': 'SUPER', 'BNXNEW': 'BNX', 'MARSCOIN': 'MARS'}

SECTOR_C = {}
for sec, syms in {
    'Layer 1': 'BTC ETH SOL BNB ADA AVAX DOT NEAR SUI APT ATOM TRX TON XRP XLM HBAR ALGO EGLD ICP SEI INJ TIA ETC LTC BCH KAIA FLR VET XTZ NEO ONT IOTA KSM CKB XDC CELO MOVE MON HYPE BERA S SONIC XPL',
    'Layer 2': 'ARB OP POL STRK MANTA METIS IMX ZK LINEA TAIKO MNT LSK SKL CTSI CELR BLAST SCR',
    'AI': 'FET RENDER TAO WLD ARKM AI IO VIRTUAL AIXBT GRASS AIOZ NMR KAITO CGPT GRIFFAIN PAYAI VVV SAHARA COOKIE',
    'Meme': 'DOGE SHIB PEPE FLOKI BONK WIF BOME MEME TURBO PENGU PNUT TRUMP FARTCOIN BRETT MOG POPCAT NEIRO PEOPLE DOGS SPX GIGA MOODENG CHILLGUY MEW CHEEMS CAT PONKE TOSHI MUBARAK MELANIA LUNC PIPPIN USELESS BANANAS31 GOAT SUNDOG PUMP',
    'DeFi': 'UNI AAVE CRV LDO COMP SUSHI CAKE JUP RAY PENDLE ENA ETHFI GMX DYDX SNX 1INCH MORPHO SKY LQTY CVX DEXE JOE DODO KNC BANANA ORCA FLUID SYRUP LISTA KMNO SOLV EIGEN PUFFER RPL SSV HAEDAL VELO AERO COW ASTER AEVO APEX AVNT MYX LIGHTER LIT',
    'Gaming': 'SAND MANA AXS GALA ILV PIXEL BEAM YGG MAGIC APE ENJ ALICE PORTAL PRIME MAVIA HMSTR CATI GMT TLM BIGTIME',
    'Infra/Oracle': 'LINK PYTH BAND API3 GRT FIL AR THETA TFUEL HNT IOTX TRB UMA ANKR GLM AKT FLUX STORJ QNT AXL W ZRO WCT SXT PROVE',
    'RWA': 'ONDO PLUME OM CFG POLYX TRAC RSR',
    'Exchange': 'OKB CRO LEO BGB WOO NEXO',
}.items():
    for s in syms.split():
        SECTOR_C.setdefault(s, sec)

STOCKS = {
    'Perbankan': 'BBCA BBRI BMRI BBNI BRIS BBTN ARTO BBYB BNGA PNBN BTPS BJBR BJTM NISP ADMF BFIN',
    'Energi & Batubara': 'ADRO AADI PTBA ITMG HRUM INDY BUMI DEWA DOID MEDC PGAS AKRA ELSA ENRG RAJA RATU PTRO CUAN BREN PGEO DSSA TOBA ADMR GEMS BSSR MCOL BYAN ABMM KKGI POWR',
    'Logam & Tambang': 'ANTM INCO MDKA MBMA NCKL TINS AMMN BRMS PSAB EMAS ARCI',
    'Industri Dasar': 'TPIA BRPT INKP TKIM SMGR INTP ESSA AVIA MARK',
    'Konsumer': 'UNVR ICBP INDF MYOR CPIN JPFA KLBF SIDO AMRT MIDI ACES MAPI MAPA ERAA HMSP GGRM ULTJ CMRY LPPF MLBI DLTA TSPC CLEB',
    'Teknologi & Telko': 'TLKM ISAT EXCL TOWR MTEL GOTO BUKA EMTK BELI DCII WIFI MLPT TBIG MTDL',
    'Properti & Konstruksi': 'PANI CTRA BSDE PWON SMRA JSMR PTPP ADHI TOTL DMAS JRPT',
    'Otomotif & Industri': 'ASII UNTR AUTO MPMX SMSM HEXA',
    'Kesehatan': 'MIKA HEAL SILO',
    'Agribisnis': 'AALI LSIP DSNG TAPG SSMS',
    'Transportasi': 'BIRD SMDR TMAS ASSA GIAA IPCC',
    'Media & Lainnya': 'SCMA MNCN CDIA SUPA COIN SRTG',
}
# Saham AS (tersedia sebagian di Ajaib Saham AS — cek di aplikasi): pembayar dividen bulanan / kuartalan populer
US_DIV = ('O MAIN STAG AGNC EPR LTC ADC ARCC JEPI JEPQ QYLD XYLD SCHD VYM DIVO SPHD DGRO HDV '
          'KO PEP JNJ PG XOM CVX VZ T ABBV MO PM AAPL MSFT HD MCD PFE JPM WMT IBM').split()
SECTOR_S = {s: sec for sec, syms in STOCKS.items() for s in syms.split()}


# ---------------------------------------------------------------- net
def get(url, tries=3, timeout=25, raw=False):
    err = None
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                b = r.read()
                return b if raw else json.loads(b)
        except Exception as e:  # noqa
            err = e
            time.sleep(1.5 * (k + 1))
    raise RuntimeError(f'{url}: {err}')


def pmap(fn, items, workers=8):
    out = {}
    with cf.ThreadPoolExecutor(workers) as ex:
        futs = {ex.submit(fn, it): it for it in items}
        for f in cf.as_completed(futs):
            it = futs[f]
            try:
                r = f.result()
                if r:
                    out[it] = r
            except Exception as e:
                print('  skip', it, str(e)[:120], file=sys.stderr)
    return out


# ---------------------------------------------------------------- data sources
BIN = ['https://data-api.binance.vision', 'https://api.binance.com']


def binance(path):
    last = None
    for k, base in enumerate(BIN):
        try:
            return get(base + path, tries=4 if k == 0 else 1, timeout=20)
        except Exception as e:
            last = e
    raise RuntimeError(last)


def crypto_universe():
    pairs = get('https://indodax.com/api/pairs')
    idx = set()
    for p in pairs:
        s = p.get('traded_currency', '').upper()
        s = ALIAS.get(s, s)
        if s and s not in STABLE and s not in TOKENIZED:
            idx.add(s)
    tick = binance('/api/v3/ticker/24hr')
    uni = {}
    for t in tick:
        sym = t['symbol']
        if not sym.endswith('USDT'):
            continue
        base = sym[:-4]
        if base in idx and float(t.get('quoteVolume') or 0) > 0 and int(t.get('count') or 0) > 0:
            uni[base] = {'pair': sym, 'qv': float(t['quoteVolume']), 'chg24': float(t['priceChangePercent'])}
    return uni


def crypto_bars(base):
    k = binance(f'/api/v3/klines?symbol={base}USDT&interval=1d&limit=1000')
    rows = []
    now_ms = NOW.timestamp() * 1000
    for r in k:
        if r[6] > now_ms:  # bar harian belum tutup
            continue
        rows.append((dt.datetime.fromtimestamp(r[0] / 1000, dt.timezone.utc).strftime('%Y-%m-%d'),
                     float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[7])))  # vol dalam USDT
    return rows


def stock_bars(tk):
    sym = urllib.parse.quote(tk[3:] if tk.startswith('US:') else tk if tk.startswith('^') else tk + '.JK')
    j = get(f'https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range=5y&interval=1d&events=div')
    res = j['chart']['result'][0]
    meta = res.get('meta', {})
    ts = res.get('timestamp') or []
    q = res['indicators']['quote'][0]
    rows = []
    for i, t in enumerate(ts):
        o, h, l, c, v = (q[k][i] for k in ('open', 'high', 'low', 'close', 'volume'))
        if None in (o, h, l, c) or c <= 0:
            continue
        d = dt.datetime.fromtimestamp(t, dt.timezone.utc if tk.startswith('US:') else WIB).strftime('%Y-%m-%d')
        if rows and rows[-1][0] == d:
            rows.pop()
        rows.append((d, o, h, l, c, (v or 0) * c))  # nilai transaksi (Rp)
    divs = []
    for ev in (res.get('events') or {}).get('dividends', {}).values():
        divs.append((dt.datetime.fromtimestamp(ev['date'], dt.timezone.utc if tk.startswith('US:') else WIB).strftime('%Y-%m-%d'), ev['amount']))
    divs.sort()
    return {'rows': rows, 'name': meta.get('longName') or meta.get('shortName') or tk, 'divs': divs}


# ---------------------------------------------------------------- indicators
def sma(x, n):
    out, s = [None] * len(x), 0.0
    for i, v in enumerate(x):
        s += v
        if i >= n:
            s -= x[i - n]
        if i >= n - 1:
            out[i] = s / n
    return out


def ema(x, n):
    out, a, e = [None] * len(x), 2 / (n + 1), None
    for i, v in enumerate(x):
        e = v if e is None else e + a * (v - e)
        if i >= n - 1:
            out[i] = e
    return out


def rsi(c, n=14):
    out = [None] * len(c)
    ag = al = 0.0
    for i in range(1, len(c)):
        d = c[i] - c[i - 1]
        g, l = max(d, 0), max(-d, 0)
        if i <= n:
            ag += g / n
            al += l / n
            if i == n:
                out[i] = 100 - 100 / (1 + ag / al) if al else 100
        else:
            ag = (ag * (n - 1) + g) / n
            al = (al * (n - 1) + l) / n
            out[i] = 100 - 100 / (1 + ag / al) if al else 100
    return out


def rolling(x, n, fn):
    out = [None] * len(x)
    dq = deque()
    for i, v in enumerate(x):  # monotonic deque
        while dq and fn(x[dq[-1]], v):
            dq.pop()
        dq.append(i)
        if dq[0] <= i - n:
            dq.popleft()
        if i >= n - 1:
            out[i] = x[dq[0]]
    return out


def rmax(x, n): return rolling(x, n, lambda a, b: a <= b)
def rmin(x, n): return rolling(x, n, lambda a, b: a >= b)


def stdev(x, n, m):
    out = [None] * len(x)
    for i in range(n - 1, len(x)):
        mu = m[i]
        out[i] = math.sqrt(sum((x[j] - mu) ** 2 for j in range(i - n + 1, i + 1)) / n)
    return out


def sar(h, l, step=0.02, mx=0.2):
    n = len(h)
    out = [None] * n
    if n < 3:
        return out
    up, af, ep, s = True, step, h[0], l[0]
    for i in range(1, n):
        s = s + af * (ep - s)
        if up:
            s = min(s, l[i - 1], l[i - 2] if i > 1 else l[i - 1])
            if l[i] < s:
                up, s, ep, af = False, ep, l[i], step
            elif h[i] > ep:
                ep, af = h[i], min(af + step, mx)
        else:
            s = max(s, h[i - 1], h[i - 2] if i > 1 else h[i - 1])
            if h[i] > s:
                up, s, ep, af = True, ep, h[i], step
            elif l[i] < ep:
                ep, af = l[i], min(af + step, mx)
        out[i] = s
    return out


def indicators(rows):
    d = [r[0] for r in rows]
    o = [r[1] for r in rows]; h = [r[2] for r in rows]; l = [r[3] for r in rows]
    c = [r[4] for r in rows]; v = [r[5] for r in rows]
    n = len(c)
    I = {'d': d, 'o': o, 'h': h, 'l': l, 'c': c, 'v': v, 'n': n}
    for k in (5, 10, 20, 50, 100, 200):
        I[f'ma{k}'] = sma(c, k)
    e12, e26 = ema(c, 12), ema(c, 26)
    macd = [a - b if a is not None and b is not None else None for a, b in zip(e12, e26)]
    first = next((i for i, x in enumerate(macd) if x is not None), n)
    sig = [None] * first + ema(macd[first:], 9) if first < n else [None] * n
    I['macd'], I['sig'] = macd, sig
    I['hist'] = [a - b if a is not None and b is not None else None for a, b in zip(macd, sig)]
    I['rsi'] = rsi(c)
    sd = stdev(c, 20, I['ma20'])
    I['bup'] = [m + 2 * s if m is not None else None for m, s in zip(I['ma20'], sd)]
    I['blo'] = [m - 2 * s if m is not None else None for m, s in zip(I['ma20'], sd)]
    I['bw'] = [(4 * s / m) if m else None for m, s in zip(I['ma20'], sd)]
    bwv = [x if x is not None else 9e9 for x in I['bw']]
    I['bwmin'] = rmin(bwv, 120)
    hh9, ll9 = rmax(h, 9), rmin(l, 9)
    K, D, J = [None] * n, [None] * n, [None] * n
    k = dd = 50.0
    for i in range(n):
        if hh9[i] is None:
            continue
        rng = hh9[i] - ll9[i]
        rsv = (c[i] - ll9[i]) / rng * 100 if rng else 50
        k = 2 / 3 * k + rsv / 3
        dd = 2 / 3 * dd + k / 3
        K[i], D[i], J[i] = k, dd, 3 * k - 2 * dd
    I['K'], I['D'], I['J'] = K, D, J
    I['sar'] = sar(h, l)
    tr = [h[0] - l[0]] + [max(h[i] - l[i], abs(h[i] - c[i - 1]), abs(l[i] - c[i - 1])) for i in range(1, n)]
    atr, a = [None] * n, None
    for i, x in enumerate(tr):
        a = x if a is None else (a * 13 + x) / 14
        if i >= 13:
            atr[i] = a
    I['atr'] = atr
    I['vma'] = sma(v, 20)
    I['hi365'] = rmax(h, 365) if n >= 365 else [None] * n
    hi_all, m = [], 0
    for x in h:
        m = max(m, x)
        hi_all.append(m)
    I['hiall'] = hi_all
    return I


def signals(I, i):
    """Skor 0–100 dari indikator Ajaib pada bar i + checklist + label setup."""
    c, o = I['c'], I['o']
    g = lambda k, j=i: I[k][j] if 0 <= j < I['n'] else None
    ck, sc = {}, 0.0
    ma20, ma50, ma200 = g('ma20'), g('ma50'), g('ma200')
    if ma20 is None or g('rsi') is None or g('hist') is None or g('K') is None or i < 35:
        return None
    ck['ma20'] = c[i] > ma20; sc += 10 * ck['ma20']
    ck['ma20_50'] = ma50 is not None and ma20 > ma50; sc += 10 * ck['ma20_50']
    if ma200 is not None:
        ck['ma200'] = c[i] > ma200; sc += 10 * ck['ma200']
    else:
        ck['ma200'] = None; sc += 5
    h0, h1 = g('hist'), g('hist', i - 1)
    ck['macd'] = h0 > 0; sc += 8 * ck['macd']
    ck['macd_up'] = h1 is not None and h0 > h1; sc += 7 * ck['macd_up']
    r, r1 = g('rsi'), g('rsi', i - 1) or g('rsi')
    if 50 <= r < 70: sc += 12
    elif 70 <= r < 80: sc += 6
    elif 40 <= r < 50 and r > r1: sc += 6
    elif r < 32 and r > r1: sc += 8
    ck['rsi'] = round(r, 1)
    K, D, J, J1 = g('K'), g('D'), g('J'), g('J', i - 1)
    ck['kdj'] = K > D; sc += 8 * ck['kdj']
    ck['kdj_low'] = J1 is not None and J1 < 20 and J > J1; sc += 4 * ck['kdj_low']
    bup, bw, bwmin = g('bup'), g('bw'), g('bwmin')
    ck['boll_mid'] = c[i] > ma20; sc += 6 * ck['boll_mid']
    squeeze = any((I['bw'][j] is not None and I['bwmin'][j] is not None and I['bw'][j] <= I['bwmin'][j] * 1.15)
                  for j in range(max(0, i - 5), i + 1))
    ck['squeeze'] = squeeze
    brk = bup is not None and c[i] > bup
    ck['boll_break'] = brk
    sc += 8 if (brk and squeeze) else (3 if brk else 0)
    s = g('sar')
    ck['sar'] = s is not None and s < c[i]; sc += 8 * ck['sar']
    vm = g('vma')
    ck['vol'] = bool(vm and I['v'][i] > 1.5 * vm and c[i] > o[i]); sc += 8 * ck['vol']
    score = round(sc / 99 * 100)
    # setup
    setup = None
    ma20p, ma50p = g('ma20', i - 5), g('ma50', i - 5)
    ma200p, ma50p10 = g('ma200', i - 10), g('ma50', i - 10)
    if squeeze and brk and ck['vol']:
        setup = 'Breakout Squeeze'
    elif ma50 and ma50p and ma20p and ma20 > ma50 and ma20p <= ma50p:
        setup = 'Golden Cross 20/50'
    elif ma200 and ma200p and ma50p10 and ma50 > ma200 and ma50p10 <= ma200p:
        setup = 'Golden Cross 50/200'
    elif ma200 and ma50 and c[i] > ma200 and ma50 > ma200 and 40 <= r <= 55 and abs(c[i] / ma50 - 1) < 0.04:
        setup = 'Pullback Uptrend'
    elif r < 38 and r > r1 and J1 is not None and J1 < 10 and J > J1 and c[i] > I['h'][i - 1]:
        setup = 'Oversold Reversal'
    elif score >= 75:
        setup = 'Momentum'
    return score, ck, setup


# ---------------------------------------------------------------- probability model
def vol_pct(I, i):
    a = I['atr'][i]
    return a / I['c'][i] if a else None


def dd_ratio(I, i):
    hi = I['hi365'][i] or I['hiall'][i]
    return I['c'][i] / hi if hi else 1


def sbin(s): return 0 if s < 30 else 1 if s < 45 else 2 if s < 60 else 3 if s < 75 else 4
def dbin(r): return 0 if r < 0.35 else 1 if r < 0.7 else 2


def fwd_min(l, H):
    n = len(l)
    out = [None] * n
    rm = rmin(l, H)
    for i in range(n - H):
        out[i] = rm[i + H]
    return out


def fwd_max(h, H):
    """fm[i] = max(h[i+1..i+H]) bila jendela penuh, else None."""
    n = len(h)
    out = [None] * n
    rm = rmax(h, H)  # rm[j] = max(h[j-H+1..j])
    for i in range(n - H):
        out[i] = rm[i + H]
    return out


class Model:
    def keys(self, sb, vb, db, rg):
        return [('c', sb, vb, db, rg), ('p', sb, vb), ('s', sb), ('all',)]

    def build(self, samples):
        # samples: list of (key_parts, hits[4], resolved[4])
        self.n = defaultdict(lambda: [0] * len(TIERS))
        self.h = defaultdict(lambda: [0] * len(TIERS))
        for kp, hits, res in samples:
            for k in self.keys(*kp):
                for t in range(len(TIERS)):
                    if res[t]:
                        self.n[k][t] += 1
                        self.h[k][t] += hits[t]

    def prob(self, kp, kprior=40):
        ks = self.keys(*kp)[::-1]  # all -> s -> p -> c
        out = []
        for t in range(len(TIERS)):
            p = (self.h[ks[0]][t] + 0.5) / (self.n[ks[0]][t] + 1)
            for k in ks[1:]:
                p = (self.h[k][t] + kprior * p) / (self.n[k][t] + kprior)
            out.append(p)
        return out

    def ncell(self, kp):
        return self.n[self.keys(*kp)[0]]


def calib_map(rows, bins=10):
    """Peta kalibrasi (isotonik) dari prediksi model-latih → frekuensi nyata di periode uji."""
    rows = sorted(rows)
    q = max(1, len(rows) // bins)
    pts = []
    for k in range(0, len(rows), q):
        ch = rows[k:k + q]
        if len(ch) < q // 2 and pts:
            break
        pts.append([sum(p for p, _ in ch) / len(ch), sum(h for _, h in ch) / len(ch), len(ch)])
    # pool-adjacent-violators: y tidak boleh turun saat x naik
    out = []
    for x, y, w in pts:
        out.append([x, y, w])
        while len(out) > 1 and out[-2][1] > out[-1][1]:
            x2, y2, w2 = out.pop(); x1, y1, w1 = out.pop()
            out.append([(x1 * w1 + x2 * w2) / (w1 + w2), (y1 * w1 + y2 * w2) / (w1 + w2), w1 + w2])
    return [(x, y) for x, y, _ in out]


def apply_map(m, p):
    if not m:
        return p
    if p <= m[0][0]:
        return m[0][1]
    for (x0, y0), (x1, y1) in zip(m, m[1:]):
        if p <= x1:
            return y0 + (y1 - y0) * (p - x0) / (x1 - x0) if x1 > x0 else y1
    return m[-1][1]


def vbin_edges(vals):
    v = sorted(x for x in vals if x)
    if not v:
        return (0.03, 0.06)
    return (v[len(v) // 3], v[2 * len(v) // 3])


def vbin(x, e): return 1 if x is None else 0 if x < e[0] else 1 if x < e[1] else 2


# ---------------------------------------------------------------- backtest
def _trend(I, i, d, reg):
    m = I['ma200'][i]
    return (I['c'][i] > m) if m else reg.get(d, False)


VARIANTS = [  # nama, aturan masuk (keluar sama: close < puncak - 3 ATR atau skor < 35)
    ('Skor 70 + MA200', 'Skor naik menembus 70 dan harga di atas MA200.',
     lambda I, S, i, d, reg: S[i][0] >= 70 and S[i - 1][0] < 70 and _trend(I, i, d, reg)),
    ('Skor 70 + MA200 + pasar bullish', 'Seperti di atas, hanya saat BTC/IHSG di atas MA200.',
     lambda I, S, i, d, reg: S[i][0] >= 70 and S[i - 1][0] < 70 and _trend(I, i, d, reg) and reg.get(d, False)),
    ('Breakout Squeeze', 'BOLL menyempit lalu close tembus band atas dengan volume >1,5× (pasar bullish).',
     lambda I, S, i, d, reg: S[i][2] == 'Breakout Squeeze' and reg.get(d, False)),
    ('Pullback Uptrend', 'Tren naik (MA50 > MA200), RSI turun ke 40–55 dekat MA50 (pasar bullish).',
     lambda I, S, i, d, reg: S[i][2] == 'Pullback Uptrend' and reg.get(d, False)),
    ('Golden Cross', 'MA20 memotong MA50 ke atas atau MA50 memotong MA200 (pasar bullish).',
     lambda I, S, i, d, reg: (S[i][2] or '').startswith('Golden Cross') and reg.get(d, False)),
    ('Oversold Reversal', 'RSI < 38 berbalik naik, J KDJ keluar dari < 10, close di atas high kemarin.',
     lambda I, S, i, d, reg: S[i][2] == 'Oversold Reversal'),
]


def backtest(assets, regime, fee, start_date, entry, slots=10):
    """Keluar saat close < trailing stop (puncak close - 3 ATR) atau skor < 35. Alokasi 10% per posisi."""
    trades = []
    for a in assets:
        I, S = a['I'], a['S']
        pos = None
        for i in range(1, I['n']):
            s, sp = S[i], S[i - 1]
            if s is None:
                continue
            d = I['d'][i]
            if pos:
                pos['peak'] = max(pos['peak'], I['c'][i])
                stop = pos['peak'] - 3 * (I['atr'][i] or 0)
                if I['c'][i] < stop or s[0] < 35 or i == I['n'] - 1:
                    ret = I['c'][i] / pos['px'] * (1 - fee) - 1
                    mx = pos['peak'] / pos['px'] - 1
                    tr = {'sym': a['sym'], 'in': pos['d'], 'out': d, 'ret': ret, 'max': mx, 'setup': pos['setup'],
                          'days': i - pos['i'], 'open': i == I['n'] - 1 and not (I['c'][i] < stop or s[0] < 35),
                          'px': pos['px'], 'last': I['c'][i]}
                    if pos['d'] >= start_date:
                        trades.append(tr)
                    pos = None
                continue
            if sp is None:
                continue
            if entry(I, S, i, d, regime):
                pos = {'i': i, 'd': d, 'px': I['c'][i], 'peak': I['c'][i], 'setup': s[2] or 'Momentum'}
    # portfolio sim (alokasi tetap 10% ekuitas per posisi, maks `slots`)
    by_sym = {a['sym']: a for a in assets}
    tr_by_entry = defaultdict(list)
    for t in trades:
        tr_by_entry[t['in']].append(t)
    dates = sorted({d for a in assets for d in a['I']['d'] if d >= start_date})
    idx = {a['sym']: {d: i for i, d in enumerate(a['I']['d'])} for a in assets}
    cash, held, curve, peak, mdd, taken = 1.0, [], [], 1.0, 0.0, []
    for d in dates:
        # exits
        keep = []
        for hpos in held:
            if hpos['t']['out'] <= d and not hpos['t']['open']:
                cash += hpos['amt'] * (1 + hpos['t']['ret'])
            else:
                keep.append(hpos)
        held = keep
        # entries
        cand = sorted(tr_by_entry.get(d, []), key=lambda t: -by_sym[t['sym']]['S'][idx[t['sym']][d]][0])
        for t in cand:
            if len(held) >= slots:
                break
            eq = cash + sum(hp['amt'] * mark(by_sym, idx, hp, d) for hp in held)
            amt = min(cash, eq / slots)
            if amt <= 0:
                break
            cash -= amt
            held.append({'t': t, 'amt': amt})
            taken.append(t)
        eq = cash + sum(hp['amt'] * mark(by_sym, idx, hp, d) for hp in held)
        peak = max(peak, eq)
        mdd = min(mdd, eq / peak - 1)
        curve.append((d, eq))
    return trades, taken, curve, mdd


def mark(by_sym, idx, hp, d):
    a, t = by_sym[hp['t']['sym']], hp['t']
    i = idx[t['sym']].get(d)
    if i is None:  # tidak ada bar hari itu (libur) → harga terakhir sebelum d
        ds = a['I']['d']
        lo = 0
        for j in range(len(ds) - 1, -1, -1):
            if ds[j] <= d:
                lo = j
                break
        i = lo
    return a['I']['c'][i] / t['px']


def trade_stats(tr):
    if not tr:
        return {'n': 0}
    closed = [t for t in tr if not t['open']] or tr
    rets = [t['ret'] for t in closed]
    wins = [r for r in rets if r > 0]; loss = [r for r in rets if r <= 0]
    return {
        'n': len(closed), 'win': len(wins) / len(rets), 'avg': sum(rets) / len(rets),
        'med': sorted(rets)[len(rets) // 2], 'avgWin': sum(wins) / len(wins) if wins else 0,
        'avgLoss': sum(loss) / len(loss) if loss else 0,
        'pf': (sum(wins) / -sum(loss)) if loss and sum(loss) < 0 else None,
        'best': max(rets), 'worst': min(rets), 'days': sum(t['days'] for t in closed) / len(closed),
        'hit30': sum(t['max'] >= .3 for t in closed) / len(closed),
        'hit100': sum(t['max'] >= 1 for t in closed) / len(closed),
    }


# ---------------------------------------------------------------- news
FEEDS = [
    ('kripto', 'Cointelegraph', 'https://cointelegraph.com/rss'),
    ('kripto', 'Decrypt', 'https://decrypt.co/feed'),
    ('kripto', 'CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/'),
    ('kripto', 'Google News', 'https://news.google.com/rss/search?q=crypto+coin+surge+OR+rally+when:2d&hl=en-US&gl=US&ceid=US:en'),
    ('kripto', 'Google News ID', 'https://news.google.com/rss/search?q=kripto+when:3d&hl=id&gl=ID&ceid=ID:id'),
    ('saham', 'CNBC Indonesia', 'https://www.cnbcindonesia.com/market/rss'),
    ('saham', 'Kontan', 'https://www.kontan.co.id/rss'),
    ('saham', 'IDX Channel', 'https://www.idxchannel.com/rss'),
    ('saham', 'Google News ID', 'https://news.google.com/rss/search?q=saham+IHSG+when:3d&hl=id&gl=ID&ceid=ID:id'),
]


def fetch_feed(f):
    mk, src, url = f
    b = get(url, tries=2, raw=True)
    try:
        root = ET.fromstring(b)
        its = list(root.iter('item'))
    except ET.ParseError:  # RSS rusak (mis. Kontan): ambil per <item> yang masih valid
        its = []
        for m in re.finditer(rb'<item>.*?</item>', b, re.S):
            try:
                its.append(ET.fromstring(re.sub(rb'&(?!amp;|lt;|gt;|quot;|apos;|#)', b'&amp;', m.group(0))))
            except ET.ParseError:
                pass
    items = []
    for it in its:
        t = (it.findtext('title') or '').strip()
        link = (it.findtext('link') or '').strip()
        pd = it.findtext('pubDate') or ''
        try:
            ts = parsedate_to_datetime(pd).astimezone(dt.timezone.utc)
        except Exception:
            continue
        s2 = src
        so = it.find('source')
        if so is not None and so.text:
            s2 = so.text.strip()
            t = re.sub(r'\s+-\s+' + re.escape(s2) + r'$', '', t)
        items.append({'m': mk, 'src': s2, 't': html.unescape(t), 'u': link, 'ts': ts.isoformat()})
    return items


COMMON = {'THE', 'FOR', 'AND', 'NOT', 'ARE', 'ALL', 'ONE', 'TWO', 'NEW', 'NOW', 'OUT', 'BIG', 'TOP', 'SEC', 'ETF',
          'CEO', 'USD', 'GDP', 'CPI', 'FED', 'API', 'WIN', 'MEME', 'AI', 'BANK', 'SAFE', 'TOKEN', 'HOME', 'SHOW',
          'MOVE', 'PRIME', 'REAL', 'OPEN', 'GAME', 'RED', 'ME', 'HYPE', 'IDR', 'IHSG', 'IPO', 'RUPS', 'BEI', 'OJK',
          'LQ45', 'MSCI', 'FTSE', 'PT', 'TBK', 'BUKA', 'BELI', 'COIN', 'CUAN', 'RAJA', 'EMAS', 'MARK', 'AUTO',
          'WIFI', 'SUPA', 'HEAL', 'BIRD', 'ACES', 'DEWA'}
NAMEHINT = {'BUKA': 'Bukalapak', 'BELI': 'Blibli', 'COIN': 'Indokripto', 'CUAN': 'Petrindo', 'RAJA': 'Rukun Raharja',
            'EMAS': 'Merdeka Gold', 'MARK': 'Mark Dynamics', 'AUTO': 'Astra Otoparts', 'WIFI': 'Solusi Sinergi',
            'SUPA': 'Superbank', 'HEAL': 'Hermina', 'BIRD': 'Blue Bird', 'ACES': 'Aspirasi Hidup', 'DEWA': 'Darma Henwa',
            'HYPE': 'Hyperliquid', 'MOVE': 'Movement', 'PRIME': 'Echelon Prime'}


IDX_NAMES = {
    'BBCA': 'BCA|Bank Central Asia', 'BBRI': 'BRI|Bank Rakyat', 'BMRI': 'Bank Mandiri', 'BBNI': 'BNI', 'BRIS': 'BSI|Bank Syariah Indonesia',
    'BBTN': 'BTN', 'ARTO': 'Bank Jago', 'TLKM': 'Telkom', 'ASII': 'Astra International', 'GOTO': 'GoTo', 'ANTM': 'Antam',
    'UNVR': 'Unilever', 'ADRO': 'Adaro|AlamTri', 'AADI': 'Adaro Andalan', 'PTBA': 'Bukit Asam', 'MEDC': 'Medco', 'AMMN': 'Amman',
    'BREN': 'Barito Renewables', 'BRPT': 'Barito Pacific', 'TPIA': 'Chandra Asri', 'INCO': 'Vale Indonesia', 'MDKA': 'Merdeka Copper',
    'PGAS': 'PGN', 'ICBP': 'Indofood CBP', 'INDF': 'Indofood Sukses', 'KLBF': 'Kalbe', 'SIDO': 'Sido Muncul', 'ISAT': 'Indosat',
    'EXCL': 'XL Axiata|XLSmart', 'PANI': 'Pantai Indah Kapuk', 'DSSA': 'Dian Swastatama', 'MBMA': 'Merdeka Battery', 'NCKL': 'Harita Nickel',
    'AMRT': 'Alfamart', 'MIDI': 'Alfamidi', 'JSMR': 'Jasa Marga', 'SMGR': 'Semen Indonesia', 'INTP': 'Indocement', 'UNTR': 'United Tractors',
    'HRUM': 'Harum Energy', 'ITMG': 'Indo Tambangraya', 'TINS': 'Timah', 'GIAA': 'Garuda Indonesia', 'BUMI': 'Bumi Resources',
    'EMTK': 'Emtek', 'MAPI': 'Mitra Adiperkasa', 'CPIN': 'Charoen', 'JPFA': 'Japfa', 'GGRM': 'Gudang Garam', 'HMSP': 'Sampoerna',
    'PGEO': 'Pertamina Geothermal', 'CDIA': 'Chandra Daya', 'TOWR': 'Sarana Menara', 'MTEL': 'Mitratel', 'AKRA': 'AKR Corporindo',
    'INKP': 'Indah Kiat', 'TKIM': 'Tjiwi Kimia', 'CTRA': 'Ciputra', 'BSDE': 'Bumi Serpong', 'PWON': 'Pakuwon', 'SMRA': 'Summarecon',
    'MIKA': 'Mitra Keluarga', 'SILO': 'Siloam', 'AALI': 'Astra Agro', 'MYOR': 'Mayora', 'ERAA': 'Erajaya', 'SCMA': 'Surya Citra',
    'MNCN': 'MNC', 'INDY': 'Indika', 'ESSA': 'ESSA Industries', 'BBYB': 'Bank Neo', 'BNGA': 'CIMB Niaga', 'PNBN': 'Panin',
    'BTPS': 'BTPN Syariah', 'BJBR': 'Bank BJB', 'BJTM': 'Bank Jatim', 'ELSA': 'Elnusa', 'ENRG': 'Energi Mega', 'PTRO': 'Petrosea',
    'RATU': 'Raharja Energi', 'TOBA': 'TBS Energi', 'ADMR': 'Adaro Minerals|AlamTri Minerals', 'PSAB': 'J Resources', 'BRMS': 'Bumi Resources Minerals',
    'DOID': 'Delta Dunia', 'SMDR': 'Samudera', 'TMAS': 'Temas', 'ASSA': 'Adi Sarana', 'AUTO': 'Astra Otoparts', 'HEAL': 'Hermina',
    'DCII': 'DCI Indonesia', 'MLPT': 'Multipolar Tech', 'SRTG': 'Saratoga', 'ULTJ': 'Ultrajaya', 'CMRY': 'Cisarua|Cimory',
}


def match_news(news, assets, cg_names):
    hits = defaultdict(list)
    for nw in news:
        T = nw['t']
        for a in assets:
            s = a['sym']
            if a['m'] != nw['m'] and nw['m'] != 'semua':
                continue
            ok = False
            if s not in COMMON and len(s) >= 3 and re.search(r'(?<![A-Za-z0-9$])\$?' + re.escape(s) + r'(?![A-Za-z0-9])', T):
                ok = True
            nm = NAMEHINT.get(s) or (cg_names.get(s) if a['m'] == 'kripto' else None)
            if not ok and nm and len(nm) >= 4 and re.search(r'\b' + re.escape(nm) + r'\b', T, re.I):
                ok = True
            if not ok and a['m'] == 'saham' and s in COMMON and re.search(r'\(' + s + r'\)|saham ' + s + r'\b', T):
                ok = True
            if not ok and a['m'] == 'saham' and s in IDX_NAMES:
                for alt in IDX_NAMES[s].split('|'):
                    flags = 0 if alt.isupper() else re.I
                    if re.search(r'(?<![A-Za-z])' + re.escape(alt) + r'(?![A-Za-z])', T, flags):
                        ok = True
                        break
            if ok:
                hits[s].append(nw)
    return hits


# ---------------------------------------------------------------- dividen
def div_stats(sym, mkt, name, rows, divs, sector=None):
    if not divs or len(rows) < 60:
        return None
    td = TODAY.isoformat()
    px = rows[-1][4]
    y0 = TODAY.year
    since = (TODAY - dt.timedelta(days=365)).isoformat()
    ttm = [(d, a) for d, a in divs if d > since]
    first = rows[0][0]
    yrs = [y for y in (y0 - 3, y0 - 2, y0 - 1) if first <= f'{y}-01-20']
    cnt = {y: sum(1 for d, _ in divs if d[:4] == str(y)) for y in yrs}
    amt = {y: sum(a for d, a in divs if d[:4] == str(y)) for y in yrs}
    n_avg = sum(cnt.values()) / len(cnt) if cnt else len(ttm)
    n = round(n_avg) if len(cnt) >= 2 else len(ttm)
    freq = 'Bulanan' if n >= 10 else 'Kuartalan' if n >= 4 else f'{n}× setahun' if n >= 2 else '1× setahun'
    nxt = sorted(add_days(d, 365) for d, _ in divs if add_days(d, 365) >= td)
    i = len(rows) - 1
    I = indicators(rows)
    sg = signals(I, i)
    j = max(0, i - (252 if mkt == 'saham' else 252))
    grow = None
    if len(yrs) >= 2 and amt[yrs[-2]]:
        grow = amt[yrs[-1]] / amt[yrs[-2]] - 1
    return {'sym': sym, 'm': mkt, 'name': name, 'sector': sector, 'px': px, 'cur': 'IDR' if mkt == 'saham' else 'USD',
            'n': n, 'nTtm': len(ttm), 'nAvg': round(n_avg, 2), 'freq': freq, 'cnt': cnt,
            'yield': sum(a for _, a in ttm) / px if px else None, 'amtTtm': sum(a for _, a in ttm),
            'last': list(divs[-1]), 'next': nxt[:4], 'grow': grow, 'score': sg[0] if sg else None,
            'r365': px / rows[j][4] - 1, 'hist': [list(x) for x in ttm[-12:]]}


# ---------------------------------------------------------------- calendar helpers
def add_days(d, n):
    return (dt.date.fromisoformat(d) + dt.timedelta(days=n)).isoformat()


def project_cross(fast, slow, i, look=5, maxd=30):
    """Perkiraan hari sampai fast memotong slow ke atas (ekstrapolasi linear selisih)."""
    if i < look or fast[i] is None or slow[i] is None or fast[i - look] is None or slow[i - look] is None:
        return None
    sp, sp0 = fast[i] - slow[i], fast[i - look] - slow[i - look]
    if sp >= 0:
        return None
    slope = (sp - sp0) / look
    if slope <= 0:
        return None
    days = -sp / slope
    return math.ceil(days) if days <= maxd else None


# ---------------------------------------------------------------- main
def r4(x, n=4):
    return None if x is None else round(x, n)


def sig(x, n=6):
    return None if x is None else float(f'{x:.{n}g}')


def main():
    t0 = time.time()
    print('universe…')
    cu = crypto_universe()
    print(' kripto', len(cu))
    lim = int(os.environ.get('AJAIB_LIMIT', '0'))  # uji lokal: batasi jumlah aset
    keys = sorted(cu, key=lambda k: -cu[k]['qv'])[:lim] if lim else list(cu)
    cbars = pmap(crypto_bars, keys, workers=8)
    print(' kripto bars', len(cbars), f'{time.time() - t0:.0f}s')
    stk = (list(SECTOR_S)[:lim] if lim else list(SECTOR_S)) + ['^JKSE']
    sdata = pmap(stock_bars, stk, workers=3)
    usdata = pmap(stock_bars, ['US:' + x for x in (US_DIV[:lim] if lim else US_DIV)], workers=3)
    usdidr = None
    try:
        usdidr = float(get('https://indodax.com/api/ticker/usdtidr')['ticker']['last'])
    except Exception:
        try:
            usdidr = stock_bars('US:IDR=X')['rows'][-1][4]
        except Exception as e:
            print('kurs', e, file=sys.stderr)
    print(' saham', len(sdata), f'{time.time() - t0:.0f}s')
    cg_names, trending = {}, []
    try:
        for pg in (1, 2):
            for m in get(f'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&per_page=250&page={pg}'):
                s = m['symbol'].upper()
                cg_names.setdefault(s, m['name'])
                if s in cu:
                    cu[s].update({'mcap': m.get('market_cap'), 'name': m['name'], 'rank': m.get('market_cap_rank')})
            time.sleep(2)
        trending = [c['item']['symbol'].upper() for c in get('https://api.coingecko.com/api/v3/search/trending')['coins']]
    except Exception as e:
        print('coingecko', e, file=sys.stderr)

    assets = []
    for s, rows in cbars.items():
        if len(rows) < 60:
            continue
        assets.append({'sym': s, 'm': 'kripto', 'name': cu[s].get('name', s), 'sector': SECTOR_C.get(s, 'Lainnya'),
                       'rows': rows, 'qv': cu[s]['qv'], 'mcap': cu[s].get('mcap'), 'rank': cu[s].get('rank')})
    jkse = None
    for s, d in sdata.items():
        if s == '^JKSE':
            jkse = d
            continue
        if len(d['rows']) < 120:
            continue
        assets.append({'sym': s, 'm': 'saham', 'name': d['name'], 'sector': SECTOR_S[s], 'rows': d['rows'],
                       'divs': d['divs']})
    dividends = []
    for s, d in sdata.items():
        if s != '^JKSE' and s in SECTOR_S:
            x = div_stats(s, 'saham', d['name'], d['rows'], d['divs'], SECTOR_S[s])
            if x:
                dividends.append(x)
    for s, d in usdata.items():
        x = div_stats(s[3:], 'us', d['name'], d['rows'], d['divs'], 'Saham AS')
        if x:
            dividends.append(x)
    dividends.sort(key=lambda x: (-x['n'], -(x['yield'] or 0)))
    print(' dividen', len(dividends), sum(x['n'] >= 2 for x in dividends), '≥2×', sum(x['n'] >= 4 for x in dividends), '≥4×')
    for a in assets:
        a['I'] = indicators(a['rows'])
        a['S'] = [signals(a['I'], i) for i in range(a['I']['n'])]
    print(' indikator', len(assets), f'{time.time() - t0:.0f}s')

    # rezim pasar per tanggal
    regime = {'kripto': {}, 'saham': {}}
    btc = next((a for a in assets if a['sym'] == 'BTC'), None)
    if btc:
        for i, d in enumerate(btc['I']['d']):
            m = btc['I']['ma200'][i]
            regime['kripto'][d] = bool(m and btc['I']['c'][i] > m)
    if jkse:
        J = indicators(jkse['rows'])
        for i, d in enumerate(J['d']):
            m = J['ma200'][i]
            regime['saham'][d] = bool(m and J['c'][i] > m)

    # ------------- model peluang per kelas
    models, edges, calib, cmaps = {}, {}, {}, {}
    for mk in ('kripto', 'saham'):
        A = [a for a in assets if a['m'] == mk]
        edges[mk] = vbin_edges([vol_pct(a['I'], i) for a in A for i in range(200, a['I']['n'], 5)])
        samples, dates = [], []
        for a in A:
            I = a['I']
            fms = {H: fwd_max(I['h'], H) for H in {t[2] for t in TIERS}}
            fmn = fwd_min(I['l'], 60)
            for i in range(200, I['n']):
                s = a['S'][i]
                if s is None:
                    continue
                kp = (sbin(s[0]), vbin(vol_pct(I, i), edges[mk]), dbin(dd_ratio(I, i)), int(regime[mk].get(I['d'][i], False)))
                res, hits = [], []
                for (_, thr, H) in TIERS:
                    fm = fmn[i] if thr < 0 else fms[H][i]
                    res.append(fm is not None)
                    ch = fm / I['c'][i] - 1 if fm is not None else 0
                    hits.append(1 if fm is not None and (ch <= thr if thr < 0 else ch >= thr) else 0)
                if any(res):
                    samples.append((kp, hits, res))
                    dates.append(I['d'][i])
        M = Model(); M.build(samples); models[mk] = M
        # uji out-of-sample sederhana: latih 70% tanggal awal, uji 30% akhir (tier 30% & 100%)
        ds = sorted(set(dates)); cut = ds[int(len(ds) * .7)] if ds else ''
        tr = [x for x, d in zip(samples, dates) if d < cut]; te = [x for x, d in zip(samples, dates) if d >= cut]
        Mt = Model(); Mt.build(tr)
        cal = {}
        cmaps[mk] = {}
        for t, (key, thr, H) in enumerate(TIERS):
            rows = [(Mt.prob(kp)[t], h[t]) for kp, h, r in te if r[t]]
            if len(rows) < 200:
                continue
            cmaps[mk][t] = calib_map(rows)
            rows.sort(key=lambda x: -x[0])
            q = len(rows) // 10
            base = sum(h for _, h in rows) / len(rows)
            top = sum(h for _, h in rows[:q]) / q
            bot = sum(h for _, h in rows[-q:]) / q
            pred = sum(p for p, _ in rows[:q]) / q
            cal[key] = {'base': base, 'top10': top, 'bot10': bot, 'predTop10': pred, 'n': len(rows), 'from': cut,
                        'lift': top / base if base else None}
        calib[mk] = cal
        print(' model', mk, len(samples), 'sampel', f'{time.time() - t0:.0f}s')

    # ------------- per-aset snapshot
    out_assets = []
    for a in assets:
        I, n = a['I'], a['I']['n']
        i = n - 1
        s = a['S'][i]
        if s is None:
            continue
        mk = a['m']
        reg = regime[mk].get(I['d'][i], regime[mk].get(max(regime[mk]) if regime[mk] else '', False))
        kp = (sbin(s[0]), vbin(vol_pct(I, i), edges[mk]), dbin(dd_ratio(I, i)), int(reg))
        Praw = models[mk].prob(kp)
        P = [apply_map(cmaps[mk].get(t), Praw[t]) for t in range(len(TIERS))]
        c = I['c']
        ret = lambda k: (c[i] / c[i - k] - 1) if i >= k else None
        vma = I['vma'][i] or 0
        liq = (sum(I['v'][max(0, i - 19):i + 1]) / min(20, i + 1))
        prev = a['S'][i - 1][0] if a['S'][i - 1] else None
        a['snap'] = {
            'sym': a['sym'], 'm': mk, 'name': a['name'], 'sector': a['sector'], 'd': I['d'][i],
            'px': c[i], 'r1': ret(1), 'r7': ret(5 if mk == 'saham' else 7), 'r30': ret(21 if mk == 'saham' else 30),
            'r90': ret(63 if mk == 'saham' else 90), 'score': s[0], 'prev': prev, 'ck': s[1], 'setup': s[2],
            'rsi': r4(I['rsi'][i], 1), 'volx': r4(I['v'][i] / vma, 2) if vma else None, 'liq': liq,
            'dd': r4(dd_ratio(I, i), 3), 'atrp': r4(vol_pct(I, i), 4),
            'ma': {k: sig(I[k][i]) for k in ('ma5', 'ma10', 'ma20', 'ma50', 'ma200') if I[k][i] is not None},
            'boll': [sig(I['blo'][i]), sig(I['ma20'][i]), sig(I['bup'][i])],
            'macd': [sig(I['macd'][i]), sig(I['sig'][i]), sig(I['hist'][i])],
            'kdj': [r4(I['K'][i], 1), r4(I['D'][i], 1), r4(I['J'][i], 1)], 'sar': sig(I['sar'][i]),
            'P': {TIERS[t][0]: round(P[t], 4) for t in range(len(TIERS))},
            'Praw': {TIERS[t][0]: round(Praw[t], 4) for t in range(len(TIERS))},
            'nCell': models[mk].ncell(kp)[0],
            'spark': [sig(x) for x in c[-120:]], 'sparkD': I['d'][-120] if n >= 120 else I['d'][0],
            'qv': a.get('qv'), 'mcap': a.get('mcap'), 'rank': a.get('rank'), 'bars': n,
        }
        if a['sym'] in trending:
            a['snap']['trending'] = True
        out_assets.append(a['snap'])

    # ------------- ranking pasar / sektor
    markets = []
    groups = defaultdict(list)
    for x in out_assets:
        groups[(x['m'], x['sector'])].append(x)
        groups[(x['m'], '★ Semua ' + ('Kripto' if x['m'] == 'kripto' else 'Saham IDX'))].append(x)
    for (mk, sec), L in groups.items():
        if len(L) < 3:
            continue
        avg = sum(x['score'] for x in L) / len(L)
        br = sum(x['score'] >= 60 for x in L) / len(L)
        r30 = sorted(x['r30'] or 0 for x in L)[len(L) // 2]
        p30 = sum(x['P']['p30'] for x in L) / len(L)
        p100 = sum(x['P']['p100'] for x in L) / len(L)
        top = sorted(L, key=lambda x: -x['P']['p100'] - x['score'] / 400)[:4]
        markets.append({'m': mk, 'sector': sec, 'n': len(L), 'score': avg, 'breadth': br, 'r30': r30,
                        'p30': p30, 'p100': p100, 'top': [x['sym'] for x in top]})
    for g in (('kripto',), ('saham',)):
        L = [x for x in markets if x['m'] == g[0]]
        if not L:
            continue
        mx = {k: max(x[k] for x in L) or 1 for k in ('score', 'breadth', 'p30', 'p100')}
        for x in L:
            x['pot'] = round(100 * (.3 * x['score'] / mx['score'] + .25 * x['breadth'] / mx['breadth'] +
                                    .25 * x['p30'] / mx['p30'] + .2 * x['p100'] / mx['p100']), 1)
    markets.sort(key=lambda x: -x['pot'])
    mstate = {}
    if btc:
        I = btc['I']; i = I['n'] - 1
        mstate['kripto'] = {'name': 'Bitcoin', 'px': I['c'][i], 'r30': I['c'][i] / I['c'][i - 30] - 1,
                            'above200': regime['kripto'].get(I['d'][i]), 'score': btc['S'][i][0]}
    if jkse:
        J = indicators(jkse['rows']); i = J['n'] - 1
        sj = signals(J, i)
        mstate['saham'] = {'name': 'IHSG', 'px': J['c'][i], 'r30': J['c'][i] / J['c'][i - 21] - 1,
                           'above200': regime['saham'].get(J['d'][i]), 'score': sj[0] if sj else None,
                           'spark': [round(x, 2) for x in J['c'][-120:]]}
    if btc:
        mstate['kripto']['spark'] = [round(x, 2) for x in btc['I']['c'][-120:]]

    # ------------- backtest strategi
    perf = {}
    for mk, fee in (('kripto', 0.003), ('saham', 0.004)):
        A = [a for a in assets if a['m'] == mk]
        if not A:
            continue
        last = max(a['I']['d'][-1] for a in A)
        start = add_days(last, -730)
        mid = add_days(start, 365)
        runs = []
        for vn, vdesc, fn in VARIANTS:
            trades, taken, curve, mdd = backtest(A, regime[mk], fee, start, fn)
            pre = [e for d, e in curve if d <= mid]
            e_mid = pre[-1] if pre else 1.0
            e_end = curve[-1][1] if curve else 1.0
            tr_a = [t for t in taken if t['in'] < mid]; tr_b = [t for t in taken if t['in'] >= mid]
            runs.append({'name': vn, 'desc': vdesc, 'trades': trades, 'taken': taken, 'curve': curve, 'mdd': mdd,
                         'train': e_mid - 1, 'test': e_end / e_mid - 1, 'nA': len(tr_a), 'nB': len(tr_b),
                         'pfA': trade_stats(tr_a).get('pf'), 'pfB': trade_stats(tr_b).get('pf'), 'total': e_end - 1})
        ok = [r for r in runs if r['nA'] >= 8] or runs
        best = max(ok, key=lambda r: r['train'])
        trades, taken, curve, mdd = best['trades'], best['taken'], best['curve'], best['mdd']
        variants = [{k: r[k] for k in ('name', 'desc', 'train', 'test', 'total', 'mdd', 'nA', 'nB', 'pfA', 'pfB')} for r in runs]
        bench = btc if mk == 'kripto' else None
        bI = bench['I'] if bench else (indicators(jkse['rows']) if jkse else None)
        bc = {}
        if bI:
            base = None
            for d, c in zip(bI['d'], bI['c']):
                if d >= start:
                    base = base or c
                    bc[d] = c / base
        step = max(1, len(curve) // 160)
        cv = [(d, round(e, 4), r4(bc.get(d), 4)) for k, (d, e) in enumerate(curve) if k % step == 0 or k == len(curve) - 1]
        yrs = max(len(curve) / (365 if mk == 'kripto' else 245), 0.1)
        tot = curve[-1][1] - 1 if curve else 0
        by_setup = defaultdict(list)
        for t in trades:
            by_setup[t['setup']].append(t)
        openpos = sorted([t for t in trades if t['open']], key=lambda t: t['in'], reverse=True)
        recent = sorted([t for t in trades if not t['open']], key=lambda t: t['out'], reverse=True)[:25]
        bm_tot = (list(bc.values())[-1] - 1) if bc else None
        perf[mk] = {
            'start': start, 'end': last, 'total': tot, 'cagr': (1 + tot) ** (1 / yrs) - 1 if tot > -1 else -1,
            'mdd': mdd, 'bench': bm_tot, 'benchName': 'Bitcoin' if mk == 'kripto' else 'IHSG', 'curve': cv,
            'all': trade_stats(trades), 'portfolio': trade_stats(taken),
            'setups': {k: trade_stats(v) for k, v in by_setup.items()},
            'open': [{k: (sig(v) if isinstance(v, float) else v) for k, v in t.items()} for t in openpos[:40]],
            'recent': [{k: (sig(v) if isinstance(v, float) else v) for k, v in t.items()} for t in recent],
            'fee': fee, 'chosen': best['name'], 'chosenDesc': best['desc'], 'mid': mid, 'variants': variants,
            'regimeNow': bool(regime[mk].get(last, False)),
        }
        print(' backtest', mk, len(trades), 'trade', f'{time.time() - t0:.0f}s')

    # ------------- berita & hype
    news = []
    for items in pmap(fetch_feed, FEEDS, workers=6).values():
        news += items
    cutoff = (NOW - dt.timedelta(hours=96)).isoformat()
    news = [x for x in news if x['ts'] >= cutoff]
    seen, uniq = set(), []
    for x in sorted(news, key=lambda x: x['ts'], reverse=True):
        k = re.sub(r'\W+', '', x['t'].lower())[:70]
        if k in seen:
            continue
        seen.add(k); uniq.append(x)
    news = uniq
    nh = match_news(news, out_assets, cg_names)
    hype = []
    for x in out_assets:
        L = nh.get(x['sym'], [])
        h = 2.5 * min(len(L), 12) + (12 if x.get('trending') else 0) + 60 * max(0, x['r7'] or 0) + \
            6 * max(0, min((x['volx'] or 1) - 1, 5)) + (8 if x['score'] >= 60 else 0) - (10 if (x['r7'] or 0) < -0.1 else 0)
        if L or x.get('trending') or (x['r7'] or 0) > .25:
            x['hype'] = round(h, 1)
            x['newsN'] = len(L)
            hype.append({'sym': x['sym'], 'm': x['m'], 'hype': round(h, 1),
                         'news': [{k: n[k] for k in ('t', 'u', 'src', 'ts')} for n in L[:5]]})
    hype.sort(key=lambda x: -x['hype'])
    for nw in news:
        nw['syms'] = [s for s, L in nh.items() if nw in L][:6]

    # ------------- hindari
    avoid = []
    ev_manual = json.load(open(os.path.join(ROOT, 'data', 'events.json')))['events']
    unlock = defaultdict(list)
    for e in ev_manual:
        if e['bias'] == 'bear':
            for s in e['assets']:
                if TODAY.isoformat() <= e['date'] <= (TODAY + dt.timedelta(days=21)).isoformat():
                    unlock[s].append(e)
    byas = {a['sym']: a for a in assets}
    for x in out_assets:
        I = byas[x['sym']]['I']; i = I['n'] - 1
        why, w = [], 0
        if x['score'] <= 30:
            why.append('Skor indikator rendah (tren turun)'); w += 2
        if x['ma'].get('ma200') and x['ma'].get('ma50') and x['px'] < x['ma']['ma200'] and x['ma']['ma50'] < x['ma']['ma200']:
            why.append('Di bawah MA200 + MA50 < MA200 (death cross)'); w += 2
        if (x['rsi'] or 0) >= 82 or (x['r30'] or 0) > 1.0:
            why.append(f"Overbought/FOMO (RSI {x['rsi']}, 30h {x['r30'] * 100:+.0f}%)"); w += 2
        lim = 300_000 if x['m'] == 'kripto' else 2_000_000_000
        if (x['qv'] if x['m'] == 'kripto' else x['liq']) < lim:
            why.append('Likuiditas tipis'); w += 1
        if (x['dd'] or 1) < 0.15 and x['px'] < (x['ma'].get('ma20') or 0):
            why.append(f"Anjlok {(1 - x['dd']) * 100:.0f}% dari puncak 1 th & belum berbalik"); w += 2
        pd_flag = False
        for j in range(max(1, i - 9), i + 1):
            rng = I['h'][j] - I['l'][j]
            if I['l'][j] > 0 and rng / I['l'][j] > 0.4 and (I['h'][j] - max(I['o'][j], I['c'][j])) > 0.5 * rng:
                pd_flag = True
        if pd_flag:
            why.append('Pola pump & dump (ekor atas panjang >40%)'); w += 2
        for e in unlock.get(x['sym'], []):
            why.append(f"{e['title']} ({e['date']})"); w += 3
        special = any(k in ' '.join(why) for k in ('FOMO', 'Likuiditas', 'Anjlok', 'pump', 'unlock', 'Token', 'Cliff'))
        if w >= 5 or (special and w >= 3):
            avoid.append({'sym': x['sym'], 'm': x['m'], 'w': w, 'why': why})
    avoid.sort(key=lambda x: (-x['w'], x['sym']))

    # ------------- kalender
    cal = []
    for e in ev_manual:
        if e['date'] >= (TODAY - dt.timedelta(days=31)).isoformat():
            cal.append(dict(e, kind='event'))
            if e.get('pre'):
                cal.append({'date': add_days(e['date'], -e['pre']), 'market': e['market'], 'assets': e['assets'],
                            'title': 'Pasang posisi lebih awal: ' + e['title'], 'bias': 'bull', 'kind': 'pre',
                            'note': f"{e['pre']} hari sebelum event ({e['date']}).", 'src': e.get('src', '')})
    td = TODAY.isoformat()
    for a in assets:
        I, i, x = a['I'], a['I']['n'] - 1, a.get('snap')
        if not x:
            continue
        for fast, slow, lbl, mx in (('ma20', 'ma50', 'Golden cross MA20/MA50', 21), ('ma50', 'ma200', 'Golden cross MA50/MA200', 45)):
            dd = project_cross(I[fast], I[slow], i, look=5, maxd=mx)
            if dd:
                cal.append({'date': add_days(td, dd if a['m'] == 'kripto' else round(dd * 7 / 5)), 'market': a['m'],
                            'assets': [a['sym']], 'title': f"{lbl} diperkirakan — {a['sym']}", 'bias': 'bull',
                            'kind': 'proj', 'note': f"Ekstrapolasi selisih MA 5 hari terakhir (±{dd} bar). Skor saat ini {x['score']}.",
                            'p': x['P']['p30']})
        if x['ck'].get('squeeze') and not x['ck'].get('boll_break') and x['score'] >= 45:
            cal.append({'date': td, 'market': a['m'], 'assets': [a['sym']], 'title': f"BOLL squeeze aktif — {a['sym']}",
                        'bias': 'bull', 'kind': 'proj', 'p': x['P']['p30'],
                        'note': 'Bandwidth Bollinger di titik tersempit 120 hari; breakout biasanya terjadi 1–10 hari ke depan. Pasang alert di band atas.'})
        # musiman: bulan depan secara historis kuat
        mon = defaultdict(list)
        ds, cs = I['d'], I['c']
        mclose = {}
        for d, c in zip(ds, cs):
            mclose[d[:7]] = c
        ks = sorted(mclose)
        for k0, k1 in zip(ks, ks[1:]):
            mon[int(k1[5:])].append(mclose[k1] / mclose[k0] - 1)
        nm = (TODAY.replace(day=1) + dt.timedelta(days=32)).replace(day=1)
        for mdate in (TODAY.replace(day=1), nm):
            L = mon.get(mdate.month, [])
            if len(L) >= 3:
                up = sum(r > 0 for r in L) / len(L)
                avg = sum(L) / len(L)
                if up >= 0.75 and avg >= (0.10 if a['m'] == 'kripto' else 0.04) and x['score'] >= 50:
                    dstr = max(mdate.isoformat(), td)
                    cal.append({'date': dstr, 'market': a['m'], 'assets': [a['sym']], 'kind': 'season', 'bias': 'bull',
                                'title': f"Bulan kuat {a['sym']} (naik {up * 100:.0f}% tahun, rata² {avg * 100:+.0f}%)",
                                'note': f"Pola musiman {len(L)} tahun untuk bulan {mdate.month}. Skor saat ini {x['score']}."})
    for x in dividends:
        if not x['last'] or not x['px']:
            continue
        per = (x['amtTtm'] / max(1, x['nTtm'])) / x['px'] if x['nTtm'] else x['last'][1] / x['px']
        cur = 'Rp' if x['cur'] == 'IDR' else '$'
        for k, nd in enumerate(x['next']):
            if nd > add_days(td, 200):
                break
            tag = '' if x['m'] == 'saham' else ' (Saham AS)'
            cal.append({'date': nd, 'market': 'saham', 'assets': [x['sym']], 'kind': 'div', 'bias': 'bull',
                        'title': f"Perkiraan ex-dividen {x['sym']}{tag} ±{per * 100:.1f}% · {x['freq']}",
                        'note': f"Dari pola tahun lalu (ex-date terakhir {x['last'][0]}, {cur}{x['last'][1]:,.2f}). Beli paling lambat cum date (1 hari bursa sebelum ex-date); tanggal resmi diumumkan emiten."})
            if k == 0 and x['m'] == 'saham' and per >= 0.015:
                cal.append({'date': add_days(nd, -21), 'market': 'saham', 'assets': [x['sym']], 'kind': 'pre', 'bias': 'bull',
                            'title': f"Pra-posisi dividen {x['sym']} (±{per * 100:.1f}%)",
                            'note': f"±3 minggu sebelum perkiraan ex-date {nd}; saham dividen sering naik menjelang cum date."})
    for t in perf.get('kripto', {}).get('open', []) + perf.get('saham', {}).get('open', []):
        if t['in'] >= add_days(td, -10):
            mk = 'kripto' if any(t['sym'] == a['sym'] and a['m'] == 'kripto' for a in assets) else 'saham'
            cal.append({'date': t['in'], 'market': mk, 'assets': [t['sym']], 'kind': 'signal', 'bias': 'bull',
                        'title': f"Sinyal BELI strategi — {t['sym']} ({t['setup']})",
                        'note': f"Entry {t['px']:.6g}, sekarang {t['last']:.6g} ({t['ret'] * 100:+.1f}%)."})
    cal.sort(key=lambda e: (e['date'], e.get('kind') != 'event'))

    out = {
        'built': NOW.isoformat(), 'usdidr': usdidr, 'dividends': dividends, 'tiers': [{'key': k, 'thr': t, 'H': h} for k, t, h in TIERS],
        'universe': {'kripto': sum(a['m'] == 'kripto' for a in out_assets), 'saham': sum(a['m'] == 'saham' for a in out_assets)},
        'market': mstate, 'markets': markets, 'assets': out_assets, 'perf': perf, 'calib': calib,
        'avoid': avoid, 'hype': hype[:40], 'news': news[:160], 'calendar': cal,
        'secs': round(time.time() - t0),
    }

    def clean(o):
        if isinstance(o, float):
            return None if (math.isnan(o) or math.isinf(o)) else float(f'{o:.7g}')
        if isinstance(o, dict):
            return {k: clean(v) for k, v in o.items()}
        if isinstance(o, (list, tuple)):
            return [clean(v) for v in o]
        return o
    with open(OUT, 'w') as f:
        json.dump(clean(out), f, separators=(',', ':'), ensure_ascii=False)
    print('OK', OUT, os.path.getsize(OUT) // 1024, 'KB', f'{time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
