// Cloudflare Workers entry for the FREE test link (cloudflare branch only).
// Same app as server/worker.js, but packages 2 PDF fonts instead of 4 so the
// Worker fits the free plan's 3 MB limit: headings use Noto Sans Bold instead
// of Noto Serif Bold, and semi-bold text uses bold. Production (paid plan,
// 10 MB limit) uses server/worker.js with all four fonts.
import { httpServerHandler } from "cloudflare:node";
import notoSansRegular from "./assets/fonts/NotoSans-Regular.ttf";
import notoSansBold from "./assets/fonts/NotoSans-Bold.ttf";
import app from "./src/app.js";

globalThis.__RENTAFLOW_FONTS__ = { body: notoSansRegular, semi: notoSansBold, bold: notoSansBold, display: notoSansBold };

const PORT = 8787;
app.listen(PORT);

export default httpServerHandler({ port: PORT });
