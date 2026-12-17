# SRK Screener

**NSE stock screener for Android, Windows 11 and the web** — by Dr. M. Rajkumar · ShazVerse Technologies.
Scan ideas adapted from [PKScreener](https://github.com/pkjmesra/PKScreener) (MIT), rebuilt as one JavaScript engine that runs on your phone, your laptop and GitHub Actions.

> For study only. Scanner hits are mechanical signals, not buy or sell advice.

## Downloads

| Platform | Where |
|---|---|
| Android (OnePlus etc.) | Releases → **apk-latest** → `SRK-Screener.apk` |
| Windows 11 | Releases → **windows-latest** → `SRK-Screener-Setup.exe` (or the Portable .exe) |
| Web dashboard | `https://<your-username>.github.io/SRK-Screener/` |

The Android and Windows apps scan **live on the device** — no laptop or server needed for the phone.
The web dashboard shows the **scheduled Nifty 500 scan** (weekdays ~12:37 PM and ~4:12 PM IST).

## Features

- **39 scanners** in 4 groups — Breakouts (breakout with volume, probable breakout, consolidation, 52-week / 10-day high, gap up, lowest volume, Bollinger squeeze), Momentum (volume & momentum gainers, RSI range / oversold / overbought, MACD crosses, CCI), Trend (Supertrend, ATR trailing stop, Aroon, Ichimoku, golden / death cross, EMA stack, 200-DMA bounce, 20-EMA pullback / reclaim), Patterns (Minervini VCP and trend template, NR4/NR7, inside bar, engulfing, hammer, 52-week / 10-day low breakdowns)
- **Combine scanners** ("Match all" / "Match any") plus 8 ready-made combos
- **Stock lists**: Nifty 50, Next 50, 100, 200, 500, Midcap 150, Smallcap 250 (downloaded from NSE), built-in F&O 110, your watchlist, custom symbols
- **Results** with LTP, % change, volume vs 20-day average, RSI, trend, moving averages, Supertrend, breakout & support levels; candlestick chart with 50/200 DMA
- **Backtest** any scanner or combo: win rate, average / median return after 1, 5, 10, 22 days and "₹10k grows to"
- **Market tab**: Nifty, Bank Nifty, Sensex, VIX, IT, Midcap with a rule-based market mood and breadth
- **Telegram**: send results from the app, and an automatic summary after each scheduled scan
- Export CSV (Windows / web) or copy (Android), adjustable scanner settings

## One-time setup in this repository

1. **Settings → Pages → Source: GitHub Actions** (turns on the web dashboard).
2. **Actions** tab → run **Scheduled scan & web dashboard**, **Build Android APK** and **Build Windows app** once (they also run automatically on every push).
3. Optional Telegram alerts: **Settings → Secrets and variables → Actions** → add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`.

## Layout

```
www/                 the app (HTML/CSS/JS) — same files in every platform
  engine/            indicators.js · scanners.js · data.js · fallback.js
  data/scan.json     latest scheduled scan (written by GitHub Actions)
electron/            Windows 11 wrapper (Electron)
scripts/scan.cjs     scheduled Nifty 500 scan + Telegram summary
capacitor.config.json  Android wrapper (Capacitor, native HTTP)
```

Data: Yahoo Finance daily candles (may be ~15 minutes delayed during market hours) and NSE index constituent lists.
