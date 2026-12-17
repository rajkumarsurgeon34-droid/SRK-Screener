// SRK Screener — app UI
// Dr. M. Rajkumar · ShazVerse Technologies
(function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (x, d = 2) => (x == null || Number.isNaN(x) ? "–" : Number(x).toLocaleString("en-IN", { maximumFractionDigits: d, minimumFractionDigits: d }));
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem("srk-" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem("srk-" + k, JSON.stringify(v)); } catch (e) { /* storage full */ } },
  };

  // ---------------- state
  const S = {
    params: { ...SRK.DEFAULT_PARAMS, ...store.get("params", {}) },
    settings: { cacheMin: 15, conc: 6, proxy: "", tgToken: "", tgChat: "", custom: "", ...store.get("settings", {}) },
    universe: store.get("universe", "nifty200"),
    selected: new Set(store.get("selected", ["breakout"])),
    mode: store.get("mode", "all"),
    watchlist: store.get("watchlist", []),
    rows: [], candles: {}, meta: null, scheduled: null, abort: null,
  };
  SRK.settings = S.settings;
  const live = () => SRK.canScanLive();

  // Re-run scanners for the current params when candles are in memory (instant)
  const recompute = () => {
    if (!Object.keys(S.candles).length) return;
    S.rows = S.rows.map((r) => { const x = S.candles[r.sym]; if (!x) return r; const a = SRK.analyse(x, S.params); return a ? { ...r, ...a } : r; });
  };

  const toast = (msg, ms = 2600) => { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms); };
  const when = (iso) => { if (!iso) return ""; const d = new Date(iso); return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true }); };
  const setStatus = () => {
    const m = S.meta;
    $("#status").textContent = m ? `${m.source === "live" ? "Live scan" : "Scheduled scan"} · ${m.universe} · ${when(m.at)}` : "NSE stock screener";
  };

  // ---------------- tabs
  const showTab = (t) => {
    $$(".tab").forEach((x) => x.classList.toggle("active", x.id === "tab-" + t));
    $$("nav.tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    window.scrollTo(0, 0);
    if (t === "results") renderResults();
    if (t === "market") renderMarket();
    if (t === "backtest") renderBacktestSel();
  };
  $$("nav.tabs button").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));

  // ---------------- scan tab
  const fillUniverse = () => {
    $("#universe").innerHTML = SRK.UNIVERSES.map((u) => `<option value="${u.id}" ${u.id === S.universe ? "selected" : ""}>${u.name}</option>`).join("");
    $("#universe").onchange = (e) => { S.universe = e.target.value; store.set("universe", S.universe); updateScanHint(); };
  };
  const updateScanHint = () => {
    const pf = SRK.platform();
    let h = "";
    if (!live()) h = "Web dashboard shows the scheduled scan (Nifty 500, refreshed on weekdays). Live scans run in the Android and Windows apps.";
    else if (S.universe === "nifty500" || S.universe === "smallcap250") h = "Large list — the first scan takes 1–3 minutes; repeat scans within the reuse time are quick.";
    else h = pf === "android" ? "Scans run on your phone using live NSE prices (15-min delayed during market hours)." : "Scans use live NSE prices (may be ~15 min delayed during market hours).";
    $("#scanHint").textContent = h;
    $("#scanBtn").textContent = live() ? "Run live scan" : "Load latest scheduled scan";
  };

  const counts = () => { const c = {}; for (const r of S.rows) for (const h of r.hits) c[h] = (c[h] || 0) + 1; return c; };
  const renderScanners = () => {
    const c = counts();
    let html = "", cat = "";
    for (const s of SRK.SCANNERS) {
      if (s.cat !== cat) { cat = s.cat; html += `<div class="cat">${cat}</div>`; }
      const on = S.selected.has(s.id);
      html += `<div class="scn ${on ? "on" : ""}" data-id="${s.id}"><div class="box">${on ? "✓" : ""}</div><div><b>${esc(s.name)}</b><small>${esc(s.desc)}</small></div><span class="cnt">${S.rows.length ? c[s.id] || 0 : ""}</span></div>`;
    }
    $("#scannerList").innerHTML = html;
    $$(".scn").forEach((el) => (el.onclick = () => { const id = el.dataset.id; S.selected.has(id) ? S.selected.delete(id) : S.selected.add(id); saveSel(); renderScanners(); }));
    $("#presets").innerHTML = SRK.PRESETS.map((p, i) => `<button class="chip" data-i="${i}">${esc(p.name)}</button>`).join("");
    $$("#presets .chip").forEach((b) => (b.onclick = () => { S.selected = new Set(SRK.PRESETS[b.dataset.i].ids); S.mode = "all"; saveSel(); renderScanners(); renderMode(); toast(SRK.PRESETS[b.dataset.i].name + " selected"); }));
    const n = S.rows.length ? filtered().length : null;
    S.suggestAny = n === 0 && S.mode === "all" && S.selected.size > 1 && S.rows.some((r) => [...S.selected].some((id) => r.hits.includes(id)));
    $("#showBtn").textContent = n == null ? "Show results" : S.suggestAny ? "0 pass all — tap for Match any" : `Show results (${n})`;
    $("#clearSel").hidden = !S.selected.size;
  };
  const saveSel = () => { store.set("selected", [...S.selected]); store.set("mode", S.mode); };
  const renderMode = () => $$("#matchMode button").forEach((b) => b.classList.toggle("on", b.dataset.m === S.mode));
  $$("#matchMode button").forEach((b) => (b.onclick = () => { S.mode = b.dataset.m; saveSel(); renderMode(); renderScanners(); }));
  $("#showBtn").onclick = () => {
    if (S.suggestAny) { S.mode = "any"; saveSel(); renderMode(); renderScanners(); toast("Switched to Match any"); }
    showTab("results");
  };
  $("#clearSel").onclick = () => { S.selected.clear(); saveSel(); renderScanners(); toast("Selection cleared"); };

  const runScan = async () => {
    if (!live()) return loadScheduled(true);
    const btn = $("#scanBtn");
    btn.disabled = true;
    $("#cancelBtn").hidden = false;
    const pr = $("#progress"); pr.hidden = false;
    const bar = pr.querySelector(".bar"), lab = pr.querySelector("span");
    lab.textContent = "Getting stock list…"; bar.style.width = "2%";
    S.abort = new AbortController();
    try {
      SRK.lastUniverseFallback = false;
      const list = await SRK.getUniverse(S.universe, { watchlist: S.watchlist, custom: S.settings.custom });
      if (!list.length) throw new Error(S.universe === "watchlist" ? "Your watchlist is empty — tap ★ on any stock first." : "No symbols to scan.");
      if (SRK.lastUniverseFallback) toast("NSE list unavailable — using built-in 110 F&O stocks");
      const t0 = Date.now();
      const res = await SRK.scan(list, S.params, {
        concurrency: +S.settings.conc || 6, maxAgeMin: +S.settings.cacheMin || 0, signal: S.abort.signal,
        onProgress: (d, n, sym) => { bar.style.width = (100 * d) / n + "%"; lab.textContent = `${d} / ${n} · ${sym}`; },
      });
      if (!res.rows.length) throw new Error("Could not download prices. Check your internet connection and try again.");
      S.rows = res.rows; S.candles = res.candles;
      const uname = SRK.UNIVERSES.find((u) => u.id === S.universe).name;
      S.meta = { source: "live", universe: uname, at: new Date().toISOString(), failed: res.failed };
      store.set("last", { rows: S.rows, meta: S.meta });
      setStatus(); renderScanners();
      toast(`Scanned ${res.rows.length} stocks in ${Math.round((Date.now() - t0) / 1000)}s${res.failed.length ? ` · ${res.failed.length} skipped` : ""}`);
      if (S.abort.signal.aborted) toast("Stopped — showing stocks scanned so far");
    } catch (e) { toast(e.message || String(e), 4500); }
    finally { btn.disabled = false; $("#cancelBtn").hidden = true; pr.hidden = true; S.abort = null; }
  };
  $("#scanBtn").onclick = runScan;
  $("#cancelBtn").onclick = () => S.abort && S.abort.abort();
  $("#refreshBtn").onclick = () => (live() ? runScan() : loadScheduled(true));

  const loadScheduled = async (announce) => {
    const url = window.SRK_DATA_URL || "data/scan.json";
    try {
      const txt = url.startsWith("http") && SRK.platform() !== "web" ? await SRK.http(url + "?t=" + Date.now()) : await (await fetch(url + "?t=" + Date.now())).text();
      const j = JSON.parse(txt);
      if (!j.rows || !j.rows.length || j.demo) throw new Error("empty");
      S.scheduled = j;
      if (!S.meta || S.meta.source !== "live" || announce) {
        S.rows = j.rows; S.candles = {};
        S.meta = { source: "scheduled", universe: j.universe || "Nifty 500", at: j.generatedAt };
        setStatus(); renderScanners();
      }
      if (announce) toast(`Scheduled scan loaded · ${j.rows.length} stocks`);
    } catch (e) { if (announce) toast("No scheduled scan available yet."); }
  };

  // ---------------- results
  const matches = (r) => {
    if (!S.selected.size) return true;
    const ids = [...S.selected];
    return S.mode === "all" ? ids.every((id) => r.hits.includes(id)) : ids.some((id) => r.hits.includes(id));
  };
  const filtered = () => {
    const q = ($("#search").value || "").trim().toUpperCase();
    const lq = $("#liquidOnly").checked, so = $("#starOnly").checked;
    let out = S.rows.filter((r) => matches(r) && (!lq || r.liquid !== false) && (!so || S.watchlist.includes(r.sym)) && (!q || r.sym.includes(q) || (r.name || "").toUpperCase().includes(q)));
    const k = $("#sort").value;
    out.sort((a, b) => (k === "sym" ? a.sym.localeCompare(b.sym) : k === "hits" ? b.hits.length - a.hits.length : (b[k] ?? -1e9) - (a[k] ?? -1e9)));
    return out;
  };
  const trendCls = (t) => (t.includes("Up") ? "up" : t.includes("Down") ? "down" : "");
  const card = (r) => {
    const star = S.watchlist.includes(r.sym);
    const hits = r.hits.map((h) => `<span class="tag hit ${S.selected.has(h) ? "y" : ""}">${esc(SRK.SCANNER_BY_ID[h]?.name || h)}</span>`).join("");
    return `<div class="stk" data-sym="${esc(r.sym)}"><div class="l1"><div class="grow"><span class="sym">${esc(r.sym)}</span> <button class="star ${star ? "on" : ""}" data-star="${esc(r.sym)}">★</button><div class="nm">${esc(r.name || r.industry || "")}</div></div>
      <div class="px">₹${fmt(r.ltp)}<div class="${r.chg >= 0 ? "up" : "down"}">${r.chg >= 0 ? "+" : ""}${fmt(r.chg)}%</div></div></div>
      <div class="tags"><span class="tag">Vol ${fmt(r.volx, 1)}×</span><span class="tag">RSI ${fmt(r.rsi, 0)}</span><span class="tag ${trendCls(r.trend)}">${esc(r.trend)}</span><span class="tag">ST ${esc(r.st)}</span><span class="tag">${esc(r.ma)}</span><span class="tag">BO ${fmt(r.bo)}</span></div>
      <div class="tags">${hits}</div></div>`;
  };
  let shown = 0, list = [];
  const renderResults = () => {
    list = filtered(); shown = 0;
    const names = [...S.selected].map((id) => SRK.SCANNER_BY_ID[id]?.name).filter(Boolean);
    $("#selSummary").textContent = names.length ? `${S.mode === "all" ? "All of" : "Any of"}: ${names.join(" + ")}` : "No scanner selected — all stocks";
    $("#resCount").textContent = `${list.length} / ${S.rows.length}`;
    $("#results").innerHTML = "";
    if (!S.rows.length) { $("#results").innerHTML = `<div class="empty">No scan yet. Go to <b>Scan</b> and run one.</div>`; return; }
    if (!list.length) { $("#results").innerHTML = `<div class="empty">No stock passes ${S.mode === "all" && S.selected.size > 1 ? "all " + S.selected.size + " scanners together" : "this scanner"} today.${S.mode === "all" && S.selected.size > 1 ? ' <br><br><button class="btn" id="toAny">Switch to Match any</button>' : ""}</div>`;
      const b = $("#toAny"); if (b) b.onclick = () => { S.mode = "any"; saveSel(); renderMode(); renderScanners(); renderResults(); };
      return; }
    more();
  };
  const more = () => {
    const chunk = list.slice(shown, shown + 60); shown += chunk.length;
    $("#results").insertAdjacentHTML("beforeend", chunk.map(card).join(""));
    const old = $("#moreBtn"); if (old) old.remove();
    if (shown < list.length) { $("#results").insertAdjacentHTML("beforeend", `<button class="btn wide" id="moreBtn">Show more (${list.length - shown})</button>`); $("#moreBtn").onclick = more; }
  };
  $("#results").onclick = (e) => {
    const st = e.target.closest("[data-star]");
    if (st) { toggleStar(st.dataset.star); st.classList.toggle("on", S.watchlist.includes(st.dataset.star)); e.stopPropagation(); return; }
    const c = e.target.closest(".stk"); if (c) openStock(c.dataset.sym);
  };
  ["#search", "#sort", "#liquidOnly", "#starOnly"].forEach((s) => ($(s).oninput = renderResults));
  const toggleStar = (sym) => {
    const i = S.watchlist.indexOf(sym);
    i >= 0 ? S.watchlist.splice(i, 1) : S.watchlist.push(sym);
    store.set("watchlist", S.watchlist); renderWatchlist();
    toast(i >= 0 ? `${sym} removed from watchlist` : `${sym} added to watchlist`);
  };

  const csv = () => {
    const head = ["Symbol", "Name", "LTP", "Change%", "Volume", "VolX", "RSI", "Trend", "MA", "Supertrend", "Breakout", "Support", "52W High", "52W Low", "Signals"];
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    return [head.join(","), ...filtered().map((r) => [r.sym, r.name, r.ltp, r.chg, r.vol, r.volx, r.rsi, r.trend, r.ma, r.st, r.bo, r.sup, r.hi52, r.lo52, r.hits.map((h) => SRK.SCANNER_BY_ID[h]?.name).join(" | ")].map(q).join(","))].join("\n");
  };
  const copy = async (text, msg) => {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch (e) { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); toast(msg); }
  };
  $("#csvBtn").onclick = async () => {
    const data = csv(), name = `SRK-Screener-${new Date().toISOString().slice(0, 10)}.csv`;
    if (SRK.platform() === "windows") { const r = await window.srkNative.saveFile(name, data); if (r) toast("Saved: " + r); return; }
    if (SRK.platform() === "android") return copy(data, "CSV copied — paste into SRK Sheets or Excel");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data], { type: "text/csv" })); a.download = name; a.click();
  };
  $("#copyBtn").onclick = () => copy(filtered().map((r) => `${r.sym}  ₹${fmt(r.ltp)}  ${r.chg >= 0 ? "+" : ""}${fmt(r.chg)}%`).join("\n"), "List copied");
  const tgSummary = () => {
    const rows = filtered().slice(0, 30);
    const names = [...S.selected].map((id) => SRK.SCANNER_BY_ID[id]?.name).join(" + ") || "All stocks";
    return `<b>SRK Screener</b> · ${esc(names)}\n${esc(S.meta?.universe || "")} · ${when(S.meta?.at)}\n\n` +
      rows.map((r) => `<b>${esc(r.sym)}</b> ₹${fmt(r.ltp)} (${r.chg >= 0 ? "+" : ""}${fmt(r.chg)}%) Vol ${fmt(r.volx, 1)}× RSI ${fmt(r.rsi, 0)}`).join("\n") +
      (filtered().length > 30 ? `\n…and ${filtered().length - 30} more` : "") + "\n\n<i>Study only, not advice.</i>";
  };
  const sendTg = async (text) => {
    if (!S.settings.tgToken || !S.settings.tgChat) { toast("Add your Telegram bot token and chat ID in Settings"); return; }
    try { await SRK.telegram(S.settings.tgToken, S.settings.tgChat, text); toast("Sent to Telegram"); }
    catch (e) { toast("Telegram: " + e.message, 4500); }
  };
  $("#tgBtn").onclick = () => sendTg(tgSummary());

  // ---------------- stock detail + chart
  const getX = async (sym) => {
    if (S.candles[sym]) return S.candles[sym];
    if (!live()) return null;
    const x = SRK.prepare(await SRK.getCandles(sym, { maxAgeMin: +S.settings.cacheMin || 0 }));
    S.candles[sym] = x; return x;
  };
  const openStock = async (sym) => {
    const r = S.rows.find((x) => x.sym === sym) || { sym, hits: [] };
    const tv = `https://www.tradingview.com/chart/?symbol=NSE:${encodeURIComponent(sym)}`;
    $("#modalBody").innerHTML = `<div class="row gap"><h2 style="margin:0">${esc(sym)}</h2><button class="star ${S.watchlist.includes(sym) ? "on" : ""}" id="mStar">★</button></div>
      <div class="small">${esc(r.name || "")} ${r.industry ? "· " + esc(r.industry) : ""}</div>
      <div class="row between" style="margin-top:6px"><span style="font-size:24px;font-weight:800">₹${fmt(r.ltp)}</span><span class="${r.chg >= 0 ? "up" : "down"}" style="font-size:18px;font-weight:700">${r.chg >= 0 ? "+" : ""}${fmt(r.chg)}%</span></div>
      <canvas id="chart"></canvas><div class="small" id="chartNote">Loading chart…</div>
      <div class="card"><div class="kv">
        <span>Breakout level (20-day high)</span><span>₹${fmt(r.bo)}</span><span>Support (20-day low)</span><span>₹${fmt(r.sup)}</span>
        <span>52-week high / low</span><span>₹${fmt(r.hi52)} / ₹${fmt(r.lo52)}</span><span>Volume vs 20-day avg</span><span>${fmt(r.volx, 1)}×</span>
        <span>RSI 14</span><span>${fmt(r.rsi, 1)}</span><span>Trend</span><span class="${trendCls(r.trend || "")}">${esc(r.trend)}</span>
        <span>Moving averages</span><span>${esc(r.ma)}</span><span>Supertrend (10,3)</span><span>${esc(r.st)}</span><span>ATR 14</span><span>₹${fmt(r.atr)}</span>
        <span>Last candle</span><span>${esc(r.date)}</span></div></div>
      <div class="card"><b>Scanners hit</b><div class="tags">${r.hits.map((h) => `<span class="tag hit">${esc(SRK.SCANNER_BY_ID[h]?.name)}</span>`).join("") || '<span class="small">None today</span>'}</div></div>
      <div class="row gap wrap"><a class="btn sm" href="${tv}" target="_blank" rel="noopener">Open in TradingView</a><button class="btn sm" id="mTg">Send to Telegram</button></div>`;
    $("#modal").hidden = false;
    $("#mStar").onclick = (e) => { toggleStar(sym); e.target.classList.toggle("on"); renderResults(); };
    $("#mTg").onclick = () => sendTg(`<b>${esc(sym)}</b> ₹${fmt(r.ltp)} (${r.chg >= 0 ? "+" : ""}${fmt(r.chg)}%)\nTrend ${esc(r.trend)} · RSI ${fmt(r.rsi, 0)} · Vol ${fmt(r.volx, 1)}×\nBreakout ₹${fmt(r.bo)} · Support ₹${fmt(r.sup)}\n${r.hits.map((h) => "• " + esc(SRK.SCANNER_BY_ID[h]?.name)).join("\n")}`);
    try {
      const x = await getX(sym);
      if (!x) { $("#chartNote").innerHTML = `Charts load in the Android / Windows app. <a href="${tv}" target="_blank">Open TradingView</a>`; $("#chart").remove(); return; }
      drawChart($("#chart"), x, r);
      $("#chartNote").textContent = "Last 120 days · yellow: 50 DMA · blue: 200 DMA · dashed: breakout level";
    } catch (e) { $("#chartNote").textContent = "Chart unavailable: " + e.message; }
  };
  $("#modalClose").onclick = () => ($("#modal").hidden = true);
  $("#modal").onclick = (e) => { if (e.target.id === "modal") $("#modal").hidden = true; };

  const drawChart = (cv, x, r) => {
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext("2d"); g.scale(dpr, dpr);
    const N = Math.min(120, x.n), s = x.n - N, padR = 58, volH = H * 0.18, top = 10, bot = H - volH - 18;
    let hi = -Infinity, lo = Infinity, vmax = 0;
    for (let i = s; i < x.n; i++) { hi = Math.max(hi, x.h[i]); lo = Math.min(lo, x.l[i]); vmax = Math.max(vmax, x.v[i]); }
    const pad = (hi - lo) * 0.05; hi += pad; lo -= pad;
    const Y = (p) => top + ((hi - p) / (hi - lo)) * (bot - top), cw = (W - padR) / N, X = (i) => (i - s) * cw + cw / 2;
    g.font = "12px system-ui"; g.fillStyle = "#a3b0cc"; g.strokeStyle = "#1f2a44"; g.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { const p = lo + ((hi - lo) * k) / 4, y = Y(p); g.beginPath(); g.moveTo(0, y); g.lineTo(W - padR, y); g.stroke(); g.fillText(p.toFixed(p > 1000 ? 0 : 1), W - padR + 6, y + 4); }
    for (let i = s; i < x.n; i++) {
      const up = x.c[i] >= x.o[i]; g.strokeStyle = g.fillStyle = up ? "#22c55e" : "#ef4444";
      g.beginPath(); g.moveTo(X(i), Y(x.h[i])); g.lineTo(X(i), Y(x.l[i])); g.stroke();
      const y1 = Y(Math.max(x.o[i], x.c[i])), y2 = Y(Math.min(x.o[i], x.c[i]));
      g.fillRect(X(i) - cw * 0.35, y1, cw * 0.7, Math.max(1, y2 - y1));
      g.globalAlpha = 0.35; const vh = (x.v[i] / vmax) * volH; g.fillRect(X(i) - cw * 0.35, H - vh - 4, cw * 0.7, vh); g.globalAlpha = 1;
    }
    const line = (arr, col) => { g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); let st = false; for (let i = s; i < x.n; i++) { if (arr[i] == null) continue; const y = Y(arr[i]); if (y < top - 50 || y > bot + 50) { st = false; continue; } st ? g.lineTo(X(i), y) : g.moveTo(X(i), y); st = true; } g.stroke(); };
    line(x.sma50, "#f5b301"); line(x.sma200, "#3d8bff");
    if (r.bo) { g.setLineDash([5, 4]); g.strokeStyle = "#e2e8f0"; g.beginPath(); g.moveTo(0, Y(r.bo)); g.lineTo(W - padR, Y(r.bo)); g.stroke(); g.setLineDash([]); }
  };

  // ---------------- market
  const spark = (cv, data, up) => {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext("2d"); g.scale(dpr, dpr);
    const hi = Math.max(...data), lo = Math.min(...data);
    g.strokeStyle = up ? "#22c55e" : "#ef4444"; g.lineWidth = 2; g.beginPath();
    data.forEach((v, i) => { const xx = (i / (data.length - 1)) * W, y = H - 2 - ((v - lo) / (hi - lo || 1)) * (H - 4); i ? g.lineTo(xx, y) : g.moveTo(xx, y); }); g.stroke();
  };
  const renderMarket = async () => {
    const b = SRK.breadth(S.rows.filter((r) => r.liquid !== false));
    $("#breadth").innerHTML = S.rows.length ? `<div class="kv"><span>Stocks scanned</span><span>${b.stocks}</span><span>Advancing / declining</span><span><b class="up">${b.advancers}</b> / <b class="down">${b.decliners}</b></span>
      <span>Above 200 DMA</span><span>${b.above200}%</span><span>Above 50 DMA</span><span>${b.above50}%</span><span>Supertrend up</span><span>${b.stUp}%</span><span>New 52-week highs / lows</span><span>${b.newHighs} / ${b.newLows}</span></div>` : `<div class="small">Run a scan to see breadth.</div>`;
    let idx = null;
    if (live()) {
      $("#mood").innerHTML = `<div class="small">Loading indices…</div>`;
      try { idx = await SRK.marketSnapshot(S.params); } catch (e) { idx = null; }
    }
    if ((!idx || !idx.length) && S.scheduled && S.scheduled.market) idx = S.scheduled.market;
    if (!idx || !idx.length) { $("#mood").innerHTML = `<div class="small">Index data unavailable right now.</div>`; $("#indices").innerHTML = ""; return; }
    const n = idx.find((i) => i.sym === "^NSEI"), vix = idx.find((i) => i.sym === "^INDIAVIX");
    let mood = "Neutral", why = [];
    if (n) {
      const pts = (n.st === "Up") + !!n.aboveEma20 + (n.trend || "").includes("Up") + (b.above50 > 50);
      mood = pts >= 3 ? "Bullish" : pts <= 1 ? "Bearish" : "Neutral";
      why.push(`Nifty Supertrend ${n.st}`, n.aboveEma20 ? "above 20 EMA" : "below 20 EMA", `trend ${n.trend}`);
      if (S.rows.length) why.push(`${b.above50}% stocks above 50 DMA`);
    }
    $("#mood").innerHTML = `<div class="small">Market mood (rule-based)</div><div style="font-size:26px;font-weight:800" class="${mood === "Bullish" ? "up" : mood === "Bearish" ? "down" : ""}">${mood}</div><div class="small">${esc(why.join(" · "))}${vix ? ` · VIX ${fmt(vix.ltp)}` : ""}</div>`;
    $("#indices").innerHTML = idx.map((i, k) => `<div class="idx"><b>${esc(i.name)}</b><div class="v">${fmt(i.ltp)}</div><div class="${i.chg >= 0 ? "up" : "down"}">${i.chg >= 0 ? "+" : ""}${fmt(i.chg)}%</div><div class="small">RSI ${fmt(i.rsi, 0)} · ST ${esc(i.st)}</div><canvas data-k="${k}"></canvas></div>`).join("");
    $$("#indices canvas").forEach((cv) => { const i = idx[cv.dataset.k]; if (i.spark && i.spark.length > 1) spark(cv, i.spark, i.spark[i.spark.length - 1] >= i.spark[0]); });
  };

  // ---------------- backtest
  const renderBacktestSel = () => {
    const names = [...S.selected].map((id) => SRK.SCANNER_BY_ID[id]?.name).filter(Boolean);
    $("#btSel").innerHTML = names.length ? `Testing: <b>${esc(names.join(" + "))}</b> (all together)` : `<span class="warn">Select at least one scanner on the Scan tab.</span>`;
    const hasC = Object.keys(S.candles).length;
    $("#btHint").textContent = hasC ? `Uses the ${hasC} stocks from your last live scan.` : live() ? "Run a live scan first — the backtest uses its price history." : "On the web this shows the scheduled single-scanner backtest (Nifty 500).";
  };
  const btTable = (sum) => `<table class="bt"><tr><th>Hold</th><th>Trades</th><th>Win %</th><th>Avg %</th><th>Median %</th><th>₹10k →</th></tr>${SRK.HORIZONS.map((h) => {
    const s = sum.horizons[h]; if (!s || !s.n) return `<tr><td>${h} day${h > 1 ? "s" : ""}</td><td colspan="5">–</td></tr>`;
    return `<tr><td>${h} day${h > 1 ? "s" : ""}</td><td>${s.n}</td><td>${fmt(s.win, 0)}</td><td class="${s.avg >= 0 ? "up" : "down"}">${fmt(s.avg)}</td><td>${fmt(s.median)}</td><td>₹${s.growth10k.toLocaleString("en-IN")}</td></tr>`; }).join("")}</table>`;
  const runBacktest = async () => {
    const ids = [...S.selected];
    if (!ids.length) return toast("Select scanners on the Scan tab first");
    const days = +$("#btDays").value;
    const syms = Object.keys(S.candles);
    if (!syms.length) {
      if (S.scheduled && S.scheduled.backtest) {
        $("#btOut").innerHTML = ids.map((id) => { const s = S.scheduled.backtest[id]; return `<div class="card"><b>${esc(SRK.SCANNER_BY_ID[id].name)}</b> <span class="small">· ${s ? s.signals + " signals, 120 days, Nifty 500" : "no data"}</span>${s ? btTable(s) : ""}</div>`; }).join("");
        return;
      }
      return toast(live() ? "Run a live scan first" : "No backtest data yet");
    }
    $("#btOut").innerHTML = `<div class="empty">Testing ${syms.length} stocks…</div>`;
    await new Promise((r) => setTimeout(r, 30));
    let sig = [];
    for (const s of syms) sig = sig.concat(SRK.backtestStock(S.candles[s], ids, S.params, days, s));
    const sum = SRK.summarise(sig);
    sig.sort((a, b) => (a.date < b.date ? 1 : -1));
    $("#btOut").innerHTML = `<div class="card"><b>${sum.signals} signals</b> <span class="small">in ${syms.length} stocks · last ${days} trading days</span>${btTable(sum)}
      <p class="hint">₹10k → value of ₹10,000 put into each signal and held for that many days (average). Past results don't guarantee future returns; no brokerage or slippage included.</p></div>
      <div class="card"><b>Latest signals</b><table class="bt"><tr><th>Date</th><th>Stock</th><th>Entry</th><th>5d %</th><th>22d %</th></tr>${sig.slice(0, 60).map((z) => `<tr><td>${esc(z.date.slice(5))}</td><td>${esc(z.sym)}</td><td>${fmt(z.entry)}</td><td class="${(z.ret[5] ?? 0) >= 0 ? "up" : "down"}">${fmt(z.ret[5], 1)}</td><td class="${(z.ret[22] ?? 0) >= 0 ? "up" : "down"}">${fmt(z.ret[22], 1)}</td></tr>`).join("")}</table></div>`;
  };
  $("#btBtn").onclick = runBacktest;

  // ---------------- settings
  const renderSettings = () => {
    $$("[data-p]").forEach((el) => { el.value = S.params[el.dataset.p]; el.onchange = () => { S.params[el.dataset.p] = +el.value; store.set("params", S.params); recompute(); renderScanners(); toast("Saved"); }; });
    const bind = (id, key, num) => { const el = $("#" + id); el.value = S.settings[key] ?? ""; el.onchange = () => { S.settings[key] = num ? +el.value : el.value.trim(); store.set("settings", S.settings); updateScanHint(); }; };
    bind("cacheMin", "cacheMin", true); bind("conc", "conc", true); bind("proxy", "proxy"); bind("tgToken", "tgToken"); bind("tgChat", "tgChat"); bind("custom", "custom");
    const web = SRK.platform() === "web";
    $("#proxy").hidden = !web; $("#proxyLbl").hidden = !web;
    $("#platform").textContent = "Running as: " + { android: "Android app", windows: "Windows app", web: "Web dashboard", node: "Node" }[SRK.platform()];
    renderWatchlist();
  };
  const renderWatchlist = () => {
    $("#wlList").innerHTML = S.watchlist.length ? S.watchlist.map((s) => `<button class="chip" data-wl="${esc(s)}">${esc(s)} ✕</button>`).join("") : `<span class="small">Tap ★ on any stock to add it.</span>`;
    $$("[data-wl]").forEach((b) => (b.onclick = () => { toggleStar(b.dataset.wl); }));
  };
  $("#clearCache").onclick = async () => { await SRK.clearCache(); Object.keys(localStorage).filter((k) => k.startsWith("srk-univ-")).forEach((k) => localStorage.removeItem(k)); toast("Downloaded data cleared"); };
  $("#tgTest").onclick = () => sendTg("✅ SRK Screener is connected to Telegram.");

  // ---------------- start
  fillUniverse(); renderMode(); renderSettings(); updateScanHint();
  const last = store.get("last", null);
  if (last && last.rows) { S.rows = last.rows; S.meta = last.meta; }
  setStatus(); renderScanners();
  loadScheduled(false);
  if ("serviceWorker" in navigator && SRK.platform() === "web" && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
