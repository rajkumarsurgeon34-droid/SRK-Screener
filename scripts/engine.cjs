// Loads the browser engine files into Node (same code the app runs).
const fs = require("fs"), path = require("path"), vm = require("vm");
const dir = path.join(__dirname, "..", "www", "engine");
for (const f of ["fallback.js", "indicators.js", "scanners.js", "data.js"]) vm.runInThisContext(fs.readFileSync(path.join(dir, f), "utf8"), { filename: f });
module.exports = globalThis.SRK;
