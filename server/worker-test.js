// Cloudflare Workers entry for the FREE test link (cloudflare branch only).
// Same app as server/worker.js, but packages 2 PDF fonts instead of 4 so the
// Worker fits the free plan's 3 MB limit: headings use Noto Sans Bold instead
// of Noto Serif Bold, and semi-bold text uses bold. Production (paid plan,
// 10 MB limit) uses server/worker.js with all four fonts.
import { httpServerHandler } from "cloudflare:node";
import { env } from "cloudflare:workers";
import notoSansRegular from "./assets/fonts/NotoSans-Regular.ttf";
import notoSansBold from "./assets/fonts/NotoSans-Bold.ttf";
import app from "./src/app.js";

globalThis.__RENTAFLOW_FONTS__ = { body: notoSansRegular, semi: notoSansBold, bold: notoSansBold, display: notoSansBold };

// Database: hand the Hyperdrive binding to config/prisma.js. Only the handle
// is kept here — Workers allow its connection string to be read only while
// handling a request, never while the Worker is starting up.
globalThis.__RENTAFLOW_HYPERDRIVE__ = env.HYPERDRIVE;

const PORT = 8787;
app.listen(PORT);

export default httpServerHandler({ port: PORT });
