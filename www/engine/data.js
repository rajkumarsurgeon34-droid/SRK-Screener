// SRK Screener — market data (Yahoo Finance daily candles, NSE index lists)
// Works inside the Android app (native HTTP), the Windows app (Electron), the web (optional proxy) and Node.
(function (G) {
  const SRK = (G.SRK = G.SRK || {});
  const isNode = typeof window === "undefined";
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

  SRK.platform = () => {
    if (isNode) return "node";
    if (G.srkNative) return "windows";
    const C = G.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform()) return "android";
    return "web";
  };
  SRK.canScanLive = () => SRK.platform() !== "web" || !!(SRK.settings && SRK.settings.proxy);

  // Returns response text. Native paths avoid the browser's CORS block.
  SRK.http = async (url, opt = {}) => {
    const headers = { "User-Agent": UA, Accept: "*/*", ...(opt.headers || {}) };
    const pf = SRK.platform();
    if (pf === "windows") {
      const r = await G.srkNative.request({ url, method: opt.method || "GET", headers, body: opt.body });
      if (r.status >= 400) throw new Error("HTTP " + r.status);
      return r.text;
    }
    if (pf === "android" && G.Capacitor.Plugins && G.Capacitor.Plugins.CapacitorHttp) {
      const H = G.Capacitor.Plugins.CapacitorHttp;
      const r = await H.request({ url, method: opt.method || "GET", headers, data: opt.body ? JSON.parse(opt.body) : undefined, responseType: "text" });
      if (r.status >= 400) throw new Error("HTTP " + r.status);
      return typeof r.data === "string" ? r.data : JSON.stringify(r.data);
    }
    let u = url;
    if (pf === "web" && SRK.settings && SRK.settings.proxy && !url.startsWith("https://api.telegram.org")) u = SRK.settings.proxy + encodeURIComponent(url);
    const r = await fetch(u, { method: opt.method || "GET", headers: isNode ? headers : opt.headers, body: opt.body });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.text();
  };

  const istDate = (ts) => new Date((ts + 19800) * 1000).toISOString().slice(0, 10);
  SRK.yahooSymbol = (s) => (s.startsWith("^") || s.includes(".") ? s : s + ".NS");

  SRK.parseYahoo = (txt) => {
    const j = typeof txt === "string" ? JSON.parse(txt) : txt;
    const r = j && j.chart && j.chart.result && j.chart.result[0];
    if (!r || !r.timestamp) throw new Error("no data");
    const q = r.indicators.quote[0];
    const k = { t: [], o: [], h: [], l: [], c: [], v: [] };
    const seen = new Set();
    r.timestamp.forEach((ts, i) => {
      if (q.close[i] == null || q.open[i] == null || q.high[i] == null || q.low[i] == null) return;
      const d = istDate(ts);
      if (seen.has(d)) { // Yahoo sometimes repeats today's bar; keep the newest
        const at = k.t.indexOf(d);
        ["o", "h", "l", "c"].forEach((f, n) => (k[f][at] = q[["open", "high", "low", "close"][n]][i]));
        k.v[at] = q.volume[i] || 0;
        return;
      }
      seen.add(d);
      k.t.push(d); k.o.push(q.open[i]); k.h.push(q.high[i]); k.l.push(q.low[i]); k.c.push(q.close[i]); k.v.push(q.volume[i] || 0);
    });
    k.name = (r.meta && (r.meta.longName || r.meta.shortName)) || "";
    return k;
  };

  // ---- small IndexedDB cache so repeat scans are fast and use less data
  const idb = (() => {
    if (isNode || !G.indexedDB) return null;
    let p;
    const db = () => (p = p || new Promise((res, rej) => {
      const r = indexedDB.open("srk-screener", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("candles");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("candles", mode); const q = fn(t.objectStore("candles")); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
    return { get: (k) => tx("readonly", (s) => s.get(k)).catch(() => null), set: (k, v) => tx("readwrite", (s) => s.put(v, k)).catch(() => null), clear: () => tx("readwrite", (s) => s.clear()) };
  })();
  SRK.clearCache = () => idb && idb.clear();

  SRK.getCandles = async (sym, { range = "2y", maxAgeMin = 15 } = {}) => {
    const ys = SRK.yahooSymbol(sym), key = ys + "|" + range;
    if (idb) {
      const hit = await idb.get(key);
      if (hit && Date.now() - hit.at < maxAgeMin * 60000) return hit.k;
    }
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ys)}?range=${range}&interval=1d&includePrePost=false`;
    let txt;
    try { txt = await SRK.http(url); }
    catch (e) { txt = await SRK.http(url.replace("query1", "query2")); }
    const k = SRK.parseYahoo(txt);
    if (idb) idb.set(key, { at: Date.now(), k });
    return k;
  };

  // ---- universes (NSE index constituents, downloaded from niftyindices.com / NSE archives)
  SRK.UNIVERSES = [
    { id: "nifty50", name: "Nifty 50", file: "ind_nifty50list.csv" },
    { id: "niftynext50", name: "Nifty Next 50", file: "ind_niftynext50list.csv" },
    { id: "nifty100", name: "Nifty 100", file: "ind_nifty100list.csv" },
    { id: "nifty200", name: "Nifty 200", file: "ind_nifty200list.csv" },
    { id: "nifty500", name: "Nifty 500", file: "ind_nifty500list.csv" },
    { id: "midcap150", name: "Nifty Midcap 150", file: "ind_niftymidcap150list.csv" },
    { id: "smallcap250", name: "Nifty Smallcap 250", file: "ind_niftysmallcap250list.csv" },
    { id: "fno", name: "F&O stocks (built-in 110)", builtin: true },
    { id: "watchlist", name: "My watchlist" },
    { id: "custom", name: "Custom symbols" },
  ];

  const parseCsv = (txt) => {
    const lines = txt.trim().split(/\r?\n/);
    const head = lines[0].split(",").map((s) => s.trim().toLowerCase());
    const si = head.indexOf("symbol"), ni = head.indexOf("company name"), ii = head.indexOf("industry");
    if (si < 0) throw new Error("bad csv");
    return lines.slice(1).map((l) => l.split(",")).filter((c) => c[si]).map((c) => [c[si].trim(), (c[ni] || "").trim(), (c[ii] || "").trim()]);
  };

  SRK.getUniverse = async (id, { watchlist = [], custom = "" } = {}) => {
    if (id === "watchlist") return watchlist.map((s) => [s, ""]);
    if (id === "custom") return custom.split(/[\s,;]+/).map((s) => s.trim().toUpperCase()).filter(Boolean).map((s) => [s, ""]);
    const u = SRK.UNIVERSES.find((x) => x.id === id);
    if (!u || u.builtin) return SRK.FALLBACK.slice();
    const cacheKey = "srk-univ-" + id;
    if (!isNode) {
      try { const c = JSON.parse(localStorage.getItem(cacheKey) || "null"); if (c && Date.now() - c.at < 7 * 864e5) return c.list; } catch (e) {}
    }
    const urls = [`https://www.niftyindices.com/IndexConstituent/${u.file}`, `https://archives.nseindia.com/content/indices/${u.file}`, `https://nsearchives.nseindia.com/content/indices/${u.file}`];
    for (const url of urls) {
      try {
        const list = parseCsv(await SRK.http(url));
        if (list.length) { if (!isNode) localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), list })); return list; }
      } catch (e) { /* try next source */ }
    }
    SRK.lastUniverseFallback = true;
    return SRK.FALLBACK.slice();
  };

  // ---- run a full scan: download candles, compute metrics, keep candles for backtests/charts
  SRK.scan = async (list, params, { concurrency = 6, onProgress, signal, keepCandles = true, maxAgeMin } = {}) => {
    const rows = [], failed = [], candles = {};
    let done = 0, next = 0;
    const worker = async () => {
      while (next < list.length) {
        if (signal && signal.aborted) return;
        const [sym, name, industry] = list[next++];
        try {
          const k = await SRK.getCandles(sym, { maxAgeMin });
          if (k.c.length < 40) throw new Error("too little history");
          const x = SRK.prepare(k);
          const a = SRK.analyse(x, params);
          if (a) rows.push({ sym, name: name || k.name || "", industry: industry || "", ...a });
          if (keepCandles) candles[sym] = x;
        } catch (e) { failed.push(sym); }
        done++;
        onProgress && onProgress(done, list.length, sym);
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, worker));
    return { rows, failed, candles };
  };

  SRK.INDICES = [["^NSEI", "Nifty 50"], ["^NSEBANK", "Bank Nifty"], ["^BSESN", "Sensex"], ["^INDIAVIX", "India VIX"], ["^CNXIT", "Nifty IT"], ["^NSEMDCP50", "Midcap 50"]];
  SRK.marketSnapshot = async (params) => {
    const out = [];
    for (const [s, name] of SRK.INDICES) {
      try {
        const x = SRK.prepare(await SRK.getCandles(s, { range: "1y", maxAgeMin: 5 }));
        const a = SRK.analyse(x, params);
        out.push({ sym: s, name, ...a, aboveEma20: x.c[x.n - 1] > x.ema20[x.n - 1], spark: x.c.slice(-60) });
      } catch (e) { /* skip */ }
    }
    return out;
  };

  SRK.breadth = (rows) => {
    const n = rows.length || 1;
    const pct = (f) => Math.round((rows.filter(f).length / n) * 100);
    return {
      stocks: rows.length,
      advancers: rows.filter((r) => r.chg > 0).length, decliners: rows.filter((r) => r.chg < 0).length,
      above200: pct((r) => r.ma.includes(">200D")), above50: pct((r) => r.ma.includes(">50D")),
      stUp: pct((r) => r.st === "Up"), newHighs: rows.filter((r) => r.hits.includes("hi52break")).length, newLows: rows.filter((r) => r.hits.includes("lo52")).length,
    };
  };

  SRK.telegram = async (token, chatId, text) => {
    const body = JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true });
    const t = await SRK.http(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body });
    const j = JSON.parse(t);
    if (!j.ok) throw new Error(j.description || "Telegram error");
    return true;
  };
})(typeof window !== "undefined" ? window : globalThis);
