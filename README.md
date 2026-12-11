# Radar Spot · AMATU

Dashboard rekomendasi trading spot kripto & saham IDX berbasis indikator chart aplikasi Ajaib
(MA, EMA, BOLL, MACD, RSI, KDJ, Parabolic SAR, Volume). Live: https://amatu-id.github.io/ajaib/

- `scripts/build.py` — dijalankan GitHub Actions tiap ±4 jam, menulis `data/data.json`
  (indikator, skor, peluang historis naik >30/100/300/1000%, backtest strategi, daftar hindari, hype & berita, kalender).
- `data/events.json` — event manual kalender (edit lalu push; Action jalan otomatis).
- Uji lokal cepat: `AJAIB_LIMIT=12 python3 scripts/build.py`.

Bukan nasihat keuangan; tidak berafiliasi dengan Ajaib.
