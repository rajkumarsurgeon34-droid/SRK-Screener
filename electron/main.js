// SRK Screener — Windows 11 desktop app (Electron)
const { app, BrowserWindow, ipcMain, net, dialog, shell, Menu } = require("electron");
const path = require("path"), fs = require("fs");

function createWindow() {
  const win = new BrowserWindow({
    width: 1100, height: 820, minWidth: 420, backgroundColor: "#0b1220", title: "SRK Screener",
    icon: path.join(__dirname, "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, "www", "index.html"));
  // open external links (TradingView etc.) in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
}

// Network requests run here in the main process, so Yahoo / NSE / Telegram aren't blocked by CORS.
const ALLOWED = [/^https:\/\/query[12]\.finance\.yahoo\.com\//, /^https:\/\/(www\.)?niftyindices\.com\//, /^https:\/\/(ns)?archives\.nseindia\.com\//, /^https:\/\/nsearchives\.nseindia\.com\//, /^https:\/\/api\.telegram\.org\//, /^https:\/\/raw\.githubusercontent\.com\//];
ipcMain.handle("srk:request", async (_e, { url, method = "GET", headers = {}, body }) => {
  if (!ALLOWED.some((r) => r.test(url))) return { status: 403, text: "blocked host" };
  const r = await net.fetch(url, { method, headers, body });
  return { status: r.status, text: await r.text() };
});
ipcMain.handle("srk:save", async (e, { name, data }) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath("documents"), name), filters: [{ name: "CSV", extensions: ["csv"] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, data, "utf8");
  return r.filePath;
});

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
