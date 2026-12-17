// SRK Screener — where the scheduled (GitHub Actions) scan is read from.
// Left empty on the web dashboard: it reads data/scan.json next to index.html.
// The Android and Windows build workflows rewrite this line to your repo's live data.
window.SRK_DATA_URL = window.SRK_DATA_URL || "";
