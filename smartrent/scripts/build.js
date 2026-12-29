// Production build without source maps, so the original source code isn't
// published next to the app. (Works the same on Windows and on Vercel.)
process.env.GENERATE_SOURCEMAP = "false";
// Keep the webpack runtime in a file, not an inline <script>, so the
// Content-Security-Policy in vercel.json can forbid inline scripts.
process.env.INLINE_RUNTIME_CHUNK = "false";
require("react-scripts/scripts/build");
