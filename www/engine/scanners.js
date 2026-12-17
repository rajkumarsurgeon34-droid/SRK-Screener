// SRK Screener — scanners, stock metrics and backtest
// Modelled on the scan menu of PKScreener (github.com/pkjmesra/PKScreener, MIT)
// Dr. M. Rajkumar · ShazVerse Technologies
(function (G) {
  const SRK = (G.SRK = G.SRK || {});
  const ok = (...v) => v.every((x) => x != null && !Number.isNaN(x));
  const crossUp = (a, b, i) => ok(a[i], b[i], a[i - 1], b[i - 1]) && a[i - 1] <= b[i - 1] && a[i] > b[i];
  const crossDn = (a, b, i) => ok(a[i], b[i], a[i - 1], b[i - 1]) && a[i - 1] >= b[i - 1] && a[i] < b[i];
  const within = (fn, i, days) => { for (let j = 0; j < days; j++) if (i - j > 0 && fn(i - j)) return true; return false; };
  const volX = (x, i) => (ok(x.vsma20[i - 1]) && x.vsma20[i - 1] > 0 ? x.v[i] / x.vsma20[i - 1] : null);

  SRK.DEFAULT_PARAMS = {
    breakoutVol: 1.5,   // volume multiple needed to confirm a breakout
    gainerVol: 2.5,     // volume multiple for "volume gainers"
    consolidation: 10,  // max % range over 22 days for "consolidating"
    rsiMin: 55, rsiMax: 70,
    cciMin: -100, cciMax: 100,
    minPrice: 20,       // ignore penny stocks below this price
    minVolume: 50000,   // ignore illiquid stocks (20-day average volume)
  };

  // Minervini trend template
  const template = (x, i) => {
    const c = x.c[i];
    return ok(x.sma50[i], x.sma150[i], x.sma200[i], x.sma200[i - 22], x.hh252[i], x.ll252[i]) &&
      c > x.sma150[i] && c > x.sma200[i] && x.sma150[i] > x.sma200[i] && x.sma200[i] > x.sma200[i - 22] &&
      x.sma50[i] > x.sma150[i] && c > x.sma50[i] && c >= 1.3 * x.ll252[i] && c >= 0.75 * x.hh252[i];
  };
  const segRange = (x, a, b) => {
    let hi = -Infinity, lo = Infinity;
    for (let j = a; j <= b; j++) { hi = Math.max(hi, x.h[j]); lo = Math.min(lo, x.l[j]); }
    return (hi - lo) / hi;
  };

  const S = [
    // ---------- Breakouts
    { id: "breakout", cat: "Breakouts", name: "Breakout with volume", desc: "Close above the 20-day high on above-average volume",
      fn: (x, i, p) => ok(x.hh20[i - 1]) && x.c[i] > x.hh20[i - 1] && volX(x, i) >= p.breakoutVol },
    { id: "probable", cat: "Breakouts", name: "Probable breakout", desc: "Tight 22-day range, closing within 3% of the range high",
      fn: (x, i, p) => ok(x.hh22[i], x.ll22[i]) && (x.hh22[i] - x.ll22[i]) / x.ll22[i] * 100 <= p.consolidation && x.c[i] >= x.hh22[i] * 0.97 },
    { id: "consolidating", cat: "Breakouts", name: "Consolidating", desc: "22-day range within the consolidation %",
      fn: (x, i, p) => ok(x.hh22[i], x.ll22[i]) && (x.hh22[i] - x.ll22[i]) / x.ll22[i] * 100 <= p.consolidation },
    { id: "hi52break", cat: "Breakouts", name: "52-week high breakout", desc: "Close above the previous 52-week high",
      fn: (x, i) => ok(x.hh252[i - 1]) && x.c[i] > x.hh252[i - 1] },
    { id: "near52", cat: "Breakouts", name: "Near 52-week high", desc: "Within 5% of the 52-week high",
      fn: (x, i) => ok(x.hh252[i]) && x.c[i] >= x.hh252[i] * 0.95 },
    { id: "hi10break", cat: "Breakouts", name: "10-day high breakout", desc: "Close above the previous 10-day high",
      fn: (x, i) => ok(x.hh10[i - 1]) && x.c[i] > x.hh10[i - 1] },
    { id: "gapup", cat: "Breakouts", name: "Gap up", desc: "Opened at least 1% above yesterday's high and held it",
      fn: (x, i) => x.o[i] > x.h[i - 1] * 1.01 && x.c[i] >= x.o[i] },
    { id: "lowvol", cat: "Breakouts", name: "Lowest volume (early breakout)", desc: "Lowest volume in 20 days while above the 50 DMA",
      fn: (x, i) => ok(x.vMin20[i], x.sma50[i]) && x.v[i] <= x.vMin20[i] && x.c[i] > x.sma50[i] },
    { id: "squeeze", cat: "Breakouts", name: "Bollinger squeeze", desc: "Bollinger band width at a 120-day low",
      fn: (x, i) => ok(x.bbw[i]) && x.bbw[i] <= x.bbwMin120[i] },

    // ---------- Momentum
    { id: "volgainers", cat: "Momentum", name: "Volume gainers", desc: "Up day on volume above the gainer multiple",
      fn: (x, i, p) => x.c[i] > x.c[i - 1] && volX(x, i) >= p.gainerVol },
    { id: "momentum", cat: "Momentum", name: "Momentum gainers", desc: "3 higher closes in a row with rising volume",
      fn: (x, i) => x.c[i] > x.c[i - 1] && x.c[i - 1] > x.c[i - 2] && x.c[i - 2] > x.c[i - 3] && x.v[i] > x.v[i - 1] && x.v[i - 1] > x.v[i - 2] },
    { id: "rsirange", cat: "Momentum", name: "RSI in range", desc: "RSI between your min and max (Settings)",
      fn: (x, i, p) => ok(x.rsi[i]) && x.rsi[i] >= p.rsiMin && x.rsi[i] <= p.rsiMax },
    { id: "rsios", cat: "Momentum", name: "RSI oversold (<30)", desc: "RSI 14 below 30",
      fn: (x, i) => ok(x.rsi[i]) && x.rsi[i] < 30 },
    { id: "rsiob", cat: "Momentum", name: "RSI overbought (>70)", desc: "RSI 14 above 70",
      fn: (x, i) => ok(x.rsi[i]) && x.rsi[i] > 70 },
    { id: "macdbull", cat: "Momentum", name: "MACD bullish crossover", desc: "MACD line crossed above the signal line",
      fn: (x, i) => crossUp(x.macd, x.macdSig, i) },
    { id: "macdbear", cat: "Momentum", name: "MACD bearish crossover", desc: "MACD line crossed below the signal line",
      fn: (x, i) => crossDn(x.macd, x.macdSig, i) },
    { id: "cciup", cat: "Momentum", name: "CCI turning up from oversold", desc: "CCI below the CCI min and rising",
      fn: (x, i, p) => ok(x.cci[i], x.cci[i - 1]) && x.cci[i] < p.cciMin && x.cci[i] > x.cci[i - 1] },
    { id: "ccidn", cat: "Momentum", name: "CCI turning down from overbought", desc: "CCI above the CCI max and falling",
      fn: (x, i, p) => ok(x.cci[i], x.cci[i - 1]) && x.cci[i] > p.cciMax && x.cci[i] < x.cci[i - 1] },

    // ---------- Trend
    { id: "stbuy", cat: "Trend", name: "Supertrend buy", desc: "Supertrend (10, 3) flipped up in the last 2 days",
      fn: (x, i) => within((j) => x.stDir[j] === 1 && x.stDir[j - 1] === -1, i, 2) },
    { id: "stsell", cat: "Trend", name: "Supertrend sell", desc: "Supertrend (10, 3) flipped down in the last 2 days",
      fn: (x, i) => within((j) => x.stDir[j] === -1 && x.stDir[j - 1] === 1, i, 2) },
    { id: "utbuy", cat: "Trend", name: "ATR trailing stop buy", desc: "Close crossed above the ATR trailing stop (UT Bot style)",
      fn: (x, i) => ok(x.trail[i], x.trail[i - 1]) && x.c[i - 1] <= x.trail[i - 1] && x.c[i] > x.trail[i] },
    { id: "utsell", cat: "Trend", name: "ATR trailing stop sell", desc: "Close crossed below the ATR trailing stop",
      fn: (x, i) => ok(x.trail[i], x.trail[i - 1]) && x.c[i - 1] >= x.trail[i - 1] && x.c[i] < x.trail[i] },
    { id: "aroon", cat: "Trend", name: "Aroon bullish crossover", desc: "Aroon Up crossed above Aroon Down",
      fn: (x, i) => crossUp(x.aUp, x.aDn, i) },
    { id: "ichimoku", cat: "Trend", name: "Ichimoku bullish", desc: "Price above the cloud and Tenkan crossed above Kijun in the last 3 days",
      fn: (x, i) => ok(x.spanA[i], x.spanB[i]) && x.c[i] > Math.max(x.spanA[i], x.spanB[i]) && within((j) => crossUp(x.tenkan, x.kijun, j), i, 3) },
    { id: "golden", cat: "Trend", name: "Golden crossover", desc: "50 DMA crossed above 200 DMA in the last 5 days",
      fn: (x, i) => within((j) => crossUp(x.sma50, x.sma200, j), i, 5) },
    { id: "death", cat: "Trend", name: "Death crossover", desc: "50 DMA crossed below 200 DMA in the last 5 days",
      fn: (x, i) => within((j) => crossDn(x.sma50, x.sma200, j), i, 5) },
    { id: "stack", cat: "Trend", name: "Strong uptrend (EMA stack)", desc: "Close > EMA 20 > EMA 50 > EMA 200",
      fn: (x, i) => ok(x.ema20[i], x.ema50[i], x.ema200[i]) && x.c[i] > x.ema20[i] && x.ema20[i] > x.ema50[i] && x.ema50[i] > x.ema200[i] },
    { id: "bounce200", cat: "Trend", name: "Bounce from 200 DMA", desc: "Rising 200 DMA, low touched within 2% of it, closed above",
      fn: (x, i) => ok(x.sma200[i], x.sma200[i - 10]) && x.sma200[i] > x.sma200[i - 10] && x.l[i] <= x.sma200[i] * 1.02 && x.c[i] > x.sma200[i] },
    { id: "pullback20", cat: "Trend", name: "Pullback to 20 EMA in uptrend", desc: "Above 50 DMA, low touched the 20 EMA, closed above",
      fn: (x, i) => ok(x.ema20[i], x.sma50[i]) && x.c[i] > x.sma50[i] && x.ema20[i] > x.sma50[i] && x.l[i] <= x.ema20[i] && x.c[i] > x.ema20[i] },
    { id: "reclaim20", cat: "Trend", name: "Reversal above 20 EMA", desc: "Closed above the 20 EMA after 5+ days below it",
      fn: (x, i) => { if (!ok(x.ema20[i - 5]) || !(x.c[i] > x.ema20[i])) return false; for (let j = 1; j <= 5; j++) if (x.c[i - j] > x.ema20[i - j]) return false; return true; } },

    // ---------- Patterns
    { id: "vcp", cat: "Patterns", name: "Minervini VCP", desc: "Trend template + 3 tightening contractions + drying volume",
      fn: (x, i) => { if (i < 60 || !template(x, i) || !ok(x.vsma10[i], x.vsma50[i])) return false;
        const r1 = segRange(x, i - 59, i - 40), r2 = segRange(x, i - 39, i - 20), r3 = segRange(x, i - 19, i);
        return r1 > r2 && r2 > r3 && r3 < 0.1 && x.vsma10[i] < x.vsma50[i]; } },
    { id: "template", cat: "Patterns", name: "Minervini trend template", desc: "All 8 trend-template rules met (stage 2)",
      fn: (x, i) => template(x, i) },
    { id: "nr", cat: "Patterns", name: "Narrow range (NR4 / NR7)", desc: "Today's range is the smallest of the last 4 or 7 days",
      fn: (x, i) => ok(x.rMin4[i]) && x.range[i] <= x.rMin4[i] },
    { id: "inside", cat: "Patterns", name: "Inside bar", desc: "Today's high-low inside yesterday's",
      fn: (x, i) => x.h[i] <= x.h[i - 1] && x.l[i] >= x.l[i - 1] },
    { id: "engulf", cat: "Patterns", name: "Bullish engulfing", desc: "Green body engulfs yesterday's red body",
      fn: (x, i) => x.c[i - 1] < x.o[i - 1] && x.c[i] > x.o[i] && x.o[i] <= x.c[i - 1] && x.c[i] >= x.o[i - 1] },
    { id: "hammer", cat: "Patterns", name: "Hammer (after a fall)", desc: "Long lower wick after a 5-day decline",
      fn: (x, i) => { const body = Math.abs(x.c[i] - x.o[i]), lw = Math.min(x.c[i], x.o[i]) - x.l[i], uw = x.h[i] - Math.max(x.c[i], x.o[i]);
        return x.range[i] > 0 && lw >= 2 * body && uw <= body && x.c[i - 1] < x.c[i - 6]; } },
    { id: "lo52", cat: "Patterns", name: "52-week low breakdown", desc: "Close below the previous 52-week low",
      fn: (x, i) => ok(x.ll252[i - 1]) && x.c[i] < x.ll252[i - 1] },
    { id: "lo10", cat: "Patterns", name: "10-day low breakdown", desc: "Close below the previous 10-day low",
      fn: (x, i) => ok(x.ll10[i - 1]) && x.c[i] < x.ll10[i - 1] },
  ];
  SRK.SCANNERS = S;
  SRK.SCANNER_BY_ID = Object.fromEntries(S.map((s) => [s.id, s]));

  // Ready-made combinations ("piped scans" in PKScreener)
  SRK.PRESETS = [
    { name: "Breakout + volume surge", ids: ["breakout", "volgainers"] },
    { name: "VCP in a stage-2 uptrend", ids: ["vcp"] },
    { name: "Tight base near 52-week high", ids: ["probable", "near52"] },
    { name: "Supertrend buy + MACD cross", ids: ["stbuy", "macdbull"] },
    { name: "Oversold reversal", ids: ["rsios", "engulf"] },
    { name: "Uptrend pullback to 20 EMA", ids: ["stack", "pullback20"] },
    { name: "Squeeze before breakout", ids: ["squeeze", "template"] },
    { name: "Fresh 52-week high on volume", ids: ["hi52break", "breakout"] },
  ];

  const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);

  // Metrics shown in the results table + which scanners hit, at bar i (default: latest)
  SRK.analyse = (x, p, i = x.n - 1) => {
    if (i < 30) return null;
    const c = x.c[i], prev = x.c[i - 1];
    let trend = "Sideways";
    if (ok(x.sma50[i], x.sma200[i])) {
      const rising = ok(x.sma50[i - 5]) && x.sma50[i] > x.sma50[i - 5];
      if (c > x.sma50[i] && x.sma50[i] > x.sma200[i]) trend = rising ? "Strong Up" : "Up";
      else if (c < x.sma50[i] && x.sma50[i] < x.sma200[i]) trend = rising ? "Down" : "Strong Down";
      else if (c > x.sma200[i]) trend = "Weak Up";
      else trend = "Weak Down";
    } else if (ok(x.sma50[i])) trend = c > x.sma50[i] ? "Up" : "Down";
    const ma = !ok(x.sma200[i]) ? (ok(x.sma50[i]) ? (c > x.sma50[i] ? ">50D" : "<50D") : "-")
      : `${c > x.sma50[i] ? ">50D" : "<50D"} ${c > x.sma200[i] ? ">200D" : "<200D"}`;
    const hits = [];
    for (const s of S) { try { if (s.fn(x, i, p)) hits.push(s.id); } catch (e) { /* not enough history */ } }
    return {
      ltp: r2(c), chg: r2((c / prev - 1) * 100), vol: Math.round(x.v[i]), volx: r2(volX(x, i)),
      rsi: r2(x.rsi[i]), trend, ma, st: x.stDir[i] === 1 ? "Up" : x.stDir[i] === -1 ? "Down" : "-",
      bo: r2(x.hh20[i - 1]), sup: r2(x.ll20[i - 1]), hi52: r2(x.hh252[i] ?? Math.max(...x.h)), lo52: r2(x.ll252[i] ?? Math.min(...x.l)),
      atr: r2(x.atr[i]), date: x.t[i], hits,
      liquid: c >= p.minPrice && (x.vsma20[i] ?? 0) >= p.minVolume,
    };
  };

  // Backtest: every fresh signal (true today, false yesterday) in the last `days` bars,
  // with forward returns after 1, 5, 10 and 22 trading days.
  SRK.HORIZONS = [1, 5, 10, 22];
  SRK.backtestStock = (x, ids, p, days = 120, sym = "") => {
    const fns = ids.map((id) => SRK.SCANNER_BY_ID[id].fn);
    const all = (i) => { try { return fns.every((f) => f(x, i, p)); } catch (e) { return false; } };
    const out = [];
    const start = Math.max(60, x.n - 1 - days);
    let prev = all(start - 1);
    for (let i = start; i < x.n; i++) {
      const now = all(i);
      if (now && !prev) {
        const ret = {};
        for (const hz of SRK.HORIZONS) ret[hz] = i + hz < x.n ? (x.c[i + hz] / x.c[i] - 1) * 100 : null;
        out.push({ sym, date: x.t[i], entry: r2(x.c[i]), ret });
      }
      prev = now;
    }
    return out;
  };
  SRK.summarise = (signals) => {
    const res = {};
    for (const hz of SRK.HORIZONS) {
      const v = signals.map((s) => s.ret[hz]).filter((x) => x != null).sort((a, b) => a - b);
      if (!v.length) { res[hz] = { n: 0 }; continue; }
      const avg = v.reduce((a, b) => a + b, 0) / v.length;
      res[hz] = { n: v.length, avg: r2(avg), median: r2(v[Math.floor(v.length / 2)]), win: r2((v.filter((x) => x > 0).length / v.length) * 100),
        best: r2(v[v.length - 1]), worst: r2(v[0]), growth10k: Math.round(10000 * (1 + avg / 100)) };
    }
    return { signals: signals.length, horizons: res };
  };
})(typeof window !== "undefined" ? window : globalThis);
