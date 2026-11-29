// Cloudflare Workers entry point (cloudflare branch only).
// Runs the same Express app as Vercel: Cloudflare's Node.js compatibility
// layer turns app.listen() into an in-Worker HTTP server, and
// httpServerHandler hands each request to it.
import { httpServerHandler } from "cloudflare:node";
import app from "./src/app.js";

const PORT = 8787;
app.listen(PORT);

export default httpServerHandler({ port: PORT });
