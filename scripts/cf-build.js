// Builds the website for Cloudflare: the API lives on the same domain under
// /api/v1, so the site calls it with a relative address (no CORS needed).
const { execSync } = require("child_process");
const path = require("path");

execSync("npm run build", {
  cwd: path.join(__dirname, "..", "smartrent"),
  stdio: "inherit",
  env: { ...process.env, REACT_APP_API_URL: "/api/v1", CI: "true", GENERATE_SOURCEMAP: "false" },
});
