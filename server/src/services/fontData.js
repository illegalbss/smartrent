// PDF fonts as Buffers (cloudflare branch).
// On Cloudflare Workers there is no disk: wrangler.jsonc packages the .ttf
// files into the Worker (a "Data" rule) and server/worker.js passes them in.
// Under plain Node (local runs) read them from disk.
const FILES = {
  body: "NotoSans-Regular.ttf",
  semi: "NotoSans-SemiBold.ttf",
  bold: "NotoSans-Bold.ttf",
  display: "NotoSerif-Bold.ttf",
};

function bundled() {
  // Set by server/worker.js, which imports the packaged .ttf files.
  const fonts = globalThis.__RENTAFLOW_FONTS__;
  if (!fonts) throw new Error("Fonts not packaged");
  return fonts;
}

function fromDisk() {
  const fs = require("fs");
  const path = require("path");
  // eslint-disable-next-line no-undef
  const dir = path.join(__dirname, "..", "..", "assets", "fonts");
  return Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, fs.readFileSync(path.join(dir, f))]));
}

let cache;
// Returns { body, semi, bold, display } as Buffers, or null if unavailable.
function loadFonts() {
  if (cache !== undefined) return cache;
  try {
    const data = process.env.RUNTIME === "cloudflare" ? bundled() : fromDisk();
    // A packaged file can arrive as an ArrayBuffer or as { default: ArrayBuffer }.
    const bytes = (v) => (v && v.default ? v.default : v);
    cache = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Buffer.from(bytes(v))]));
  } catch {
    cache = null;
  }
  return cache;
}

module.exports = { loadFonts };
