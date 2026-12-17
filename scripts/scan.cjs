#!/usr/bin/env node
// SRK Screener — scheduled scan (runs on GitHub Actions, same engine as the app)
// Scans Nifty 500, writes www/data/scan.json for the web dashboard and the apps' quick-open,
// and optionally sends a summary to Telegram (secrets TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID).
//
//   node scripts/scan.cjs            live scan (needs internet)
//   node scripts/scan.cjs --demo     synthetic prices, to test the app offline
const fs = require("fs"), path = require("path");
const SRK = require("./engine.cjs");
const OUT = path.join(__dirname, "..", "www", "data", "scan.json");
const demo = process.argv.includes("--demo");
const universe = process.env.SRK_UNIVERSE || "nifty500";
const P = SRK.DEFAULT_PARAMS;

function synth(seed, n = 500) {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const k = { t: [], o: [], h: [], l: [], c: [], v: [] }; let p = 100 + (seed % 2000);
  const d0 = Date.UTC(2025, 0, 1);
  for (let i = 0, day = 0; i < n; day++) {
    const dt = new Date(d0 + day * 864e5); if (dt.getUTCDay() % 6 === 0) continue;
    const o = p * (1 + (r() - 0.5) * 0.01), c = o * (1 + (r() - 0.48) * 0.035);
    k.t.push(dt.toISOString().slice(0, 10)); k.o.push(o); k.h.push(Math.max(o, c) * (1 + r() * 0.012)); k.l.push(Math.min(o, c) * (1 - r() * 0.012)); k.c.push(c);
    k.v.push(Math.round(2e5 + r() * 8e5 * (r() > 0.93 ? 4 : 1))); p = c; i++;
  }
  return k;
}

(async () => {
  const t0 = Date.now();
  let res, market = [];
  const uname = SRK.UNIVERSES.find((u) => u.id === universe).name;
  if (demo) {
    const list = SRK.FALLBACK;
    const rows = [], candles = {};
    list.forEach(([sym, name], i) => { const x = SRK.prepare(synth(i * 7919 + 17)); candles[sym] = x; rows.push({ sym, name, industry: "", ...SRK.analyse(x, P) }); });
    res = { rows, candles, failed: [] };
    market = SRK.INDICES.map(([sym, name], i) => { const x = SRK.prepare(synth(i * 31 + 5)); return { sym, name, ...SRK.analyse(x, P), aboveEma20: x.c[x.n - 1] > x.ema20[x.n - 1], spark: x.c.slice(-60).map((v) => +v.toFixed(2)) }; });
  } else {
    const list = await SRK.getUniverse(universe);
    console.log(`Universe ${uname}: ${list.length} symbols${SRK.lastUniverseFallback ? " (built-in fallback list)" : ""}`);
    res = await SRK.scan(list, P, { concurrency: 8, onProgress: (d, n) => d % 50 === 0 && console.log(`  ${d}/${n}`) });
    market = (await SRK.marketSnapshot(P)).map((m) => ({ ...m, spark: m.spark.map((v) => +v.toFixed(2)) }));
  }
  console.log(`Scanned ${res.rows.length}, failed ${res.failed.length}: ${res.failed.slice(0, 30).join(" ")}`);
  if (!res.rows.length) { console.error("No data — keeping the previous scan.json"); process.exit(1); }

  // single-scanner backtests over the last 120 trading days
  const backtest = {};
  for (const s of SRK.SCANNERS) {
    let sig = [];
    for (const sym of Object.keys(res.candles)) sig = sig.concat(SRK.backtestStock(res.candles[sym], [s.id], P, 120, sym));
    backtest[s.id] = SRK.summarise(sig);
  }

  const out = {
    generatedAt: new Date().toISOString(), universe: uname + (SRK.lastUniverseFallback ? " (built-in list)" : ""), demo,
    params: P, rows: res.rows, failed: res.failed, market, breadth: SRK.breadth(res.rows.filter((r) => r.liquid)), backtest,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`Wrote ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB) in ${((Date.now() - t0) / 1000).toFixed(0)}s`);

  const tok = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (tok && chat && !demo) {
    const pick = (id, n = 12) => res.rows.filter((r) => r.liquid && r.hits.includes(id)).sort((a, b) => b.volx - a.volx).slice(0, n);
    const line = (r) => `${r.sym} ₹${r.ltp} (${r.chg >= 0 ? "+" : ""}${r.chg}%)`;
    const b = out.breadth;
    const sections = [["breakout", "Breakouts with volume"], ["vcp", "Minervini VCP"], ["stbuy", "Supertrend buy"], ["hi52break", "52-week high breakouts"]]
      .map(([id, t]) => { const p = pick(id); return p.length ? `<b>${t}</b>\n${p.map(line).join("\n")}` : ""; }).filter(Boolean);
    const text = `<b>SRK Screener · ${uname}</b>\n${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}\nAdv/Dec ${b.advancers}/${b.decliners} · Above 200 DMA ${b.above200}%\n\n${sections.join("\n\n") || "No major signals."}\n\n<i>Study only, not advice.</i>`;
    try { await SRK.telegram(tok, chat, text.slice(0, 4000)); console.log("Telegram summary sent"); } catch (e) { console.log("Telegram failed:", e.message); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
