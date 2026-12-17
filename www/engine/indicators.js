// SRK Screener — technical indicators (pure JavaScript, no dependencies)
// Dr. M. Rajkumar · ShazVerse Technologies
(function (G) {
  const SRK = (G.SRK = G.SRK || {});
  const nulls = (n) => new Array(n).fill(null);
  const I = {};

  I.sma = (a, n) => {
    const r = nulls(a.length);
    let s = 0, k = 0, start = a.findIndex((x) => x != null);
    if (start < 0) return r;
    for (let i = start; i < a.length; i++) {
      s += a[i]; k++;
      if (k > n) s -= a[i - n];
      if (k >= n) r[i] = s / n;
    }
    return r;
  };

  I.ema = (a, n) => {
    const r = nulls(a.length);
    const start = a.findIndex((x) => x != null);
    if (start < 0 || a.length - start < n) return r;
    const k = 2 / (n + 1);
    let e = 0;
    for (let i = start; i < start + n; i++) e += a[i];
    e /= n;
    r[start + n - 1] = e;
    for (let i = start + n; i < a.length; i++) { e = a[i] * k + e * (1 - k); r[i] = e; }
    return r;
  };

  // Wilder's moving average (TradingView ta.rma)
  I.rma = (a, n) => {
    const r = nulls(a.length);
    const start = a.findIndex((x) => x != null);
    if (start < 0 || a.length - start < n) return r;
    let e = 0;
    for (let i = start; i < start + n; i++) e += a[i];
    e /= n;
    r[start + n - 1] = e;
    for (let i = start + n; i < a.length; i++) { e = (e * (n - 1) + a[i]) / n; r[i] = e; }
    return r;
  };

  I.rsi = (c, n = 14) => {
    const up = nulls(c.length), dn = nulls(c.length);
    for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; up[i] = Math.max(d, 0); dn[i] = Math.max(-d, 0); }
    const au = I.rma(up, n), ad = I.rma(dn, n);
    return au.map((u, i) => (u == null ? null : ad[i] === 0 ? 100 : 100 - 100 / (1 + u / ad[i])));
  };

  I.tr = (h, l, c) => h.map((x, i) => (i === 0 ? x - l[i] : Math.max(x - l[i], Math.abs(x - c[i - 1]), Math.abs(l[i] - c[i - 1]))));
  I.atr = (h, l, c, n = 14) => I.rma(I.tr(h, l, c), n);

  I.macd = (c, f = 12, s = 26, sig = 9) => {
    const ef = I.ema(c, f), es = I.ema(c, s);
    const line = ef.map((x, i) => (x == null || es[i] == null ? null : x - es[i]));
    const signal = I.ema(line, sig);
    const hist = line.map((x, i) => (x == null || signal[i] == null ? null : x - signal[i]));
    return { line, signal, hist };
  };

  // Rolling max / min over the last n values ending at i (monotonic deque, O(n))
  const roll = (a, n, cmp) => {
    const r = nulls(a.length), dq = [];
    let head = 0;
    for (let i = 0; i < a.length; i++) {
      while (dq.length > head && cmp(a[dq[dq.length - 1]], a[i])) dq.pop();
      dq.push(i);
      if (dq[head] <= i - n) head++;
      if (i >= n - 1) r[i] = a[dq[head]];
    }
    return r;
  };
  I.rollMax = (a, n) => roll(a, n, (x, y) => x <= y);
  I.rollMin = (a, n) => roll(a, n, (x, y) => x >= y);

  I.stdev = (a, n) => {
    const m = I.sma(a, n), r = nulls(a.length);
    for (let i = n - 1; i < a.length; i++) {
      if (m[i] == null) continue;
      let s = 0;
      for (let j = i - n + 1; j <= i; j++) s += (a[j] - m[i]) ** 2;
      r[i] = Math.sqrt(s / n);
    }
    return r;
  };

  I.cci = (h, l, c, n = 20) => {
    const tp = c.map((x, i) => (h[i] + l[i] + x) / 3), m = I.sma(tp, n), r = nulls(c.length);
    for (let i = n - 1; i < c.length; i++) {
      let md = 0;
      for (let j = i - n + 1; j <= i; j++) md += Math.abs(tp[j] - m[i]);
      md /= n;
      r[i] = md === 0 ? 0 : (tp[i] - m[i]) / (0.015 * md);
    }
    return r;
  };

  I.supertrend = (h, l, c, n = 10, mult = 3) => {
    const atr = I.atr(h, l, c, n), dir = nulls(c.length), line = nulls(c.length);
    let fu = null, fl = null, d = 1;
    for (let i = 0; i < c.length; i++) {
      if (atr[i] == null) continue;
      const mid = (h[i] + l[i]) / 2, bu = mid + mult * atr[i], bl = mid - mult * atr[i];
      if (fu == null) { fu = bu; fl = bl; }
      else {
        fu = bu < fu || c[i - 1] > fu ? bu : fu;
        fl = bl > fl || c[i - 1] < fl ? bl : fl;
      }
      if (d === 1 && c[i] < fl) d = -1;
      else if (d === -1 && c[i] > fu) d = 1;
      dir[i] = d; line[i] = d === 1 ? fl : fu;
    }
    return { dir, line };
  };

  I.aroon = (h, l, n = 25) => {
    const up = nulls(h.length), dn = nulls(h.length);
    for (let i = n; i < h.length; i++) {
      let hi = i, lo = i;
      for (let j = i - n; j <= i; j++) { if (h[j] >= h[hi]) hi = j; if (l[j] <= l[lo]) lo = j; }
      up[i] = (100 * (n - (i - hi))) / n; dn[i] = (100 * (n - (i - lo))) / n;
    }
    return { up, dn };
  };

  // Ichimoku: spans are shifted forward 26 bars, so cloud[i] is the cloud drawn under bar i
  I.ichimoku = (h, l) => {
    const mid = (n) => { const hh = I.rollMax(h, n), ll = I.rollMin(l, n); return hh.map((x, i) => (x == null ? null : (x + ll[i]) / 2)); };
    const tenkan = mid(9), kijun = mid(26), b = mid(52);
    const spanA = nulls(h.length), spanB = nulls(h.length);
    for (let i = 26; i < h.length; i++) {
      const j = i - 26;
      if (tenkan[j] != null && kijun[j] != null) spanA[i] = (tenkan[j] + kijun[j]) / 2;
      spanB[i] = b[j];
    }
    return { tenkan, kijun, spanA, spanB };
  };

  // UT Bot style ATR trailing stop (key 1, ATR 10)
  I.atrTrail = (c, atr, key = 1) => {
    const ts = nulls(c.length);
    for (let i = 1; i < c.length; i++) {
      if (atr[i] == null) continue;
      const loss = key * atr[i], p = ts[i - 1];
      if (p == null) ts[i] = c[i] - loss;
      else if (c[i] > p && c[i - 1] > p) ts[i] = Math.max(p, c[i] - loss);
      else if (c[i] < p && c[i - 1] < p) ts[i] = Math.min(p, c[i] + loss);
      else ts[i] = c[i] > p ? c[i] - loss : c[i] + loss;
    }
    return ts;
  };

  SRK.ind = I;

  // Precompute everything the scanners need for one stock, once.
  SRK.prepare = (k) => {
    const { o, h, l, c, v } = k;
    const n = c.length;
    const macd = I.macd(c), st = I.supertrend(h, l, c), ar = I.aroon(h, l), ich = I.ichimoku(h, l);
    const atr10 = I.atr(h, l, c, 10);
    const sma20 = I.sma(c, 20), sd20 = I.stdev(c, 20);
    const bbw = sma20.map((m, i) => (m == null || sd20[i] == null ? null : (4 * sd20[i]) / m));
    const range = h.map((x, i) => x - l[i]);
    return {
      ...k, n,
      sma20, sma50: I.sma(c, 50), sma150: I.sma(c, 150), sma200: I.sma(c, 200),
      ema20: I.ema(c, 20), ema50: I.ema(c, 50), ema200: I.ema(c, 200),
      rsi: I.rsi(c, 14), macd: macd.line, macdSig: macd.signal, macdHist: macd.hist,
      atr: I.atr(h, l, c, 14), cci: I.cci(h, l, c, 20),
      stDir: st.dir, stLine: st.line, aUp: ar.up, aDn: ar.dn,
      tenkan: ich.tenkan, kijun: ich.kijun, spanA: ich.spanA, spanB: ich.spanB,
      trail: I.atrTrail(c, atr10, 1),
      bbw, bbwMin120: I.rollMin(bbw.map((x) => (x == null ? Infinity : x)), 120),
      vsma10: I.sma(v, 10), vsma20: I.sma(v, 20), vsma50: I.sma(v, 50), vMin20: I.rollMin(v, 20),
      hh10: I.rollMax(h, 10), ll10: I.rollMin(l, 10), hh20: I.rollMax(h, 20), ll20: I.rollMin(l, 20),
      hh22: I.rollMax(h, 22), ll22: I.rollMin(l, 22), hh252: I.rollMax(h, 252), ll252: I.rollMin(l, 252),
      rMin4: I.rollMin(range, 4), rMin7: I.rollMin(range, 7), range,
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
