// Cloudflare Workers entry point (cloudflare branch only).
// Runs the same Express app as Vercel: Cloudflare's Node.js compatibility
// layer turns app.listen() into an in-Worker HTTP server, and
// httpServerHandler hands each request to it.
import { httpServerHandler } from "cloudflare:node";
import { env } from "cloudflare:workers";

// PDF fonts, packaged into the Worker as raw bytes (wrangler.jsonc "Data"
// rule). Imported here — Workers can't require() packaged files at run time —
// and handed to services/fontData.js.
import notoSansRegular from "./assets/fonts/NotoSans-Regular.ttf";
import notoSansSemiBold from "./assets/fonts/NotoSans-SemiBold.ttf";
import notoSansBold from "./assets/fonts/NotoSans-Bold.ttf";
import notoSerifBold from "./assets/fonts/NotoSerif-Bold.ttf";

import app from "./src/app.js";

globalThis.__RENTAFLOW_FONTS__ = { body: notoSansRegular, semi: notoSansSemiBold, bold: notoSansBold, display: notoSerifBold };

// Database: hand the Hyperdrive binding to config/prisma.js. Only the handle
// is kept here — Workers allow its connection string to be read only while
// handling a request, never while the Worker is starting up.
globalThis.__RENTAFLOW_HYPERDRIVE__ = env.HYPERDRIVE;

const PORT = 8787;
app.listen(PORT);

export default httpServerHandler({ port: PORT });
